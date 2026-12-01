# PanierFermier (`UNIFR_RE_PROJECT_I`)

A privacy-first web application connecting local agricultural producers with consumers for direct farm-gate basket pickup. Developed using **Specification-Driven Development (SDD)** as part of the **Requirements Engineering for Information Systems** course at the University of Fribourg (Department of Informatics – DIGITS Research Group).

---

## 1. Project Description & Scope

**PanierFermier** addresses the logistical rigidity of traditional e-commerce platforms for small-scale local farms. Instead of maintaining strict daily stock inventories, producers publish their available products and adjust requested customer baskets based on real harvest availability before final confirmation.

### Active Prototype Scope (Assignment 2)
* **Privacy-First Map Discovery (`C1-F1`, `C1-NF1`):** Visitors and consumers explore approved farms on an interactive **MapLibre GL JS + OpenStreetMap** map without browser GPS tracking (`navigator.geolocation` is never invoked) or personal address storage.
* **Storefront & Stock-Free Catalog (`C2-F1` – `C2-F4`):** Producers create their farm profile with mandatory physical address (automatically geocoded on the backend via the Swiss federal **geo.admin.ch** API with Nominatim fallback), local banner image upload (`multer`), opening hours, and a product catalog without stock counters.
* **Interactive Basket Negotiation (`C1-F3`, `C1-F4`, `C2-F5`, `C3-F3`):** Clients compose a basket and select a farm-gate payment method (`CASH`, `TWINT_FARM`, `CARD_FARM`). Producers review requests, remove unavailable items, and submit an automatically recalculated offer (`0%` platform commission) for final client confirmation.
* **Admin Farm Verification (`C3-F1`):** New farm storefronts remain hidden (`PENDING_APPROVAL`) until manually approved by an administrator. Subsequent updates by approved farmers publish immediately (`C2-F4`).
* **Extensible Internal Notifications (`C3-F2`):** Order state transitions trigger in-app notifications backed by SQLite, behind a `NotificationChannel` interface. An optional `EmailChannel` (`nodemailer`, SMTP) sends a single confirmation message with the basket reference when the client accepted the offer.
* **Order closure (`C2-F5`):** The producer marks a confirmed order as collected (`DELIVERED`), which moves it out of the "to prepare" list into the history.
* **Role-aware interface:** Producers and administrators sign in; buyers need no account. The navigation shows only what the current role can use, with a light/dark theme switch and a footer on every page.

### Deferred Requirements (Out of A2 Scope)
* **Online Payments & 7-Day Escrow (`C1-F5`, `C3-F4`, `C3-F5`, `C1-NF2`):** Stripe integration, online escrow holding, and financial dispute arbitration are deferred to keep the prototype focused on core discovery, negotiation, and verification workflows.

---

## 2. Tech Stack

* **Language:** TypeScript (end-to-end across client, server, and test suites)
* **Frontend (`frontend/`):** Vue 3 (Composition API), Tailwind CSS, Vue Router, MapLibre GL JS
* **Backend (`backend/`):** Node.js, Express, SQLite (`better-sqlite3`), Multer (local image uploads), `bcrypt` & `jsonwebtoken` (JWT role-based authentication), `nodemailer` (optional confirmation e-mail)
* **Testing & CI (`tests/`, `.github/workflows/`):** Vitest + Supertest (unit, integration, NFR performance benchmarks), Playwright (end-to-end tests), GitHub Actions (automated tests & PlantUML SVG rendering)

---

## 3. Repository Structure

```text
UNIFR_RE_PROJECT_I/
├── .github/
│   └── workflows/               # GitHub Actions CI (PlantUML rendering & automated test suite)
├── assets/
│   └── diagrams/                # Compiled SVG UML diagrams generated from REQUIREMENTS.md
├── frontend/                    # Vue 3 + Tailwind CSS Single Page Application
│   ├── src/
│   │   ├── components/          # AppShell, AppHeader, AppFooter, AuthModal, NotificationBell,
│   │   │                        # FarmEditor, ProductManager, FarmLocationMap, ThemeToggle
│   │   ├── views/               # ClientView, LoginView, FarmView, MyBasketsView,
│   │   │                        # FarmerView, ReceivedOrdersView, AdminView
│   │   ├── api.ts               # Typed API calls (single apiFetch wrapper, guest cookie)
│   │   ├── auth.ts              # Reactive session store
│   │   ├── navigation.ts        # Role- and basket-aware navigation state
│   │   ├── theme.ts             # Light/dark preference
│   │   ├── router.ts            # Vue Router configuration
│   │   └── style.css            # Tailwind import + design tokens (light/dark)
│   └── package.json
├── backend/                     # Node.js + Express + SQLite REST API
│   ├── src/
│   │   ├── config/env.ts        # Port, DB_PATH, JWT secret/expiry
│   │   ├── middleware/          # JWT authentication & role isolation (requireAuth, requireRole)
│   │   ├── repositories/        # SQL data access (users)
│   │   ├── routes/              # /api/auth, /api/client, /api/farmer, /api/admin, /api/notifications
│   │   ├── services/            # Geocoder (geo.admin.ch), NotificationService, EmailChannel, pricing
│   │   ├── types/               # Domain models & Express `req.user` augmentation
│   │   ├── db.ts                # SQLite connection, schema & indexes
│   │   ├── seed.ts              # Demo dataset (1 admin, 1 client, 2 farms)
│   │   └── server.ts            # Express server entry point
│   ├── scripts/                 # `npm run seed`, `npm run token` helpers
│   ├── data/                    # Generated SQLite database (git-ignored)
│   ├── uploads/                 # Local storage for uploaded farm banners
│   └── package.json
├── specs/                       # Specification-Driven Development (SDD) artifacts
│   ├── requirements/            # Categorized FRs and NFRs (fr-client, fr-farmer, fr-admin, nfr)
│   ├── system-overview.md       # Vision, personas, active scenarios, and A1 model links
│   ├── design.md                # Technical architecture, ADRs, SQLite schema, REST API contract
│   ├── planning.md              # 4-week implementation & testing roadmap
│   └── traceability.md          # A1 <-> A2 traceability matrix, test evidence, and deviations
├── tests/                       # Automated test suites (Bonus)
│   ├── unit/                    # Pricing, privacy constraints, notification service
│   ├── integration/             # Express API endpoints & NFR response time checks
│   └── e2e/                     # Playwright end-to-end user flows
├── AGENTS.md                    # Architectural rules & constraints for AI co-engineering
├── REQUIREMENTS.md              # Full Assignment 1 Requirements Specification + inline PlantUML
└── README.md
```

