
# BookSync — Cross-Platform Bookmark Synchronization App

> Plan created: 2026-05-31

---

## Context

Marko needs a freemium bookmark-sync product delivered as a **web-service application supported by
browser extensions**:

* The **web application** (which we build, control, host, and support) is the **central platform**.
  It owns the user experience, all data handling, account/auth, collections, sync and service logic,
  payments, and customer support. It runs in any modern browser on any OS (Windows, macOS, Linux,
  ChromeOS) — no native install required.
* The **browser extension** is the **browser-side selection tool**. Installed in any supported
  browser (Chrome, Brave, Firefox, Safari, Opera, Edge), it is used to **select and interact with
  content on web pages** — capturing the current page / selected links and reading the browser's
  bookmark tree — and hands that content to the web app. It is a companion to the web app, not a
  standalone product.

The product must sync bookmarks across all supported browsers, support named collections
(work, home, hobbies…), apply end-to-end encryption, and ship a clean modern UI with the latest
security practices. Monetisation: free up to 50 bookmarks / 2 browsers; €10 / $10 lifetime Premium
for unlimited access.

---

## 1. Product Name Suggestion

**"TagVault"** — connotes tagging, storage, and security.
Alternatives: `BookBridge`, `MarkSync`, `ClipStore`.

---

## 2. High-Level Architecture

The product is a **web-service application supported by browser extensions**. The web app is the
central platform; each extension is the browser-side selection tool that feeds content into it.

```
┌─────────────────────────────────────────────────────────────┐
│  Browser Extension — BROWSER-SIDE SELECTION TOOL            │
│  Installed in any supported browser (Chromium · FF · Safari)│
│  • Select & interact with content on web pages              │
│    (capture current page / selected links)                  │
│  • Read the browser bookmark tree; write back synced set    │
│  • Thin client — no service logic; defers to the web app    │
└──────────────────┬──────────────────────────────────────────┘
                   │ HTTPS (authenticated; E2EE payload)
┌──────────────────▼──────────────────────────────────────────┐
│  WEB APPLICATION — CENTRAL PLATFORM (we control & support)  │
│  React 19 SPA, served by us; runs in any browser, any OS    │
│  • Owns the user experience & all UI                        │
│  • Owns data handling: collections, bookmarks, sync state   │
│  • Owns service logic: freemium gates, import/export        │
│  • Account, support, billing surface                        │
│  • Client-side E2EE: derives vault key in-browser, encrypts │
│    before upload (zero-knowledge)                           │
└──────────────────┬──────────────────────────────────────────┘
                   │ REST/WebSocket + JWT
┌──────────────────▼──────────────────────────────────────────┐
│  Cloud Backend  (Node.js / NestJS  +  PostgreSQL + Redis)   │
│  • Auth service (Argon2 hashing, email OTP, refresh tokens) │
│  • Sync service (CRDT-based conflict resolution)            │
│  • Payments (Stripe)                                        │
│  • Zero-knowledge: server only stores encrypted blobs       │
└─────────────────────────────────────────────────────────────┘
```

**Roles at a glance:**

* **Web application (central platform):** the product. We build, host, control, and support it.
  It is the single place users manage their account and data, and where all service logic and the
  full user experience live.
* **Browser extension (selection tool):** a lightweight companion the user installs in any supported
  browser to select/capture content from web pages and to read/write the browser's bookmark tree. It
  carries no business logic of its own and always defers to the web app for data control and service
  delivery.

---

## 3. Tech Stack — Rationale

