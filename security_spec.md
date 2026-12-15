# Security Specification (Dhanexa Technologies — Role-Based Admin Upgrade)

## 1. Data Invariants
1. **No Hardcoded Admin Emails**: Admin access is governed exclusively by `admins/{uid}` (`active == true` and `role in ['super_admin', 'sales_admin', 'content_admin']`).
2. **One-Time Atomic Bootstrap**: The first `super_admin` document in `admins/{uid}` can only be created when `settings/bootstrap` does not yet exist, and must atomically create `settings/bootstrap` in the same batch (`existsAfter`). Once initialized, self-promotion is permanently blocked.
3. **Immutable User Role & Ownership**: Regular users cannot modify `role`, `active`, `deletedAt`, `uid`, `email`, or `createdAt` in `users/{userId}`. New user documents must carry `role == 'user'` and `active == true`.
4. **Lead & Partner Creation Guard**: On create in `leads` and `partners`, `status` must strictly equal `'new'`, and `userId` must match `request.auth.uid` (when authenticated) or `''` (when submitted anonymously from public forms).
5. **Role Segmentation**:
   - `super_admin`: Full access across all collections (`admins`, `users`, `leads`, `partners`, `services`, `portfolio`, `media`, `settings`, `activity_logs`).
   - `sales_admin`: Full CRM access to `leads` and `partners`, read-only access to `users`, `services`, `portfolio`, `settings/site`, and ability to append `activity_logs`.
   - `content_admin`: Full CMS access to `services`, `portfolio`, `settings/site`, and `media` moderation, plus append-only `activity_logs`.
6. **Append-Only Audit Trail**: `activity_logs` allows `create` by active admins (`actorUid == request.auth.uid`) and forbids all `update` and `delete` operations.
7. **Media Ownership & Limits**: `media` records require authenticated ownership on create; admins (`super_admin` or `content_admin`) can inspect and moderate/delete records.

## 2. "Dirty Dozen" Security Test Payloads (Must Return `PERMISSION_DENIED`)
1. Regular user updates `/users/{uid}` with `{ "role": "super_admin" }` -> **DENIED** (`affectedKeys` excludes `role`).
2. Regular user creates `/users/{uid}` with `{ "role": "super_admin", "active": true }` -> **DENIED** (`role == 'user'` enforced).
3. Unauthenticated or regular user creates `/admins/{uid}` after `settings/bootstrap` exists -> **DENIED**.
4. `sales_admin` updates or deletes `/admins/{otherUid}` -> **DENIED** (`isSuperAdmin()` required).
5. Visitor creates `/leads/{id}` with `{ "status": "closed" }` -> **DENIED** (`status == 'new'` enforced on create).
6. Signed-in user A creates `/leads/{id}` with `{ "userId": "userB_uid" }` -> **DENIED** (`userId == request.auth.uid`).
7. Visitor creates `/partners/{id}` with `{ "status": "partnered" }` -> **DENIED** (`status == 'new'` enforced).
8. `content_admin` reads `/leads/{id}` or updates `/leads/{id}` -> **DENIED** (`isSalesAdmin()` required).
9. `sales_admin` updates `/services/{id}` or `/portfolio/{id}` -> **DENIED** (`isContentAdmin()` required).
10. `sales_admin` updates `/users/{uid}` to `{ "active": false }` -> **DENIED** (`users` is read-only for `sales_admin`).
11. Any admin attempts `updateDoc` or `deleteDoc` on `/activity_logs/{logId}` -> **DENIED** (`allow update, delete: if false`).
12. `sales_admin` writes `/activity_logs/{logId}` spoofing `{ "actorUid": "other_admin_uid" }` -> **DENIED** (`actorUid == request.auth.uid` enforced).
