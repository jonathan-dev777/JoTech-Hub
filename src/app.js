import { PRODUCTS, PLANS, getPlan, requiredPlan } from "./catalog.js";

const FIREBASE_VERSION = "12.14.0";
const FIREBASE_CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
const root = document.querySelector("#view");
const headerRoot = document.querySelector("#site-header");
const footerRoot = document.querySelector("#site-footer");
const state = {
  user: null,
  auth: null,
  authApi: null,
  firebaseReady: false,
  firebaseError: "",
  me: null,
  activities: [],
  apiError: "",
  loading: false,
  lastUid: null,
  commandIndex: 0,
};

const pageItems = [
  { title: "Übersicht", route: "dashboard", keywords: "dashboard konto start" },
  { title: "Software", route: "software", keywords: "apps produkt software" },
  { title: "Abonnement", route: "subscription", keywords: "abo tarif zahlung stripe" },
  { title: "Verbindungen", route: "connections", keywords: "integration verbinden" },
  { title: "Konto & Sicherheit", route: "account", keywords: "profil sicherheit passwort" },
  { title: "Hilfe & Support", route: "help", keywords: "support hilfe fehler" },
  { title: "Produktübersicht", route: "products", keywords: "filevault finanztracker productivity" },
  { title: "Preise", route: "pricing", keywords: "preise starter professional business" },
];

const escapeHTML = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]));

const initials = (value = "") => value.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase() || "J";
const productFor = (id) => PRODUCTS.find((product) => product.id === id);
const planFor = (id) => PLANS.find((plan) => plan.id === id);