| Layer             | Technology                                                                                                                              | Why                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Web app (central platform) | **React 19 + Vite + Tailwind CSS v4 + shadcn/ui** (SPA/PWA we host)                                                     | Central platform — owns UX, data handling, and service logic; runs in any browser, any OS; modern, accessible, dark/light modes |
| Browser extension (selection tool) | **WXT framework** (Manifest v3)                                                                                 | One codebase → Chrome/Brave/Edge/Opera/Firefox; Safari via `xcrun safari-web-extension-converter`. Thin client: selects page content + reads/writes bookmark tree, talks to the web app |
| Backend language  | **Node.js 22 LTS / NestJS**                                                                                                       | TypeScript, decorator-based, easy team hiring                                                        |
| Database          | **PostgreSQL 17** (user/account data) + **Redis 7** (sessions, rate-limit)                                                  | Battle-tested; native JSON operators                                                                 |
| Client-side crypto store | **IndexedDB + Web Crypto / libsodium-wasm** (in the web app)                                                              | Holds the derived vault key + decrypted working set in-browser; encryption happens client-side before upload (zero-knowledge) |
| Auth              | **Argon2id** (passwords) · **TOTP/OTP** (email verify) · **JWT RS256** (access) + **rotating refresh tokens** | OWASP-recommended 2026                                                                               |
| E2EE              | **XChaCha20-Poly1305** (libsodium / tweetnacl-js)                                                                                 | Faster than AES-GCM on devices without AES-NI; authenticated encryption                              |
| Key derivation    | **Argon2id** (client-side, from master password → vault key)                                                                     | Zero-knowledge: server never sees plaintext or vault key                                             |
| Payments          | **Stripe** (one-time Lifetime payment product)                                                                                    | 50+ currencies; handles EU tax/VAT automatically                                                     |
| Email             | **Resend.com** or **AWS SES**                                                                                               | Transactional emails, delivery tracking                                                              |
| Object storage    | **Cloudflare R2** (export files)                                                                                                  | S3-compatible, no egress fees                                                                        |

---

## 4. Browser Support Matrix

| Browser | Extension Base       | Notes                                                                              |
| ------- | -------------------- | ---------------------------------------------------------------------------------- |
| Chrome  | Chromium MV3         | Primary development target                                                         |
| Brave   | Chromium MV3         | Same binary as Chrome extension                                                    |
| Edge    | Chromium MV3         | Same binary; publish to Edge Add-ons store                                         |
| Opera   | Chromium MV3         | Same binary; publish to Opera Add-ons store                                        |
| Firefox | WebExtensions MV3    | Separate build via WXT (95% shared code)                                           |
| Safari  | Safari Web Extension | Converted from Chromium build via Xcode; requires Apple Developer account ($99/yr) |

---

## 5. Security Design (latest standards, 2026)

### 5.1 Zero-Knowledge Encryption

* Master password **never leaves the device** — it derives the vault key client-side using Argon2id
  (m=64MB, t=3, p=4)
* Vault key encrypts all bookmark data with XChaCha20-Poly1305 before any upload
* Server stores only **encrypted blobs** — a DB breach exposes nothing readable

### 5.2 Account Security

| Feature                | Implementation                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------- |
| Password storage       | Argon2id, server-side, separate from vault key                                      |
| Email verification     | 6-digit OTP, 15-min expiry, max 5 attempts                                          |
| Password reset         | Only for**active, non-suspended** accounts; invalidates all sessions          |
| Session tokens         | JWT RS256 access token (15 min) + opaque refresh token (30 days, rotation on use)   |
| Brute-force protection | Redis-backed rate limiter: 5 failed logins → 15-min lockout; CAPTCHA after 3       |
| Transport              | TLS 1.3 only; HSTS preload; Certificate Transparency monitoring                     |
| Headers                | CSP, X-Frame-Options, CORP, COEP on all API responses                               |
| Secrets                | All secrets in environment variables; never in code; rotated via CI secrets manager |

### 5.3 Account Management

* Change password: requires current password + re-encrypts vault key
* Change email: sends OTP to **new** address; old address notified; 48h undo window
* Change phone: stored but not verified until Phase 2 (Twilio SMS)
* Suspend/ban: password reset blocked; login blocked; user notified with reason

---

## 6. Core Features — Functional Spec

> **Terminology:** throughout this plan a **Collection** and a **Space** are the same thing.
> The UI label is "Collection"; "Space" is the legacy internal name. They are used interchangeably below.

