# JoTech Software Platform

Zentrale Oberfläche für FileVault, Finanztracker und Productivity App. Das Frontend ist in HTML, CSS und JavaScript umgesetzt. Firebase Authentication stellt die Kontoidentität bereit; ein Cloudflare Worker und D1 verwalten Abonnementrechte. Stripe Billing ist auf Testmodus begrenzt und bleibt ohne konfigurierte Testpreise deaktiviert.

## Bestandsaufnahme der GitHub-Projekte

Die Repositories wurden gelesen, aber nicht verändert.

| Produkt/Projekt | Vorhandener Stand | Auswirkung auf die Integration |
| --- | --- | --- |
| `jotech-software-platform` | React/Vite-Prototyp mit Framer Motion. README bezeichnet Konto und Checkout als Frontend-Demo; der Code enthält FlowDesk-Texte und Beispielpreise. | Die neue Oberfläche verwendet die drei gewünschten Produkte und zeigt keine erfundenen Beträge. Das vorhandene Pages-Projekt wurde nicht überschrieben. |
| `productivity-app` | Das veröffentlichte Repository-Wurzelprojekt nutzt Firebase Auth und Firestore; die README nennt Version 2.4.0. Ein separater, verschachtelter Next/Supabase-Bereich hat Platzhalter-Konfiguration. | Die Plattform verwendet dasselbe Firebase-Projekt wie das veröffentlichte Root-Projekt, um vorhandene Firebase-Identitäten weiterzuverwenden. Der Supabase-Bereich wird nicht als aktive Authentifizierung angenommen. Firebase-Datenbankregeln konnten aus dem Repository nicht verifiziert werden; die Plattform schreibt nicht in die Productivity-Firestore-Daten. |
| `datei-website` (FileVault) | HTML/CSS/JavaScript mit IndexedDB (`FileVaultDB.files` und `folders`). Keine Anmeldung oder API; keine veröffentlichte Pages-URL gefunden. | Dateien bleiben im jeweiligen Browser. FileVault hat im Portal noch keinen Öffnen-Link, bis eine öffentliche URL und eine serverseitige Tarifprüfung integriert sind. |
| `Finance-Tracker` | Eigenständige HTML/CSS/JavaScript-Seite unter `https://financ-tracker.pages.dev`; Transaktionen liegen im Arbeitsspeicher der Seite. Kein Konto, Backend oder persistenter Speicher. | Das Portal kann die Seite über den Worker freigeben, aber die App selbst akzeptiert noch keine zentralen Identitäten oder Tarifprüfungen. |

Auch Cloudflare wurde lesend geprüft. Dort existieren Pages-Projekte für `jotech-software-platform`, `productivity-app` und `finance-tracker`; ein FileVault-Pages-Projekt wurde nicht gefunden. Es wurde nichts im Cloudflare-Konto erstellt oder bereitgestellt.

## Architektur

- **HTML/CSS/JavaScript:** responsive Landingpage, Produktübersicht, Tarifvergleich, Anmeldung, Konto-Dashboard, App Launcher, Suche, Verbindungszentrum, Konto-/Sicherheitseinstellungen, FAQ, Hilfe und Rechtstext-Seiten.
- **Firebase Authentication:** E-Mail/Passwort Registrierung, Anmeldung, Abmeldung, Verifizierungs-E-Mail, Passwort-Reset, Profilname/-bild, E-Mail-Änderung und Passwortänderung.
- **Cloudflare Worker:** API unter `/api/*`. Firebase-ID-Tokens werden serverseitig über Firebase Identity Toolkit geprüft. Tarifberechtigungen werden ausschließlich im Worker aus D1 gelesen.
- **Cloudflare D1:** speichert nur Benutzer-ID, Tarif, Stripe-Referenzen, Laufzeitstatus und Kontoaktivitäten. Keine Datei-, Aufgaben-, Finanz- oder Kartendaten.
- **Stripe Billing:** Checkout und Kundenportal nur mit `sk_test_` und den später zu ergänzenden Test-Price-IDs. Webhooks werden anhand der Stripe-Signatur geprüft und idempotent verarbeitet.
- **Produktkatalog:** Tarife, Produkte und Rechte stehen zentral in `src/catalog.js`.

Die neue Plattform und die bestehenden Anwendungen bleiben getrennte Deployments. Die Plattform schützt ihre API und ihren Produktstart serverseitig. Die bestehenden öffentlichen Produkt-URLs bleiben direkt erreichbar, bis die jeweilige App selbst `/api/apps/authorize` oder eine kompatible signierte Integration vor Zugriffen auf Produktdaten prüft. Das Portal allein kann eine öffentliche statische Seite nicht sperren.

## Einrichtung

### 1. Abhängigkeiten und lokale Entwicklung

Installiere Node.js und das Cloudflare CLI. Für ein neues Worker-Projekt empfiehlt Cloudflare derzeit `cf` mit `cloudflare.config.ts`.

```powershell
npm install
Copy-Item .dev.vars.example .dev.vars
npm run dev
```

`public/firebase-config.js` ist auf das bestehende Firebase-Projekt `productivity-app-atz` eingestellt. In Firebase Authentication müssen E-Mail/Passwort aktiviert und die lokale sowie spätere Plattform-Domain unter **Authorized domains** freigegeben sein. Der Firebase-Web-API-Key ist ein Browser-Projektbezeichner, kein Servergeheimnis. Die Firebase-Regeln bleiben unverändert.

