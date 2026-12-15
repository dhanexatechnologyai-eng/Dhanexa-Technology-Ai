# Dhanexa Technologies Private Limited — Full-Stack Web Portal & Role-Based Admin System

Production web platform for **Dhanexa Technologies Pvt. Ltd.** (Bhubaneswar, Odisha) featuring the public services portal, interactive College ERP simulation, ShristiAI showcase, AI Creative Studio, Firebase Authentication & Firestore persistence, and a full-page **Role-Based Admin Portal** at `/admin`.

---

## 1. Environment Configuration

Copy `.env.example` to `.env` if running outside AI Studio:

```bash
cp .env.example .env
```

Required environment variable:
- `GEMINI_API_KEY`: Server-side Gemini API key used exclusively inside `server.ts` for AI image generation, image editing, and video animation.

Optional defaults (already configured out-of-the-box and manageable inside `/admin`):
- AI Studio rate limits default to **15 generations/day** and **6 requests/minute** (`AI_DEFAULT_DAILY_LIMIT` / `AI_RATE_LIMIT_PER_MINUTE`), and can be adjusted live at `/admin` → **AI Studio**.
- First-time Super Admin bootstrap can be triggered directly inside `/admin` (or optionally restricted via `VITE_BOOTSTRAP_SUPER_ADMIN_EMAIL` / `BOOTSTRAP_SUPER_ADMIN_EMAIL`).

---

## 2. Firebase Setup & Roles Architecture

### Collections
- `admins`: Role registry (`super_admin`, `sales_admin`, `content_admin`), mirrored with custom claims support when IAM service accounts are configured.
- `users`: Registered user profiles, active flags, preferences, and timestamped login history (`loginHistory`).
- `leads`: Client enquiries and live demo bookings with unified pipeline status (`new`, `contacted`, `demo_scheduled`, `in_discussion`, `closed`).
- `partners`: Academic, enterprise, AI research, and distributor partner applications (`new`, `reviewed`, `shortlisted`, `partnered`, `archived`).
- `services`: Dynamic service verticals synced to the public website.
- `portfolio`: Case studies & client impact metrics with Firebase Storage banner uploads.
- `media`: User-owned AI Creative Studio generated assets.
- `settings`: Site branding/SEO (`settings/site`), AI rate controls (`settings/ai_config`), one-time bootstrap sentinel (`settings/bootstrap`), and saved snapshot restore point (`settings/backup_snapshot`).
- `activity_logs`: Append-only administrative audit log (updates & deletes rejected by Firestore security rules).

### Role Permissions Matrix
- **Super Admin (`super_admin`)**: Full access to all 12 modules including Admin Users, User Activation/Deletion, AI Quotas, Backups & Restore.
- **Sales Admin (`sales_admin`)**: Leads, Demo Bookings, Partner Applications, Reports, Activity Log, and Read-Only Users directory.
- **Content Admin (`content_admin`)**: Services Catalog, Portfolio / Case Studies, AI Studio Gallery, Site Settings, and Activity Log.

---

## 3. Creating the First Super Admin (One-Time Bootstrap)

1. Open the application and navigate to **`/admin`**.
2. Sign in via Google or Email/Password with your administrator Google account.
3. On a fresh database where `settings/bootstrap` does not exist yet, the `/admin` gate presents a **First-Time Super Admin Bootstrap** card.
4. Click **Initialize First Super Admin** — this atomically writes your record to `admins/{uid}` (`role: "super_admin"`) and locks `settings/bootstrap` so nobody else can self-promote.
5. (For upgraded Cloud billing projects with `GOOGLE_APPLICATION_CREDENTIALS` configured, you may also run `npm run bootstrap:admin`.)

---

## 4. Seeding Initial Services & Case Studies

After bootstrapping your Super Admin account:
- **In the Admin UI**: Go to **`/admin` → Services Catalog → Seed 8 Default Services** (populates all 8 services, 4 case studies, and default site/AI settings).
- **Or via CLI**: Configure `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` and run:
  ```bash
  npm run seed
  ```

---

## 5. Deploying Security Rules, Indexes & Storage Rules

Validate Firestore rules locally with ESLint and deploy rules + indexes + Storage rules:

```bash
# Lint firestore.rules
npx eslint firestore.rules

# Deploy Firestore security rules, composite indexes, and Storage rules
firebase deploy --only firestore:rules,firestore:indexes,storage
```

> Note: Ensure Firebase Storage is enabled in your Firebase Console for the bucket configured in `firebase-applet-config.json` before uploading portfolio banners or site logos in `/admin`.

---

## 6. Backup & Restore Option

To protect against accidental edits or regressions:
1. Open **`/admin` → Site & Restore**.
2. Click **Export Full Backup (.json)** to download a complete snapshot of `services`, `portfolio`, `leads`, `partners`, and `settings` (and archive a snapshot in `settings/backup_snapshot`).
3. To restore:
   - Upload any previous `.json` backup via **Restore from Backup JSON** (`super_admin` only), **or**
   - Click **Restore Default Catalog & Settings** to revert services, case studies, and baseline site info to defaults.
   - Or run from CLI: `npm run restore ./dhanexa-backup-YYYY-MM-DD.json` (or `npm run restore --defaults`).

---

## 7. Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` for the public website and `http://localhost:3000/admin` for the full-page admin workspace.