### 6.1 Bookmark Collections ("Spaces")

* Each bookmark belongs to one or more  **Collections** : Work, Home, Hobbies, Travel, etc.
* User creates custom Collections with name + icon + color
* Collections are private by default; shareable via invite link (Premium)

### 6.2 Sync Logic

* **CRDT (Conflict-free Replicated Data Types)** — last-write-wins per bookmark ID
* The **web app is the source of truth**; each browser extension is a sync endpoint that pushes
  selected content up and pulls the synced set back down
* Sync triggered: on web-app load, on browser bookmark change (via extension event), when the user
  selects content in the extension, on demand
* Offline: changes queued locally (web app and extension), pushed on reconnect

### 6.3 Freemium Enforcement

| Limit              | Free | Premium                      |
| ------------------ | ---- | ---------------------------- |
| Bookmarks          | 50   | Unlimited                    |
| Connected browsers | 2    | Unlimited                    |
| Spaces             | 3    | Unlimited                    |
| Export (HTML/JSON) | —   | ✓                           |
| Sharing Spaces     | —   | ✓                           |
| Price              | €0  | €10 / $10 one-time lifetime |

Enforcement is **both client-side** (UX gate) and **server-side** (API rejects over-limit writes).

### 6.4 Import / Export

* Import from browser bookmark HTML export
* Export to standard Netscape HTML format (compatible with all browsers)
* Export to JSON

### 6.5 Collection-Scoped Bookmark Manager

The bookmark manager **lives in the web app** (the central platform) and **operates per Collection** —
it is never a flat global list. The user always works inside the context of one selected Collection,
and a dedicated management layer lets them move bookmarks between Collections. The browser extension
contributes content into this manager (selecting page content / reading the bookmark tree) and applies
the synced result back to the browser, but the management UX and logic stay in the web app.

**Core principle:** *one Collection = one syncable unit.* The user picks which Collection is active,
and that Collection (and only that Collection) is what syncs into the connected browser(s).

**Management operations (per Collection):**

| Operation  | Behaviour                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| **Sort**   | Reorder bookmarks within a Collection (manual drag, or by title / date added / domain / last-visited). Sort order persisted per Collection. |
| **Copy**   | Copy one or more bookmarks **from one Collection into another** (the original stays in place — a new membership row is created in the target). |
| **Move**   | Like Copy, but removes the membership from the source Collection.                                      |
| **Create** | Create a new bookmark directly inside the active Collection (URL + title + optional tags/notes).       |
| **Delete** | Remove a bookmark from a Collection (soft-delete — see §6.6). Deleting the last membership soft-deletes the bookmark itself. |

**Cross-collection workflow:**

* A multi-select toolbar exposes **Copy to…**, **Move to…**, and **Delete** for batched bookmarks.
* A "switcher" in the sidebar selects the **active Collection**; the manager view and the browser-sync
  target both follow that selection.
* Because a bookmark can belong to many Collections (many-to-many via `bookmark_collections`),
  "Copy to another Collection" just adds a membership row — the bookmark record is shared, not duplicated.

**Per-Collection browser sync:**

* In the web app, the user explicitly chooses **which Collection syncs to which browser** (e.g.
  *Work* → Chrome work profile, *Home* → Brave). This mapping lives in the `collection_sync_targets` table.
* The extension installed in each browser reads that mapping and reads into / writes back from the
  browser bookmark tree accordingly, so a single browser can mirror different Collections at different
  times, and different browsers can each hold a different Collection.
* This makes the "sync the selected Collection into any browser" behaviour explicit and predictable —
  no accidental merge of unrelated Collections into one browser's bookmark bar.

### 6.6 Soft-Delete & Audit Policy (applies to ALL tables)

* **Deletes are always soft.** No row is ever physically removed by normal application logic.
  A delete sets `DeletedAt` to the current timestamp; all queries filter `WHERE DeletedAt IS NULL` by default.
