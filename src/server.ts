import { randomBytes, scrypt, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { NextFunction, Request, Response } from "express";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { DatabaseSync } from "node:sqlite";

type PublicUser = {
  id: number;
  name: string;
  email: string;
};

type StoredUser = PublicUser & {
  saltHex: string;
  passwordHashHex: string;
};

const SESSION_COOKIE = "hindami_session";
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const PASSWORD_KEY_LENGTH = 64;
const PASSWORD_SALT_BYTES = 16;
const production = process.env.NODE_ENV === "production";
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const databasePath = process.env.HINDAMI_DB_PATH
  ? resolve(process.env.HINDAMI_DB_PATH)
  : resolve(projectRoot, "data", "hindami.sqlite");

mkdirSync(dirname(databasePath), { recursive: true });

const database = new DatabaseSync(databasePath);
database.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    salt_hex TEXT NOT NULL,
    password_hash_hex TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
`);

const app = express();
app.disable("x-powered-by");
if (process.env.TRUST_PROXY) {
  const trustedProxyHops = Number(process.env.TRUST_PROXY);
  if (!Number.isInteger(trustedProxyHops) || trustedProxyHops < 1) {
    throw new Error("TRUST_PROXY must be a positive number of trusted proxy hops");
  }
  if (!process.env.APP_ORIGIN) {
    throw new Error("APP_ORIGIN is required when TRUST_PROXY is enabled");
  }
  app.set("trust proxy", trustedProxyHops);
}
app.use(helmet({
  contentSecurityPolicy: production ? undefined : false,
  strictTransportSecurity: production ? undefined : false
}));
app.use(express.json({ limit: "10kb" }));
app.use("/api/auth", (_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});

const authenticationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
  message: { error: "محاولات كثيرة خلال وقت قصير. انتظر قليلًا ثم حاول مجددًا." }
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(row: Record<string, unknown>, field: string): string {
  const value = row[field];
  if (typeof value !== "string") {
    throw new Error(`Unexpected database value for ${field}`);
  }
  return value;
}

function readNumber(row: Record<string, unknown>, field: string): number {
  const value = row[field];
  if (typeof value === "number" && Number.isSafeInteger(value)) return value;
  if (typeof value === "bigint" && Number.isSafeInteger(Number(value))) return Number(value);
  throw new Error(`Unexpected database value for ${field}`);
}

function readUser(row: Record<string, unknown> | undefined): StoredUser | null {
  if (!row) return null;
  return {
    id: readNumber(row, "id"),
    name: readText(row, "name"),
    email: readText(row, "email"),
    saltHex: readText(row, "salt_hex"),
    passwordHashHex: readText(row, "password_hash_hex")
  };
}

function publicUser(user: StoredUser): PublicUser {
  return { id: user.id, name: user.name, email: user.email };
}

function findUserByEmail(email: string): StoredUser | null {
  const row = database.prepare(`
    SELECT id, name, email, salt_hex, password_hash_hex
    FROM users
    WHERE email = ?
  `).get(email);
  return readUser(row);
}

function derivePassword(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolveDerivedKey, reject) => {
    scrypt(password, salt, PASSWORD_KEY_LENGTH, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolveDerivedKey(derivedKey);
    });
  });
}

const dummySalt = Buffer.alloc(PASSWORD_SALT_BYTES, 7).toString("hex");
const dummyPasswordHash = scryptSync("not-a-real-password", dummySalt, PASSWORD_KEY_LENGTH);

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function readSessionToken(request: Request): string | null {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) return null;
  const cookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  if (!cookie) return null;
  const token = cookie.slice(SESSION_COOKIE.length + 1);
  return /^[a-f0-9]{64}$/.test(token) ? token : null;
}

function findSessionUser(request: Request): PublicUser | null {
  const token = readSessionToken(request);
  if (!token) return null;

  const tokenHash = hashSessionToken(token);
  const row = database.prepare(`
    SELECT sessions.expires_at, users.id, users.name, users.email
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ?
  `).get(tokenHash);
  if (!row) return null;

  if (readNumber(row, "expires_at") <= Date.now()) {
    database.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }
  return {
    id: readNumber(row, "id"),
    name: readText(row, "name"),
    email: readText(row, "email")
  };
}

function setSessionCookie(response: Response, token: string): void {
  response.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: production,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_MS
  });
}

function requireSameOrigin(request: Request, response: Response, next: NextFunction): void {
  const origin = request.get("origin");
  const host = request.get("host");
  if (!origin || !host) {
    response.status(403).json({ error: "تعذّر التحقق من مصدر الطلب." });
    return;
  }

  try {
    const expectedOrigin = process.env.APP_ORIGIN ?? `${request.protocol}://${host}`;
    if (new URL(origin).origin !== new URL(expectedOrigin).origin) {
      response.status(403).json({ error: "مصدر الطلب غير مسموح." });
      return;
    }
  } catch {
    response.status(403).json({ error: "مصدر الطلب غير صالح." });
    return;
  }
  next();
}