function currentRoute() {
  const raw = location.hash.replace(/^#/, "") || "home";
  return decodeURIComponent(raw.split("?")[0] || "home");
}

function routeQuery() {
  const raw = location.hash.replace(/^#/, "");
  return new URLSearchParams(raw.includes("?") ? raw.slice(raw.indexOf("?") + 1) : "");
}

function navigate(route) {
  location.hash = route;
}

function showToast(message, kind = "") {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.dataset.kind = kind;
  toast.classList.add("toast-visible");
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => toast.classList.remove("toast-visible"), 4200);
}

function logo() {
  return `<a class="brand" href="#home" aria-label="JoTech Startseite">
    <span class="brand-mark" aria-hidden="true"><span>J</span><i></i></span>
    <span class="brand-name">JoTech<span class="brand-dot">.</span></span>
  </a>`;
}

function avatar(user, size = "") {
  const name = user?.displayName || user?.email || "JoTech";
  if (user?.photoURL) {
    return `<span class="avatar ${size}"><img src="${escapeHTML(user.photoURL)}" alt="" referrerpolicy="no-referrer" /></span>`;
  }
  return `<span class="avatar ${size}" aria-hidden="true">${escapeHTML(initials(name))}</span>`;
}

function renderHeader() {
  const signedIn = Boolean(state.user);
  const ecosystemRoute = signedIn ? "#connections" : "#connections-section";
  headerRoot.innerHTML = `<header class="site-header">
    <div class="header-inner">
      ${logo()}
      <nav class="main-nav" id="main-nav" aria-label="Hauptnavigation">
        <a href="#products">Produkte</a>
        <a href="#pricing">Abonnements</a>
        <a href="${ecosystemRoute}">Ökosystem</a>
        <a href="#help">Hilfe</a>
      </nav>
      <div class="header-actions">
        <button class="search-trigger" data-action="search" type="button" aria-label="Plattform durchsuchen">
          <span aria-hidden="true">⌕</span><span class="search-label">Suchen</span><kbd>⌘ K</kbd>
        </button>
        ${signedIn
          ? `<button class="header-avatar-button" data-route="dashboard" type="button" aria-label="Workspace öffnen">${avatar(state.user)}<span>Workspace</span></button>`
          : `<a class="header-login" href="#login">Anmelden</a><a class="button button-small button-dark" href="#register">Jetzt starten <span aria-hidden="true">↗</span></a>`}
        <button class="mobile-menu-button" data-action="mobile-menu" type="button" aria-label="Menü öffnen" aria-expanded="false"><span></span><span></span></button>
      </div>
    </div>
  </header>`;
}

function renderFooter() {
  const route = currentRoute();
  footerRoot.innerHTML = ["dashboard", "software", "subscription", "connections", "account", "settings", "help", "changelog"].some((item) => route === item)
    ? ""
    : `<footer class="site-footer">
      <div class="footer-main">
        <div class="footer-brand">${logo()}<p>Deine Software. Ein klarer Überblick.</p></div>
        <div class="footer-links"><div><span>Entdecken</span><a href="#products">Produkte</a><a href="#pricing">Abonnements</a><a href="#connections-section">Verbindungen</a></div>
          <div><span>Unterstützung</span><a href="#help">Hilfe & Support</a><a href="#changelog">Updates</a><a href="#faq">FAQ</a></div>
          <div><span>Rechtliches</span><a href="#legal/impressum">Impressum</a><a href="#legal/datenschutz">Datenschutz</a><a href="#legal/agb">AGB</a></div>
        </div>
      </div>
      <div class="footer-bottom"><span>© ${new Date().getFullYear()} JoTech</span><span>Eine Plattform für deine Software</span></div>
    </footer>`;
}

function arrow() {
  return `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M10 5l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function productIcon(product, large = false) {
  return `<span class="product-icon ${escapeHTML(product.id)} ${large ? "product-icon-large" : ""}" aria-hidden="true"><span>${escapeHTML(product.short)}</span><i></i></span>`;
}

function buttonLink(label, route, style = "button-primary", arrowIcon = true) {
  return `<a class="button ${style}" href="#${escapeHTML(route)}">${label}${arrowIcon ? arrow() : ""}</a>`;
}

function renderHome() {
  return `<div class="marketing-page">
    <section class="hero-section">
      <div class="hero-glow hero-glow-a"></div><div class="hero-glow hero-glow-b"></div>
      <div class="hero-grid"></div>
      <div class="hero-content page-width">
        <div class="hero-copy">
          <div class="hero-kicker"><span class="live-dot"></span> EIN KONTO. DEIN GANZES ÖKOSYSTEM.</div>
          <h1>Alles, was dich<br /><span>weiterbringt.</span></h1>
          <p>Aufgaben, Finanzen und Dateien. Drei eigenständige Produkte, zentral verwaltet und bereit, zusammenzuwachsen.</p>
          <div class="hero-actions">${buttonLink("Jetzt starten", "register", "button-lime")}<a class="text-link light-link" href="#products">Produkte entdecken <span>↓</span></a></div>
          <div class="hero-proof"><div class="proof-avatars"><span>F</span><span>€</span><span>✓</span></div><span>Ein zentraler Zugang für deine Tools</span></div>
        </div>
        <div class="ecosystem-visual" aria-label="Darstellung der drei verbundenen JoTech-Produkte">
          <div class="visual-orbit orbit-outer"></div><div class="visual-orbit orbit-inner"></div>
          <svg class="orbit-lines" viewBox="0 0 600 520" fill="none" aria-hidden="true"><path d="M300 260 121 130M300 260 478 134M300 260 300 439" stroke="rgba(184,242,107,.36)" stroke-width="1.2" stroke-dasharray="5 8"/><circle cx="300" cy="260" r="3" fill="#b8f26b"/><circle cx="121" cy="130" r="3" fill="#b8f26b"/><circle cx="478" cy="134" r="3" fill="#b8f26b"/><circle cx="300" cy="439" r="3" fill="#b8f26b"/></svg>
          <div class="ecosystem-core"><span class="core-spark">✳</span><strong>JoTech</strong><span>DEIN SOFTWAREKONTO</span></div>
          <div class="orbit-product orbit-product-file"><span class="mini-app-mark mark-file">FV</span><span><b>FileVault</b><small>Dateien lokal</small></span><i class="node-status"></i></div>
          <div class="orbit-product orbit-product-finance"><span class="mini-app-mark mark-finance">FT</span><span><b>Finanztracker</b><small>Finanzen im Blick</small></span><i class="node-status"></i></div>
          <div class="orbit-product orbit-product-focus"><span class="mini-app-mark mark-focus">PA</span><span><b>Productivity</b><small>Aufgaben im Fokus</small></span><i class="node-status"></i></div>
          <div class="floating-note note-top"><span class="note-icon">↗</span><span><b>Ein Zugang</b><small>zentral verwaltet</small></span></div>
          <div class="floating-note note-bottom"><span class="note-check">✓</span><span><b>Dein Workspace</b><small>Alles an einem Ort</small></span></div>
        </div>
      </div>
      <div class="hero-bottom page-width"><span>DEIN DIGITALER ARBEITSPLATZ</span><span>01 — 03</span></div>
    </section>

    <section class="intro-section section-pad" id="platform">
      <div class="page-width intro-grid">
        <div class="section-overline reveal"><span>01</span> DIE PLATTFORM</div>
        <div class="intro-copy reveal"><h2>Weniger wechseln.<br /><span>Mehr zusammenbringen.</span></h2><p>JoTech ist die zentrale Anlaufstelle für deine Software. Du verwaltest dein Konto und deinen Tarif an einem Ort und erreichst von dort die Produkte, die für dich freigeschaltet sind.</p><a class="text-link" href="#connections-section">So funktioniert das Ökosystem ${arrow()}</a></div>
        <div class="intro-stat reveal"><strong>03</strong><span>eigenständige Produkte</span><small>mit einem zentralen Konto</small></div>
      </div>
    </section>

    <section class="products-section section-pad" id="products-section">
      <div class="page-width">
        <div class="section-heading reveal"><div><div class="section-overline"><span>02</span> DIE PRODUKTE</div><h2>Jedes Tool hat<br />seinen <em>Platz.</em></h2></div><p>Drei spezialisierte Anwendungen. Ein Überblick, der dir zeigt, was verfügbar und wie es verbunden ist.</p></div>
        <div class="product-grid">${PRODUCTS.map((product, index) => `<article class="product-showcase reveal" style="--delay:${index * 90}ms">
          <div class="product-showcase-top"><span class="product-number">0${index + 1}</span>${productIcon(product, true)}</div>
          <p class="eyebrow">${escapeHTML(product.eyebrow)}</p><h3>${escapeHTML(product.name)}</h3><p class="product-description">${escapeHTML(product.description)}</p>
          <div class="showcase-bottom"><span class="mini-status ${product.url ? "status-ready" : "status-pending"}"><i></i>${product.url ? "Erreichbar" : "URL folgt"}</span><button class="icon-arrow" data-open-product="${product.id}" type="button" aria-label="${escapeHTML(product.name)} öffnen">${arrow()}</button></div>
        </article>`).join("")}</div>
        <div class="product-note reveal"><span class="product-note-mark">i</span><p>FileVault speichert aktuell lokal auf deinem Gerät. Die zentrale Plattform ändert diese Speicherung nicht und verschiebt keine vorhandenen Dateien.</p><a href="#connections">Integrationsstatus ansehen ${arrow()}</a></div>
      </div>
    </section>

    <section class="ecosystem-section section-pad" id="connections-section">
      <div class="page-width ecosystem-block">
        <div class="ecosystem-copy reveal"><div class="section-overline"><span>03</span> EIN GEMEINSAMER ÜBERBLICK</div><h2>Deine Tools.<br /><span>Ein Zuhause.</span></h2><p>Der Workspace macht deinen Tarif, deine Produkte und deine Kontoeinstellungen sichtbar. Die Verbindung mit jedem bestehenden Produkt wird transparent angezeigt.</p>${buttonLink("Workspace ansehen", state.user ? "dashboard" : "register", "button-outline-light")}</div>
        <div class="workspace-preview reveal" aria-label="Vorschau des zentralen Workspace">
          <div class="preview-top"><span class="preview-brand"><i></i> JoTech</span><span class="preview-control">⌕</span><span class="preview-avatar">J</span></div>
          <div class="preview-body"><aside><span class="preview-side-active">▦</span><span>◇</span><span>◷</span><span>⚙</span></aside><div class="preview-content"><small>WORKSPACE / ÜBERSICHT</small><h3>Dein Überblick.</h3><div class="preview-cards"><div class="preview-card preview-card-wide"><span>DEIN SOFTWARE-SETUP</span><div class="preview-product-row"><b class="preview-logo green">FV</b><span>FileVault</span><small>Lokaler Speicher</small></div><div class="preview-product-row"><b class="preview-logo orange">FT</b><span>Finanztracker</span><small>Cloudflare Pages</small></div><div class="preview-product-row"><b class="preview-logo blue">PA</b><span>Productivity</span><small>Firebase vorhanden</small></div></div><div class="preview-card preview-plan"><span>DEIN TARIF</span><strong>Starter</strong><small>Preis wird später festgelegt</small><div class="preview-plan-line"></div><span>FileVault freigeschaltet</span></div></div></div></div>
        </div>
      </div>
    </section>

    <section class="principles-section section-pad">
      <div class="page-width"><div class="section-heading reveal"><div><div class="section-overline"><span>04</span> GEMACHT FÜR DEN ALLTAG</div><h2>Einfacher im<br /><em>Zusammenspiel.</em></h2></div><p>Eine klare Struktur für den Zugriff heute und eine nachvollziehbare Basis für weitere Integrationen.</p></div>
        <div class="principle-grid"><article class="principle-card reveal"><span class="principle-icon">◉</span><h3>Ein Konto</h3><p>Eine zentrale Firebase-Identität für die neue Plattform und die bestehende Productivity App.</p><small>IDENTITÄT</small></article><article class="principle-card reveal"><span class="principle-icon">⌘</span><h3>Klare Zugriffe</h3><p>Tarife und Produktrechte werden auf dem Server geprüft, bevor die Plattform einen App-Start freigibt.</p><small>BERECHTIGUNGEN</small></article><article class="principle-card reveal"><span class="principle-icon">↗</span><h3>Eigenständig bleiben</h3><p>Deine bestehenden Apps bleiben eigene Projekte. Integrationen kommen schrittweise über definierte Schnittstellen dazu.</p><small>INTEGRATION</small></article></div>
      </div>
    </section>

    ${renderPricingSection(true)}

    <section class="security-section section-pad"><div class="page-width security-grid"><div class="security-emblem reveal"><div class="emblem-ring ring-a"></div><div class="emblem-ring ring-b"></div><div class="emblem-shield">⌑</div><div class="emblem-caption">KONTO<br />IM BLICK</div></div><div class="security-copy reveal"><div class="section-overline"><span>06</span> SICHERHEIT & DATENSCHUTZ</div><h2>Du behältst<br />die <em>Kontrolle.</em></h2><p>Firebase übernimmt die Anmeldung. Cloudflare Worker und D1 verwalten die Plattformrechte. Zahlungsdaten bleiben bei Stripe; die Plattform speichert nur nötige Referenzen.</p><ul><li><span>✓</span> Zugang über Firebase Authentication</li><li><span>✓</span> Tarifprüfung auf dem Server</li><li><span>✓</span> Keine Kartendaten in der Plattformdatenbank</li></ul><a class="text-link" href="#legal/datenschutz">Datenschutz ansehen ${arrow()}</a></div></div></section>

    ${renderFaqSection()}

    <section class="closing-cta"><div class="closing-glow"></div><div class="page-width closing-inner reveal"><div class="section-overline"><span>09</span> DEIN NÄCHSTER SCHRITT</div><h2>Ein guter Anfang<br /><em>ist ein klarer Überblick.</em></h2><p>Erstelle dein zentrales Konto und sieh, wie deine Software zusammenkommt.</p><div class="hero-actions">${buttonLink("Konto erstellen", "register", "button-lime")}<a class="text-link light-link" href="#pricing">Tarife ansehen ${arrow()}</a></div></div></section>
  </div>`;
}

function renderPricingSection(compact = false) {
  return `<section class="pricing-section section-pad" id="pricing-section"><div class="page-width">
    <div class="section-heading reveal"><div><div class="section-overline"><span>05</span> ABONNEMENTS</div><h2>Der passende<br /><em>Umfang.</em></h2></div><p>Klare Stufen für den Zugriff auf deine Produkte. Die Preise werden zentral ergänzt, sobald sie feststehen.</p></div>
    <div class="pricing-grid">${PLANS.map((plan) => `<article class="pricing-card reveal ${plan.featured ? "pricing-featured" : ""}">
      ${plan.featured ? `<span class="featured-pill">VOLLER ZUGRIFF</span>` : ""}<div class="pricing-top"><span class="plan-index">0${plan.rank}</span><h3>${escapeHTML(plan.name)}</h3><p>${escapeHTML(plan.summary)}</p></div>
      <div class="price-display"><strong>Preis offen</strong><span>Wird später festgelegt</span></div>
      <ul class="feature-list">${plan.features.map((feature) => `<li><span class="feature-check">✓</span>${escapeHTML(feature)}</li>`).join("")}</ul>
      <button class="button ${plan.featured ? "button-lime" : "button-outline"} plan-cta" type="button" data-choose-plan="${plan.id}">${state.user ? "Tarif auswählen" : "Konto erstellen"}${arrow()}</button>
      <small class="price-note">Stripe-Testmodus · erst nach Konfiguration verfügbar</small>
    </article>`).join("")}</div>
    <p class="pricing-footnote">Keine erfundenen Preise. Die Tarif- und Produktrechte sind zentral konfiguriert; Checkout-Preis-IDs werden erst im Stripe-Testkonto hinterlegt.</p>
  </div></section>`;
}

function renderFaqSection() {
  const items = [
    ["Bleiben die Anwendungen eigenständig?", "Ja. Das Portal ist die übergeordnete Ebene. Die vorhandenen Anwendungen bleiben eigene Projekte und behalten ihre Daten und Funktionen."],
    ["Werden meine FileVault-Dateien in die Cloud kopiert?", "Nein. Das vorhandene FileVault speichert aktuell im lokalen Browser. Das Portal kopiert keine Dateien und richtet keine Cloud-Speicherung ein."],
    ["Kann ich meine bisherigen Productivity-Zugangsdaten nutzen?", "Die Plattform verwendet dieselbe Firebase-Auth-Konfiguration wie die veröffentlichte Productivity App. Damit können dieselben Firebase-Konten erkannt werden. Die erlaubten Domains müssen in Firebase eingetragen sein."],
    ["Wie werden die Preise festgelegt?", "Die Beträge sind noch offen. Erst wenn die Test-Preis-IDs in Stripe konfiguriert sind, lässt sich der Checkout testen."],
  ];
  return `<section class="faq-section section-pad" id="faq-section"><div class="page-width faq-grid"><div class="faq-intro reveal"><div class="section-overline"><span>07</span> FRAGEN & ANTWORTEN</div><h2>Gut zu<br /><em>wissen.</em></h2><p>Noch etwas unklar? Im Hilfe-Bereich findest du die Integrationshinweise.</p><a class="text-link" href="#help">Zum Support ${arrow()}</a></div><div class="faq-list reveal">${items.map(([question, answer]) => `<details class="faq-item"><summary>${escapeHTML(question)}<span>+</span></summary><p>${escapeHTML(answer)}</p></details>`).join("")}</div></div></section>`;
}

function renderProductsPage() {
  return `<div class="page-width content-page"><div class="page-intro reveal"><div class="section-overline"><span>SOFTWARE</span> DEIN ÖKOSYSTEM</div><h1>Drei Produkte.<br /><em>Ein Überblick.</em></h1><p>Sieh, was jedes Produkt macht und wie weit die Verbindung zum zentralen Konto heute reicht.</p></div>
    <div class="products-detail-grid">${PRODUCTS.map((product, index) => `<article class="product-detail-card reveal" style="--delay:${index * 80}ms"><div class="detail-card-head"><span class="detail-count">0${index + 1}</span>${productIcon(product, true)}<span class="mini-status ${product.url ? "status-ready" : "status-pending"}"><i></i>${product.url ? "Online" : "Nicht veröffentlicht"}</span></div><p class="eyebrow">${escapeHTML(product.eyebrow)}</p><h2>${escapeHTML(product.name)}</h2><p>${escapeHTML(product.detail)}</p><div class="detail-meta"><span>VERSION</span><b>${product.version ? escapeHTML(product.version) : "Nicht angegeben"}</b></div><div class="detail-meta"><span>VERBINDUNG</span><b>${escapeHTML(product.integration)}</b></div><div class="detail-actions"><button class="button button-primary" data-open-product="${product.id}" type="button">${product.url ? "Produkt öffnen" : "Verfügbarkeit ansehen"}${arrow()}</button><a class="text-link" href="${escapeHTML(product.sourceUrl)}" target="_blank" rel="noreferrer">Quellprojekt ↗</a></div></article>`).join("")}</div>
    <div class="notice-box reveal"><span>i</span><p><strong>Derzeitiger Integrationsstand</strong><br />Das Portal prüft seine Tarifrechte serverseitig. Die vorhandenen öffentlichen Produktseiten müssen die zentrale Prüfung noch selbst übernehmen, bevor direkte Produkt-URLs vollständig geschützt sind.</p></div>
  </div>`;
}

function renderPricingPage() {
  return `<div class="pricing-page-intro page-width"><div class="page-intro reveal"><div class="section-overline"><span>ABONNEMENTS</span> TARIFE</div><h1>Mehr Überblick.<br /><em>Passend zu dir.</em></h1><p>Drei klar abgegrenzte Stufen. Die Preise bleiben offen, bis du sie festgelegt hast.</p></div></div>${renderPricingSection(false)}`;
}

function renderAuthPage(kind = "login") {
  const reset = kind === "reset";
  const register = kind === "register";
  const title = reset ? "Passwort zurücksetzen" : register ? "Dein Konto beginnt hier." : "Willkommen zurück.";
  const helper = reset ? "Wir senden dir einen Link zum Zurücksetzen deines Passworts." : register ? "Ein Zugang für deine JoTech-Produkte." : "Melde dich bei deinem JoTech-Konto an.";
  return `<section class="auth-page"><div class="auth-decoration"><div class="auth-decoration-grid"></div><div class="auth-decoration-orbit"></div><div class="auth-decoration-copy"><span class="auth-star">✳</span><p>DEIN SOFTWARE-ÖKOSYSTEM</p><h2>Ein Ort.<br /><em>Mehr Möglichkeiten.</em></h2><div class="auth-product-stamps"><span>FV</span><span>FT</span><span>PA</span></div></div></div>
    <div class="auth-card-wrap"><div class="auth-card reveal"><a href="#home" class="auth-back">← Zur Startseite</a><div class="auth-card-heading"><div class="auth-mini-logo">J</div><p class="eyebrow">JOTECH KONTO</p><h1>${title}</h1><p>${helper}</p></div>
      ${!state.firebaseReady && state.firebaseError ? `<div class="inline-alert alert-warning">${escapeHTML(state.firebaseError)}</div>` : ""}
      ${reset ? `<form id="reset-form" class="auth-form"><label for="reset-email">E-Mail-Adresse</label><input id="reset-email" name="email" type="email" autocomplete="email" required placeholder="du@beispiel.de" /><button class="button button-dark auth-submit" type="submit">Reset-Link senden ${arrow()}</button><p class="form-message" id="auth-message" aria-live="polite"></p></form><p class="auth-switch"><a href="#login">Zurück zur Anmeldung</a></p>` : `<form id="${register ? "register-form" : "login-form"}" class="auth-form">
        ${register ? `<label for="auth-name">Name</label><input id="auth-name" name="name" type="text" autocomplete="name" required minlength="2" placeholder="Dein Name" />` : ""}
        <label for="auth-email">E-Mail-Adresse</label><input id="auth-email" name="email" type="email" autocomplete="email" required placeholder="du@beispiel.de" />
        <label for="auth-password">Passwort</label><input id="auth-password" name="password" type="password" autocomplete="${register ? "new-password" : "current-password"}" required minlength="8" placeholder="Mindestens 8 Zeichen" />
        ${!register ? `<div class="auth-forgot"><a href="#reset">Passwort vergessen?</a></div>` : `<p class="auth-consent">Mit der Kontoerstellung akzeptierst du die <a href="#legal/agb">AGB</a> und hast die <a href="#legal/datenschutz">Datenschutzhinweise</a> gelesen.</p>`}
        <button class="button button-dark auth-submit" type="submit">${register ? "Konto erstellen" : "Anmelden"}${arrow()}</button><p class="form-message" id="auth-message" aria-live="polite"></p>
      </form><p class="auth-switch">${register ? `Schon ein Konto? <a href="#login">Anmelden</a>` : `Noch kein Konto? <a href="#register">Konto erstellen</a>`}</p>`}
      <div class="auth-footnote"><span>⌑</span> Deine Anmeldung wird durch Firebase Authentication geschützt.</div>
    </div></div></section>`;
}

function workspaceNavItem(route, label, iconText, active) {
  return `<a class="workspace-nav-item ${active === route ? "is-active" : ""}" href="#${route}"><span class="nav-symbol" aria-hidden="true">${iconText}</span>${label}</a>`;
}

function workspaceFrame(route, content) {
  const active = route.startsWith("upgrade/") ? "software" : route;
  const displayName = state.user?.displayName || state.user?.email?.split("@")[0] || "JoTech User";
  const plan = planFor(state.me?.subscription?.plan_id);
  return `<div class="workspace-layout">
    <aside class="workspace-sidebar">
      <div class="workspace-sidebar-brand">${logo()}<span class="workspace-label">WORKSPACE</span></div>
      <button class="workspace-search" type="button" data-action="search"><span>⌕</span> Suchen <kbd>⌘ K</kbd></button>
      <div class="sidebar-group"><span class="sidebar-caption">ÜBERSICHT</span>${workspaceNavItem("dashboard", "Dashboard", "▦", active)}${workspaceNavItem("software", "Software", "◫", active)}${workspaceNavItem("connections", "Verbindungen", "⌁", active)}</div>
      <div class="sidebar-group"><span class="sidebar-caption">KONTO</span>${workspaceNavItem("subscription", "Abonnement", "◇", active)}${workspaceNavItem("account", "Konto & Sicherheit", "◉", active)}${workspaceNavItem("help", "Hilfe & Support", "?", active)}${workspaceNavItem("changelog", "Updates", "◷", active)}</div>
      <div class="sidebar-spacer"></div>
      <div class="sidebar-plan"><span class="sidebar-plan-mark">✳</span><div><small>DEIN TARIF</small><b>${escapeHTML(plan?.name || "Noch keiner")}</b></div><a href="#subscription" aria-label="Abo ansehen">↗</a></div>
      <button class="sidebar-user" data-route="account" type="button">${avatar(state.user)}<span><b>${escapeHTML(displayName)}</b><small>${escapeHTML(state.user?.email || "")}</small></span><span class="user-menu-dots">···</span></button>
    </aside>
    <div class="workspace-content-wrap"><div class="workspace-topbar"><div class="breadcrumb"><span>JoTech</span><i>/</i><b>${escapeHTML(routeLabel(active))}</b></div><div class="workspace-top-actions"><button class="icon-button launcher-button" type="button" data-action="launcher" aria-label="App Launcher öffnen">⊞</button><button class="icon-button" type="button" data-action="notifications" aria-label="Aktivitäten öffnen">♧${state.activities.length ? "<span class=\"notification-dot\"></span>" : ""}</button><button class="workspace-top-avatar" data-route="account" type="button">${avatar(state.user, "avatar-small")}</button><button class="mobile-rail-toggle" type="button" data-action="mobile-menu" aria-label="Menü öffnen">☰</button></div></div>
      <div class="workspace-content">${state.apiError ? `<div class="inline-alert alert-warning"><span>!</span>${escapeHTML(state.apiError)}</div>` : ""}${content}</div>
    </div>
  </div>`;
}

function routeLabel(route) {
  return ({ dashboard: "Übersicht", software: "Software", connections: "Verbindungen", subscription: "Abonnement", account: "Konto & Sicherheit", settings: "Einstellungen", help: "Hilfe & Support", changelog: "Updates", "upgrade/filevault": "Zugriff erweitern", "upgrade/finance": "Zugriff erweitern", "upgrade/productivity": "Zugriff erweitern" })[route] || "Workspace";
}

function renderDashboard() {
  const user = state.user;
  const subscription = state.me?.subscription;
  const plan = planFor(subscription?.plan_id);
  const products = state.me?.products || [];
  const label = user?.displayName?.split(" ")[0] || user?.email?.split("@")[0] || "Willkommen";
  const activeCount = products.length;
  const emailStatus = user?.emailVerified ? "E-Mail bestätigt" : "E-Mail noch offen";
  const history = state.activities.length
    ? state.activities.slice(0, 4).map((activity) => `<div class="activity-row"><span class="activity-mark">${activity.type === "signed_in" ? "↗" : activity.type === "profile_updated" ? "◉" : "✳"}</span><span><b>${escapeHTML(activity.label)}</b><small>${formatDate(activity.created_at)}</small></span></div>`).join("")
    : `<div class="empty-activity"><span>◷</span><b>Noch keine Aktivitäten</b><small>Deine Kontoereignisse erscheinen hier.</small></div>`;
  return `<div class="workspace-heading"><div><p class="eyebrow">DEIN PERSÖNLICHER ÜBERBLICK</p><h1>Schön, dass du da bist, ${escapeHTML(label)}.</h1><p>Hier verwaltest du dein JoTech-Konto und erreichst deine Produkte.</p></div><button class="button button-primary" type="button" data-action="launcher">App Launcher ${arrow()}</button></div>
    ${!user?.emailVerified ? `<div class="verification-banner"><span class="verification-symbol">!</span><div><b>Bestätige deine E-Mail-Adresse</b><p>Für Abo-Verwaltung und Produktstarts wird ein bestätigtes Konto benötigt.</p></div><button class="text-button" data-action="resend-verification" type="button">E-Mail erneut senden ${arrow()}</button></div>` : ""}
    <div class="dashboard-welcome-panel"><div><span class="welcome-chip"><i></i> DEIN WORKSPACE</span><h2>Ein Platz für<br /><em>alles, was zählt.</em></h2><p>Prüfe deinen Tarif, sieh verbundene Produkte und behalte deine Kontoeinstellungen im Blick.</p><a class="text-link light-link" href="#software">Zu deiner Software ${arrow()}</a></div><div class="welcome-orbit"><div class="welcome-center">J</div><span class="welcome-node w-node-a">FV</span><span class="welcome-node w-node-b">FT</span><span class="welcome-node w-node-c">PA</span><svg viewBox="0 0 280 250" aria-hidden="true"><path d="M140 125 46 48M140 125 234 48M140 125 140 226"/></svg></div></div>
    <div class="metric-grid"><article class="metric-card"><span class="metric-label">AKTUELLER TARIF</span><strong>${state.loading ? "…" : escapeHTML(plan?.name || "Kein Tarif")}</strong><small>${escapeHTML(subscription?.status || "Kein aktives Abo")}</small><a href="#subscription">Abo verwalten ↗</a></article><article class="metric-card"><span class="metric-label">FREIGESCHALTETE PRODUKTE</span><strong>${state.loading ? "…" : `${activeCount} <i>/ 3</i>`}</strong><small>laut Serverberechtigung</small><a href="#software">Produkte ansehen ↗</a></article><article class="metric-card"><span class="metric-label">KONTOSTATUS</span><strong class="metric-status"><i class="status-pulse"></i>${user?.emailVerified ? "Aktiv" : "Prüfen"}</strong><small>${emailStatus}</small><a href="#account">Sicherheit ansehen ↗</a></article></div>
    <div class="dashboard-lower-grid"><section class="dashboard-panel"><div class="panel-heading"><div><p class="eyebrow">DEINE SOFTWARE</p><h2>Produktzugriff</h2></div><a href="#software">Alle ansehen ${arrow()}</a></div><div class="dashboard-product-list">${PRODUCTS.map((product) => {
      const unlocked = products.includes(product.id);
      return `<div class="dashboard-product-row">${productIcon(product)}<span><b>${escapeHTML(product.name)}</b><small>${escapeHTML(product.integration)}</small></span><span class="access-label ${unlocked ? "access-open" : "access-locked"}"><i></i>${unlocked ? "Freigeschaltet" : "Gesperrt"}</span><button class="row-arrow" data-open-product="${product.id}" type="button" aria-label="${escapeHTML(product.name)} öffnen">${arrow()}</button></div>`;
    }).join("")}</div></section><section class="dashboard-panel activity-panel"><div class="panel-heading"><div><p class="eyebrow">KONTO</p><h2>Letzte Aktivitäten</h2></div><button class="plain-icon" data-action="notifications" type="button" aria-label="Aktivitäten öffnen">···</button></div><div class="activity-list">${history}</div></section></div>
    <div class="dashboard-footer-note"><span>⌑</span><p><b>Deine Daten bleiben bei den Anwendungen.</b><br />Dieses Dashboard zeigt Konto- und Tarifinformationen. Es kopiert keine Dateien, Aufgaben oder Finanzdaten.</p><a href="#connections">Verbindungen ansehen ${arrow()}</a></div>`;
}

function renderSoftware() {
  const entitlements = state.me?.products || [];
  return `<div class="workspace-heading"><div><p class="eyebrow">DEIN ÖKOSYSTEM</p><h1>Software</h1><p>Alle JoTech-Produkte auf einen Blick. Freigaben werden auf dem Server geprüft.</p></div><button class="icon-button square-action" data-action="search" type="button" aria-label="Software suchen">⌕</button></div>
    ${state.loading ? `<div class="loading-line"><i></i> Freigaben werden geladen …</div>` : ""}
    <div class="software-dashboard-grid">${PRODUCTS.map((product, index) => {
      const unlocked = entitlements.includes(product.id);
      const openLabel = unlocked ? (product.url ? "Öffnen" : "URL einrichten") : "Upgrade ansehen";
      return `<article class="software-card ${unlocked ? "software-unlocked" : "software-locked"} reveal" style="--delay:${index * 80}ms"><div class="software-card-visual"><div class="software-visual-grid"></div>${productIcon(product, true)}<span class="software-lock-state ${unlocked ? "state-enabled" : ""}">${unlocked ? "✓ FREIGESCHALTET" : "◇ GESPERRT"}</span><span class="software-visual-number">0${index + 1}</span></div><div class="software-card-body"><div class="software-meta"><span class="eyebrow">${escapeHTML(product.eyebrow)}</span>${product.version ? `<span class="version-tag">v${escapeHTML(product.version)}</span>` : ""}</div><h2>${escapeHTML(product.name)}</h2><p>${escapeHTML(product.description)}</p><div class="software-card-bottom"><span class="software-status"><i class="${product.url ? "status-ready" : "status-pending"}"></i>${product.url ? "Produkt-URL verfügbar" : "Noch nicht veröffentlicht"}</span><button class="button ${unlocked ? "button-dark" : "button-outline"} button-card" type="button" data-open-product="${product.id}">${openLabel}${arrow()}</button></div></div></article>`;
    }).join("")}</div>
    <div class="notice-box"><span>i</span><p>Ein aktiver Tarif schaltet den Start über dieses Portal frei. Damit auch ein direkter Aufruf der öffentlichen Einzelanwendungen geschützt ist, muss jedes Produkt anschließend die zentrale Autorisierungsschnittstelle prüfen.</p></div>`;
}

function renderUpgrade(productId) {
  const product = productFor(productId);
  if (!product) return `<div class="not-found"><h1>Produkt nicht gefunden</h1><a href="#software">Zur Software</a></div>`;
  const required = requiredPlan(productId);
  const currentPlan = planFor(state.me?.subscription?.plan_id);
  const candidates = PLANS.filter((plan) => plan.products.includes(productId) && (!currentPlan || plan.rank > currentPlan.rank));
  return `<div class="upgrade-page"><div class="upgrade-back"><a href="#software">← Zurück zur Software</a></div><div class="upgrade-lock reveal"><span class="upgrade-lock-icon">⌑</span><span class="upgrade-kicker">TARIF ERWEITERN</span><h1>${escapeHTML(product.name)}<br /><em>freischalten.</em></h1><p>${escapeHTML(product.description)} ist derzeit nicht in deinem Tarif enthalten. Wähle einen Tarif mit Zugriff auf dieses Produkt.</p><div class="upgrade-required"><span>ERFORDERLICH</span><b>${escapeHTML((currentPlan && currentPlan.products.includes(productId) ? currentPlan : required)?.name || "Business")}</b></div></div><div class="upgrade-options">${(candidates.length ? candidates : PLANS.filter((plan) => plan.products.includes(productId))).map((plan) => `<article class="upgrade-option ${plan.featured ? "upgrade-option-featured" : ""}"><span>${escapeHTML(plan.name)}</span><b>Preis wird später festgelegt</b><small>${escapeHTML(plan.summary)}</small><button class="button ${plan.featured ? "button-lime" : "button-dark"}" type="button" data-choose-plan="${plan.id}">Tarif ansehen ${arrow()}</button></article>`).join("")}</div><p class="upgrade-note">Preise sind noch offen. Checkout wird erst mit Stripe-Testpreisen aktiviert.</p></div>`;
}

function renderConnections() {
  return `<div class="workspace-heading"><div><p class="eyebrow">INTEGRATIONSZENTRUM</p><h1>Verbindungen</h1><p>Ein ehrlicher Blick darauf, wie weit die gemeinsame Anmeldung heute reicht.</p></div><span class="connection-count-chip">${PRODUCTS.length} PRODUKTE</span></div>
    <div class="connection-hero"><div class="connection-hero-copy"><span class="welcome-chip"><i></i> INTEGRATIONSSTATUS</span><h2>Verbindungen<br /><em>wachsen Schritt für Schritt.</em></h2><p>Die zentrale Plattform verwaltet Identität und Abonnement. Jedes Produkt muss die gemeinsame Autorisierung noch selbst einbinden.</p></div><div class="connection-diagram"><div class="diagram-center">J</div><span class="diagram-node d-one">FV</span><span class="diagram-node d-two">FT</span><span class="diagram-node d-three">PA</span><svg viewBox="0 0 260 220"><path d="M130 112 40 38M130 112 220 38M130 112 130 208"/></svg></div></div>
    <div class="connection-list">${PRODUCTS.map((product) => {
      const status = product.id === "productivity" ? ["Teilweise bereit", "status-pending", "Die bestehende App nutzt bereits dasselbe Firebase-Projekt. Domainfreigabe und zentraler Zugriff müssen noch abgestimmt werden."] : product.id === "finance" ? ["Noch nicht verbunden", "status-pending", "Die aktuelle Anwendung speichert Daten nur im Browser und hat keine Nutzeranmeldung oder API."] : ["Lokal eigenständig", "status-pending", "Dateien liegen in IndexedDB auf diesem Gerät. Es gibt keinen Server, der Konto oder Tarifrechte prüfen könnte."];
      return `<article class="connection-row reveal">${productIcon(product)}<div class="connection-product-copy"><b>${escapeHTML(product.name)}</b><small>${escapeHTML(product.integration)}</small></div><span class="connection-state"><i class="${status[1]}"></i>${escapeHTML(status[0])}</span><p>${escapeHTML(status[2])}</p><a href="${escapeHTML(product.sourceUrl)}" target="_blank" rel="noreferrer">Projektcode ↗</a></article>`;
    }).join("")}</div>
    <div class="notice-box"><span>→</span><p><strong>Nächster Integrationsschritt</strong><br />Die Worker-Schnittstelle <code>/api/apps/authorize</code> prüft E-Mail-Verifizierung und Tarifrechte. Die Einzelanwendungen müssen diesen Check vor dem Zugriff auf ihre Daten ergänzen.</p></div>`;
}

function renderSubscription() {
  const sub = state.me?.subscription;
  const plan = planFor(sub?.plan_id);
  const active = ["active", "trialing"].includes(sub?.status);
  const period = sub?.current_period_end ? new Date(Number(sub.current_period_end) * 1000).toLocaleDateString("de-DE") : null;
  return `<div class="workspace-heading"><div><p class="eyebrow">TARIF & ABRECHNUNG</p><h1>Abonnement</h1><p>Behalte Tarif, Produktzugriff und Zahlungsverwaltung im Blick.</p></div><button class="button button-outline" type="button" data-action="refresh-account">Status aktualisieren</button></div>
    ${state.loading ? `<div class="loading-line"><i></i> Abonnement wird geladen …</div>` : ""}
    <section class="subscription-current"><div class="subscription-current-copy"><span class="welcome-chip"><i></i> DEIN AKTUELLER TARIF</span><h2>${escapeHTML(plan?.name || "Noch kein Tarif")}</h2><p>${active ? escapeHTML(plan?.summary || "") : "Wähle einen Tarif, um Produkte freizuschalten."}</p><div class="current-plan-detail"><span><small>STATUS</small><b>${escapeHTML(sub?.status || "Nicht abonniert")}${sub?.cancel_at_period_end ? " · endet zum Laufzeitende" : ""}</b></span>${period ? `<span><small>LAUFZEIT BIS</small><b>${escapeHTML(period)}</b></span>` : ""}</div></div><div class="subscription-current-side"><div class="subscription-price-mark">€<i>·</i></div><strong>Preis offen</strong><small>Kein Betrag festgelegt</small>${active ? `<button class="button button-lime" type="button" data-action="billing-portal">Tarif verwalten ${arrow()}</button>` : `<a class="button button-lime" href="#pricing">Tarif auswählen ${arrow()}</a>`}</div></section>
    <div class="subscription-columns"><section class="dashboard-panel"><div class="panel-heading"><div><p class="eyebrow">PRODUKTRECHTE</p><h2>Dein Zugriff</h2></div></div><div class="dashboard-product-list">${PRODUCTS.map((product) => `<div class="dashboard-product-row">${productIcon(product)}<span><b>${escapeHTML(product.name)}</b><small>${escapeHTML(product.description)}</small></span><span class="access-label ${(state.me?.products || []).includes(product.id) ? "access-open" : "access-locked"}"><i></i>${(state.me?.products || []).includes(product.id) ? "Offen" : "Gesperrt"}</span></div>`).join("")}</div></section><section class="dashboard-panel plan-help-panel"><p class="eyebrow">ABRECHNUNG</p><h2>Tarifwechsel & Kündigung</h2><p>Wenn Stripe Billing im Testmodus eingerichtet und das Kundenportal aktiviert ist, kannst du hier deinen Tarif ändern oder kündigen.</p><button class="button button-outline" type="button" data-action="billing-portal" ${sub?.has_billing_profile ? "" : "disabled"}>Stripe-Verwaltung öffnen ${arrow()}</button><small>Testmodus erforderlich · keine echten Zahlungen</small></section></div>
    <div class="notice-box"><span>i</span><p>Tarifpreise und Stripe-Preis-IDs sind nicht festgelegt. Deshalb wird noch kein Checkout angeboten und es wird kein Betrag angezeigt.</p></div>`;
}

function renderAccount() {
  const user = state.user;
  const authTime = state.auth?.currentUser?.metadata?.lastSignInTime || "Diese Browser-Sitzung";
  return `<div class="workspace-heading"><div><p class="eyebrow">PROFIL & SICHERHEIT</p><h1>Konto & Sicherheit</h1><p>Verwalte deine Kontodaten und deinen aktuellen Anmeldestatus.</p></div></div>
    <div class="account-layout"><div class="account-main-column"><section class="dashboard-panel account-panel"><div class="panel-heading"><div><p class="eyebrow">PERSÖNLICHE ANGABEN</p><h2>Dein Profil</h2></div></div><form id="profile-form" class="settings-form"><div class="profile-preview">${avatar(user, "avatar-large")}<span><b>${escapeHTML(user?.displayName || "Name hinzufügen")}</b><small>${escapeHTML(user?.email || "")}</small></span></div><label for="profile-name">Name</label><input id="profile-name" name="displayName" type="text" minlength="2" maxlength="80" value="${escapeHTML(user?.displayName || "")}" required /><label for="profile-photo">Profilbild-URL</label><input id="profile-photo" name="photoURL" type="url" placeholder="https://…" value="${escapeHTML(user?.photoURL || "")}" /><p class="field-hint">Ein öffentlich erreichbares https-Bild wird als Profilbild angezeigt.</p><button class="button button-dark" type="submit">Änderungen speichern ${arrow()}</button><p id="profile-message" class="form-message" aria-live="polite"></p></form></section>
      <section class="dashboard-panel account-panel"><div class="panel-heading"><div><p class="eyebrow">E-MAIL</p><h2>Anmeldeadresse</h2></div><span class="email-verified-tag ${user?.emailVerified ? "verified" : "unverified"}"><i></i>${user?.emailVerified ? "Bestätigt" : "Nicht bestätigt"}</span></div><form id="email-form" class="settings-form compact-form"><label for="new-email">Neue E-Mail-Adresse</label><input id="new-email" name="email" type="email" autocomplete="email" placeholder="neue@adresse.de" required /><label for="email-password">Aktuelles Passwort zur Bestätigung</label><input id="email-password" name="password" type="password" autocomplete="current-password" required /><button class="button button-outline" type="submit">E-Mail-Adresse ändern ${arrow()}</button><p id="email-message" class="form-message" aria-live="polite"></p></form></section>
      <section class="dashboard-panel account-panel"><div class="panel-heading"><div><p class="eyebrow">PASSWORT</p><h2>Sicherheit aktualisieren</h2></div></div><form id="password-form" class="settings-form compact-form"><label for="current-password">Aktuelles Passwort</label><input id="current-password" name="currentPassword" type="password" autocomplete="current-password" required /><label for="new-password">Neues Passwort</label><input id="new-password" name="newPassword" type="password" minlength="8" autocomplete="new-password" required /><button class="button button-outline" type="submit">Passwort ändern ${arrow()}</button><p id="password-message" class="form-message" aria-live="polite"></p></form></section></div>
      <aside class="account-side-column"><section class="dashboard-panel security-summary"><div class="security-summary-mark">⌑</div><p class="eyebrow">SITZUNG DIESES GERÄTS</p><h2>${escapeHTML(user?.email || "Aktuelles Konto")}</h2><p>Letzte Anmeldung: ${escapeHTML(authTime)}</p><div class="session-current"><i></i><span>Diese Browser-Sitzung</span><b>AKTIV</b></div><button class="button button-outline danger-outline" type="button" data-action="logout">Auf diesem Gerät abmelden</button><small>Firebase stellt der Web-App keine vollständige Liste anderer angemeldeter Geräte bereit. Abmelden auf allen Geräten ist hier daher nicht vorgetäuscht.</small></section><section class="dashboard-panel account-side-note"><p class="eyebrow">E-MAIL-VERIFIZIERUNG</p><p>${user?.emailVerified ? "Deine E-Mail-Adresse ist bestätigt." : "Eine Bestätigung ist erforderlich, um Tarifrechte und Produktstarts zu nutzen."}</p>${user?.emailVerified ? "" : `<button class="text-button" data-action="resend-verification" type="button">Bestätigung erneut senden ${arrow()}</button>`}</section></aside></div>`;
}

function renderHelp() {
  return `<div class="workspace-heading"><div><p class="eyebrow">SUPPORTCENTER</p><h1>Hilfe & Support</h1><p>Antworten zum Plattformkonto und zum aktuellen Integrationsstand.</p></div></div><div class="help-grid"><article class="help-feature-card"><span class="help-feature-icon">?</span><p class="eyebrow">ERSTE SCHRITTE</p><h2>Dein JoTech-Konto</h2><p>Erstelle dein Konto mit derselben E-Mail wie in der Productivity App. Damit wird dieselbe Firebase-Identität verwendet.</p><a href="#account">Kontoeinstellungen öffnen ${arrow()}</a></article><article class="help-feature-card"><span class="help-feature-icon">⌁</span><p class="eyebrow">INTEGRATION</p><h2>Verbindungen verstehen</h2><p>Die Übersicht zeigt je Anwendung, welche Authentifizierung und Datenspeicherung vorhanden sind.</p><a href="#connections">Verbindungsstatus ansehen ${arrow()}</a></article><article class="help-feature-card"><span class="help-feature-icon">◇</span><p class="eyebrow">ABONNEMENT</p><h2>Tarif und Preise</h2><p>Preise sind noch offen. Stripe Billing ist vorbereitet, bleibt aber ohne Testpreis-IDs deaktiviert.</p><a href="#subscription">Abo-Verwaltung öffnen ${arrow()}</a></article><article class="help-feature-card help-contact-card"><span class="help-feature-icon">↗</span><p class="eyebrow">FEHLER MELDEN</p><h2>Kontaktadresse fehlt</h2><p>Eine Support-Adresse wurde in den bestehenden Projekten nicht gefunden. Bitte trage die gewünschte Kontaktadresse in den Plattform- und Rechtstexten ein.</p><button class="button button-outline" type="button" data-action="copy-support">Hinweis kopieren</button></article></div><section class="dashboard-panel help-questions"><div class="panel-heading"><div><p class="eyebrow">HÄUFIGE FRAGEN</p><h2>Gut zu wissen</h2></div></div>${["Kann ich bestehende Konten behalten?","Wo liegen meine FileVault-Dateien?","Warum ist ein Produkt gesperrt?"].map((q,i)=>`<details class="help-accordion"><summary>${q}<span>+</span></summary><p>${["Das Portal verwendet die vorhandenen Firebase-Auth-Identitäten der Productivity App. Die tiefer liegende Supabase-Teststruktur im Repository ist davon getrennt und nicht konfiguriert.","FileVault nutzt IndexedDB im Browser. Die Dateien werden nicht mit dem Portal synchronisiert.","Die aktuelle Plattform-Freigabe ergibt sich aus dem Abonnement, das der Cloudflare Worker serverseitig in D1 prüft. Direktaufrufe der bestehenden öffentlichen Seiten sind davon noch nicht betroffen."][i]}</p></details>`).join("")}</section>`;
}

function renderChangelog() {
  return `<div class="workspace-heading"><div><p class="eyebrow">PLATTFORM-UPDATES</p><h1>Änderungen & Neuigkeiten</h1><p>Hier erscheinen bestätigte Plattform- und Produktupdates.</p></div></div><div class="empty-state-card"><span class="empty-state-icon">◷</span><h2>Noch keine Updates</h2><p>Es wurden noch keine Plattformänderungen veröffentlicht.</p><a class="button button-outline" href="#software">Zur Software ${arrow()}</a></div>`;
}

function renderLegal(route) {
  const type = route.split("/")[1] || "impressum";
  const title = type === "datenschutz" ? "Datenschutzhinweise" : type === "agb" ? "Allgemeine Geschäftsbedingungen" : "Impressum";
  const content = type === "datenschutz"
    ? `<div class="legal-placeholder"><span class="legal-status">ENTWURF · VOR VERÖFFENTLICHUNG PRÜFEN</span><p>Diese Plattform ist technisch für Firebase Authentication, Cloudflare Workers mit D1 und eine optionale Stripe-Testintegration vorbereitet. Es werden derzeit keine Analyse- oder Werbe-Skripte eingebunden.</p><h2>Verantwortliche Stelle</h2><p>[Name/Firma, ladungsfähige Anschrift und Kontaktadresse ergänzen.]</p><h2>Verarbeitete Daten</h2><p>Firebase Authentication verarbeitet Anmeldeinformationen und Kontoprofil. Cloudflare D1 speichert Abonnementreferenzen (Firebase UID, Tarifstatus, Stripe-IDs) und Kontoaktivitäten. Stripe erhält Zahlungsdaten direkt, sobald Billing konfiguriert ist. In FileVault gespeicherte Dateien bleiben lokal im Browser.</p><h2>Speicherfristen, Rechte und Empfänger</h2><p>[Rechtsgrundlagen, konkrete Löschfristen, Empfänger/Unterauftragsverarbeiter, Drittlandtransfers, Betroffenenrechte und zuständige Aufsichtsbehörde rechtlich ergänzen.]</p><h2>Produktverbindungen</h2><p>Die bestehenden Einzelanwendungen haben eigene Datenflüsse. Ihre jeweilige Datenschutzerklärung muss vor einer zentralen Integration abgestimmt werden.</p></div>`
    : type === "agb"
      ? `<div class="legal-placeholder"><span class="legal-status">PLATZHALTER · KEINE VERTRAGSBEDINGUNGEN</span><p>Verbindliche AGB liegen noch nicht vor. Vor einem öffentlichen Angebot müssen Vertragspartner, Leistungsumfang, Preise, Laufzeit, Kündigung, Verfügbarkeit, Haftung, Widerruf und Supportbedingungen rechtlich ausgearbeitet werden.</p><p>Die Plattform zeigt keine konkreten Preise und führt ohne konfigurierte Stripe-Testpreise keinen Checkout aus.</p><h2>Vertragspartner</h2><p>[Name/Firma und Anschrift ergänzen.]</p><h2>Leistungsbeschreibung</h2><p>[Tarife, Berechtigungen und tatsächliche Integrationen abschließend definieren.]</p></div>`
      : `<div class="legal-placeholder"><span class="legal-status">ANGABEN FEHLEN</span><p>Dieses Impressum ist noch nicht veröffentlichungsreif.</p><h2>Anbieter</h2><p>[Vollständiger Name oder Firma]<br />[Ladungsfähige Anschrift]<br />[E-Mail-Adresse]<br />[Telefon, sofern geschäftsmäßig erforderlich]</p><h2>Weitere Angaben</h2><p>[Vertretungsberechtigte Person, Register und Umsatzsteuer-ID, soweit zutreffend.]</p><p>Bitte ersetze die Platzhalter vor einer öffentlichen Veröffentlichung durch geprüfte Angaben.</p></div>`;
  return `<div class="page-width content-page legal-page"><div class="page-intro reveal"><div class="section-overline"><span>JOTECH</span> RECHTLICHES</div><h1>${title}</h1><p>Rechtstexte müssen vor Veröffentlichung mit den tatsächlichen Unternehmens- und Datenverarbeitungsangaben ergänzt und geprüft werden.</p></div><article class="legal-content reveal">${content}</article></div>`;
}

function formatDate(value) {
  if (!value) return "Gerade eben";
  const date = new Date(value.includes("Z") ? value : `${value.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? "Gerade eben" : new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function render() {
  const route = currentRoute();
  renderHeader();
  renderFooter();

  const protectedRoutes = new Set(["dashboard", "software", "connections", "subscription", "account", "settings", "help", "changelog"]);
  const workspaceRoutes = new Set(["dashboard", "software", "connections", "subscription", "account", "settings", "help", "changelog"]);
  if (protectedRoutes.has(route) && !state.user) {
    root.innerHTML = renderAuthPage("login");
    footerRoot.innerHTML = "";
  } else if (route.startsWith("upgrade/") && !state.user) {
    root.innerHTML = `<div class="upgrade-page"><a class="upgrade-back" href="#products">← Zurück zu den Produkten</a>${renderAuthPage("login")}</div>`;
    footerRoot.innerHTML = "";
  } else if (workspaceRoutes.has(route)) {
    let content = "";
    if (route === "dashboard") content = renderDashboard();
    if (route === "software") content = renderSoftware();
    if (route === "connections") content = renderConnections();
    if (route === "subscription") content = renderSubscription();
    if (route === "account" || route === "settings") content = renderAccount();
    if (route === "help") content = renderHelp();
    if (route === "changelog") content = renderChangelog();
    root.innerHTML = workspaceFrame(route, content);
    footerRoot.innerHTML = "";
  } else if (route === "login" || route === "register" || route === "reset") {
    root.innerHTML = renderAuthPage(route);
    footerRoot.innerHTML = "";
  } else if (route === "products") {
    root.innerHTML = renderProductsPage();
  } else if (route === "pricing") {
    root.innerHTML = renderPricingPage();
  } else if (route === "faq") {
    root.innerHTML = `<div class="faq-route">${renderFaqSection()}</div>`;
  } else if (route.startsWith("legal/")) {
    root.innerHTML = renderLegal(route);
  } else if (route.startsWith("upgrade/")) {
    root.innerHTML = renderUpgrade(route.split("/")[1]);
  } else {
    root.innerHTML = renderHome();
  }

  document.title = `${routeLabel(route)} · JoTech`;
  observeReveals();
  updateHeroParallax();
  if (route === "login" || route === "register" || route === "reset") bindAuthForm(route);
  if (route === "account" || route === "settings") bindAccountForms();
  if (route === "subscription" && routeQuery().get("checkout") === "success") {
    setTimeout(() => showToast("Stripe hat den Test-Checkout abgeschlossen. Die Freigabe erscheint nach dem signierten Webhook.", "success"), 80);
  }
  if (route === "dashboard" && state.user && !state.loading && !state.me && !state.apiError) refreshAccount();
}

function observeReveals() {
  const nodes = [...document.querySelectorAll(".reveal:not(.is-visible)")];
  if (!nodes.length) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
    nodes.forEach((node) => node.classList.add("is-visible"));
    return;
  }
  const observer = new IntersectionObserver((entries, activeObserver) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        activeObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -24px 0px" });
  nodes.forEach((node) => observer.observe(node));
}

let parallaxFrame = 0;
function updateHeroParallax() {
  const hero = document.querySelector(".hero-section");
  if (!hero) return;
  const visual = hero.querySelector(".ecosystem-visual");
  const copy = hero.querySelector(".hero-copy");
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    visual?.style.setProperty("--parallax-y", "0px");
    copy?.style.setProperty("--parallax-y", "0px");
    return;
  }
  const progress = Math.max(0, Math.min(1, (window.innerHeight - hero.getBoundingClientRect().top) / (window.innerHeight + hero.offsetHeight)));
  visual?.style.setProperty("--parallax-y", `${progress * 20}px`);
  copy?.style.setProperty("--parallax-y", `${progress * -9}px`);
}

function scheduleHeroParallax() {
  if (parallaxFrame) return;
  parallaxFrame = requestAnimationFrame(() => {
    parallaxFrame = 0;
    updateHeroParallax();
  });
}

async function initializeFirebase() {
  try {
    const firebaseConfig = window.JOTECH_FIREBASE_CONFIG;
    if (!firebaseConfig?.apiKey || firebaseConfig.apiKey.startsWith("replace")) {
      throw new Error("Firebase-Konfiguration fehlt. Ergänze public/firebase-config.js.");
    }
    const [appSdk, authSdk] = await Promise.all([
      import(`${FIREBASE_CDN}/firebase-app.js`),
      import(`${FIREBASE_CDN}/firebase-auth.js`),
    ]);
    const firebaseApp = appSdk.initializeApp(firebaseConfig);
    const auth = authSdk.getAuth(firebaseApp);
    state.auth = auth;
    state.authApi = authSdk;
    state.firebaseReady = true;
    authSdk.onAuthStateChanged(auth, async (user) => {
      const changed = state.lastUid !== (user?.uid || null);
      state.user = user;
      state.lastUid = user?.uid || null;
      if (user && changed) {
        state.loading = true;
        state.apiError = "";
        render();
        await refreshAccount();
        const nextProduct = sessionStorage.getItem("jotech-next-product");
        if (nextProduct) {
          sessionStorage.removeItem("jotech-next-product");
          await openProduct(nextProduct);
        }
      } else if (!user) {
        state.me = null;
        state.activities = [];
        state.apiError = "";
        state.loading = false;
        if (["login", "register", "reset"].includes(currentRoute()) === false && ["dashboard", "software", "connections", "subscription", "account", "settings", "help", "changelog"].includes(currentRoute())) navigate("login");
        render();
      } else {
        render();
      }
    });
  } catch (error) {
    state.firebaseReady = false;
    state.firebaseError = error.message || "Firebase konnte nicht geladen werden. Prüfe Verbindung und Konfiguration.";
    render();
  }
}

async function apiRequest(path, { method = "GET", body } = {}) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (state.auth?.currentUser) headers.authorization = `Bearer ${await state.auth.currentUser.getIdToken()}`;
  const response = await fetch(path, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  let payload;
  try { payload = await response.json(); } catch { payload = {}; }
  if (!response.ok) {
    const error = new Error(payload.error || `Anfrage fehlgeschlagen (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function refreshAccount() {
  if (!state.user) return;
  state.loading = true;
  render();
  try {
    const [account, activity] = await Promise.all([
      apiRequest("/api/me"),
      apiRequest("/api/activity").catch(() => ({ activities: [] })),
    ]);
    state.me = account;
    state.activities = activity.activities || [];
    state.apiError = "";
  } catch (error) {
    state.me = null;
    state.apiError = error.message || "Die Plattform-API ist noch nicht erreichbar.";
  } finally {
    state.loading = false;
    render();
  }
}

async function logActivity(type) {
  try {
    await apiRequest("/api/activity", { method: "POST", body: { type } });
    const activity = await apiRequest("/api/activity");
    state.activities = activity.activities || [];
  } catch { /* Activity logging is best-effort; authorization does not depend on it. */ }
}

function setFormMessage(message, kind = "") {
  const output = document.querySelector("#auth-message");
  if (!output) return;
  output.textContent = message;
  output.dataset.kind = kind;
}

function friendlyAuthError(error) {
  const messages = {
    "auth/invalid-email": "Bitte gib eine gültige E-Mail-Adresse ein.",
    "auth/email-already-in-use": "Für diese E-Mail-Adresse besteht bereits ein Konto. Melde dich an.",
    "auth/weak-password": "Das Passwort ist zu schwach. Verwende mindestens acht Zeichen.",
    "auth/invalid-credential": "E-Mail-Adresse oder Passwort sind nicht korrekt.",
    "auth/user-not-found": "Für diese E-Mail-Adresse wurde kein Konto gefunden.",
    "auth/wrong-password": "Das Passwort stimmt nicht.",
    "auth/too-many-requests": "Zu viele Versuche. Bitte warte kurz und versuche es erneut.",
    "auth/unauthorized-domain": "Diese Domain ist in Firebase Authentication noch nicht freigegeben.",
    "auth/network-request-failed": "Firebase ist gerade nicht erreichbar. Prüfe deine Internetverbindung.",
    "auth/requires-recent-login": "Melde dich bitte erneut an und wiederhole die Änderung.",
  };
  return messages[error.code] || error.message || "Das hat nicht funktioniert. Bitte versuche es erneut.";
}

function bindAuthForm(route) {
  const formId = route === "register" ? "register-form" : route === "reset" ? "reset-form" : "login-form";
  const form = document.getElementById(formId);
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!state.authApi || !state.auth) {
      setFormMessage(state.firebaseError || "Firebase ist nicht konfiguriert.", "error");
      return;
    }
    const data = new FormData(form);
    const submit = form.querySelector("button[type=submit]");
    submit.disabled = true;
    submit.classList.add("is-loading");
    try {
      if (route === "reset") {
        await state.authApi.sendPasswordResetEmail(state.auth, String(data.get("email")).trim());
        setFormMessage("Wenn das Konto vorhanden ist, wurde ein Link zum Zurücksetzen versendet.", "success");
      } else if (route === "register") {
        const credential = await state.authApi.createUserWithEmailAndPassword(state.auth, String(data.get("email")).trim(), String(data.get("password")));
        const name = String(data.get("name")).trim();
        await state.authApi.updateProfile(credential.user, { displayName: name });
        try { await state.authApi.sendEmailVerification(credential.user); } catch { showToast("Konto erstellt. Die Verifizierungs-E-Mail konnte gerade nicht gesendet werden.", "warning"); }
        await logActivity("account_created");
        showToast("Konto erstellt. Bitte bestätige deine E-Mail-Adresse.", "success");
        navigate("dashboard");
      } else {
        await state.authApi.signInWithEmailAndPassword(state.auth, String(data.get("email")).trim(), String(data.get("password")));
        await logActivity("signed_in");
        navigate("dashboard");
      }
    } catch (error) {
      if (route === "reset" && error.code === "auth/user-not-found") {
        setFormMessage("Wenn das Konto vorhanden ist, wurde ein Link zum Zurücksetzen versendet.", "success");
      } else {
        setFormMessage(friendlyAuthError(error), "error");
      }
    } finally {
      submit.disabled = false;
      submit.classList.remove("is-loading");
    }
  });
}

function bindAccountForms() {
  const profileForm = document.querySelector("#profile-form");
  profileForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(profileForm);
    const name = String(data.get("displayName")).trim();
    const photoURL = String(data.get("photoURL")).trim();
    const message = profileForm.querySelector(".form-message");
    try {
      if (photoURL && new URL(photoURL).protocol !== "https:") throw new Error("Das Profilbild muss über https erreichbar sein.");
      await state.authApi.updateProfile(state.auth.currentUser, { displayName: name, photoURL: photoURL || null });
      await state.authApi.reload(state.auth.currentUser);
      state.user = state.auth.currentUser;
      await logActivity("profile_updated");
      message.textContent = "Profil gespeichert.";
      message.dataset.kind = "success";
      render();
      showToast("Profil gespeichert.", "success");
    } catch (error) {
      message.textContent = friendlyAuthError(error);
      message.dataset.kind = "error";
    }
  });

  const emailForm = document.querySelector("#email-form");
  emailForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(emailForm);
    const message = emailForm.querySelector(".form-message");
    try {
      const credential = state.authApi.EmailAuthProvider.credential(state.user.email, String(data.get("password")));
      await state.authApi.reauthenticateWithCredential(state.user, credential);
      await state.authApi.verifyBeforeUpdateEmail(state.user, String(data.get("email")).trim());
      message.textContent = "Bitte bestätige die Änderung über den Link an deine neue E-Mail-Adresse.";
      message.dataset.kind = "success";
      emailForm.reset();
    } catch (error) {
      message.textContent = friendlyAuthError(error);
      message.dataset.kind = "error";
    }
  });

  const passwordForm = document.querySelector("#password-form");
  passwordForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(passwordForm);
    const message = passwordForm.querySelector(".form-message");
    try {
      const credential = state.authApi.EmailAuthProvider.credential(state.user.email, String(data.get("currentPassword")));
      await state.authApi.reauthenticateWithCredential(state.user, credential);
      await state.authApi.updatePassword(state.user, String(data.get("newPassword")));
      message.textContent = "Passwort aktualisiert.";
      message.dataset.kind = "success";
      passwordForm.reset();
    } catch (error) {
      message.textContent = friendlyAuthError(error);
      message.dataset.kind = "error";
    }
  });
}

async function openProduct(productId) {
  const product = productFor(productId);
  if (!product) return;
  if (!state.user) {
    sessionStorage.setItem("jotech-next-product", productId);
    showToast("Melde dich an, um den Produktzugriff zu prüfen.");
    navigate("login");
    return;
  }
  if (!state.user.emailVerified) {
    showToast("Bitte bestätige zuerst deine E-Mail-Adresse.", "warning");
    return;
  }
  try {
    const result = await apiRequest("/api/apps/authorize", { method: "POST", body: { productId } });
    if (!result.available) {
      showToast(result.message || "Für dieses Produkt fehlt noch eine öffentliche URL.", "warning");
      return;
    }
    location.assign(result.url);
  } catch (error) {
    if (error.status === 403) {
      navigate(`upgrade/${productId}`);
      return;
    }
    showToast(error.message || "Die Berechtigung konnte nicht geprüft werden.", "error");
  }
}

async function choosePlan(planId) {
  if (!state.user) {
    navigate("register");
    return;
  }
  const subscription = state.me?.subscription;
  if (
    subscription?.stripe_subscription_id &&
    !["canceled", "incomplete_expired"].includes(subscription.status)
  ) {
    await openBillingPortal();
    return;
  }
  if (!state.user.emailVerified) {
    showToast("Bestätige zuerst deine E-Mail-Adresse, bevor du ein Abo startest.", "warning");
    return;
  }
  try {
    const result = await apiRequest("/api/billing/checkout", { method: "POST", body: { planId } });
    location.assign(result.url);
  } catch (error) {
    showToast(error.message || "Der Test-Checkout ist noch nicht verfügbar.", "warning");
  }
}

async function openBillingPortal() {
  try {
    const result = await apiRequest("/api/billing/portal", { method: "POST", body: {} });
    location.assign(result.url);
  } catch (error) {
    showToast(error.message || "Die Stripe-Verwaltung ist noch nicht konfiguriert.", "warning");
  }
}

function openDialog(id) {
  const dialog = document.getElementById(id);
  if (!dialog) return;
  if (id === "notifications-dialog") renderNotifications();
  if (id === "launcher-dialog") renderLauncher();
  if (id === "command-dialog") renderCommandResults("");
  if (!dialog.open) dialog.showModal();
  if (id === "command-dialog") setTimeout(() => document.querySelector("#command-input")?.focus(), 30);
}

function renderNotifications() {
  const root = document.querySelector("#notification-list");
  if (!state.user) {
    root.innerHTML = `<div class="empty-activity"><span>◷</span><b>Anmeldung erforderlich</b><small>Die Aktivitäten deines Kontos erscheinen nach der Anmeldung.</small></div>`;
    return;
  }
  root.innerHTML = state.activities.length
    ? state.activities.map((activity) => `<div class="notification-row"><span class="activity-mark">${activity.type === "signed_in" ? "↗" : "✳"}</span><span><b>${escapeHTML(activity.label)}</b><small>${formatDate(activity.created_at)}</small></span></div>`).join("")
    : `<div class="empty-activity"><span>◷</span><b>Keine neuen Meldungen</b><small>Es gibt noch keine gespeicherten Kontoaktivitäten.</small></div>`;
}

function renderLauncher() {
  const root = document.querySelector("#launcher-grid");
  const entitled = state.me?.products || [];
  root.innerHTML = PRODUCTS.map((product) => {
    const allowed = entitled.includes(product.id);
    return `<button class="launcher-app" type="button" data-open-product="${product.id}">${productIcon(product, true)}<b>${escapeHTML(product.name)}</b><small>${allowed ? "Freigeschaltet" : "Gesperrt"}</small></button>`;
  }).join("");
}

function searchItems(query) {
  const q = query.trim().toLowerCase();
  const pages = pageItems.filter((item) => !q || `${item.title} ${item.keywords}`.toLowerCase().includes(q)).map((item) => ({ title: item.title, subtitle: "JoTech Plattform", route: item.route, icon: "↗" }));
  const products = PRODUCTS.filter((product) => !q || `${product.name} ${product.description}`.toLowerCase().includes(q)).map((product) => ({ title: product.name, subtitle: product.description, product: product.id, icon: product.short }));
  return [...pages, ...products].slice(0, 9);
}

function renderCommandResults(query) {
  const target = document.querySelector("#command-results");
  if (!target) return;
  const items = searchItems(query);
  state.commandIndex = Math.min(state.commandIndex, Math.max(items.length - 1, 0));
  target.innerHTML = items.length ? items.map((item, index) => `<button class="command-result ${index === state.commandIndex ? "is-selected" : ""}" type="button" data-command-index="${index}"><span class="command-result-icon">${escapeHTML(item.icon)}</span><span><b>${escapeHTML(item.title)}</b><small>${escapeHTML(item.subtitle)}</small></span><kbd>↵</kbd></button>`).join("") : `<div class="command-empty">Keine passenden Ergebnisse.</div>`;
}

function executeCommand(index, query) {
  const item = searchItems(query)[index];
  document.querySelector("#command-dialog")?.close();
  if (!item) return;
  if (item.product) openProduct(item.product);
  else navigate(item.route);
}

function closeDialogFrom(target) {
  const id = target.dataset.closeDialog;
  document.getElementById(id)?.close();
}

function handleAction(action) {
  if (action === "search") openDialog("command-dialog");
  if (action === "notifications") openDialog("notifications-dialog");
  if (action === "launcher") openDialog("launcher-dialog");
  if (action === "mobile-menu") {
    const nav = document.querySelector("#main-nav");
    const sidebar = document.querySelector(".workspace-sidebar");
    if (sidebar) sidebar.classList.toggle("sidebar-open");
    else nav?.classList.toggle("nav-open");
    const button = document.querySelector(".mobile-menu-button");
    button?.setAttribute("aria-expanded", String(nav?.classList.contains("nav-open")));
  }
  if (action === "logout") {
    state.authApi?.signOut(state.auth).then(() => { showToast("Du wurdest abgemeldet."); navigate("home"); }).catch((error) => showToast(friendlyAuthError(error), "error"));
  }
  if (action === "resend-verification") {
    state.authApi?.sendEmailVerification(state.user).then(() => showToast("Bestätigungs-E-Mail wurde angefordert.", "success")).catch((error) => showToast(friendlyAuthError(error), "error"));
  }
  if (action === "billing-portal") openBillingPortal();
  if (action === "refresh-account") refreshAccount();
  if (action === "copy-support") {
    navigator.clipboard?.writeText("Support-Kontaktadresse für JoTech konfigurieren.").then(() => showToast("Hinweis kopiert.", "success")).catch(() => showToast("Bitte richte eine Support-Kontaktadresse ein."));
  }
}

document.addEventListener("click", (event) => {
  const actionButton = event.target.closest("[data-action]");
  if (actionButton) {
    handleAction(actionButton.dataset.action);
    return;
  }
  const routeButton = event.target.closest("[data-route]");
  if (routeButton) {
    navigate(routeButton.dataset.route);
    return;
  }
  const productButton = event.target.closest("[data-open-product]");
  if (productButton) {
    openProduct(productButton.dataset.openProduct);
    return;
  }
  const planButton = event.target.closest("[data-choose-plan]");
  if (planButton) {
    choosePlan(planButton.dataset.choosePlan);
    return;
  }
  const closeButton = event.target.closest("[data-close-dialog]");
  if (closeButton) closeDialogFrom(closeButton);
  const commandButton = event.target.closest("[data-command-index]");
  if (commandButton) executeCommand(Number(commandButton.dataset.commandIndex), document.querySelector("#command-input")?.value || "");
  if (event.target.classList.contains("overlay-dialog")) event.target.close();
});

document.addEventListener("input", (event) => {
  if (event.target.id === "command-input") {
    state.commandIndex = 0;
    renderCommandResults(event.target.value);
  }
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openDialog("command-dialog");
  }
  if (event.key === "Escape") {
    document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
    document.querySelector("#main-nav")?.classList.remove("nav-open");
  }
  const dialog = document.querySelector("#command-dialog");
  if (dialog?.open && ["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) {
    const query = document.querySelector("#command-input")?.value || "";
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const count = searchItems(query).length;
      if (count) state.commandIndex = (state.commandIndex + (event.key === "ArrowDown" ? 1 : -1) + count) % count;
      renderCommandResults(query);
    } else if (document.activeElement?.id === "command-input") {
      event.preventDefault();
      executeCommand(state.commandIndex, query);
    }
  }
});

window.addEventListener("hashchange", () => {
  const nav = document.querySelector("#main-nav");
  nav?.classList.remove("nav-open");
  document.querySelector(".workspace-sidebar")?.classList.remove("sidebar-open");
  render();
  window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
});

window.addEventListener("scroll", scheduleHeroParallax, { passive: true });
window.addEventListener("resize", scheduleHeroParallax, { passive: true });

render();
initializeFirebase();
