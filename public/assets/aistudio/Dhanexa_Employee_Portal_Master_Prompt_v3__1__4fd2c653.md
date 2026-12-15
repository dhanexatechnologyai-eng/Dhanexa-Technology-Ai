# DHANEXA EMPLOYEE PORTAL — SIMPLE TO USE, BEAUTIFUL TO LOOK AT (v3)

You are extending the EXISTING Dhanexa Technologies website (current project source, already in this AI Studio workspace). Build ONLY the essential employee-management features listed below, but make them look premium and feel effortless. Two goals matter equally:
- SIMPLE: an employee should understand the whole portal in 10 seconds with no training; HR should finish any task in 2-3 clicks. Few features, clear labels, no jargon, no cluttered screens.
- ATTRACTIVE: modern, polished, professional UI that matches the existing Dhanexa look (see Section 8A). Do not build a plain/ugly "basic" admin-template look.
Do not add extra features beyond the list.

## 0. Scope: essential features, premium look
Build only:
1. `hr_admin` role (Super Admin can also do everything HR can).
2. Admin creates employee accounts.
3. Separate `/employee` page: login, dashboard, Punch In / Punch Out, own attendance history, leave request, own profile (read-only).
4. HR section inside the existing `/admin` portal: HR Overview (summary cards), Employees, Attendance, Leave Requests, simple monthly attendance CSV.

Do NOT build: payroll, salary, shifts, late/absent calculation, leave balances/quotas, holidays, notices, GPS/geofencing, biometric, PDF reports, charts, chat, documents, performance, or any AI feature. These can be added later only if I ask.

## 1. Preservation rules (non-negotiable)
1. Do not rebuild the site, change the framework, or touch public pages, CRM, CMS, partner portal, AI Studio, theme or existing admin modules.
2. Reuse `src/lib/firebase.ts` (`auth`, `db`, `storage`). `db` already uses the named database from `firebase-applet-config.json`. Do not create a new Firebase project.
3. Do not rename/repurpose existing collections (`users`, `admins`, `leads`, `partners`, `services`, `portfolio`, `media`, `settings`, `activity_logs`).
4. Keep `firestore.rules` architecture: deny-all catch-all first, then explicit per-collection rules with strict key/type validation (same style as existing `isValidAdminDoc`, `isValidUserProfile`). Never add broad `allow` rules.
5. No secrets in frontend code or committed files. Do not add new npm packages.
6. First show a short plan listing every file you will change. Inspect each file before editing. Implement in the stages in Section 9.
7. Do not claim anything was tested/deployed unless you actually ran it. Available checks: `npm run lint` (tsc) and `npm run build`. There is no test script and no rules emulator in this project, so for Firestore rules give a written manual test checklist instead of claiming rules were tested.

## 2. Project facts (already verified from the source; re-confirm when editing)
- React 19, TypeScript, Vite, Tailwind 4, Express (`server.ts`), Firebase JS SDK, `lucide-react`, `jspdf` (not needed here).
- Roles: `src/types/index.ts` → `AdminRole = 'super_admin' | 'sales_admin' | 'content_admin'`; `AdminModuleId` union; permissions in `ROLE_PERMISSIONS` in `src/utils/adminLogic.ts`; admin nav in `NAV_ITEMS` in `src/components/admin/AdminPortalPage.tsx`, filtered by `canAccessAdminModule`.
- Admin records: `admins/{uid}` with `role`, `active`. Customers: `users/{uid}`.
- Routing is manual in `src/App.tsx` (`isAdminPath()`, `navigateToPath('/' | '/admin')`, `popstate` listener). `server.ts` already serves `index.html` for all routes in production and uses `appType: 'spa'` in dev, so `/employee` refresh works without server changes.
- Existing rules store `createdAt`/`updatedAt` as ISO strings; follow that for non-authoritative fields.
- `server.ts` initializes Firebase Admin with projectId only (no credentials; comment says "Starter Tier"). So do NOT build anything that needs Firebase Admin Auth/Firestore access on the server.

