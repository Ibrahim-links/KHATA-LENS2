# KhataLens

> **Point your phone at the old notebook. Get a digital business back.**

KhataLens is a mobile-first, installable Progressive Web App (PWA) built for small shopkeepers in Pakistan (kiryana stores, tailors, hardware shops, and pharmacies) who record customer credit (*udhaar*) in paper notebooks. It digitizes handwritten ledger pages with Gemini multimodal AI, verifies the arithmetic with a deterministic auditor, matches inconsistent customer spellings, and helps shopkeepers collect payments faster via tailored WhatsApp reminders.

---

## Key Features

### 1. Core Digital Ledger & Dashboard
- **Business Overview**: Total outstanding receivable (`Rs`), collected this week, active customer count, overdue accounts (14+ days without payment), top 5 balances owed, and an interactive 30-day Credit vs. Payments Received chart.
- **Customer Directory & Ledgers**: Live search, sorting by balance/overdue status/name, CRUD management, full chronological transaction history with running balances, printable statements, and 1-click **CSV Export** + **JSON Backup/Restore**.
- **Demo Mode & Reset**: Includes an 8-customer Pakistani demo shop with 42 transactions across 60 days—including 2 deliberate arithmetic errors and 1 duplicate entry for the auditor to catch.

### 2. AI Notebook Scanner & Plain-Code Auditor
- **Multimodal OCR (`POST /api/ai/scan-notebook`)**: Uses Gemini multimodal Flash (`gemini-4-hydrogen`) with strict JSON `responseSchema` to extract dates, customer names, item notes, credit/payment amounts, written running balances, and per-cell confidence scores across English, Roman Urdu, and Urdu numerals (`۰-۹`).
- **Editable Review Table**: Highlights low-confidence OCR cells in amber (`< 75%`) and auditor-flagged errors in red. Users can edit, approve, delete, or add rows manually before importing.
- **Plain-Code Auditor (`src/lib/auditor.ts`)**: Runs deterministically in TypeScript (no AI) to recompute running balances against written notebook totals, catch duplicate entries within 1 day, and flag impossible dates—summarizing exact PKR at risk (e.g., `"3 issues found, Rs 2,400 at risk"`).
- **Pakistani Name Matcher (`src/lib/nameMatcher.ts`)**: Lowercases, strips honorifics (`bhai`, `sahab`, `ji`, `janab`), normalizes Roman Urdu spelling variants (`Rashid`/`Rasheed`, `Tariq`/`Tarik`, `Muhammad`/`Mohd`), and asks the shopkeeper to confirm ambiguous matches (`"Aslam bhai" = "Aslam Khan"?`).

### 3. Voice Quick Add, Behavior Heuristic & WhatsApp Reminders
- **Quick Add (`POST /api/ai/quick-add`)**: Supports browser Web Speech Recognition (`ur-PK` / `en-PK`) and natural Roman Urdu/English text (e.g., *"Aslam ne 500 ka udhaar liya, Bilal ne 200 wapas kiye"*), extracting structured entries into a confirmation table.
- **Payment Behavior Heuristic (`src/lib/scoring.ts`)**: Transparent rule-based indicator (`Reliable`, `Watch`, `At Risk`) computed from average days to settle, 14-day balance trend, and days since last payment—clearly labeled as a heuristic, not a trained ML model.
- **WhatsApp Reminder Generator (`POST /api/ai/reminder`)**: Generates polite, tone-adapted messages in **Roman Urdu**, **English**, or **Urdu script (اردو)** including the shop name, optional Easypaisa/JazzCash/Raast account, and PKR balance, with `+92` `wa.me` deep linking and clipboard copy.

### 4. Credit Passport & PWA Installability
- **Credit Passport**: One-page printable business creditworthiness summary (Total Credit Extended, Recovery Rate, Avg. Days to Pay, Top Customers, optional name masking, and explicit shopkeeper consent notice).
- **Offline-Ready PWA**: Web App Manifest, Workbox service worker asset caching, install prompts for Android/Desktop/iOS, and automatic `localStorage` persistence.

---

## Technology Stack & Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons, `vite-plugin-pwa` (Workbox)
- **Backend**: Node.js + Express (`server.ts`) with Vite middleware in dev and static serving in production
- **AI Integration**: `@google/genai` SDK calling `gemini-4-hydrogen` exclusively from server-side routes (`/api/ai/scan-notebook`, `/api/ai/quick-add`, `/api/ai/reminder`) with structured `Type` response schemas

```
Browser SPA (React + PWA + LocalStorage)
   ├── Plain-Code Auditor & Name Matcher (client-side deterministic TS)
   ├── Behavior Heuristic & 30-Day Analytics
   └── Express Server (/server.ts)
          ├── POST /api/ai/scan-notebook  ──▶ Gemini Flash Multimodal JSON
          ├── POST /api/ai/quick-add      ──▶ Gemini Flash NLP Extraction
          └── POST /api/ai/reminder       ──▶ Gemini Flash Multilingual Copy
```

---

## Setup & Running Locally

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   Copy `.env.example` to `.env` and set your Gemini API key:
   ```env
   GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
   ```
3. **Run development server** (port `3000`):
   ```bash
   npm run dev
   ```
4. **Type-check & build for production**:
   ```bash
   npm run lint
   npm run build
   npm start
   ```

---

## Deployment

### Vercel (Ready out-of-the-box via `vercel.json` & `/api/index.ts`)
1. Push this repository to GitHub and import it into Vercel.
2. Vercel automatically detects `vercel.json` (`npm run build` -> `dist/`, `/api/*` -> serverless Express handler in `api/index.ts`).
3. Add `GEMINI_API_KEY` in **Vercel Project Settings → Environment Variables** and deploy.

### Google Cloud Run (GCP)
```bash
gcloud run deploy khatalens \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars NODE_ENV=production,GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
```

---

## 2-Minute Demo Walkthrough

1. **Onboarding**: Click **Load Demo Shop (8 Customers)** to populate realistic Pakistani shop data.
2. **Audit Check**: On the Dashboard, click the **Ledger Auditor** card to inspect the 3 flagged issues (2 deliberate running-balance math mistakes and 1 duplicate entry).
3. **AI Notebook Scan**: Open **Scan Khata** and click **Try Sample Khata Photo** to watch Gemini Flash extract rows from a handwritten notebook photo, highlight low-confidence cells, flag math errors, and ask to confirm `"Aslam bhai" = "Aslam Khan?"`.
4. **Voice / Text Quick Add**: Open **Quick Add**, tap an example Roman Urdu sentence (or use the mic), extract entries, and save.
5. **WhatsApp Collection**: Open any overdue customer, review their transparent behavior score, click **Send Reminder**, switch between Roman Urdu / English / Urdu, and preview the `+92` WhatsApp link.
6. **Credit Passport & Export**: Open **Credit Passport** to preview/print the consent-backed lender summary, or open **Shop Profile & Backup** to export CSV/JSON.