Für lokale Worker-Anfragen trage mindestens `FIREBASE_API_KEY` in `.dev.vars` ein. Stripe-Werte dürfen Platzhalter bleiben; ohne gültige `sk_test_`- und `price_`-IDs wird kein Checkout erzeugt.

### 2. D1 bereitstellen

Erstelle eine neue, separate D1-Datenbank für die Plattform. Nicht die Datenbank eines bestehenden Produkts wiederverwenden.

```powershell
cf auth login
cf d1 create --name jotech-platform-subscriptions --jurisdiction eu
```

Übernimm die ausgegebene UUID als `CF_D1_DATABASE_ID` in deine lokale Umgebung und in die Build-Umgebung. `cloudflare.config.ts` bindet diese Datenbank unter `env.DB`. Die Migration liegt unter `migrations/0001_initial.sql`.

```powershell
cf d1 migrations apply <DATABASE_UUID> --dir ./migrations --local
```

`cf d1` arbeitet ohne `--local` gegen die entfernte Datenbank. Für ein echtes Deployment muss die Migration bewusst auch remote angewendet werden:

```powershell
cf d1 migrations apply <DATABASE_UUID> --dir ./migrations
```

### 3. Stripe-Testmodus

Erstelle später in Stripe drei wiederkehrende **Testpreise**, trage die zugehörigen Price-IDs (`price_…`) und einen **Test-Secret-Key** (`sk_test_…`) als Worker-Secrets ein. Lege in Stripe ein Kundenportal an und aktiviere Tarifwechsel sowie Kündigung. Richte den Test-Webhook auf `/api/billing/webhook` ein; mindestens `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated` und `customer.subscription.deleted` müssen zugestellt werden.

Die Plattform definiert keine Beträge. Bis die IDs eingerichtet sind, zeigt sie „Preis wird später festgelegt“ und blockiert Checkout-Anfragen. Live-Keys (`sk_live_…`) werden vom Worker abgewiesen.

### 4. Build und Bereitstellung

```powershell
npm test
npm run build
cf deploy --dry-run
cf deploy
```

Ein Deployment erstellt einen neuen Worker mit Static Assets. Es ersetzt nicht automatisch das bestehende Pages-Projekt und richtet keine Domainroute ein. Die gewünschte öffentliche Domain muss anschließend auf das neue Worker-Deployment zeigen, wenn das Portal auf dem bestehenden Plattform-Host laufen soll. Dafür wird in dieser Arbeitsrunde nichts im Live-Account geändert.

## API-Endpunkte

| Methode | Pfad | Zweck |
| --- | --- | --- |
| `GET` | `/api/health` | Konfigurationsstatus ohne Geheimnisse |
| `GET` | `/api/catalog` | Öffentlicher Produkt- und Tarifkatalog |
| `GET` | `/api/me` | Firebase-Konto, serverseitiger Tarif und freigeschaltete Produkte |
| `GET` | `/api/activity` | Kontoaktivitäten des angemeldeten Benutzers |
| `POST` | `/api/activity` | Unterstütztes Kontoereignis speichern |
| `POST` | `/api/apps/authorize` | E-Mail-Verifizierung und Tarif für Produktstart prüfen |
| `POST` | `/api/billing/checkout` | Stripe-Test-Checkout-Session erstellen |
| `POST` | `/api/billing/portal` | Stripe-Kundenportal für Tarifwechsel/Kündigung öffnen |
| `POST` | `/api/billing/webhook` | Signierte Stripe-Abonnementereignisse verarbeiten |

Alle Plattform-APIs mit Konto- oder Tarifdaten erfordern ein Firebase-ID-Token. Die Produktrechte werden nicht aus Browserwerten übernommen.

## Noch notwendige Schritte für eine vollständige gemeinsame Plattform

1. Firebase-Domainfreigabe und E-Mail-Vorlagen für die spätere Plattformdomain einrichten.
2. D1-Datenbank, Stripe-Testpreise, Kundenportal und Webhook-Secrets konfigurieren.
3. Die drei Einzelanwendungen schrittweise an dieselbe Firebase-Identität und die zentrale Tarifprüfung anbinden. Bis dahin bleiben direkte URLs öffentlich.
4. FileVault veröffentlichen. Die aktuelle IndexedDB-Ablage ist lokal und wird nicht automatisch in eine Cloud übertragen.
5. Für Finance Tracker Konto, sichere Datenspeicherung und API ergänzen, bevor Finanzdaten synchronisiert werden.
6. Einen Supportkontakt sowie geprüfte Impressums-, Datenschutz- und AGB-Angaben ergänzen. Die Rechtstext-Seiten enthalten bewusst erkennbare Platzhalter.

## Motion Design

Die Landingpage nutzt CSS-Keyframes, `IntersectionObserver`, Hover- und Fokuszustände sowie native Browser-Animationen. Bewegungen betreffen vor allem `transform` und `opacity`; `prefers-reduced-motion` reduziert sie. Motion, GSAP, Lenis und Lottie wurden verglichen. Für dieses Vanilla-Frontend sind zusätzliche Animationspakete derzeit nicht nötig; Motion wäre die erste Ergänzung für spätere komplexere Sequenzen. Es werden keine kostenpflichtigen Motion-Dienste eingebunden.