## 3. Roles and access
Add `hr_admin`:
- `hr_admin` modules: ONLY the new HR modules (`hr-overview`, `hr-employees`, `hr-attendance`, `hr-leaves`). No access to leads, users, partners, settings, admins, AI Studio, reports, activity logs, backups.
- `super_admin`: all existing modules + HR modules.
- `sales_admin`, `content_admin`: unchanged, no HR access.
- Use new module IDs prefixed `hr-` (the existing `reports` module ID must stay untouched).
- Update: `AdminRole`, `AdminModuleId`, `ROLE_PERMISSIONS`, role label/scope helpers, Admin Users role dropdown, and `isValidAdminDoc` (accept `hr_admin`, keep all existing protections).
- Only Super Admin can create/change/deactivate admin records (this is already how `admins/{uid}` rules work; keep it).
- In `firestore.rules`: add `isHrAdmin()` = active admin with role in `['super_admin','hr_admin']`. Do NOT add `hr_admin` to `isAnyAdmin()`, `isSalesAdmin()`, `isContentAdmin()` (otherwise HR would read activity logs/CRM data).
- When an `hr_admin` logs in, make sure `App.tsx` and `AdminPortalPage.tsx` do not subscribe to or read leads/users/partners/logs (they are already guarded by role checks; verify), and that the first screen is an HR module, not `dashboard`.

## 4. Employee accounts (no server credentials needed)
Collection `employees/{uid}` (doc ID = Firebase Auth uid):
`uid, employeeId, fullName, email (lowercase), phone, department, designation, joiningDate, active (bool), createdAt, updatedAt, createdByUid`.
No passwords in Firestore.

Rule of access: a Firebase Auth account alone gives NO employee access. Access exists only if an `employees/{uid}` doc with `active == true` exists, and only HR/Super Admin can create it.

Creating an employee (HR Admin / Super Admin form):
1. Validate inputs (name, valid email, 10-digit phone like existing `isValidTenDigitPhone`, department, designation, joining date, employeeId).
2. Create the Auth user using a SECOND, temporary Firebase app instance (`initializeApp(firebaseConfig, 'employee-provisioning')` + its own `getAuth`) with `createUserWithEmailAndPassword` and a random strong one-time password. This keeps the admin's own session signed in. Sign out of the secondary auth and delete the secondary app afterward.
3. Write `employees/{uid}` using the main `db`.
4. Call `sendPasswordResetEmail` so the employee sets their own password. Never show or store the temporary password.
5. Handle failures clearly: if email already has an account → show "This email already has an account, use a different work email"; if Auth user was created but the Firestore write failed → show the uid/email and let HR retry just the Firestore step ("Complete setup").
6. Prevent duplicate `employeeId` (use a transaction with a small `employeeIdIndex/{employeeId}` doc, or a pre-check query + rule; choose the simplest that is race-safe).

Deactivate = set `active: false` (no deletion). Rules check `active` on every request, so a deactivated employee is blocked immediately.
Employee profile is read-only for the employee (HR edits it). Do not create a customer `users/{uid}` profile for employees; if existing sign-in code auto-creates one, leave it as is (it grants nothing).

## 5. `/employee` route
- Add `/employee` alongside `/admin` in `src/App.tsx` using the existing pattern (path check, `navigateToPath`, `popstate`). Extend the path union type. Do not change `/admin` behavior.
- Signed out → employee login (email + password only; no Google, no signup link; include "Forgot password" using `sendPasswordResetEmail`).
- Signed in but no active `employees/{uid}` → safe "Access denied" message with logout and back-to-site buttons.
- New files under `src/components/employee/` (login, layout, dashboard, attendance, leave, profile) and `src/lib/hrService.ts` for Firestore calls.
- Follow Section 8A for all design and usability details.