* **Every table carries three audit columns:**
  * `CreatedAt` — set on insert, never changed.
  * `UpdatedAt` — set on insert and bumped on every update.
  * `DeletedAt` — `NULL` while active; set to the delete timestamp when soft-deleted (restore = set back to `NULL`).
* Hard deletion happens **only** via a background GDPR/retention job (e.g. purge rows soft-deleted > 90 days,
  or on a verified account-erasure request — see §11). This is the single exception to "soft-delete only".
* Restore / trash UX: soft-deleted bookmarks and Collections appear in a **Trash** view and can be restored
  until the retention purge runs.

### 6.7 Link Validation & Favicon Management (from the web app)

Both run **from the web app** (the central platform). Because the design is zero-knowledge
(§5.1 — the server only ever holds encrypted blobs and cannot read URLs), these checks execute
**client-side in the web app**, which holds the decrypted working set; results are written back into
the bookmark's encrypted payload on the next sync. The extension may assist when a check needs the
browser's own context (cookies/session for a logged-in page).

**Check bookmark validity (dead-link detection):**

* Validate a **single** bookmark or **bulk-validate** a whole Collection / multi-selection.
* For each URL the web app issues a reachability check (HEAD, falling back to a ranged GET) and records:
  * `valid` (2xx), `redirected` (3xx — offer to update to the final URL), `broken` (4xx/5xx/DNS/timeout).
* Each bookmark shows a **health badge** (OK / redirected / broken) and a `last_checked_at` timestamp.
* Broken links can be filtered into a view for quick triage (fix, replace, or soft-delete per §6.6).
* Bulk validation runs in a throttled background queue (rate-limited per host) with a progress indicator.

**Bulk update favicons from the web:**

* **Refresh icons** for a single bookmark, a Collection, or a multi-selection in one action.
* The web app fetches each site's favicon from the web (favicon/`apple-touch-icon`/manifest icon, or a
  favicon resolver as fallback), normalises it, and stores it with the bookmark.
* Used to backfill missing icons and replace stale/changed ones; also offered automatically when a
  validity check detects a redirect.
* Same throttled, rate-limited background queue as validation, with progress + a per-item result.

Both actions are exposed in the §6.5 multi-select toolbar (**Validate**, **Refresh icons**) so they
work across the manager's per-Collection selections.

---

## 7. Data Model & Database Schema

> **Global rule:** *every* table below includes the three audit columns and is **soft-delete only**
> (see §6.6). They are listed once here and assumed present on every table to avoid repetition:
>
> | Column      | Type          | Notes                                              |
> | ----------- | ------------- | -------------------------------------------------- |
> | `CreatedAt` | `timestamptz` | `NOT NULL DEFAULT now()`; never updated            |
> | `UpdatedAt` | `timestamptz` | `NOT NULL DEFAULT now()`; bumped on every UPDATE (trigger) |
> | `DeletedAt` | `timestamptz` | `NULL` = active; non-null = soft-deleted           |
>
> A partial index `WHERE DeletedAt IS NULL` backs the default "active rows" queries on each table.

### 7.1 Tables