---

## 4. Installation & Execution Instructions

### Prerequisites
* **Node.js** `v20+` and **npm**

### 1. Clone the Repository
```bash
git clone https://github.com/Uhrbaan/reis-panier-fermier
cd UNIFR_RE_PROJECT_I
```

### 2. Start the Backend Server
```bash
cd backend
npm install
cp .env.example .env   # then set JWT_SECRET; SMTP_USER / SMTP_PASSWORD enable the confirmation e-mail
npm run dev
```
* The Express API starts on `http://localhost:3000`.
* On first launch, SQLite initializes the schema (`backend/data/panierfermier.db`) and seeds the demo accounts and two farms around Fribourg. The seed is idempotent, so restarting never duplicates data; `npm run seed` re-runs it explicitly.
* Security note: `JWT_SECRET` is mandatory when `NODE_ENV=production`; in development the server falls back to an insecure secret and prints a warning.

### 3. Start the Frontend Application
Open a second terminal:
```bash
cd frontend
npm install
npm run dev
```
* Open the local Vite URL displayed in the terminal (typically `http://localhost:5173`).

---

## 5. Usage & Demo Accounts

Buying needs **no account**: a visitor composes a basket on a farm page and the order follows their device (session cookie). Accounts exist for the two roles that manage something — producers and administrators — and are created from `/connexion`.

| Role | Interface Route | Demo Email | Demo Password | Capabilities |
| :--- | :--- | :--- | :--- | :--- |
| **Visitor / Client** | `/` | `clara@example.ch` | `password123` | Explore the map, view storefronts, compose a basket per farm, accept/refuse offers. Works without signing in; the seeded `CLIENT` account is kept for demos |
| **Producer** | `/producteur` | `marc@example.ch` | `password123` | Owner of *Ferme des Tilleuls* (`APPROVED`): edit storefront, upload banner, manage products (no stock), adjust incoming baskets, mark orders as collected |
| **Producer** | `/producteur` | `anna@example.ch` | `password123` | Owner of *Ferme du Vully* (`PENDING_APPROVAL`): handy for demoing the admin approval workflow |
| **Administrator** | `/admin` | `sophie@example.ch` | `password123` | Review pending registrations, check the geocoded position on a map, approve or reject, and see the published farms |

*The login form lists these accounts as one-click buttons in development (`GET /api/demo/accounts`, mounted only when `NODE_ENV` is not `production`).*

---

## 6. Running Automated Tests

> **Status:** the automated suites (`T4.1`–`T4.3`) are **not written yet** — there is currently no `tests/` directory and no CI workflow. Everything is verified manually; the exact checks performed are listed in [`specs/traceability.md`](./specs/traceability.md). This section will be completed when the suites land.

Planned layout once the suites exist:

```bash
# Unit & API integration tests (Vitest + Supertest)
cd tests
npm test

# End-to-end browser tests (Playwright)
npx playwright test
```

---

## 7. Specification-Driven Development (SDD) Artifacts

* **Assignment 1 Baseline:** [`REQUIREMENTS.md`](./REQUIREMENTS.md)
* **System Overview:** [`specs/system-overview.md`](./specs/system-overview.md)
* **Categorized Requirements:** [`specs/requirements/`](./specs/requirements/)
* **Technical Design & API Contract:** [`specs/design.md`](./specs/design.md)
* **Task Roadmap:** [`specs/planning.md`](./specs/planning.md)
* **Traceability & Deviations:** [`specs/traceability.md`](./specs/traceability.md)

---

## 8. Declaration of AI Use

In accordance with the course guidelines for AI co-engineering:
* **AI Tools Used:** Google Gemini / Google Antigravity / Pi.dev harness / Deepseek V4.1 Flash / other LLM coding assistants.
* **Scope of AI Assistance:**
  * Structuring and refining the SDD Markdown artifacts (`specs/*`, `AGENTS.md`, `README.md`) from the Assignment 1 specification.
  * Scaffolding and refactoring code: Express REST endpoints, SQLite schema and migrations, Vue 3 views and components, the design-token/dark-mode layer, and later the Vitest/Supertest/Playwright suites.
  * Reviewing the codebase for inconsistencies between the documentation and the implementation (stale claims, documented endpoints that did not exist, untested requirements), with no automatic commit of unverified changes.
* **Manual Engineering & Verification:** Both team members manually designed the system scope, configured the MapLibre GL JS integration, reviewed and adapted all generated TypeScript code, executed end-to-end verification against the requirements in `specs/traceability.md`, and take full responsibility for the final implementation.

---

## 9. Authors (Group I)

* **Han Kieu** (`hankieu`)
* **Léonard Clément** (`Uhrbaan`)