## 6. Employee features
Dashboard (the home screen, must look great on a phone): friendly greeting with first name and today's date; one big hero card with a live clock and ONE large Punch In / Punch Out button (the main action of the whole app); today's status line (Not punched in / Working since HH:MM with a running timer / Completed, total hours); a small "This month" card (days present, total hours); a mini month calendar strip showing present days as colored dots; latest leave requests with colored status chips. Nothing else on this screen.

Attendance (`attendance/{uid}_{YYYY-MM-DD}`):
- Fields: `employeeUid, employeeId, workDate (Asia/Kolkata), punchInAt, punchOutAt (null until punch out), createdAt`.
- Punch In creates the doc; Punch Out updates it once. Document ID = `{uid}_{workDate}` so duplicates are impossible.
- Timestamps must be server time: client sends `serverTimestamp()`, and Firestore rules must enforce `punchInAt == request.time` on create, and on update allow ONLY setting `punchOutAt == request.time` when it is currently null, with all other fields unchanged. `workDate` in rules must match the IST date derived from `request.time` (UTC+5:30).
- Employee can read only own records and cannot edit or delete them. HR/Super Admin can read all; corrections by HR are a simple edit form that stores `editedByUid` and `editedAt`.
- If punch-out is missing at day end, show "Missing punch-out" to HR. No automatic rules, no shift hours, no late/absent logic.

Leave (`leaveApplications/{id}`):
- Employee creates: `leaveType` (Casual / Sick / Other, simple list), `startDate`, `endDate`, `reason`, status `pending`. Validate end ≥ start and reason length.
- Employee can read own, and can cancel own `pending` request only (`pending → cancelled`).
- HR/Super Admin: `pending → approved | rejected` with `reviewedByUid`, `reviewedAt`, optional `reviewNote`. Employees cannot change status to approved/rejected.
- No leave balance or quota.

## 7. HR section in `/admin` (HR Admin + Super Admin only)
Add a small "HR" group in the existing sidebar using existing layout/styles:
- HR Overview (first screen for HR): 4 clean summary cards — Total employees, Present today, On approved leave today, Pending leave requests — each with an icon, plus a simple "Today" list showing who has punched in and at what time (with a "Not yet in" group). Real data only, no charts library; if a visual is needed use simple CSS progress bars.
- Employees: list, search, add employee, edit details, activate/deactivate.
- Attendance: pick a date or month, see all employees' records, missing punch-outs, HR correction form.
- Leave Requests: pending/all, approve/reject with note.
- Monthly report: choose month → table (employee, days present, total hours, approved leave days) + "Download CSV". CSV must escape values starting with `=`, `+`, `-`, `@` to prevent spreadsheet formula injection. Data comes only from real Firestore records.
Module access must be enforced in UI, in data service functions, and in Firestore rules (not just hidden menu items).