| Table                     | Purpose                                                | Key Columns (besides audit columns)                                                                 |
| ------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `users`                   | Account + auth                                          | `id (uuid pk)`, `email (unique)`, `password_hash (argon2id)`, `email_verified`, `status (active/suspended/banned)`, `plan (free/premium)`, `phone` |
| `vault_keys`              | Per-user wrapped vault key (zero-knowledge)            | `id`, `user_id (fk)`, `wrapped_key (encrypted blob)`, `kdf_params`                                  |
| `sessions`                | Refresh-token sessions                                  | `id`, `user_id (fk)`, `refresh_token_hash`, `expires_at`, `revoked_at`, `device_label`             |
| `email_otps`              | OTP codes for verify / reset                            | `id`, `user_id (fk)`, `code_hash`, `purpose`, `expires_at`, `attempts`                              |
| `collections`             | Collections / Spaces                                    | `id`, `user_id (fk)`, `name`, `icon`, `color`, `sort_order`                                         |
| `bookmarks`               | Bookmark records (encrypted payload)                    | `id`, `user_id (fk)`, `encrypted_payload (XChaCha20 — URL, title, **favicon**, **health status**)`, `url_hash (for dedupe)`, `last_visited_at`, `last_checked_at` (link-validity check, §6.7) |
| `bookmark_collections`    | **Many-to-many** bookmark ↔ collection membership      | `id`, `bookmark_id (fk)`, `collection_id (fk)`, `sort_order` *(drives per-collection Sort, §6.5)*   |
| `collection_sync_targets` | Which Collection syncs to which browser/profile        | `id`, `collection_id (fk)`, `browser` (chrome/brave/…), `profile_label`, `is_active`               |
| `devices`                 | Connected browsers/devices (freemium limit = 2 free)   | `id`, `user_id (fk)`, `kind` (extension/web), `browser`, `last_seen_at`                              |
| `sync_log`                | CRDT op log for conflict resolution / replay           | `id`, `user_id (fk)`, `entity_type`, `entity_id`, `op`, `lamport_ts`                                |
| `payments`                | Stripe lifetime purchases                               | `id`, `user_id (fk)`, `stripe_payment_id`, `amount`, `currency`, `status`                           |
| `audit_events`            | Security/account events (login, suspend, email change) | `id`, `user_id (fk)`, `event_type`, `ip`, `user_agent`, `detail (jsonb)`                            |

### 7.2 Notes

* `bookmark_collections` is the join table that makes Copy/Move between Collections cheap (§6.5):
  copying is one new row; moving is one updated `collection_id`; deleting from a Collection soft-deletes
  the membership row, and the parent `bookmark` is soft-deleted only when it has no remaining active memberships.
* Soft-deleting a `collection` cascades to soft-deleting its `bookmark_collections` rows (not the shared
  `bookmarks`, which may live in other Collections).
* `sync_log` rows are retained (soft-delete + retention purge) so offline devices can replay missed ops.

---

## 8. Hosting & Infrastructure

### Recommended: **Cloudflare-fronted AWS (eu-central-1 / Frankfurt)**

```
Internet → Cloudflare (DDoS, WAF, CDN) → AWS eu-central-1
                                            ├── ECS Fargate (NestJS API, auto-scale)
                                            ├── RDS PostgreSQL 17 (Multi-AZ)
                                            ├── ElastiCache Redis 7 (cluster)
                                            ├── S3 / Cloudflare R2 (exports)
                                            └── SES / Resend (email)
```

**Why Frankfurt (eu-central-1)?**

* GDPR compliance by default (Marko is EU-based, IB-IT Datacenter GmbH context)
* Low latency to DE/AT/CH/RS/HR/SI
* AWS Frankfurt is one of the most redundant regions in Europe

**Cost estimate (small scale, <1,000 users):**

| Service                               | Monthly ~€        |
| ------------------------------------- | ------------------ |
| ECS Fargate (1 task, 0.5 vCPU / 1 GB) | ~12                |
| RDS t4g.micro Multi-AZ                | ~25                |
| ElastiCache t4g.micro                 | ~14                |
| Cloudflare Pro (WAF + CDN)            | ~20                |
| SES / Resend                          | ~2                 |
| **Total**                       | **~€73/mo** |

Scales horizontally via ECS; add read replicas on RDS when needed.

### Simpler alternative for MVP: **Railway.app + Cloudflare**

* Zero DevOps: push to git → deploy
* PostgreSQL + Redis built-in
* ~$20/mo for MVP
* Migrate to AWS when needed

---

## 9. Design System

