export const PRODUCTS = [
  {
    id: "filevault",
    name: "FileVault",
    eyebrow: "DATEIEN · LOKAL",
    short: "FV",
    description: "Dateien und Ordner lokal im Browser organisieren.",
    detail:
      "FileVault speichert Dateien derzeit im IndexedDB-Speicher des jeweiligen Browsers. Es gibt noch keinen veröffentlichten Produkt-Link und keine zentrale Cloud-Ablage.",
    version: "1.0",
    url: null,
    sourceUrl: "https://github.com/jonathan-dev777/datei-website",
    integration: "Lokale Speicherung · zentrale Anmeldung noch offen",
  },
  {
    id: "finance",
    name: "Finanztracker",
    eyebrow: "FINANZEN · ÜBERSICHT",
    short: "FT",
    description: "Einnahmen, Ausgaben und Kontostand im Blick behalten.",
    detail:
      "Der aktuelle Finance Tracker ist eine eigenständige Browseranwendung. Nutzerkonto, dauerhafte Datenspeicherung und API-Anbindung sind dort noch nicht vorhanden.",
    version: null,
    url: "https://financ-tracker.pages.dev",
    sourceUrl: "https://github.com/jonathan-dev777/Finance-Tracker",
    integration: "Cloudflare Pages · Verbindung zum Konto noch offen",
  },
  {
    id: "productivity",
    name: "Productivity App",
    eyebrow: "AUFGABEN · FOKUS",
    short: "PA",
    description: "Aufgaben, Listen und deinen Arbeitsalltag strukturieren.",
    detail:
      "Die veröffentlichte App verwendet Firebase Auth und Firestore. Das Portal kann dieselben Firebase-Identitäten verwenden; ein gemeinsames Sitzungs- und Berechtigungsprotokoll muss die App noch übernehmen.",
    version: "2.4.0",
    url: "https://productivity-app-atz.pages.dev",
    sourceUrl: "https://github.com/jonathan-dev777/productivity-app",
    integration: "Firebase vorhanden · gemeinsamer Login noch nicht durchgängig",
  },
];

export const PLANS = [
  {
    id: "starter",
    name: "Starter",
    rank: 1,
    priceLabel: "Preis wird später festgelegt",
    summary: "Der einfache Einstieg in dein Softwarekonto.",
    products: ["filevault"],
    features: [
      "FileVault",
      "Persönliches Benutzerkonto",
      "Zentrale Abo-Verwaltung",
      "Grundlegende Kontoeinstellungen",
    ],
    unavailable: ["Productivity App", "Finanztracker"],
  },
  {
    id: "professional",
    name: "Professional",
    rank: 2,
    priceLabel: "Preis wird später festgelegt",
    summary: "Mehr Überblick für Konto und Finanzen.",
    products: ["filevault", "finance"],
    features: [
      "FileVault",
      "Finanztracker",
      "Zentrales Benutzerkonto",
      "Gemeinsame Kontoverwaltung",
      "Verbindungen zwischen verfügbaren Anwendungen",
    ],
    unavailable: ["Productivity App"],
  },
  {
    id: "business",
    name: "Business",
    rank: 3,
    featured: true,
    priceLabel: "Preis wird später festgelegt",
    summary: "Das vollständige Software-Ökosystem.",
    products: ["filevault", "finance", "productivity"],
    features: [
      "FileVault",
      "Finanztracker",
      "Productivity App",
      "Alle verfügbaren Integrationen",
      "Erweiterte Funktionen und Einstellungen",
    ],
    unavailable: [],
  },
];

export function getPlan(planId) {
  return PLANS.find((plan) => plan.id === planId) ?? null;
}

export function requiredPlan(productId) {
  return PLANS.find((plan) => plan.products.includes(productId)) ?? null;
}