## 8. Firestore rules requirements
- New collections: `employees`, `attendance`, `leaveApplications` (and `employeeIdIndex` if used). Everything else stays denied.
- Helpers: `isHrAdmin()`, `isActiveEmployee(uid)` (signed-in uid matches AND `employees/{uid}.active == true`).
- `employees`: employee can `get` own doc only (no list); HR/Super Admin list/get/create/update; no delete for anyone.
- Validate allowed keys, types, string lengths, enums and immutable fields (`uid`, `createdAt`, `employeeId` after creation).
- Employee queries must be filtered by their own uid so they are rule-compatible (rules are not filters). Add any composite indexes needed to `firestore.indexes.json`.
- Keep Firestore `get()` calls per request low (rule limit).
- Provide a written manual rules test checklist (employee cannot read others' attendance/leave, cannot approve leave, cannot edit timestamps, inactive employee blocked, hr_admin cannot read `leads`/`users`/`activity_logs`/`admins` or edit admin records, sales/content admins cannot access HR).

## 8A. Design and ease of use (very important)
Look and feel
- Match the existing Dhanexa site: same fonts already loaded (Plus Jakarta Sans for headings, Inter for text), same logo asset, same colors. Deep navy/slate base with a restrained electric-blue accent; generous spacing, rounded cards (rounded-2xl), soft borders/shadows, clear hierarchy.
- The existing theme toggle uses `html.dark` / `html.light` classes and `light` mode is produced by CSS overrides of dark-authored slate classes in `src/index.css`. Build new components in the same dark-authored style (slate-950/900/800 surfaces, white/slate text) or with `dark:` variants so BOTH dark and light themes look correct. Check both.
- Use `lucide-react` icons and the already-installed `motion` library for subtle animations only (smooth page fade, button press, card hover, number count-up). Nothing flashy or slow.
- Status chips with color + icon: Present (green), Working (blue), Missing punch-out (amber), Pending (amber), Approved (green), Rejected (red), Cancelled (grey). Never rely on color alone.
- Employee avatar: photo if present, otherwise a colored circle with initials.

Easy to use
- Employee portal on mobile: bottom tab bar with only 4 tabs — Home, Attendance, Leave, Profile. On desktop: a slim left sidebar with the same 4 items. Large touch targets.
- Plain, friendly wording in English (short labels like "Punch In", "Apply for Leave", "My Attendance"). Use clear confirmation toasts ("Punched in at 9:42 AM") using the project's existing toast pattern.
- Punch button asks no extra confirmation for Punch In; Punch Out shows a quick one-tap confirm. Disable the button with a clear reason while saving.
- Leave form: leave type chips, a date range picker (two native date inputs is fine), reason box, one Submit button. Show the number of days automatically.
- HR tables: search box, simple filters (month/date/status), sticky header, readable on tablet; on phones, tables become stacked cards. One primary action per screen (e.g. "Add Employee").
- Add Employee form: one clean single-column form with inline validation messages; after saving, show a success card ("Account created, password setup email sent to <email>").
- Every screen needs: skeleton loading, friendly empty state with an icon and one-line hint, and a clear error message with a Retry button.
- Accessible: proper labels, focus states, sufficient contrast, keyboard friendly.
- No technical terms, IDs or error codes shown to users (log them to the console instead).

## 9. Stages (stop and summarize after each)
1. Plan: list every file to change/create; list anything unclear.
2. Role + rules foundation: `hr_admin`, module IDs, permissions, rules helpers.
3. `employees` collection, `hrService.ts`, employee-creation flow (Section 4).
4. `/employee` route + login + access gate + dashboard + profile.
5. Attendance (employee punch + rules).
6. Leave (employee request + HR review).
7. HR admin screens + monthly CSV.
8. Design polish pass against Section 8A (dark + light theme, phone + laptop), then `npm run lint`, `npm run build`, manual rules checklist, regression check of `/`, `/admin`, `/employee`, refresh, back/forward, mobile.
9. Final report: files changed, commands actually run and results, rules to deploy, and any manual Firebase Console steps.

## 10. Firebase Console steps to mention at the end (do not assume done)
- Email/Password sign-in must be enabled (it already is for the website).
- Publish the updated `firestore.rules` and `firestore.indexes.json`.
- Add the app's domain to Authorized Domains so password-reset links work.
- Create the first HR Admin by adding an `admins/{uid}` record with role `hr_admin` from the Super Admin's Admin Users screen.

## 11. Optional small security fix (do as a separate, last step; ask me first)
`server.ts` `/api/admin/ai-limits` trusts the `x-admin-role` request header, so any signed-in user can send `x-admin-role: super_admin`. Fix without server credentials: after `verifyIdToken`, read `admins/{uid}` from Firestore via REST (`firestore.googleapis.com`, the named database from `firebase-applet-config.json`) using the caller's own ID token as the Bearer token (existing rules allow an admin to read their own record), then require `active == true && role == 'super_admin'`. Remove any use of the header for authorization. Do not change anything else in `server.ts`.

## Final instruction
Simple, beautiful, safe and working. Easy for a non-technical employee and HR person to use. Backward compatibility and security first. If something is missing or unclear, ask instead of guessing or inventing policies.