* **Color palette** : Deep navy `#0F172A` + Accent indigo `#6366F1` + Success emerald `#10B981`
* **Typography** : Inter Variable (UI) + JetBrains Mono (URLs)
* **Components** : shadcn/ui v2 (Radix primitives, fully accessible)
* **Dark/Light/System** : follows OS preference, toggle in the web app
* **Sidebar nav** (web app) : Collections list + All Bookmarks + Settings + Sync status indicator
* **Onboarding** : 3-step wizard — create account in the web app → install the browser extension →
  select/import first bookmarks

---

## 10. Development Phases

### Phase 1 — MVP (web app + Chromium extension)

1. Backend: auth (register, login, email verify, password reset), bookmark CRUD API
2. Web application (central platform): account, client-side vault, sync, Collections UI, manager
3. Chrome/Edge extension (selection tool): select page content + read bookmarks, push to the web app's API
4. Freemium limits enforced (client-side gate in web app + server-side)
5. Stripe lifetime payment

### Phase 2

* Firefox extension
* Safari extension (requires Apple Dev account)
* Phone number verification (Twilio)
* Space sharing

### Phase 3

* Mobile apps (React Native) — sync-only, read bookmarks from cloud
* Browser history import
* AI-powered auto-tagging (Claude API)

---

## 11. Distribution

The web application is the central platform and needs **no install** — users just open it in any
browser at our domain. Only the browser extensions are distributed through stores.

| Component                       | Channel                                                                |
| ------------------------------- | ---------------------------------------------------------------------- |
| Web application (central)       | Hosted by us at `app.<domain>` (Cloudflare + AWS); PWA-installable, auto-updates on deploy |
| Extension — Chrome/Brave/Edge/Opera | Chrome Web Store (single listing covers all Chromium browsers)     |
| Extension — Firefox             | addons.mozilla.org                                                     |
| Extension — Safari              | Mac App Store (Safari Web Extension; requires Apple Developer account) |

---

## 12. Legal & Compliance

* **GDPR** : Privacy Policy + Data Processing Agreement; right to erasure. Note: erasure is the one case
  that bypasses soft-delete (§6.6) — a verified deletion request triggers the hard-delete/purge job that
  physically removes all of the user's rows.
* **Terms of Service** : defines suspension criteria
* **VAT** : Stripe Tax handles EU VAT automatically for €10 purchases
* **Cookie policy** : the web app uses only essential cookies (session/auth); the extension stores no
  tracking cookies

---

## 13. Verification / Testing Plan

1. Open the web app in Chrome, Firefox, and Safari → verify it loads and account login works on each
2. Install the Chrome extension → select content on a page / read bookmarks → verify it appears in the web app
3. Add 51 bookmarks as free user → verify API rejects the 51st
4. Pay €10 via Stripe test card → verify Premium unlocked
5. Change email → verify OTP flow and old-email notification
6. Suspend account → verify password reset is blocked
7. Verify all bookmark data is XChaCha20-encrypted in the DB (read raw blob)
8. Verify HTTPS TLS 1.3 via `testssl.sh` against API endpoint
9. **Soft-delete:** delete a bookmark → verify the row still exists with `DeletedAt` set and is hidden
   from normal queries; restore it from Trash → verify `DeletedAt` back to `NULL`
10. **Audit columns:** insert + update a row → verify `CreatedAt` unchanged and `UpdatedAt` advanced
11. **Per-collection manager:** Copy a bookmark from Collection A to B → verify it appears in both and a
    new `bookmark_collections` row exists; Move it → verify it leaves A; re-sort within a Collection →
    verify `sort_order` persists
12. **Per-collection sync:** map Collection *Work* → Chrome and *Home* → Brave → verify each browser's
    bookmark bar mirrors only its assigned Collection; switch the active Collection → verify the synced
    set changes accordingly
13. **Link validation:** add a known-good, a redirecting, and a dead URL → run bulk-validate on the
    Collection → verify health badges show OK / redirected / broken and `last_checked_at` updates
14. **Bulk favicon refresh:** clear icons on a multi-selection → run **Refresh icons** → verify each
    bookmark gets its current favicon and the result persists after sync