function readCredentials(body: unknown): { email: string; password: string } | null {
  if (!isRecord(body) || typeof body.email !== "string" || typeof body.password !== "string") {
    return null;
  }
  const email = body.email.trim().toLowerCase();
  const password = body.password;
  if (
    email.length > 254
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || password.length < 10
    || password.length > 128
  ) {
    return null;
  }
  return { email, password };
}

function createSession(userId: number, response: Response): void {
  const token = randomBytes(32).toString("hex");
  const now = Date.now();
  database.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
  database.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(hashSessionToken(token), userId, now + SESSION_DURATION_MS, now);
  setSessionCookie(response, token);
}

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.get("/api/auth/me", (request, response) => {
  response.json({ user: findSessionUser(request) });
});

app.post("/api/auth/register", authenticationLimiter, requireSameOrigin, async (request, response) => {
  const credentials = readCredentials(request.body);
  if (!credentials || !isRecord(request.body) || typeof request.body.name !== "string") {
    response.status(400).json({ error: "أدخل بريدًا صحيحًا وكلمة مرور من 10 أحرف على الأقل." });
    return;
  }
  const name = request.body.name.trim();
  if (name.length < 2 || name.length > 60) {
    response.status(400).json({ error: "يجب أن يتراوح الاسم بين حرفين و60 حرفًا." });
    return;
  }

  const salt = randomBytes(PASSWORD_SALT_BYTES).toString("hex");
  const passwordHash = (await derivePassword(credentials.password, salt)).toString("hex");
  const result = database.prepare(`
    INSERT OR IGNORE INTO users (name, email, salt_hex, password_hash_hex, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(name, credentials.email, salt, passwordHash, Date.now());
  if (result.changes === 0) {
    response.status(409).json({ error: "تعذّر إنشاء الحساب بهذا البريد. جرّب تسجيل الدخول." });
    return;
  }

  const user = findUserByEmail(credentials.email);
  if (!user) throw new Error("Created user could not be loaded");
  createSession(user.id, response);
  response.status(201).json({ user: publicUser(user) });
});

app.post("/api/auth/login", authenticationLimiter, requireSameOrigin, async (request, response) => {
  const credentials = readCredentials(request.body);
  if (!credentials) {
    response.status(400).json({ error: "أدخل بريدك وكلمة مرور من 10 أحرف على الأقل." });
    return;
  }

  const user = findUserByEmail(credentials.email);
  const salt = user?.saltHex ?? dummySalt;
  const expectedHash = user
    ? Buffer.from(user.passwordHashHex, "hex")
    : dummyPasswordHash;
  const candidateHash = await derivePassword(credentials.password, salt);
  if (
    candidateHash.length !== expectedHash.length
    || !timingSafeEqual(candidateHash, expectedHash)
    || !user
  ) {
    response.status(401).json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة." });
    return;
  }

  createSession(user.id, response);
  response.json({ user: publicUser(user) });
});

app.post("/api/auth/logout", requireSameOrigin, (request, response) => {
  const token = readSessionToken(request);
  if (token) {
    database.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashSessionToken(token));
  }
  response.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure: production,
    sameSite: "lax",
    path: "/"
  });
  response.status(204).end();
});

if (production) {
  app.use(express.static(resolve(projectRoot, "dist"), { maxAge: "1h" }));
}

app.use((error: unknown, _request: Request, response: Response, next: NextFunction) => {
  if (response.headersSent) {
    next(error);
    return;
  }
  console.error("Request failed", error);
  response.status(500).json({ error: "حدث خطأ غير متوقع. حاول مجددًا بعد قليل." });
});

const port = Number(process.env.PORT ?? 4174);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid TCP port");
}
const host = process.env.HOST ?? (production ? "0.0.0.0" : "127.0.0.1");
app.listen(port, host, () => {
  console.log(`Hindami server listening on http://${host}:${port}`);
});
