import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/600.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/ibm-plex-sans-arabic/300.css";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "../style.css";

type CartItem = {
  id: string;
  quantity: number;
};

type Product = {
  id: string;
  name: string;
  image: string;
};

type AuthUser = {
  id: number;
  name: string;
  email: string;
};

function requiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Required page element not found: ${selector}`);
  return element;
}

const progressBar = requiredElement<HTMLSpanElement>(".scroll-progress span");
const journey = requiredElement<HTMLElement>(".journey-section");
const journeyTrack = requiredElement<HTMLDivElement>(".journey-track");
const journeyFill = requiredElement<HTMLSpanElement>(".journey-progress-fill");
const journeyViewport = requiredElement<HTMLDivElement>(".journey-scroll");
const menuButton = requiredElement<HTMLButtonElement>(".menu-toggle");
const mainNav = requiredElement<HTMLElement>(".main-nav");
const productFilterStatus = requiredElement<HTMLParagraphElement>("[data-product-filter-status]");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const mobileGallery = window.matchMedia("(max-width: 760px)");

let scrollFrame = 0;

function updateJourneyProgress() {
  const viewportStyle = getComputedStyle(journeyViewport);
  const paddingLeft = parseFloat(viewportStyle.paddingLeft) || 0;
  const paddingRight = parseFloat(viewportStyle.paddingRight) || 0;
  const availableWidth = journeyViewport.clientWidth - paddingLeft - paddingRight;
  const overflow = Math.max(0, journeyTrack.scrollWidth - availableWidth);
  const startRight = journeyViewport.getBoundingClientRect().right - paddingRight;
  const currentRight = journeyTrack.getBoundingClientRect().right;
  const progress = overflow > 0
    ? Math.min(1, Math.max(0, (currentRight - startRight) / overflow))
    : 0;
  journeyFill.style.transform = `scaleX(${Math.max(0.18, progress)})`;
}

function updateScrollEffects() {
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  const pageProgress = maxScroll > 0 ? window.scrollY / maxScroll : 0;
  progressBar.style.transform = `scaleX(${pageProgress})`;

  if (journey && journeyTrack) {
    if (mobileGallery.matches) {
      journeyTrack.style.transform = "none";
      updateJourneyProgress();
    } else {
      const sectionRect = journey.getBoundingClientRect();
      const sectionTop = window.scrollY + sectionRect.top;
      const sectionRange = Math.max(1, journey.offsetHeight - window.innerHeight);
      const sectionProgress = Math.min(1, Math.max(0, (window.scrollY - sectionTop) / sectionRange));
      const viewportStyle = getComputedStyle(journeyViewport);
      const availableWidth = journeyViewport.clientWidth
        - parseFloat(viewportStyle.paddingLeft)
        - parseFloat(viewportStyle.paddingRight);
      const overflow = Math.max(0, journeyTrack.scrollWidth - availableWidth);
      journeyTrack.style.transform = `translate3d(${sectionProgress * overflow}px, 0, 0)`;
      journeyFill.style.transform = `scaleX(${Math.max(0.18, sectionProgress)})`;
    }
  }
  scrollFrame = 0;
}

window.addEventListener("scroll", () => {
  if (!scrollFrame) scrollFrame = window.requestAnimationFrame(updateScrollEffects);
}, { passive: true });
window.addEventListener("resize", updateScrollEffects);
if (journeyViewport) journeyViewport.addEventListener("scroll", updateJourneyProgress, { passive: true });
updateScrollEffects();

if ("IntersectionObserver" in window && !reduceMotion) {
  const observer = new IntersectionObserver((entries, currentObserver) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        currentObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.14 });
  document.querySelectorAll(".reveal").forEach((section) => observer.observe(section));
} else {
  document.querySelectorAll(".reveal").forEach((section) => section.classList.add("is-visible"));
}

const productFilters = document.querySelectorAll<HTMLButtonElement>("[data-product-filter]");
const productCards = document.querySelectorAll<HTMLElement>(".product-card[data-product-tone]");

productFilters.forEach((filter) => {
  filter.addEventListener("click", () => {
    const selectedTone = filter.dataset.productFilter;
    if (!selectedTone) throw new Error("A product filter is missing its tone.");

    productFilters.forEach((button) => {
      const isSelected = button === filter;
      button.classList.toggle("is-active", isSelected);
      button.setAttribute("aria-pressed", String(isSelected));
    });

    let visibleCount = 0;
    productCards.forEach((card) => {
      const isVisible = selectedTone === "all" || card.dataset.productTone === selectedTone;
      card.hidden = !isVisible;
      if (isVisible) visibleCount += 1;
    });
    productFilterStatus.textContent = `يعرض ${new Intl.NumberFormat("ar-SA").format(visibleCount)} منتجات.`;
  });
});

menuButton.addEventListener("click", () => {
  const isOpen = menuButton.getAttribute("aria-expanded") === "true";
  menuButton.setAttribute("aria-expanded", String(!isOpen));
  mainNav.classList.toggle("is-open", !isOpen);
});

mainNav.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    menuButton.setAttribute("aria-expanded", "false");
    mainNav.classList.remove("is-open");
  });
});

const heroArt = requiredElement<HTMLElement>(".hero-art");
if (heroArt && window.matchMedia("(pointer: fine)").matches && !reduceMotion) {
  const hero = requiredElement<HTMLElement>(".hero");
  hero.addEventListener("pointermove", (event: PointerEvent) => {
    if (!(event.currentTarget instanceof HTMLElement)) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    heroArt.style.transform = `translate3d(${x * -12}px, ${y * -10}px, 0) rotateY(${x * 5}deg) rotateX(${y * -4}deg)`;
  });
  hero.addEventListener("pointerleave", () => {
    heroArt.style.transform = "";
  });
}

const cartOpenButton = requiredElement<HTMLButtonElement>("[data-cart-open]");
const cartPanel = requiredElement<HTMLDialogElement>("#shopping-cart");
const cartCloseButton = requiredElement<HTMLButtonElement>(".cart-close");
const cartCount = requiredElement<HTMLSpanElement>("[data-cart-count]");
const cartItems = requiredElement<HTMLDivElement>(".cart-items");
const cartEmpty = requiredElement<HTMLDivElement>(".cart-empty");
const cartFooter = requiredElement<HTMLDivElement>(".cart-footer");
const cartCheckout = requiredElement<HTMLAnchorElement>(".cart-checkout");
const cartFeedback = requiredElement<HTMLParagraphElement>(".cart-feedback");
const cartStorageKey = "hindami-cart-v1";
const productCatalog = new Map<string, Product>();
let cartMessage = "";
let cart: CartItem[] = [];

document.querySelectorAll<HTMLButtonElement>(".add-to-cart").forEach((button) => {
  const productId = button.dataset.productId;
  const productName = button.dataset.productName;
  const productCard = button.closest<HTMLElement>(".product-card, .lookbook-card");
  const image = productCard?.querySelector<HTMLImageElement>(".product-photo");
  const imageSource = image?.getAttribute("src");
  if (!productId || !productName || !imageSource) {
    throw new Error("A product is missing its id, name, or image.");
  }
  productCatalog.set(productId, { id: productId, name: productName, image: imageSource });
});

function isCartItem(value: unknown): value is CartItem {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string"
    && Number.isInteger(item.quantity)
    && Number(item.quantity) > 0
    && Number(item.quantity) <= 99;
}

function readCart(): CartItem[] {
  let savedCart;
  try {
    savedCart = window.localStorage.getItem(cartStorageKey);
  } catch (error) {
    cartMessage = "تعذّر حفظ السلة في هذا المتصفح؛ ستبقى متاحة حتى إغلاق الصفحة.";
    console.error("Could not read the saved cart.", error);
    return [];
  }
  if (!savedCart) return [];

  let parsedCart: unknown;
  try {
    parsedCart = JSON.parse(savedCart);
  } catch (error) {
    cartMessage = "تعذّرت استعادة السلة السابقة؛ ابدأ سلة جديدة.";
    console.error("The saved cart contains invalid JSON.", error);
    return [];
  }
  if (!Array.isArray(parsedCart)) {
    cartMessage = "بيانات السلة السابقة غير صالحة؛ ابدأ سلة جديدة.";
    return [];
  }

  const validItems = parsedCart.filter((item): item is CartItem =>
    isCartItem(item) && productCatalog.has(item.id)
  );
  if (validItems.length !== parsedCart.length) {
    cartMessage = "تم تجاهل عناصر غير صالحة من السلة المحفوظة.";
  }
  return validItems.map((item) => ({ id: item.id, quantity: item.quantity }));
}

function saveCart(): boolean {
  try {
    window.localStorage.setItem(cartStorageKey, JSON.stringify(cart));
    return true;
  } catch (error) {
    cartMessage = "تعذّر حفظ السلة في هذا المتصفح؛ ستبقى متاحة حتى إغلاق الصفحة.";
    console.error("Could not persist the cart.", error);
    return false;
  }
}

function createCartButton(action: string, product: CartItem, label: string, text: string): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cart-quantity-button";
  button.dataset.cartAction = action;
  button.dataset.productId = product.id;
  button.setAttribute("aria-label", label);
  button.textContent = text;
  return button;
}

function checkoutHref() {
  const orderLines = cart.map((item) => {
    const product = productCatalog.get(item.id);
    if (!product) throw new Error(`Unknown product in cart: ${item.id}`);
    return `${product.name} — الكمية: ${item.quantity}`;
  }).join("\n");
  const body = `مرحباً هندامي، أرغب بطلب:\n${orderLines}\n\nيرجى تأكيد السعر والتوصيل.`;
  return `mailto:hello@hindami.com?subject=${encodeURIComponent("طلب من متجر هندامي")}&body=${encodeURIComponent(body)}`;
}

function renderCart() {
  const itemCount = cart.reduce((total, item) => total + item.quantity, 0);
  cartCount.textContent = String(itemCount);
  cartItems.replaceChildren();

  cart.forEach((item) => {
    const product = productCatalog.get(item.id);
    if (!product) throw new Error(`Unknown product in cart: ${item.id}`);

    const row = document.createElement("article");
    row.className = "cart-item";
    const image = document.createElement("img");
    image.className = "cart-item-photo";
    image.src = product.image;
    image.alt = "";

    const content = document.createElement("div");
    content.className = "cart-item-content";
    const details = document.createElement("div");
    const title = document.createElement("h3");
    title.className = "cart-item-title";
    title.textContent = product.name;
    const price = document.createElement("p");
    price.className = "cart-item-price";
    price.textContent = "السعر عند الطلب";
    details.append(title, price);

    const actions = document.createElement("div");
    actions.className = "cart-item-actions";
    const quantity = document.createElement("div");
    quantity.className = "cart-quantity";
    quantity.append(
      createCartButton("decrease", item, `تقليل كمية ${product.name}`, "−")
    );
    const quantityValue = document.createElement("span");
    quantityValue.textContent = String(item.quantity);
    quantity.append(
      quantityValue,
      createCartButton("increase", item, `زيادة كمية ${product.name}`, "+")
    );
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "cart-remove";
    removeButton.dataset.cartAction = "remove";
    removeButton.dataset.productId = item.id;
    removeButton.textContent = "إزالة";
    actions.append(quantity, removeButton);
    content.append(details, actions);
    row.append(image, content);
    cartItems.append(row);
  });

  const isEmpty = cart.length === 0;
  cartEmpty.hidden = !isEmpty;
  cartItems.hidden = isEmpty;
  cartFooter.hidden = isEmpty;
  cartCheckout.setAttribute("aria-disabled", String(isEmpty));
  cartCheckout.tabIndex = isEmpty ? -1 : 0;
  cartCheckout.href = isEmpty ? "#collections" : checkoutHref();
  cartFeedback.textContent = cartMessage;
}

function openCart() {
  if (cartPanel.open) return;
  cartPanel.showModal();
  cartOpenButton.setAttribute("aria-expanded", "true");
  cartCloseButton.focus();
}

cart = readCart();
renderCart();
cartOpenButton.addEventListener("click", openCart);
cartCloseButton.addEventListener("click", () => cartPanel.close());
cartPanel.addEventListener("close", () => {
  cartOpenButton.setAttribute("aria-expanded", "false");
  cartOpenButton.focus();
});
cartPanel.addEventListener("click", (event) => {
  const bounds = cartPanel.getBoundingClientRect();
  if (
    event.clientX < bounds.left
    || event.clientX > bounds.right
    || event.clientY < bounds.top
    || event.clientY > bounds.bottom
  ) {
    cartPanel.close();
  }
});
requiredElement<HTMLAnchorElement>("[data-cart-close]").addEventListener("click", () => cartPanel.close());

document.querySelectorAll<HTMLButtonElement>(".add-to-cart").forEach((button) => {
  button.addEventListener("click", () => {
    const productId = button.dataset.productId;
    if (!productId) throw new Error("An add-to-cart button is missing its product id.");
    const product = productCatalog.get(productId);
    if (!product) throw new Error(`Unknown product selected: ${productId}`);
    const existingItem = cart.find((item) => item.id === productId);
    if (existingItem && existingItem.quantity >= 99) {
      cartMessage = "وصلت للحد الأعلى المسموح به لهذا الطقم.";
      renderCart();
      openCart();
      return;
    }
    if (existingItem) {
      existingItem.quantity += 1;
    } else {
      cart.push({ id: productId, quantity: 1 });
    }
    cartMessage = `أضفنا ${product.name} إلى سلتك.`;
    saveCart();
    renderCart();
    openCart();
  });
});

cartItems.addEventListener("click", (event: MouseEvent) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest<HTMLButtonElement>("[data-cart-action]");
  if (!button) return;
  const item = cart.find((entry) => entry.id === button.dataset.productId);
  if (!item) return;

  if (button.dataset.cartAction === "increase") {
    if (item.quantity >= 99) {
      cartMessage = "وصلت للحد الأعلى المسموح به لهذا الطقم.";
      renderCart();
      return;
    }
    item.quantity += 1;
    cartMessage = "تم تحديث كمية الطقم.";
  } else if (button.dataset.cartAction === "decrease") {
    if (item.quantity === 1) {
      cart = cart.filter((entry) => entry.id !== item.id);
    } else {
      item.quantity -= 1;
    }
    cartMessage = "تم تحديث كمية الطقم.";
  } else if (button.dataset.cartAction === "remove") {
    cart = cart.filter((entry) => entry.id !== item.id);
    cartMessage = "أزلنا الطقم من سلتك.";
  }

  saveCart();
  renderCart();
});

const authDialog = requiredElement<HTMLDialogElement>("#auth-dialog");
const authForm = requiredElement<HTMLFormElement>("#auth-form");
const authOpenButton = requiredElement<HTMLButtonElement>("[data-auth-open]");
const authCloseButton = requiredElement<HTMLButtonElement>("[data-auth-close]");
const authTitle = requiredElement<HTMLHeadingElement>("#auth-title");
const authDescription = requiredElement<HTMLParagraphElement>("[data-auth-description]");
const authNameField = requiredElement<HTMLLabelElement>("[data-auth-name-field]");
const authNameInput = requiredElement<HTMLInputElement>("#auth-form [name='name']");
const authEmailInput = requiredElement<HTMLInputElement>("#auth-form [name='email']");
const authPasswordInput = requiredElement<HTMLInputElement>("#auth-form [name='password']");
const authFeedback = requiredElement<HTMLParagraphElement>("[data-auth-feedback]");
const authSubmit = requiredElement<HTMLButtonElement>("[data-auth-submit]");
const authSubmitLabel = requiredElement<HTMLSpanElement>("[data-auth-submit-label]");
const authAccount = requiredElement<HTMLElement>("[data-auth-account]");
const authAccountName = requiredElement<HTMLElement>("[data-account-name]");
const authAccountEmail = requiredElement<HTMLElement>("[data-account-email]");
const authSwitchRow = requiredElement<HTMLParagraphElement>("[data-auth-switch-row]");
const authPrompt = requiredElement<HTMLSpanElement>("[data-auth-prompt]");
const authSwitchButton = requiredElement<HTMLButtonElement>("[data-auth-switch]");
const authLogoutButton = requiredElement<HTMLButtonElement>("[data-auth-logout]");

type AuthMode = "login" | "register";
class AuthFeedbackError extends Error {}

let authMode: AuthMode = "login";
let authUser: AuthUser | null = null;

function isAuthUser(value: unknown): value is AuthUser {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const user = value as Record<string, unknown>;
  return Number.isSafeInteger(user.id)
    && typeof user.name === "string"
    && typeof user.email === "string";
}

function apiError(payload: unknown, fallback: string): string {
  if (typeof payload === "object" && payload !== null && "error" in payload) {
    const error = payload.error;
    if (typeof error === "string" && error.length > 0) return error;
  }
  return fallback;
}

async function readApiResponse(response: Response): Promise<unknown> {
  try {
    return await response.json() as unknown;
  } catch (error) {
    console.error("Could not read the authentication response.", error);
    throw new Error("تعذّرت قراءة استجابة الخدمة. حاول مرة أخرى.");
  }
}

function setAuthFeedback(message: string, state: "error" | "success" | null = null): void {
  authFeedback.textContent = message;
  if (state) authFeedback.dataset.state = state;
  else delete authFeedback.dataset.state;
}

function renderAuthView(): void {
  const isSignedIn = authUser !== null;
  authOpenButton.textContent = isSignedIn ? "حسابي" : "تسجيل الدخول";
  authOpenButton.setAttribute("aria-label", isSignedIn ? "فتح الحساب" : "تسجيل الدخول");
  authForm.hidden = isSignedIn;
  authAccount.hidden = !isSignedIn;
  authSwitchRow.hidden = isSignedIn;

  if (authUser) {
    authAccountName.textContent = authUser.name;
    authAccountEmail.textContent = authUser.email;
    return;
  }

  const isRegistering = authMode === "register";
  authTitle.textContent = isRegistering ? "أنشئ حسابك" : "مرحبًا بعودتك";
  authDescription.textContent = isRegistering
    ? "أنشئ حسابًا لتكون اختيارات هندامي أقرب إليك."
    : "سجّل دخولك لتبقى اختياراتك أقرب إليك.";
  authNameField.hidden = !isRegistering;
  authNameInput.required = isRegistering;
  authPasswordInput.autocomplete = isRegistering ? "new-password" : "current-password";
  authPasswordInput.minLength = 10;
  authSubmitLabel.textContent = isRegistering ? "إنشاء الحساب" : "تسجيل الدخول";
  authPrompt.textContent = isRegistering ? "لديك حساب بالفعل؟" : "ليس لديك حساب؟";
  authSwitchButton.textContent = isRegistering ? "سجّل الدخول" : "أنشئ حسابًا جديدًا";
}

async function refreshAuthSession(): Promise<void> {
  try {
    const response = await fetch("/api/auth/me", { credentials: "same-origin" });
    const payload = await readApiResponse(response);
    if (!response.ok || typeof payload !== "object" || payload === null || !("user" in payload)) {
      throw new Error(apiError(payload, "تعذّر التحقق من الحساب."));
    }
    const user = payload.user;
    if (user !== null && !isAuthUser(user)) {
      throw new Error("استجابة الحساب غير صالحة.");
    }
    authUser = user;
    renderAuthView();
  } catch (error) {
    authUser = null;
    renderAuthView();
    setAuthFeedback(
      error instanceof Error ? error.message : "تعذّر الاتصال بخدمة الحسابات.",
      "error"
    );
    console.error("Could not restore the authentication session.", error);
  }
}

document.querySelectorAll<HTMLButtonElement>("[data-auth-open]").forEach((button) => {
  button.addEventListener("click", () => {
    mainNav.classList.remove("is-open");
    menuButton.setAttribute("aria-expanded", "false");
    renderAuthView();
    setAuthFeedback("");
    authDialog.showModal();
    if (authUser) authLogoutButton.focus();
    else authEmailInput.focus();
  });
});

authCloseButton.addEventListener("click", () => authDialog.close());
authDialog.addEventListener("close", () => authOpenButton.focus());
authDialog.addEventListener("click", (event: MouseEvent) => {
  if (event.target === authDialog) authDialog.close();
});

authSwitchButton.addEventListener("click", () => {
  authMode = authMode === "login" ? "register" : "login";
  setAuthFeedback("");
  renderAuthView();
  if (authMode === "register") authNameInput.focus();
  else authEmailInput.focus();
});

authForm.addEventListener("submit", async (event: SubmitEvent) => {
  event.preventDefault();
  if (!authForm.reportValidity()) return;

  const name = authNameInput.value.trim();
  if (authMode === "register" && name.length < 2) {
    setAuthFeedback("اكتب اسمًا من حرفين على الأقل.", "error");
    authNameInput.focus();
    return;
  }

  const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
  const body = {
    ...(authMode === "register" ? { name } : {}),
    email: authEmailInput.value.trim(),
    password: authPasswordInput.value
  };
  authSubmit.disabled = true;
  setAuthFeedback("جارٍ التحقق من بياناتك…");

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const payload = await readApiResponse(response);
    if (!response.ok) throw new AuthFeedbackError(apiError(payload, "تعذّر إكمال الطلب."));
    if (
      typeof payload !== "object"
      || payload === null
      || !("user" in payload)
      || !isAuthUser(payload.user)
    ) {
      throw new Error("استجابة الحساب غير صالحة.");
    }
    authUser = payload.user;
    authForm.reset();
    setAuthFeedback("");
    renderAuthView();
    authLogoutButton.focus();
  } catch (error) {
    setAuthFeedback(
      error instanceof Error ? error.message : "تعذّر الاتصال بخدمة الحسابات.",
      "error"
    );
    if (!(error instanceof AuthFeedbackError)) {
      console.error("Authentication request failed.", error);
    }
  } finally {
    authSubmit.disabled = false;
  }
});

authLogoutButton.addEventListener("click", async () => {
  authLogoutButton.disabled = true;
  try {
    const response = await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin"
    });
    if (!response.ok) {
      const payload = await readApiResponse(response);
      throw new AuthFeedbackError(apiError(payload, "تعذّر تسجيل الخروج."));
    }
    authUser = null;
    authMode = "login";
    authForm.reset();
    renderAuthView();
    setAuthFeedback("تم تسجيل الخروج بنجاح.", "success");
    authEmailInput.focus();
  } catch (error) {
    setAuthFeedback(
      error instanceof Error ? error.message : "تعذّر الاتصال بخدمة الحسابات.",
      "error"
    );
    if (!(error instanceof AuthFeedbackError)) {
      console.error("Could not sign out.", error);
    }
  } finally {
    authLogoutButton.disabled = false;
  }
});

void refreshAuthSession();
