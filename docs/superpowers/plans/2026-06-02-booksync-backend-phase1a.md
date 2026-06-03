# BookSync Backend (Phase 1A) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the BookSync REST API (NestJS + Prisma + Postgres + Redis) with auth, E2EE vault key storage, collection-scoped bookmark CRUD, per-collection CRDT sync, freemium gates, and Stripe lifetime payment.

**Architecture:** pnpm + Turborepo monorepo. `apps/api` is a NestJS app organized by feature module (auth, users, vault, collections, bookmarks, sync, devices, payments). Prisma is the single source of truth for the Postgres schema. Redis backs sessions and rate limiting. Local dev uses Docker Compose for data layer; production runs on Rocky Linux 10 with Docker Compose + Nginx + Let's Encrypt.

**Tech Stack:** Node.js 22 LTS, TypeScript 5.6, NestJS 10, Prisma 5, PostgreSQL 17, Redis 7, Jest, Supertest, Argon2, jose (JWT), Stripe SDK, Resend, libsodium-wrappers (for `packages/crypto`).

---

## Spec Reference

This plan implements `docs/superpowers/specs/2026-06-02-booksync-backend-design.md`. Read it before starting.

## Milestones

1. **Foundation** (Tasks 1–10): monorepo, NestJS scaffold, Prisma, Docker, test infra
2. **Auth** (Tasks 11–18): register, OTP verify, login, refresh, logout, password reset, rate limiting
3. **User account** (Tasks 19–23): profile, change password/email, GDPR soft-erasure
4. **Vault + Crypto package** (Tasks 24–25)
5. **Collections + Sync Targets** (Tasks 26–29)
6. **Bookmarks** (Tasks 30–34)
7. **Devices + Freemium service** (Tasks 35–37)
8. **Sync (CRDT, per-collection)** (Tasks 38–40)
9. **Payments (Stripe)** (Tasks 41–43)
10. **Deployment (Docker + Nginx + CI/CD)** (Tasks 44–47)

---

## Conventions Used in This Plan

- All commands run from the monorepo root unless noted.
- All TypeScript files use ESM (`"type": "module"` is NOT used — NestJS uses CommonJS via `ts-node`; Prisma client generated as CommonJS).
- Test files live next to source (`*.spec.ts`) for unit tests and in `apps/api/test/` for e2e/integration tests.
- Every task ends with a commit. Commit messages follow Conventional Commits (`feat:`, `chore:`, `test:`, `fix:`).
- "Run and verify" steps mean run the command and confirm the expec
- ted output before moving on.

---

## Milestone 1 — Foundation

### Task 1: Initialize the monorepo

**Files:**

- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `turbo.json`
- Create: `.gitignore`
- Create: `.nvmrc`
- Create: `tsconfig.base.json`

- [ ] **Step 1: Add `.nvmrc`**

```
22
```

- [ ] **Step 2: Create root `package.json`**

```json
{
  "name": "booksync",
  "private": true,
  "version": "0.0.0",
  "packageManager": "pnpm@9.12.0",
  "engines": { "node": ">=22.0.0" },
  "scripts": {
    "build": "turbo run build",
    "dev": "turbo run dev",
    "test": "turbo run test",
    "test:integration": "turbo run test:integration",
    "lint": "turbo run lint",
    "typecheck": "turbo run typecheck"
  },
  "devDependencies": {
    "turbo": "^2.1.0",
    "typescript": "^5.6.0"
  }
}
```

- [ ] **Step 3: Create `pnpm-workspace.yaml`**

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

- [ ] **Step 4: Create `turbo.json`**

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    },
    "test": {
      "dependsOn": ["^build"],
      "outputs": []
    },
    "test:integration": {
      "dependsOn": ["^build"],
      "outputs": [],
      "cache": false
    },
    "lint": { "outputs": [] },
    "typecheck": { "dependsOn": ["^build"], "outputs": [] }
  }
}
```

- [ ] **Step 5: Create `tsconfig.base.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "sourceMap": true,
    "incremental": true
  }
}
```

- [ ] **Step 6: Create `.gitignore`**

```
node_modules
dist
.turbo
.env
.env.local
.env.prod
*.tsbuildinfo
coverage
```

- [ ] **Step 7: Install deps**

Run: `pnpm install`
Expected: Lockfile created, no errors.

- [ ] **Step 8: Commit**

```bash
git add .nvmrc package.json pnpm-workspace.yaml turbo.json tsconfig.base.json .gitignore pnpm-lock.yaml
git commit -m "chore: initialize pnpm + turborepo monorepo"
```

---

### Task 2: Scaffold `packages/shared`

**Files:**

- Create: `packages/shared/package.json`
- Create: `packages/shared/tsconfig.json`
- Create: `packages/shared/src/index.ts`

- [ ] **Step 1: Create `packages/shared/package.json`**

```json
{
  "name": "@booksync/shared",
  "version": "0.0.0",
  "private": true,
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "typecheck": "tsc -p tsconfig.json --noEmit"
  },
  "dependencies": {
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "typescript": "^5.6.0"
  }
}
```

- [ ] **Step 2: Create `packages/shared/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Create `packages/shared/src/index.ts`**

```ts
export const SHARED_PACKAGE_VERSION = "0.0.0";
```

- [ ] **Step 4: Install + build**

Run: `pnpm install && pnpm --filter @booksync/shared build`
Expected: `packages/shared/dist/index.js` exists.

- [ ] **Step 5: Commit**

```bash
git add packages/shared
git commit -m "chore: scaffold @booksync/shared package"
```

---

### Task 3: Scaffold `packages/crypto`

**Files:**

- Create: `packages/crypto/package.json`
- Create: `packages/crypto/tsconfig.json`
- Create: `packages/crypto/src/index.ts`

- [ ] **Step 1: Create `packages/crypto/package.json`**

```json
{
  "name": "@booksync/crypto",
  "version": "0.0.0",
  "private": true,
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "jest",
    "typecheck": "tsc -p tsconfig.json --noEmit"
  },
  "dependencies": {
    "libsodium-wrappers": "^0.7.13"
  },
  "devDependencies": {
    "@types/libsodium-wrappers": "^0.7.14",
    "@types/jest": "^29.5.13",
    "jest": "^29.7.0",
    "ts-jest": "^29.2.5",
    "typescript": "^5.6.0"
  }
}
```

- [ ] **Step 2: Create `packages/crypto/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Create `packages/crypto/src/index.ts`**

```ts
export const CRYPTO_PACKAGE_VERSION = "0.0.0";
```

- [ ] **Step 4: Install + build**

Run: `pnpm install && pnpm --filter @booksync/crypto build`
Expected: `packages/crypto/dist/index.js` exists.

- [ ] **Step 5: Commit**

```bash
git add packages/crypto
git commit -m "chore: scaffold @booksync/crypto package"
```

---

### Task 4: Scaffold the NestJS API app

**Files:**

- Create: `apps/api/package.json`
- Create: `apps/api/tsconfig.json`
- Create: `apps/api/tsconfig.build.json`
- Create: `apps/api/nest-cli.json`
- Create: `apps/api/src/main.ts`
- Create: `apps/api/src/app.module.ts`
- Create: `apps/api/src/app.controller.ts`

- [ ] **Step 1: Create `apps/api/package.json`**

```json
{
  "name": "@booksync/api",
  "version": "0.0.0",
  "private": true,
  "scripts": {
    "build": "nest build",
    "dev": "nest start --watch",
    "start": "node dist/main.js",
    "test": "jest",
    "test:integration": "jest --config jest.integration.config.cjs --runInBand",
    "typecheck": "tsc --noEmit",
    "lint": "eslint \"{src,test}/**/*.ts\""
  },
  "dependencies": {
    "@nestjs/common": "^10.4.4",
    "@nestjs/core": "^10.4.4",
    "@nestjs/platform-express": "^10.4.4",
    "@booksync/shared": "workspace:*",
    "@booksync/crypto": "workspace:*",
    "reflect-metadata": "^0.2.2",
    "rxjs": "^7.8.1"
  },
  "devDependencies": {
    "@nestjs/cli": "^10.4.5",
    "@nestjs/schematics": "^10.1.4",
    "@nestjs/testing": "^10.4.4",
    "@types/express": "^5.0.0",
    "@types/jest": "^29.5.13",
    "@types/node": "^22.7.4",
    "@types/supertest": "^6.0.2",
    "jest": "^29.7.0",
    "supertest": "^7.0.0",
    "ts-jest": "^29.2.5",
    "ts-node": "^10.9.2",
    "tsconfig-paths": "^4.2.0",
    "typescript": "^5.6.0"
  }
}
```

- [ ] **Step 2: Create `apps/api/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "module": "CommonJS",
    "moduleResolution": "Node",
    "outDir": "./dist",
    "rootDir": "./src",
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "baseUrl": "./",
    "paths": { "@/*": ["src/*"] }
  },
  "include": ["src/**/*", "test/**/*"]
}
```

- [ ] **Step 3: Create `apps/api/tsconfig.build.json`**

```json
{
  "extends": "./tsconfig.json",
  "exclude": ["node_modules", "test", "dist", "**/*.spec.ts"]
}
```

- [ ] **Step 4: Create `apps/api/nest-cli.json`**

```json
{
  "$schema": "https://json.schemastore.org/nest-cli",
  "collection": "@nestjs/schematics",
  "sourceRoot": "src",
  "compilerOptions": { "deleteOutDir": true }
}
```

- [ ] **Step 5: Create `apps/api/src/app.controller.ts`**

```ts
import { Controller, Get } from "@nestjs/common";

@Controller()
export class AppController {
  @Get("/health")
  health(): { status: "ok" } {
    return { status: "ok" };
  }
}
```

- [ ] **Step 6: Create `apps/api/src/app.module.ts`**

```ts
import { Module } from "@nestjs/common";
import { AppController } from "./app.controller";

@Module({
  controllers: [AppController],
})
export class AppModule {}
```

- [ ] **Step 7: Create `apps/api/src/main.ts`**

```ts
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix("api/v1");
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
}

void bootstrap();
```

- [ ] **Step 8: Install + build + smoke test**

Run: `pnpm install && pnpm --filter @booksync/api build && pnpm --filter @booksync/api start &`
Then: `sleep 2 && curl -s http://localhost:3000/api/v1/health`
Expected: `{"status":"ok"}`
Then: kill the background process.

- [ ] **Step 9: Commit**

```bash
git add apps/api pnpm-lock.yaml
git commit -m "feat(api): scaffold NestJS app with /health endpoint"
```

---

### Task 5: Add Docker Compose for local dev (Postgres + Redis)

**Files:**

- Create: `docker-compose.yml`

- [ ] **Step 1: Create `docker-compose.yml`**

```yaml
services:
  postgres:
    image: postgres:17-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: booksync
      POSTGRES_PASSWORD: booksync_dev
      POSTGRES_DB: booksync
    ports:
      - "5432:5432"
    volumes:
      - booksync_pg_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U booksync -d booksync"]
      interval: 5s
      timeout: 3s
      retries: 10

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    ports:
      - "6379:6379"
    volumes:
      - booksync_redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10

volumes:
  booksync_pg_data:
  booksync_redis_data:
```

- [ ] **Step 2: Bring it up**

Run: `docker compose up -d`
Then: `docker compose ps`
Expected: `postgres` and `redis` both `healthy`.

- [ ] **Step 3: Verify connectivity**

Run: `docker compose exec postgres psql -U booksync -d booksync -c "SELECT 1;"`
Expected: returns `1`.

Run: `docker compose exec redis redis-cli ping`
Expected: `PONG`.

- [ ] **Step 4: Commit**

```bash
git add docker-compose.yml
git commit -m "chore: add Docker Compose for local Postgres + Redis"
```

---

### Task 6: Add Prisma with the full schema

**Files:**
- Create: `apps/api/prisma/schema.prisma`
- Modify: `apps/api/package.json` (add Prisma deps + scripts)
- Create: `apps/api/.env` (gitignored)
- Create: `apps/api/.env.example`

- [ ] **Step 1: Install Prisma**

Run: `pnpm --filter @booksync/api add prisma@^5.20.0 @prisma/client@^5.20.0`

- [ ] **Step 2: Add Prisma scripts to `apps/api/package.json`** (inside `"scripts"`)

```json
"prisma:generate": "prisma generate",
"prisma:migrate": "prisma migrate dev",
"prisma:deploy": "prisma migrate deploy"
```

- [ ] **Step 3: Create `apps/api/.env.example`**

```
DATABASE_URL="postgresql://booksync:booksync_dev@localhost:5432/booksync?schema=public"
REDIS_URL="redis://localhost:6379"
JWT_PRIVATE_KEY=""
JWT_PUBLIC_KEY=""
ARGON2_PEPPER=""
STRIPE_SECRET_KEY=""
STRIPE_WEBHOOK_SECRET=""
STRIPE_PRICE_ID=""
RESEND_API_KEY=""
APP_URL="http://localhost:5173"
PORT=3000
NODE_ENV=development
```

- [ ] **Step 4: Create `apps/api/.env`**

Copy `apps/api/.env.example`. Fill `DATABASE_URL` and `REDIS_URL` with the localhost values; leave secrets empty for now.

- [ ] **Step 5: Create `apps/api/prisma/schema.prisma`**

```prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql"; url = env("DATABASE_URL") }

enum UserStatus { ACTIVE SUSPENDED BANNED }
enum UserPlan { FREE PREMIUM }
enum OtpPurpose { EMAIL_VERIFY PASSWORD_RESET EMAIL_CHANGE }
enum DeviceKind { EXTENSION WEB }
enum Browser { CHROME BRAVE EDGE OPERA FIREFOX SAFARI }
enum PaymentStatus { PENDING COMPLETED REFUNDED }
enum SyncEntityType { BOOKMARK COLLECTION BOOKMARK_COLLECTION }
enum SyncOp { CREATE UPDATE DELETE }

model User {
  id            String     @id @default(uuid()) @db.Uuid
  email         String     @unique
  passwordHash  String     @map("password_hash")
  emailVerified Boolean    @default(false) @map("email_verified")
  status        UserStatus @default(ACTIVE)
  plan          UserPlan   @default(FREE)
  phone         String?
  createdAt     DateTime   @default(now()) @map("created_at")
  updatedAt     DateTime   @updatedAt @map("updated_at")
  deletedAt     DateTime?  @map("deleted_at")
  vaultKey      VaultKey?
  sessions      Session[]
  emailOtps     EmailOtp[]
  collections   Collection[]
  bookmarks     Bookmark[]
  devices       Device[]
  payments      Payment[]
  auditEvents   AuditEvent[]
  syncLogs      SyncLog[]
  @@index([deletedAt])
  @@map("users")
}

model VaultKey {
  id         String    @id @default(uuid()) @db.Uuid
  userId     String    @unique @map("user_id") @db.Uuid
  wrappedKey String    @map("wrapped_key")
  kdfParams  Json      @map("kdf_params")
  createdAt  DateTime  @default(now()) @map("created_at")
  updatedAt  DateTime  @updatedAt @map("updated_at")
  deletedAt  DateTime? @map("deleted_at")
  user       User      @relation(fields: [userId], references: [id])
  @@map("vault_keys")
}

model Session {
  id               String    @id @default(uuid()) @db.Uuid
  userId           String    @map("user_id") @db.Uuid
  refreshTokenHash String    @map("refresh_token_hash")
  expiresAt        DateTime  @map("expires_at")
  revokedAt        DateTime? @map("revoked_at")
  deviceLabel      String?   @map("device_label")
  createdAt        DateTime  @default(now()) @map("created_at")
  updatedAt        DateTime  @updatedAt @map("updated_at")
  deletedAt        DateTime? @map("deleted_at")
  user             User      @relation(fields: [userId], references: [id])
  @@index([userId, revokedAt])
  @@map("sessions")
}

model EmailOtp {
  id        String     @id @default(uuid()) @db.Uuid
  userId    String     @map("user_id") @db.Uuid
  codeHash  String     @map("code_hash")
  purpose   OtpPurpose
  expiresAt DateTime   @map("expires_at")
  attempts  Int        @default(0)
  usedAt    DateTime?  @map("used_at")
  meta      Json?
  createdAt DateTime   @default(now()) @map("created_at")
  updatedAt DateTime   @updatedAt @map("updated_at")
  deletedAt DateTime?  @map("deleted_at")
  user      User       @relation(fields: [userId], references: [id])
  @@index([userId, purpose, usedAt])
  @@map("email_otps")
}

model Collection {
  id                  String                 @id @default(uuid()) @db.Uuid
  userId              String                 @map("user_id") @db.Uuid
  name                String
  icon                String?
  color               String?
  sortOrder           Int                    @default(0) @map("sort_order")
  createdAt           DateTime               @default(now()) @map("created_at")
  updatedAt           DateTime               @updatedAt @map("updated_at")
  deletedAt           DateTime?              @map("deleted_at")
  user                User                   @relation(fields: [userId], references: [id])
  bookmarkCollections BookmarkCollection[]
  syncTargets         CollectionSyncTarget[]
  syncLogs            SyncLog[]
  @@index([userId, deletedAt])
  @@map("collections")
}

model Bookmark {
  id                  String               @id @default(uuid()) @db.Uuid
  userId              String               @map("user_id") @db.Uuid
  encryptedPayload    String               @map("encrypted_payload")
  urlHash             String               @map("url_hash")
  lastVisitedAt       DateTime?            @map("last_visited_at")
  lastCheckedAt       DateTime?            @map("last_checked_at")
  createdAt           DateTime             @default(now()) @map("created_at")
  updatedAt           DateTime             @updatedAt @map("updated_at")
  deletedAt           DateTime?            @map("deleted_at")
  user                User                 @relation(fields: [userId], references: [id])
  bookmarkCollections BookmarkCollection[]
  @@index([userId, deletedAt])
  @@index([userId, urlHash])
  @@map("bookmarks")
}

model BookmarkCollection {
  id           String     @id @default(uuid()) @db.Uuid
  bookmarkId   String     @map("bookmark_id") @db.Uuid
  collectionId String     @map("collection_id") @db.Uuid
  sortOrder    Int        @default(0) @map("sort_order")
  createdAt    DateTime   @default(now()) @map("created_at")
  updatedAt    DateTime   @updatedAt @map("updated_at")
  deletedAt    DateTime?  @map("deleted_at")
  bookmark     Bookmark   @relation(fields: [bookmarkId], references: [id])
  collection   Collection @relation(fields: [collectionId], references: [id])
  @@unique([bookmarkId, collectionId])
  @@index([collectionId, deletedAt])
  @@map("bookmark_collections")
}

model CollectionSyncTarget {
  id           String     @id @default(uuid()) @db.Uuid
  collectionId String     @map("collection_id") @db.Uuid
  browser      Browser
  profileLabel String?    @map("profile_label")
  isActive     Boolean    @default(true) @map("is_active")
  createdAt    DateTime   @default(now()) @map("created_at")
  updatedAt    DateTime   @updatedAt @map("updated_at")
  deletedAt    DateTime?  @map("deleted_at")
  collection   Collection @relation(fields: [collectionId], references: [id])
  @@index([collectionId, isActive])
  @@map("collection_sync_targets")
}

model Device {
  id         String     @id @default(uuid()) @db.Uuid
  userId     String     @map("user_id") @db.Uuid
  kind       DeviceKind
  browser    Browser?
  lastSeenAt DateTime   @map("last_seen_at")
  createdAt  DateTime   @default(now()) @map("created_at")
  updatedAt  DateTime   @updatedAt @map("updated_at")
  deletedAt  DateTime?  @map("deleted_at")
  user       User       @relation(fields: [userId], references: [id])
  @@unique([userId, kind, browser])
  @@index([userId, deletedAt])
  @@map("devices")
}

model SyncLog {
  id           String         @id @default(uuid()) @db.Uuid
  userId       String         @map("user_id") @db.Uuid
  collectionId String         @map("collection_id") @db.Uuid
  entityType   SyncEntityType @map("entity_type")
  entityId     String         @map("entity_id") @db.Uuid
  op           SyncOp
  lamportTs    BigInt         @map("lamport_ts")
  createdAt    DateTime       @default(now()) @map("created_at")
  updatedAt    DateTime       @updatedAt @map("updated_at")
  deletedAt    DateTime?      @map("deleted_at")
  user         User           @relation(fields: [userId], references: [id])
  collection   Collection     @relation(fields: [collectionId], references: [id])
  @@index([collectionId, lamportTs])
  @@map("sync_log")
}

model Payment {
  id              String        @id @default(uuid()) @db.Uuid
  userId          String        @map("user_id") @db.Uuid
  stripePaymentId String        @unique @map("stripe_payment_id")
  amount          Int
  currency        String
  status          PaymentStatus
  createdAt       DateTime      @default(now()) @map("created_at")
  updatedAt       DateTime      @updatedAt @map("updated_at")
  deletedAt       DateTime?     @map("deleted_at")
  user            User          @relation(fields: [userId], references: [id])
  @@index([userId])
  @@map("payments")
}

model AuditEvent {
  id        String    @id @default(uuid()) @db.Uuid
  userId    String    @map("user_id") @db.Uuid
  eventType String    @map("event_type")
  ip        String?
  userAgent String?   @map("user_agent")
  detail    Json?
  createdAt DateTime  @default(now()) @map("created_at")
  updatedAt DateTime  @updatedAt @map("updated_at")
  deletedAt DateTime? @map("deleted_at")
  user      User      @relation(fields: [userId], references: [id])
  @@index([userId, eventType])
  @@map("audit_events")
}
```

- [ ] **Step 6: Generate client + run initial migration**

Run: `pnpm --filter @booksync/api prisma:migrate --name init`
Expected: `apps/api/prisma/migrations/<timestamp>_init/migration.sql` created; client generated.

- [ ] **Step 7: Verify schema in DB**

Run: `docker compose exec postgres psql -U booksync -d booksync -c "\dt"`
Expected: all 12 tables listed (`users`, `vault_keys`, `sessions`, `email_otps`, `collections`, `bookmarks`, `bookmark_collections`, `collection_sync_targets`, `devices`, `sync_log`, `payments`, `audit_events`).

- [ ] **Step 8: Commit**

```bash
git add apps/api/prisma apps/api/.env.example apps/api/package.json pnpm-lock.yaml
git commit -m "feat(api): add Prisma schema + initial migration"
```

---

### Task 7: Create `PrismaService` with soft-delete middleware

**Files:**
- Create: `apps/api/src/prisma/prisma.service.ts`
- Create: `apps/api/src/prisma/prisma.module.ts`
- Modify: `apps/api/src/app.module.ts`
- Test: `apps/api/src/prisma/prisma.service.spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/src/prisma/prisma.service.spec.ts`:
```ts
import { PrismaService } from "./prisma.service";

describe("PrismaService", () => {
  let prisma: PrismaService;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.onModuleInit();
  });

  afterAll(async () => {
    await prisma.onModuleDestroy();
  });

  it("auto-filters soft-deleted rows on findMany", async () => {
    const u1 = await prisma.user.create({ data: { email: `${Date.now()}-a@test.dev`, passwordHash: "x" } });
    const u2 = await prisma.user.create({ data: { email: `${Date.now()}-b@test.dev`, passwordHash: "x" } });
    await prisma.user.update({ where: { id: u2.id }, data: { deletedAt: new Date() } });
    const found = await prisma.user.findMany({ where: { id: { in: [u1.id, u2.id] } } });
    expect(found.map((u) => u.id)).toEqual([u1.id]);
  });
});
```

- [ ] **Step 2: Run — expect FAIL** (`PrismaService` undefined)

Run: `pnpm --filter @booksync/api test prisma.service`

- [ ] **Step 3: Implement `PrismaService`**

`apps/api/src/prisma/prisma.service.ts`:
```ts
import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super();
    this.$extends({
      query: {
        $allModels: {
          async findMany({ args, query }) { args.where = { deletedAt: null, ...args.where }; return query(args); },
          async findFirst({ args, query }) { args.where = { deletedAt: null, ...args.where }; return query(args); },
          async count({ args, query }) { args.where = { deletedAt: null, ...args.where }; return query(args); },
        },
      },
    });
  }

  async onModuleInit(): Promise<void> { await this.$connect(); }
  async onModuleDestroy(): Promise<void> { await this.$disconnect(); }
}
```

- [ ] **Step 4: Create `PrismaModule`**

`apps/api/src/prisma/prisma.module.ts`:
```ts
import { Global, Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
```

- [ ] **Step 5: Register `PrismaModule` in `AppModule`**

`apps/api/src/app.module.ts`:
```ts
import { Module } from "@nestjs/common";
import { AppController } from "./app.controller";
import { PrismaModule } from "./prisma/prisma.module";

@Module({ imports: [PrismaModule], controllers: [AppController] })
export class AppModule {}
```

- [ ] **Step 6: Run — expect PASS**

Run: `pnpm --filter @booksync/api test prisma.service`

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/prisma apps/api/src/app.module.ts
git commit -m "feat(api): PrismaService with soft-delete filter"
```

---

### Task 8: Add `ConfigModule` with env validation

**Files:**
- Create: `apps/api/src/config/configuration.ts`
- Create: `apps/api/src/config/env.schema.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Install**

Run: `pnpm --filter @booksync/api add @nestjs/config joi`

- [ ] **Step 2: Create `apps/api/src/config/env.schema.ts`**

```ts
import * as Joi from "joi";

export const envSchema = Joi.object({
  NODE_ENV: Joi.string().valid("development", "test", "production").default("development"),
  PORT: Joi.number().default(3000),
  DATABASE_URL: Joi.string().uri().required(),
  REDIS_URL: Joi.string().uri().required(),
  JWT_PRIVATE_KEY: Joi.string().required(),
  JWT_PUBLIC_KEY: Joi.string().required(),
  ARGON2_PEPPER: Joi.string().min(32).required(),
  STRIPE_SECRET_KEY: Joi.string().required(),
  STRIPE_WEBHOOK_SECRET: Joi.string().required(),
  STRIPE_PRICE_ID: Joi.string().required(),
  RESEND_API_KEY: Joi.string().required(),
  APP_URL: Joi.string().uri().required(),
});
```

- [ ] **Step 3: Create `apps/api/src/config/configuration.ts`**

```ts
export interface AppConfig {
  nodeEnv: "development" | "test" | "production";
  port: number;
  databaseUrl: string;
  redisUrl: string;
  jwt: { privateKey: string; publicKey: string };
  argon2Pepper: string;
  stripe: { secretKey: string; webhookSecret: string; priceId: string };
  resendApiKey: string;
  appUrl: string;
}

export const configuration = (): AppConfig => ({
  nodeEnv: process.env.NODE_ENV as AppConfig["nodeEnv"],
  port: Number(process.env.PORT),
  databaseUrl: process.env.DATABASE_URL!,
  redisUrl: process.env.REDIS_URL!,
  jwt: { privateKey: process.env.JWT_PRIVATE_KEY!, publicKey: process.env.JWT_PUBLIC_KEY! },
  argon2Pepper: process.env.ARGON2_PEPPER!,
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY!,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET!,
    priceId: process.env.STRIPE_PRICE_ID!,
  },
  resendApiKey: process.env.RESEND_API_KEY!,
  appUrl: process.env.APP_URL!,
});
```

- [ ] **Step 4: Wire into `AppModule`**

`apps/api/src/app.module.ts`:
```ts
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AppController } from "./app.controller";
import { PrismaModule } from "./prisma/prisma.module";
import { configuration } from "./config/configuration";
import { envSchema } from "./config/env.schema";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validationSchema: envSchema,
      validationOptions: { abortEarly: true },
    }),
    PrismaModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
```

- [ ] **Step 5: Generate dev JWT keys + pepper, append to `apps/api/.env`**

Run from repo root:
```bash
openssl genpkey -algorithm RSA -out /tmp/j-priv.pem -pkeyopt rsa_keygen_bits:2048
openssl rsa -in /tmp/j-priv.pem -pubout -out /tmp/j-pub.pem
printf 'JWT_PRIVATE_KEY="%s"\n' "$(cat /tmp/j-priv.pem | tr '\n' '|')" >> apps/api/.env
printf 'JWT_PUBLIC_KEY="%s"\n' "$(cat /tmp/j-pub.pem | tr '\n' '|')" >> apps/api/.env
printf 'ARGON2_PEPPER="%s"\n' "$(openssl rand -hex 32)" >> apps/api/.env
printf 'STRIPE_SECRET_KEY="sk_test_placeholder"\n' >> apps/api/.env
printf 'STRIPE_WEBHOOK_SECRET="whsec_test_placeholder"\n' >> apps/api/.env
printf 'STRIPE_PRICE_ID="price_test_placeholder"\n' >> apps/api/.env
printf 'RESEND_API_KEY="re_test_placeholder"\n' >> apps/api/.env
rm /tmp/j-priv.pem /tmp/j-pub.pem
```

(Code that loads the keys swaps `|` back to `\n` — handled in Task 13.)

- [ ] **Step 6: Smoke test**

Run: `pnpm --filter @booksync/api build && pnpm --filter @booksync/api start &`
Then: `sleep 2 && curl -s http://localhost:3000/api/v1/health`
Expected: `{"status":"ok"}`. Kill background process.

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/config apps/api/src/app.module.ts apps/api/package.json pnpm-lock.yaml
git commit -m "feat(api): validated ConfigModule"
```

---

### Task 9: Add global pipes, exception filter, and Helmet

**Files:**
- Create: `apps/api/src/common/filters/all-exceptions.filter.ts`
- Modify: `apps/api/src/main.ts`

- [ ] **Step 1: Install**

Run: `pnpm --filter @booksync/api add helmet class-validator class-transformer`

- [ ] **Step 2: Create the exception filter**

`apps/api/src/common/filters/all-exceptions.filter.ts`:
```ts
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Request, Response } from "express";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: Record<string, unknown> = { code: "INTERNAL_ERROR", message: "Internal server error" };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      body = typeof res === "string" ? { code: "ERROR", message: res } : (res as Record<string, unknown>);
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === "P2002") { status = HttpStatus.CONFLICT; body = { code: "UNIQUE_CONSTRAINT", message: "Resource already exists" }; }
      else if (exception.code === "P2025") { status = HttpStatus.NOT_FOUND; body = { code: "NOT_FOUND", message: "Resource not found" }; }
    }

    if (status >= 500) this.logger.error(`${request.method} ${request.url}`, exception instanceof Error ? exception.stack : exception);
    response.status(status).json(body);
  }
}
```

- [ ] **Step 3: Update `apps/api/src/main.ts`**

```ts
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.setGlobalPrefix("api/v1");
  app.use(helmet());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new AllExceptionsFilter());
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
}

void bootstrap();
```

- [ ] **Step 4: Smoke test**

Run: `pnpm --filter @booksync/api build && pnpm --filter @booksync/api start &`
Then: `sleep 2 && curl -i http://localhost:3000/api/v1/health | head -20`
Expected: 200; `Strict-Transport-Security` header set by Helmet. Kill background process.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/main.ts apps/api/src/common/filters apps/api/package.json pnpm-lock.yaml
git commit -m "feat(api): Helmet, ValidationPipe, global exception filter"
```

---

### Task 10: Jest unit + integration test infrastructure

**Files:**
- Create: `apps/api/jest.config.cjs`
- Create: `apps/api/jest.integration.config.cjs`
- Create: `apps/api/test/setup-integration.ts`
- Create: `apps/api/test/app.e2e-spec.ts`

- [ ] **Step 1: Create `apps/api/jest.config.cjs`**

```js
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  rootDir: "src",
  testRegex: ".*\\.spec\\.ts$",
  moduleFileExtensions: ["ts", "js", "json"],
};
```

- [ ] **Step 2: Create `apps/api/jest.integration.config.cjs`**

```js
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  rootDir: ".",
  testRegex: "test/.*\\.e2e-spec\\.ts$",
  moduleFileExtensions: ["ts", "js", "json"],
  setupFilesAfterEnv: ["<rootDir>/test/setup-integration.ts"],
  testTimeout: 30000,
};
```

- [ ] **Step 3: Create `apps/api/test/setup-integration.ts`**

```ts
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

afterAll(async () => {
  await prisma.$disconnect();
});

// Truncate once per spec file. Jest runs each spec file in its own process,
// so this gives every file a clean DB while preserving `beforeAll` user setup
// across the `it()` blocks within a single file.
beforeAll(async () => {
  const tables = [
    "audit_events", "payments", "sync_log",
    "collection_sync_targets", "bookmark_collections", "bookmarks",
    "collections", "devices", "email_otps", "sessions", "vault_keys", "users",
  ];
  for (const t of tables) {
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE "${t}" RESTART IDENTITY CASCADE;`);
  }
});
```

> Integration tests share the local dev database (`DATABASE_URL` in `apps/api/.env`). Stop the dev server before running integration tests or accept that running them wipes local seed data. For full isolation, point `DATABASE_URL` at a separate schema such as `booksync_test`.

- [ ] **Step 4: Create `apps/api/test/app.e2e-spec.ts`**

```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";

describe("App (e2e)", () => {
  let app: INestApplication;
  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  afterAll(async () => { await app.close(); });

  it("GET /api/v1/health returns ok", async () => {
    const res = await request(app.getHttpServer()).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });
});
```

- [ ] **Step 5: Run integration test**

Run: `pnpm --filter @booksync/api test:integration`
Expected: 1 test PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/api/jest.config.cjs apps/api/jest.integration.config.cjs apps/api/test
git commit -m "test(api): unit + integration test infrastructure"
```

---

### Task 11: Add the Email service (Resend wrapper)

**Files:**
- Create: `apps/api/src/email/email.module.ts`
- Create: `apps/api/src/email/email.service.ts`
- Test: `apps/api/src/email/email.service.spec.ts`

- [ ] **Step 1: Install Resend SDK**

Run: `pnpm --filter @booksync/api add resend`

- [ ] **Step 2: Write failing test**

`apps/api/src/email/email.service.spec.ts`:
```ts
import { ConfigService } from "@nestjs/config";
import { EmailService } from "./email.service";

jest.mock("resend", () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: { send: jest.fn().mockResolvedValue({ data: { id: "msg_123" }, error: null }) },
  })),
}));

describe("EmailService", () => {
  let svc: EmailService;
  beforeEach(() => {
    const config = { get: jest.fn().mockReturnValue("re_test") } as unknown as ConfigService;
    svc = new EmailService(config);
  });

  it("sends an OTP email and returns the provider message id", async () => {
    const id = await svc.sendOtp("user@example.dev", "123456", "EMAIL_VERIFY");
    expect(id).toBe("msg_123");
  });
});
```

- [ ] **Step 3: Implement `EmailService`**

`apps/api/src/email/email.service.ts`:
```ts
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Resend } from "resend";

export type OtpPurpose = "EMAIL_VERIFY" | "PASSWORD_RESET" | "EMAIL_CHANGE";

const SUBJECTS: Record<OtpPurpose, string> = {
  EMAIL_VERIFY: "Verify your BookSync email",
  PASSWORD_RESET: "Reset your BookSync password",
  EMAIL_CHANGE: "Confirm your new BookSync email",
};

@Injectable()
export class EmailService {
  private readonly resend: Resend;

  constructor(private readonly config: ConfigService) {
    this.resend = new Resend(this.config.get<string>("resendApiKey")!);
  }

  async sendOtp(to: string, code: string, purpose: OtpPurpose): Promise<string> {
    const { data, error } = await this.resend.emails.send({
      from: "BookSync <noreply@booksync.app>",
      to,
      subject: SUBJECTS[purpose],
      html: `<p>Your verification code is <strong>${code}</strong>. It expires in 15 minutes.</p>`,
    });
    if (error || !data) throw new Error(`Resend failed: ${error?.message ?? "unknown"}`);
    return data.id;
  }

  async sendEmailChangedNotice(oldEmail: string, newEmail: string): Promise<void> {
    await this.resend.emails.send({
      from: "BookSync <noreply@booksync.app>",
      to: oldEmail,
      subject: "Your BookSync email was changed",
      html: `<p>Your email was changed to <strong>${newEmail}</strong>. If this wasn't you, contact support immediately.</p>`,
    });
  }
}
```

- [ ] **Step 4: Create `EmailModule`**

`apps/api/src/email/email.module.ts`:
```ts
import { Global, Module } from "@nestjs/common";
import { EmailService } from "./email.service";

@Global()
@Module({ providers: [EmailService], exports: [EmailService] })
export class EmailModule {}
```

Add `EmailModule` to `apps/api/src/app.module.ts` imports.

- [ ] **Step 5: Run — expect PASS**

Run: `pnpm --filter @booksync/api test email.service`

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/email apps/api/src/app.module.ts apps/api/package.json pnpm-lock.yaml
git commit -m "feat(api): EmailService backed by Resend"
```

---

### Task 12: Add password + OTP + refresh-token utilities

**Files:**
- Create: `apps/api/src/auth/auth.utils.ts`
- Test: `apps/api/src/auth/auth.utils.spec.ts`

- [ ] **Step 1: Install**

Run: `pnpm --filter @booksync/api add argon2`

- [ ] **Step 2: Write failing tests**

`apps/api/src/auth/auth.utils.spec.ts`:
```ts
import {
  hashPassword, verifyPassword,
  generateOtpCode, hashOtpCode, verifyOtpCode,
  generateRefreshToken, hashRefreshToken,
} from "./auth.utils";

const PEPPER = "x".repeat(32);

describe("auth utils", () => {
  it("hashes and verifies a password using a pepper", async () => {
    const hash = await hashPassword("hunter2hunter2", PEPPER);
    expect(await verifyPassword(hash, "hunter2hunter2", PEPPER)).toBe(true);
    expect(await verifyPassword(hash, "wrong", PEPPER)).toBe(false);
  });

  it("generates a 6-digit OTP and verifies it", async () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);
    const hash = await hashOtpCode(code);
    expect(await verifyOtpCode(hash, code)).toBe(true);
    expect(await verifyOtpCode(hash, "000000")).toBe(false);
  });

  it("generates and hashes a 256-bit refresh token", async () => {
    const token = generateRefreshToken();
    expect(token.length).toBeGreaterThanOrEqual(43);
    const hash = await hashRefreshToken(token, PEPPER);
    expect(hash).not.toBe(token);
  });
});
```

- [ ] **Step 3: Implement**

`apps/api/src/auth/auth.utils.ts`:
```ts
import * as argon2 from "argon2";
import { randomBytes, randomInt } from "crypto";

const ARGON2_OPTS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
};

export async function hashPassword(plain: string, pepper: string): Promise<string> {
  return argon2.hash(plain + pepper, ARGON2_OPTS);
}

export async function verifyPassword(hash: string, plain: string, pepper: string): Promise<boolean> {
  try { return await argon2.verify(hash, plain + pepper); } catch { return false; }
}

export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export async function hashOtpCode(code: string): Promise<string> {
  return argon2.hash(code, ARGON2_OPTS);
}

export async function verifyOtpCode(hash: string, code: string): Promise<boolean> {
  try { return await argon2.verify(hash, code); } catch { return false; }
}

export function generateRefreshToken(): string {
  return randomBytes(32).toString("base64url");
}

export async function hashRefreshToken(token: string, pepper: string): Promise<string> {
  return argon2.hash(token + pepper, ARGON2_OPTS);
}

export async function verifyRefreshToken(hash: string, token: string, pepper: string): Promise<boolean> {
  try { return await argon2.verify(hash, token + pepper); } catch { return false; }
}
```

- [ ] **Step 4: Run — expect PASS**

Run: `pnpm --filter @booksync/api test auth.utils`

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/auth/auth.utils.ts apps/api/src/auth/auth.utils.spec.ts apps/api/package.json pnpm-lock.yaml
git commit -m "feat(api): password/OTP/refresh-token utilities"
```

---

### Task 13: Add `JwtService`, `JwtAuthGuard`, `EmailVerifiedGuard`, decorators

**Files:**
- Create: `apps/api/src/auth/jwt.service.ts`
- Create: `apps/api/src/auth/guards/jwt-auth.guard.ts`
- Create: `apps/api/src/auth/guards/email-verified.guard.ts`
- Create: `apps/api/src/common/decorators/public.decorator.ts`
- Create: `apps/api/src/common/decorators/current-user.decorator.ts`
- Test: `apps/api/src/auth/jwt.service.spec.ts`

- [ ] **Step 1: Install jose**

Run: `pnpm --filter @booksync/api add jose`

- [ ] **Step 2: Write failing test**

`apps/api/src/auth/jwt.service.spec.ts`:
```ts
import { ConfigService } from "@nestjs/config";
import { generateKeyPair, exportPKCS8, exportSPKI } from "jose";
import { JwtService } from "./jwt.service";

describe("JwtService", () => {
  let jwt: JwtService;

  beforeAll(async () => {
    const { privateKey, publicKey } = await generateKeyPair("RS256");
    const priv = (await exportPKCS8(privateKey)).replace(/\n/g, "|");
    const pub = (await exportSPKI(publicKey)).replace(/\n/g, "|");
    const config = {
      get: jest.fn((key: string) => key === "jwt" ? { privateKey: priv, publicKey: pub } : undefined),
    } as unknown as ConfigService;
    jwt = new JwtService(config);
    await jwt.onModuleInit();
  });

  it("signs and verifies an access token", async () => {
    const token = await jwt.signAccess({ sub: "u-1", plan: "FREE", email: "a@b.dev" });
    const decoded = await jwt.verifyAccess(token);
    expect(decoded.sub).toBe("u-1");
    expect(decoded.plan).toBe("FREE");
  });
});
```

- [ ] **Step 3: Implement `JwtService`**

`apps/api/src/auth/jwt.service.ts`:
```ts
import { Injectable, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { SignJWT, jwtVerify, importPKCS8, importSPKI, KeyLike } from "jose";

export interface AccessPayload {
  sub: string;
  plan: "FREE" | "PREMIUM";
  email: string;
}

const ALG = "RS256";
const ACCESS_TTL = "15m";
const ISSUER = "booksync";

@Injectable()
export class JwtService implements OnModuleInit {
  private privateKey!: KeyLike;
  private publicKey!: KeyLike;
  constructor(private readonly config: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const cfg = this.config.get<{ privateKey: string; publicKey: string }>("jwt")!;
    const priv = cfg.privateKey.replace(/\|/g, "\n");
    const pub = cfg.publicKey.replace(/\|/g, "\n");
    this.privateKey = await importPKCS8(priv, ALG);
    this.publicKey = await importSPKI(pub, ALG);
  }

  async signAccess(payload: AccessPayload): Promise<string> {
    return new SignJWT({ ...payload })
      .setProtectedHeader({ alg: ALG })
      .setIssuer(ISSUER)
      .setIssuedAt()
      .setExpirationTime(ACCESS_TTL)
      .setSubject(payload.sub)
      .sign(this.privateKey);
  }

  async verifyAccess(token: string): Promise<AccessPayload> {
    const { payload } = await jwtVerify(token, this.publicKey, { issuer: ISSUER });
    return {
      sub: payload.sub as string,
      plan: (payload as any).plan,
      email: (payload as any).email,
    };
  }
}
```

- [ ] **Step 4: `@Public()` decorator**

`apps/api/src/common/decorators/public.decorator.ts`:
```ts
import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC_KEY = "isPublic";
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);
```

- [ ] **Step 5: `JwtAuthGuard`**

`apps/api/src/auth/guards/jwt-auth.guard.ts`:
```ts
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Request } from "express";
import { IS_PUBLIC_KEY } from "../../common/decorators/public.decorator";
import { JwtService, AccessPayload } from "../jwt.service";

export interface AuthedRequest extends Request { user: AccessPayload; }

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly jwt: JwtService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers["authorization"];
    if (!header?.startsWith("Bearer ")) throw new UnauthorizedException({ code: "MISSING_TOKEN" });

    try { req.user = await this.jwt.verifyAccess(header.slice(7)); return true; }
    catch { throw new UnauthorizedException({ code: "INVALID_TOKEN" }); }
  }
}
```

- [ ] **Step 6: `@CurrentUser()` decorator**

`apps/api/src/common/decorators/current-user.decorator.ts`:
```ts
import { ExecutionContext, createParamDecorator } from "@nestjs/common";
import { AuthedRequest } from "../../auth/guards/jwt-auth.guard";
import { AccessPayload } from "../../auth/jwt.service";

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AccessPayload =>
    ctx.switchToHttp().getRequest<AuthedRequest>().user,
);
```

- [ ] **Step 7: `EmailVerifiedGuard`**

`apps/api/src/auth/guards/email-verified.guard.ts`:
```ts
import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { IS_PUBLIC_KEY } from "../../common/decorators/public.decorator";
import { PrismaService } from "../../prisma/prisma.service";
import { AuthedRequest } from "./jwt-auth.guard";

@Injectable()
export class EmailVerifiedGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()])) return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (!req.user) return true;
    const user = await this.prisma.user.findUnique({ where: { id: req.user.sub } });
    if (!user || !user.emailVerified) throw new ForbiddenException({ code: "EMAIL_NOT_VERIFIED" });
    if (user.status !== "ACTIVE") throw new ForbiddenException({ code: "ACCOUNT_NOT_ACTIVE" });
    return true;
  }
}
```

- [ ] **Step 8: Run — expect PASS**

Run: `pnpm --filter @booksync/api test jwt.service`

- [ ] **Step 9: Commit**

```bash
git add apps/api/src/auth apps/api/src/common/decorators apps/api/package.json pnpm-lock.yaml
git commit -m "feat(api): JwtService, AuthGuard, EmailVerifiedGuard, decorators"
```

---

### Task 14: Add `RedisModule` + global throttler

**Files:**
- Create: `apps/api/src/redis/redis.module.ts`
- Create: `apps/api/src/redis/redis.service.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Install**

Run: `pnpm --filter @booksync/api add ioredis @nestjs/throttler @nest-lab/throttler-storage-redis`

- [ ] **Step 2: Create `RedisService`**

`apps/api/src/redis/redis.service.ts`:
```ts
import { Injectable, OnModuleDestroy, OnModuleInit, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Redis } from "ioredis";

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  public client!: Redis;
  constructor(private readonly config: ConfigService) {}

  async onModuleInit(): Promise<void> {
    this.client = new Redis(this.config.get<string>("redisUrl")!, { maxRetriesPerRequest: 3 });
    this.client.on("error", (err) => this.logger.error("Redis error", err));
    await this.client.ping();
  }

  async onModuleDestroy(): Promise<void> { await this.client?.quit(); }
}
```

- [ ] **Step 3: Create `RedisModule`**

`apps/api/src/redis/redis.module.ts`:
```ts
import { Global, Module } from "@nestjs/common";
import { RedisService } from "./redis.service";

@Global()
@Module({ providers: [RedisService], exports: [RedisService] })
export class RedisModule {}
```

- [ ] **Step 4: Wire throttler into `AppModule`**

`apps/api/src/app.module.ts`:
```ts
import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { ThrottlerModule, ThrottlerGuard } from "@nestjs/throttler";
import { ThrottlerStorageRedisService } from "@nest-lab/throttler-storage-redis";
import { Redis } from "ioredis";
import { AppController } from "./app.controller";
import { PrismaModule } from "./prisma/prisma.module";
import { RedisModule } from "./redis/redis.module";
import { EmailModule } from "./email/email.module";
import { configuration } from "./config/configuration";
import { envSchema } from "./config/env.schema";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validationSchema: envSchema,
      validationOptions: { abortEarly: true },
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [{ name: "default", ttl: 60_000, limit: 120 }],
        storage: new ThrottlerStorageRedisService(new Redis(config.get<string>("redisUrl")!)),
      }),
    }),
    PrismaModule,
    RedisModule,
    EmailModule,
  ],
  controllers: [AppController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
```

- [ ] **Step 5: Smoke test**

Run: `pnpm --filter @booksync/api build && pnpm --filter @booksync/api start &`
Then: `sleep 2 && curl -s http://localhost:3000/api/v1/health`
Expected: `{"status":"ok"}`. Kill background process.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/redis apps/api/src/app.module.ts apps/api/package.json pnpm-lock.yaml
git commit -m "feat(api): RedisService + global throttler"
```

---

### Task 15: Implement `POST /auth/register` with OTP send

**Files:**
- Create: `apps/api/src/auth/dto/register.dto.ts`
- Create: `apps/api/src/auth/auth.service.ts`
- Create: `apps/api/src/auth/auth.controller.ts`
- Create: `apps/api/src/auth/auth.module.ts`
- Test: `apps/api/test/auth-register.e2e-spec.ts`

- [ ] **Step 1: Write failing integration test**

`apps/api/test/auth-register.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { PrismaClient } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("POST /api/v1/auth/register (e2e)", () => {
  let app: INestApplication;
  const sendOtp = jest.fn().mockResolvedValue("msg_test");
  const prisma = new PrismaClient();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({ sendOtp, sendEmailChangedNotice: jest.fn() })
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  afterAll(async () => { await app.close(); await prisma.$disconnect(); });

  it("creates an unverified user, stores OTP, and sends email", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({ email: "new@booksync.dev", password: "longenoughpassword" });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ status: "OTP_SENT" });

    const user = await prisma.user.findUnique({ where: { email: "new@booksync.dev" } });
    expect(user).not.toBeNull();
    expect(user!.emailVerified).toBe(false);
    expect(sendOtp).toHaveBeenCalledWith("new@booksync.dev", expect.stringMatching(/^\d{6}$/), "EMAIL_VERIFY");

    const otp = await prisma.emailOtp.findFirst({ where: { userId: user!.id, purpose: "EMAIL_VERIFY" } });
    expect(otp).not.toBeNull();
    expect(otp!.attempts).toBe(0);
  });

  it("rejects an existing email with 409", async () => {
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "dup@booksync.dev", password: "longenoughpassword" });
    const res = await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "dup@booksync.dev", password: "longenoughpassword" });
    expect(res.status).toBe(409);
  });
});
```

- [ ] **Step 2: Create the DTO**

`apps/api/src/auth/dto/register.dto.ts`:
```ts
import { IsEmail, IsString, MinLength, MaxLength } from "class-validator";

export class RegisterDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(256)
  password!: string;
}
```

- [ ] **Step 3: Implement `AuthService.register`**

`apps/api/src/auth/auth.service.ts`:
```ts
import { ConflictException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { EmailService } from "../email/email.service";
import { generateOtpCode, hashOtpCode, hashPassword } from "./auth.utils";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly config: ConfigService,
  ) {}

  async register(email: string, password: string): Promise<{ status: "OTP_SENT" }> {
    const pepper = this.config.get<string>("argon2Pepper")!;
    const passwordHash = await hashPassword(password, pepper);

    try {
      const user = await this.prisma.user.create({ data: { email, passwordHash } });
      const code = generateOtpCode();
      const codeHash = await hashOtpCode(code);
      await this.prisma.emailOtp.create({
        data: {
          userId: user.id,
          codeHash,
          purpose: "EMAIL_VERIFY",
          expiresAt: new Date(Date.now() + 15 * 60_000),
        },
      });
      await this.email.sendOtp(email, code, "EMAIL_VERIFY");
      return { status: "OTP_SENT" };
    } catch (e: any) {
      if (e?.code === "P2002") throw new ConflictException({ code: "EMAIL_TAKEN" });
      throw e;
    }
  }
}
```

- [ ] **Step 4: Implement `AuthController` and `AuthModule`**

`apps/api/src/auth/auth.controller.ts`:
```ts
import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { Public } from "../common/decorators/public.decorator";
import { AuthService } from "./auth.service";
import { RegisterDto } from "./dto/register.dto";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post("register")
  @HttpCode(201)
  register(@Body() dto: RegisterDto): Promise<{ status: "OTP_SENT" }> {
    return this.auth.register(dto.email, dto.password);
  }
}
```

`apps/api/src/auth/auth.module.ts`:
```ts
import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { JwtService } from "./jwt.service";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { EmailVerifiedGuard } from "./guards/email-verified.guard";

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: EmailVerifiedGuard },
  ],
  exports: [AuthService, JwtService],
})
export class AuthModule {}
```

- [ ] **Step 5: Register AuthModule in AppModule**

Add `AuthModule` to the `imports` array of `apps/api/src/app.module.ts`.

- [ ] **Step 6: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration auth-register`
Expected: 2 tests pass.

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/auth apps/api/test/auth-register.e2e-spec.ts apps/api/src/app.module.ts
git commit -m "feat(api): POST /auth/register with OTP send"
```

---

### Task 16: Implement `POST /auth/verify-email` + issue first tokens

**Files:**
- Modify: `apps/api/src/auth/auth.service.ts`
- Modify: `apps/api/src/auth/auth.controller.ts`
- Create: `apps/api/src/auth/dto/verify-email.dto.ts`
- Test: `apps/api/test/auth-verify-email.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/auth-verify-email.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { PrismaClient } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("POST /api/v1/auth/verify-email (e2e)", () => {
  let app: INestApplication;
  let lastCode: string;
  const prisma = new PrismaClient();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_to, code) => { lastCode = code; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  afterAll(async () => { await app.close(); await prisma.$disconnect(); });

  it("verifies a correct OTP and issues tokens", async () => {
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "v@booksync.dev", password: "longenoughpassword" });
    const res = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "v@booksync.dev", code: lastCode });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.refreshToken).toBeDefined();

    const user = await prisma.user.findUnique({ where: { email: "v@booksync.dev" } });
    expect(user!.emailVerified).toBe(true);
  });

  it("rejects a wrong OTP and increments attempts", async () => {
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "w@booksync.dev", password: "longenoughpassword" });
    const res = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "w@booksync.dev", code: "000000" });
    expect(res.status).toBe(400);
    const user = await prisma.user.findUnique({ where: { email: "w@booksync.dev" } });
    const otp = await prisma.emailOtp.findFirst({ where: { userId: user!.id, purpose: "EMAIL_VERIFY" } });
    expect(otp!.attempts).toBe(1);
  });
});
```

- [ ] **Step 2: Create the DTO**

`apps/api/src/auth/dto/verify-email.dto.ts`:
```ts
import { IsEmail, IsString, Length } from "class-validator";

export class VerifyEmailDto {
  @IsEmail()
  email!: string;

  @IsString()
  @Length(6, 6)
  code!: string;
}
```

- [ ] **Step 3: Extend `AuthService`**

Add to `apps/api/src/auth/auth.service.ts`:
```ts
import { BadRequestException } from "@nestjs/common";
import { JwtService } from "./jwt.service";
import {
  generateRefreshToken,
  hashRefreshToken,
  verifyOtpCode,
} from "./auth.utils";

// ...
// Add to constructor:
//   private readonly jwt: JwtService,
// And add these methods:

async verifyEmail(email: string, code: string): Promise<{ accessToken: string; refreshToken: string }> {
  const user = await this.prisma.user.findUnique({ where: { email } });
  if (!user) throw new BadRequestException({ code: "INVALID_OTP" });

  const otp = await this.prisma.emailOtp.findFirst({
    where: { userId: user.id, purpose: "EMAIL_VERIFY", usedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!otp) throw new BadRequestException({ code: "INVALID_OTP" });
  if (otp.expiresAt < new Date()) throw new BadRequestException({ code: "OTP_EXPIRED" });
  if (otp.attempts >= 5) throw new BadRequestException({ code: "TOO_MANY_ATTEMPTS" });

  const ok = await verifyOtpCode(otp.codeHash, code);
  if (!ok) {
    await this.prisma.emailOtp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    throw new BadRequestException({ code: "INVALID_OTP" });
  }

  await this.prisma.$transaction([
    this.prisma.emailOtp.update({ where: { id: otp.id }, data: { usedAt: new Date() } }),
    this.prisma.user.update({ where: { id: user.id }, data: { emailVerified: true } }),
  ]);

  return this.issueTokens(user.id, user.email, user.plan);
}

private async issueTokens(userId: string, email: string, plan: "FREE" | "PREMIUM", deviceLabel?: string): Promise<{ accessToken: string; refreshToken: string }> {
  const pepper = this.config.get<string>("argon2Pepper")!;
  const accessToken = await this.jwt.signAccess({ sub: userId, email, plan });
  const refreshToken = generateRefreshToken();
  const refreshTokenHash = await hashRefreshToken(refreshToken, pepper);
  await this.prisma.session.create({
    data: {
      userId,
      refreshTokenHash,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      deviceLabel: deviceLabel ?? null,
    },
  });
  return { accessToken, refreshToken };
}
```
(Also: inject `JwtService` via constructor.)

- [ ] **Step 4: Extend the controller**

Add to `apps/api/src/auth/auth.controller.ts`:
```ts
import { VerifyEmailDto } from "./dto/verify-email.dto";

@Public()
@Post("verify-email")
@HttpCode(200)
verifyEmail(@Body() dto: VerifyEmailDto): Promise<{ accessToken: string; refreshToken: string }> {
  return this.auth.verifyEmail(dto.email, dto.code);
}
```

- [ ] **Step 5: Run tests — expect PASS**

Run: `pnpm --filter @booksync/api test:integration auth-verify-email`
Expected: 2 tests pass.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/auth apps/api/test/auth-verify-email.e2e-spec.ts
git commit -m "feat(api): POST /auth/verify-email + issue tokens on success"
```

---

### Task 17: Implement `POST /auth/login`, `/auth/refresh`, `/auth/logout`

**Files:**
- Modify: `apps/api/src/auth/auth.service.ts`
- Modify: `apps/api/src/auth/auth.controller.ts`
- Create: `apps/api/src/auth/dto/login.dto.ts`
- Create: `apps/api/src/auth/dto/refresh.dto.ts`
- Test: `apps/api/test/auth-login.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/auth-login.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Login / refresh / logout (e2e)", () => {
  let app: INestApplication;
  let code = "";

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_to, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  afterAll(async () => { await app.close(); });

  async function makeVerifiedUser(email: string): Promise<void> {
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email, password: "longenoughpassword" });
    await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email, code });
  }

  it("logs in with correct credentials", async () => {
    await makeVerifiedUser("login@booksync.dev");
    const res = await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email: "login@booksync.dev", password: "longenoughpassword" });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.refreshToken).toBeDefined();
  });

  it("rejects wrong password with 401", async () => {
    await makeVerifiedUser("bad@booksync.dev");
    const res = await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email: "bad@booksync.dev", password: "wrongpasswordlong" });
    expect(res.status).toBe(401);
  });

  it("rotates refresh tokens on /refresh", async () => {
    await makeVerifiedUser("rot@booksync.dev");
    const login = await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email: "rot@booksync.dev", password: "longenoughpassword" });
    const first = login.body.refreshToken;
    const res = await request(app.getHttpServer()).post("/api/v1/auth/refresh").send({ refreshToken: first });
    expect(res.status).toBe(200);
    expect(res.body.refreshToken).not.toBe(first);
    const reuse = await request(app.getHttpServer()).post("/api/v1/auth/refresh").send({ refreshToken: first });
    expect(reuse.status).toBe(401);
  });
});
```

- [ ] **Step 2: Create DTOs**

`apps/api/src/auth/dto/login.dto.ts`:
```ts
import { IsEmail, IsString, IsOptional } from "class-validator";

export class LoginDto {
  @IsEmail() email!: string;
  @IsString() password!: string;
  @IsOptional() @IsString() deviceLabel?: string;
}
```

`apps/api/src/auth/dto/refresh.dto.ts`:
```ts
import { IsString } from "class-validator";

export class RefreshDto {
  @IsString() refreshToken!: string;
}
```

- [ ] **Step 3: Extend `AuthService`**

Add methods to `apps/api/src/auth/auth.service.ts`:
```ts
import { UnauthorizedException } from "@nestjs/common";
import { verifyPassword, verifyRefreshToken } from "./auth.utils";

async login(email: string, password: string, deviceLabel?: string): Promise<{ accessToken: string; refreshToken: string }> {
  const pepper = this.config.get<string>("argon2Pepper")!;
  const user = await this.prisma.user.findUnique({ where: { email } });
  if (!user) throw new UnauthorizedException({ code: "INVALID_CREDENTIALS" });
  if (!user.emailVerified) throw new UnauthorizedException({ code: "EMAIL_NOT_VERIFIED" });
  if (user.status !== "ACTIVE") throw new UnauthorizedException({ code: "ACCOUNT_NOT_ACTIVE" });
  const ok = await verifyPassword(user.passwordHash, password, pepper);
  if (!ok) throw new UnauthorizedException({ code: "INVALID_CREDENTIALS" });
  return this.issueTokens(user.id, user.email, user.plan, deviceLabel);
}

async refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
  const pepper = this.config.get<string>("argon2Pepper")!;
  const sessions = await this.prisma.session.findMany({
    where: { revokedAt: null, expiresAt: { gt: new Date() } },
    include: { user: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  for (const s of sessions) {
    if (await verifyRefreshToken(s.refreshTokenHash, refreshToken, pepper)) {
      await this.prisma.session.update({ where: { id: s.id }, data: { revokedAt: new Date() } });
      return this.issueTokens(s.user.id, s.user.email, s.user.plan, s.deviceLabel ?? undefined);
    }
  }
  throw new UnauthorizedException({ code: "INVALID_REFRESH_TOKEN" });
}

async logout(refreshToken: string): Promise<{ status: "OK" }> {
  const pepper = this.config.get<string>("argon2Pepper")!;
  const sessions = await this.prisma.session.findMany({ where: { revokedAt: null } });
  for (const s of sessions) {
    if (await verifyRefreshToken(s.refreshTokenHash, refreshToken, pepper)) {
      await this.prisma.session.update({ where: { id: s.id }, data: { revokedAt: new Date() } });
      break;
    }
  }
  return { status: "OK" };
}
```

(Note: scanning all sessions for `verifyRefreshToken` is acceptable at Phase 1 scale. For production-scale, replace with a deterministic short prefix index on a separate column; out of scope here.)

- [ ] **Step 4: Extend the controller**

Add to `apps/api/src/auth/auth.controller.ts`:
```ts
import { LoginDto } from "./dto/login.dto";
import { RefreshDto } from "./dto/refresh.dto";

@Public()
@Post("login")
@HttpCode(200)
login(@Body() dto: LoginDto): Promise<{ accessToken: string; refreshToken: string }> {
  return this.auth.login(dto.email, dto.password, dto.deviceLabel);
}

@Public()
@Post("refresh")
@HttpCode(200)
refresh(@Body() dto: RefreshDto): Promise<{ accessToken: string; refreshToken: string }> {
  return this.auth.refresh(dto.refreshToken);
}

@Post("logout")
@HttpCode(200)
logout(@Body() dto: RefreshDto): Promise<{ status: "OK" }> {
  return this.auth.logout(dto.refreshToken);
}
```

- [ ] **Step 5: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration auth-login`
Expected: 3 tests pass.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/auth apps/api/test/auth-login.e2e-spec.ts
git commit -m "feat(api): POST /auth/login, /auth/refresh, /auth/logout"
```

---

### Task 18: Implement `POST /auth/forgot-password` + `/auth/reset-password` + endpoint-specific throttling

**Files:**
- Modify: `apps/api/src/auth/auth.service.ts`
- Modify: `apps/api/src/auth/auth.controller.ts`
- Create: `apps/api/src/auth/dto/forgot-password.dto.ts`
- Create: `apps/api/src/auth/dto/reset-password.dto.ts`
- Test: `apps/api/test/auth-reset.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/auth-reset.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Password reset (e2e)", () => {
  let app: INestApplication;
  let lastCode = "";

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_to, c) => { lastCode = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  afterAll(async () => { await app.close(); });

  it("forgot-password always returns 200 (no user enumeration)", async () => {
    const res = await request(app.getHttpServer()).post("/api/v1/auth/forgot-password").send({ email: "unknown@booksync.dev" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "OK" });
  });

  it("reset-password rotates password, invalidates sessions", async () => {
    const email = "reset@booksync.dev";
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email, password: "longenoughpassword" });
    await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email, code: lastCode });
    const login = await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email, password: "longenoughpassword" });

    await request(app.getHttpServer()).post("/api/v1/auth/forgot-password").send({ email });
    const reset = await request(app.getHttpServer()).post("/api/v1/auth/reset-password").send({ email, code: lastCode, newPassword: "newpasswordlong123" });
    expect(reset.status).toBe(200);

    const oldRefresh = await request(app.getHttpServer()).post("/api/v1/auth/refresh").send({ refreshToken: login.body.refreshToken });
    expect(oldRefresh.status).toBe(401);

    const reLogin = await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email, password: "newpasswordlong123" });
    expect(reLogin.status).toBe(200);
  });
});
```

- [ ] **Step 2: Create DTOs**

`apps/api/src/auth/dto/forgot-password.dto.ts`:
```ts
import { IsEmail } from "class-validator";
export class ForgotPasswordDto { @IsEmail() email!: string; }
```

`apps/api/src/auth/dto/reset-password.dto.ts`:
```ts
import { IsEmail, IsString, Length, MinLength } from "class-validator";
export class ResetPasswordDto {
  @IsEmail() email!: string;
  @IsString() @Length(6, 6) code!: string;
  @IsString() @MinLength(12) newPassword!: string;
}
```

- [ ] **Step 3: Extend `AuthService`**

Add to `apps/api/src/auth/auth.service.ts`:
```ts
async forgotPassword(email: string): Promise<{ status: "OK" }> {
  const user = await this.prisma.user.findUnique({ where: { email } });
  if (user && user.emailVerified && user.status === "ACTIVE") {
    const code = generateOtpCode();
    const codeHash = await hashOtpCode(code);
    await this.prisma.emailOtp.create({
      data: {
        userId: user.id,
        codeHash,
        purpose: "PASSWORD_RESET",
        expiresAt: new Date(Date.now() + 15 * 60_000),
      },
    });
    await this.email.sendOtp(email, code, "PASSWORD_RESET");
  }
  return { status: "OK" };
}

async resetPassword(email: string, code: string, newPassword: string): Promise<{ status: "OK" }> {
  const user = await this.prisma.user.findUnique({ where: { email } });
  if (!user) throw new BadRequestException({ code: "INVALID_OTP" });

  const otp = await this.prisma.emailOtp.findFirst({
    where: { userId: user.id, purpose: "PASSWORD_RESET", usedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!otp) throw new BadRequestException({ code: "INVALID_OTP" });
  if (otp.expiresAt < new Date()) throw new BadRequestException({ code: "OTP_EXPIRED" });
  if (otp.attempts >= 5) throw new BadRequestException({ code: "TOO_MANY_ATTEMPTS" });
  const ok = await verifyOtpCode(otp.codeHash, code);
  if (!ok) {
    await this.prisma.emailOtp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    throw new BadRequestException({ code: "INVALID_OTP" });
  }

  const pepper = this.config.get<string>("argon2Pepper")!;
  const newHash = await hashPassword(newPassword, pepper);

  await this.prisma.$transaction([
    this.prisma.emailOtp.update({ where: { id: otp.id }, data: { usedAt: new Date() } }),
    this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: newHash } }),
    this.prisma.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    this.prisma.auditEvent.create({ data: { userId: user.id, eventType: "PASSWORD_RESET" } }),
  ]);
  return { status: "OK" };
}
```

- [ ] **Step 4: Add controller endpoints with explicit Throttle**

Add to `apps/api/src/auth/auth.controller.ts`:
```ts
import { Throttle } from "@nestjs/throttler";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";

@Public()
@Throttle({ default: { limit: 3, ttl: 3_600_000 } })
@Post("forgot-password")
@HttpCode(200)
forgotPassword(@Body() dto: ForgotPasswordDto): Promise<{ status: "OK" }> {
  return this.auth.forgotPassword(dto.email);
}

@Public()
@Throttle({ default: { limit: 5, ttl: 3_600_000 } })
@Post("reset-password")
@HttpCode(200)
resetPassword(@Body() dto: ResetPasswordDto): Promise<{ status: "OK" }> {
  return this.auth.resetPassword(dto.email, dto.code, dto.newPassword);
}
```

Also add `@Throttle({ default: { limit: 5, ttl: 900_000 } })` to `@Post("login")` and `@Throttle({ default: { limit: 3, ttl: 3_600_000 } })` to `@Post("verify-email")`.

- [ ] **Step 5: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration auth-reset`
Expected: 2 tests pass.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/auth apps/api/test/auth-reset.e2e-spec.ts
git commit -m "feat(api): POST /auth/forgot-password, /auth/reset-password + auth throttling"
```

---


## Milestone 3 — User Account

### Task 19: Add `UsersModule` with `GET /users/me` and `PATCH /users/me`

**Files:**
- Create: `apps/api/src/users/users.module.ts`
- Create: `apps/api/src/users/users.controller.ts`
- Create: `apps/api/src/users/users.service.ts`
- Create: `apps/api/src/users/dto/update-profile.dto.ts`
- Test: `apps/api/test/users-me.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/users-me.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("/users/me (e2e)", () => {
  let app: INestApplication;
  let accessToken: string;
  let code = "";

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();

    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "me@booksync.dev", password: "longenoughpassword" });
    const verify = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "me@booksync.dev", code });
    accessToken = verify.body.accessToken;
  });
  afterAll(async () => { await app.close(); });

  it("GET /users/me returns profile + plan", async () => {
    const res = await request(app.getHttpServer()).get("/api/v1/users/me").set("Authorization", `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.email).toBe("me@booksync.dev");
    expect(res.body.plan).toBe("FREE");
  });

  it("PATCH /users/me updates phone", async () => {
    const res = await request(app.getHttpServer()).patch("/api/v1/users/me").set("Authorization", `Bearer ${accessToken}`).send({ phone: "+436601234567" });
    expect(res.status).toBe(200);
    expect(res.body.phone).toBe("+436601234567");
  });
});
```

- [ ] **Step 2: Create the DTO**

`apps/api/src/users/dto/update-profile.dto.ts`:
```ts
import { IsOptional, IsString, Matches } from "class-validator";

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @Matches(/^\+?[1-9]\d{6,14}$/, { message: "phone must be E.164 format" })
  phone?: string;
}
```

- [ ] **Step 3: Implement `UsersService`**

`apps/api/src/users/users.service.ts`:
```ts
import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface UserProfile {
  id: string;
  email: string;
  plan: "FREE" | "PREMIUM";
  status: "ACTIVE" | "SUSPENDED" | "BANNED";
  emailVerified: boolean;
  phone: string | null;
  createdAt: Date;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string): Promise<UserProfile> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException({ code: "USER_NOT_FOUND" });
    return {
      id: user.id,
      email: user.email,
      plan: user.plan,
      status: user.status,
      emailVerified: user.emailVerified,
      phone: user.phone,
      createdAt: user.createdAt,
    };
  }

  async updateProfile(userId: string, patch: { phone?: string }): Promise<UserProfile> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { phone: patch.phone },
    });
    return this.getProfile(user.id);
  }
}
```

- [ ] **Step 4: Implement controller + module**

`apps/api/src/users/users.controller.ts`:
```ts
import { Body, Controller, Get, Patch } from "@nestjs/common";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AccessPayload } from "../auth/jwt.service";
import { UpdateProfileDto } from "./dto/update-profile.dto";
import { UsersService, UserProfile } from "./users.service";

@Controller("users/me")
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  me(@CurrentUser() user: AccessPayload): Promise<UserProfile> {
    return this.users.getProfile(user.sub);
  }

  @Patch()
  update(@CurrentUser() user: AccessPayload, @Body() dto: UpdateProfileDto): Promise<UserProfile> {
    return this.users.updateProfile(user.sub, dto);
  }
}
```

`apps/api/src/users/users.module.ts`:
```ts
import { Module } from "@nestjs/common";
import { UsersController } from "./users.controller";
import { UsersService } from "./users.service";

@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
```

- [ ] **Step 5: Register in AppModule**

Add `UsersModule` to imports of `apps/api/src/app.module.ts`.

- [ ] **Step 6: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration users-me`
Expected: 2 tests pass.

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/users apps/api/test/users-me.e2e-spec.ts apps/api/src/app.module.ts
git commit -m "feat(api): GET + PATCH /users/me"
```

---

### Task 20: Implement `POST /users/me/change-password`

**Files:**
- Modify: `apps/api/src/users/users.service.ts`
- Modify: `apps/api/src/users/users.controller.ts`
- Create: `apps/api/src/users/dto/change-password.dto.ts`
- Test: `apps/api/test/users-change-password.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/users-change-password.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("POST /users/me/change-password (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();

    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "cp@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "cp@booksync.dev", code });
    access = v.body.accessToken;
  });
  afterAll(async () => { await app.close(); });

  it("changes password when current matches", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/users/me/change-password")
      .set("Authorization", `Bearer ${access}`)
      .send({ currentPassword: "longenoughpassword", newPassword: "newlongerpassword123" });
    expect(res.status).toBe(200);
    const login = await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email: "cp@booksync.dev", password: "newlongerpassword123" });
    expect(login.status).toBe(200);
  });

  it("rejects wrong current password with 401", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/users/me/change-password")
      .set("Authorization", `Bearer ${access}`)
      .send({ currentPassword: "incorrectone", newPassword: "anotherlongpassword" });
    expect(res.status).toBe(401);
  });
});
```

- [ ] **Step 2: Create DTO**

`apps/api/src/users/dto/change-password.dto.ts`:
```ts
import { IsString, MinLength } from "class-validator";

export class ChangePasswordDto {
  @IsString() currentPassword!: string;
  @IsString() @MinLength(12) newPassword!: string;
}
```

- [ ] **Step 3: Extend `UsersService`**

Add to `apps/api/src/users/users.service.ts`:
```ts
import { UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { hashPassword, verifyPassword } from "../auth/auth.utils";

// Inject ConfigService in constructor.

async changePassword(userId: string, current: string, next: string): Promise<{ status: "OK" }> {
  const pepper = this.config.get<string>("argon2Pepper")!;
  const user = await this.prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new UnauthorizedException({ code: "USER_NOT_FOUND" });
  const ok = await verifyPassword(user.passwordHash, current, pepper);
  if (!ok) throw new UnauthorizedException({ code: "INVALID_CREDENTIALS" });

  const newHash = await hashPassword(next, pepper);
  await this.prisma.$transaction([
    this.prisma.user.update({ where: { id: userId }, data: { passwordHash: newHash } }),
    this.prisma.auditEvent.create({ data: { userId, eventType: "PASSWORD_CHANGE" } }),
  ]);
  return { status: "OK" };
}
```

- [ ] **Step 4: Add controller endpoint**

Add to `apps/api/src/users/users.controller.ts`:
```ts
import { Post, HttpCode } from "@nestjs/common";
import { ChangePasswordDto } from "./dto/change-password.dto";

@Post("change-password")
@HttpCode(200)
changePassword(@CurrentUser() user: AccessPayload, @Body() dto: ChangePasswordDto): Promise<{ status: "OK" }> {
  return this.users.changePassword(user.sub, dto.currentPassword, dto.newPassword);
}
```

- [ ] **Step 5: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration users-change-password`

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/users apps/api/test/users-change-password.e2e-spec.ts
git commit -m "feat(api): POST /users/me/change-password"
```

---

### Task 21: Implement email change flow

**Files:**
- Modify: `apps/api/src/users/users.service.ts`
- Modify: `apps/api/src/users/users.controller.ts`
- Create: `apps/api/src/users/dto/change-email.dto.ts`
- Create: `apps/api/src/users/dto/verify-email-change.dto.ts`
- Test: `apps/api/test/users-change-email.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/users-change-email.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Email change (e2e)", () => {
  let app: INestApplication;
  let access: string;
  const sentOtps: { to: string; code: string }[] = [];
  const sendEmailChangedNotice = jest.fn();

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (to, code) => { sentOtps.push({ to, code }); return "msg"; }),
        sendEmailChangedNotice,
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();

    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "ce@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "ce@booksync.dev", code: sentOtps[0].code });
    access = v.body.accessToken;
  });
  afterAll(async () => { await app.close(); });

  it("sends OTP to new email, then on verify rotates email + notifies old address", async () => {
    const initial = sentOtps.length;
    await request(app.getHttpServer()).post("/api/v1/users/me/change-email")
      .set("Authorization", `Bearer ${access}`).send({ newEmail: "ce2@booksync.dev" }).expect(200);
    const sent = sentOtps[initial];
    expect(sent.to).toBe("ce2@booksync.dev");

    await request(app.getHttpServer()).post("/api/v1/users/me/verify-email-change")
      .set("Authorization", `Bearer ${access}`).send({ code: sent.code }).expect(200);

    expect(sendEmailChangedNotice).toHaveBeenCalledWith("ce@booksync.dev", "ce2@booksync.dev");
    const login = await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email: "ce2@booksync.dev", password: "longenoughpassword" });
    expect(login.status).toBe(200);
  });
});
```

- [ ] **Step 2: Create DTOs**

`apps/api/src/users/dto/change-email.dto.ts`:
```ts
import { IsEmail } from "class-validator";
export class ChangeEmailDto { @IsEmail() newEmail!: string; }
```

`apps/api/src/users/dto/verify-email-change.dto.ts`:
```ts
import { IsString, Length } from "class-validator";
export class VerifyEmailChangeDto { @IsString() @Length(6, 6) code!: string; }
```

- [ ] **Step 3: Extend `UsersService`**

Add to `apps/api/src/users/users.service.ts` (inject `EmailService`):
```ts
import { BadRequestException, ConflictException } from "@nestjs/common";
import { EmailService } from "../email/email.service";
import { generateOtpCode, hashOtpCode, verifyOtpCode } from "../auth/auth.utils";

async startEmailChange(userId: string, newEmail: string): Promise<{ status: "OTP_SENT" }> {
  const existing = await this.prisma.user.findUnique({ where: { email: newEmail } });
  if (existing) throw new ConflictException({ code: "EMAIL_TAKEN" });

  const code = generateOtpCode();
  const codeHash = await hashOtpCode(code);
  await this.prisma.emailOtp.create({
    data: {
      userId,
      codeHash,
      purpose: "EMAIL_CHANGE",
      expiresAt: new Date(Date.now() + 15 * 60_000),
      meta: { newEmail },
    },
  });
  await this.email.sendOtp(newEmail, code, "EMAIL_CHANGE");
  return { status: "OTP_SENT" };
}

async verifyEmailChange(userId: string, code: string): Promise<{ status: "OK" }> {
  const otp = await this.prisma.emailOtp.findFirst({
    where: { userId, purpose: "EMAIL_CHANGE", usedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!otp) throw new BadRequestException({ code: "INVALID_OTP" });
  if (otp.expiresAt < new Date()) throw new BadRequestException({ code: "OTP_EXPIRED" });
  const ok = await verifyOtpCode(otp.codeHash, code);
  if (!ok) {
    await this.prisma.emailOtp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    throw new BadRequestException({ code: "INVALID_OTP" });
  }

  const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const newEmail = (otp.meta as { newEmail: string }).newEmail;
  const oldEmail = user.email;

  await this.prisma.$transaction([
    this.prisma.emailOtp.update({ where: { id: otp.id }, data: { usedAt: new Date() } }),
    this.prisma.user.update({ where: { id: userId }, data: { email: newEmail } }),
    this.prisma.auditEvent.create({ data: { userId, eventType: "EMAIL_CHANGE", detail: { oldEmail, newEmail } } }),
  ]);
  await this.email.sendEmailChangedNotice(oldEmail, newEmail);
  return { status: "OK" };
}
```

- [ ] **Step 4: Add controller endpoints**

Add to `apps/api/src/users/users.controller.ts`:
```ts
import { ChangeEmailDto } from "./dto/change-email.dto";
import { VerifyEmailChangeDto } from "./dto/verify-email-change.dto";

@Post("change-email")
@HttpCode(200)
changeEmail(@CurrentUser() user: AccessPayload, @Body() dto: ChangeEmailDto): Promise<{ status: "OTP_SENT" }> {
  return this.users.startEmailChange(user.sub, dto.newEmail);
}

@Post("verify-email-change")
@HttpCode(200)
verifyEmailChange(@CurrentUser() user: AccessPayload, @Body() dto: VerifyEmailChangeDto): Promise<{ status: "OK" }> {
  return this.users.verifyEmailChange(user.sub, dto.code);
}
```

- [ ] **Step 5: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration users-change-email`

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/users apps/api/test/users-change-email.e2e-spec.ts
git commit -m "feat(api): email change flow with OTP + old-address notification"
```

---

### Task 22: Implement `DELETE /users/me` (soft-erasure)

**Files:**
- Modify: `apps/api/src/users/users.service.ts`
- Modify: `apps/api/src/users/users.controller.ts`
- Test: `apps/api/test/users-delete.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/users-delete.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { PrismaClient } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("DELETE /users/me (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";
  const prisma = new PrismaClient();

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "del@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "del@booksync.dev", code });
    access = v.body.accessToken;
  });
  afterAll(async () => { await app.close(); await prisma.$disconnect(); });

  it("soft-deletes the user and revokes all sessions", async () => {
    const res = await request(app.getHttpServer()).delete("/api/v1/users/me").set("Authorization", `Bearer ${access}`);
    expect(res.status).toBe(200);

    const user = await prisma.user.findFirst({ where: { email: "del@booksync.dev" } });
    expect(user!.deletedAt).not.toBeNull();

    const sessions = await prisma.session.findMany({ where: { userId: user!.id } });
    expect(sessions.every((s) => s.revokedAt !== null)).toBe(true);
  });
});
```

- [ ] **Step 2: Extend `UsersService`**

Add to `apps/api/src/users/users.service.ts`:
```ts
async eraseAccount(userId: string): Promise<{ status: "OK" }> {
  const now = new Date();
  await this.prisma.$transaction([
    this.prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
    this.prisma.bookmark.updateMany({ where: { userId, deletedAt: null }, data: { deletedAt: now } }),
    this.prisma.collection.updateMany({ where: { userId, deletedAt: null }, data: { deletedAt: now } }),
    this.prisma.device.updateMany({ where: { userId, deletedAt: null }, data: { deletedAt: now } }),
    this.prisma.vaultKey.updateMany({ where: { userId, deletedAt: null }, data: { deletedAt: now } }),
    this.prisma.user.update({ where: { id: userId }, data: { deletedAt: now } }),
    this.prisma.auditEvent.create({ data: { userId, eventType: "GDPR_ERASURE_REQUEST" } }),
  ]);
  return { status: "OK" };
}
```

- [ ] **Step 3: Add controller endpoint**

Add to `apps/api/src/users/users.controller.ts`:
```ts
import { Delete } from "@nestjs/common";

@Delete()
@HttpCode(200)
erase(@CurrentUser() user: AccessPayload): Promise<{ status: "OK" }> {
  return this.users.eraseAccount(user.sub);
}
```

- [ ] **Step 4: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration users-delete`

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/users apps/api/test/users-delete.e2e-spec.ts
git commit -m "feat(api): DELETE /users/me (GDPR soft-erasure)"
```

---

### Task 23: Add `AuditInterceptor` for security-event logging

**Files:**
- Create: `apps/api/src/common/services/audit.service.ts`
- Create: `apps/api/src/common/interceptors/audit.interceptor.ts`
- Test: `apps/api/src/common/services/audit.service.spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/src/common/services/audit.service.spec.ts`:
```ts
import { AuditService } from "./audit.service";
import { PrismaService } from "../../prisma/prisma.service";

describe("AuditService", () => {
  let svc: AuditService;
  let prisma: { auditEvent: { create: jest.Mock } };

  beforeEach(() => {
    prisma = { auditEvent: { create: jest.fn().mockResolvedValue({}) } };
    svc = new AuditService(prisma as unknown as PrismaService);
  });

  it("records an event with the standard shape", async () => {
    await svc.record({ userId: "u-1", eventType: "LOGIN", ip: "1.2.3.4", userAgent: "x", detail: { plan: "FREE" } });
    expect(prisma.auditEvent.create).toHaveBeenCalledWith({
      data: { userId: "u-1", eventType: "LOGIN", ip: "1.2.3.4", userAgent: "x", detail: { plan: "FREE" } },
    });
  });
});
```

- [ ] **Step 2: Implement `AuditService`**

`apps/api/src/common/services/audit.service.ts`:
```ts
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";

export interface AuditEventInput {
  userId: string;
  eventType: string;
  ip?: string;
  userAgent?: string;
  detail?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: AuditEventInput): Promise<void> {
    await this.prisma.auditEvent.create({
      data: {
        userId: input.userId,
        eventType: input.eventType,
        ip: input.ip ?? null,
        userAgent: input.userAgent ?? null,
        detail: input.detail ?? undefined,
      },
    });
  }
}
```

- [ ] **Step 3: Expose `AuditService` via a global `CommonModule`**

Create `apps/api/src/common/common.module.ts`:
```ts
import { Global, Module } from "@nestjs/common";
import { AuditService } from "./services/audit.service";

@Global()
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class CommonModule {}
```

Register `CommonModule` in `apps/api/src/app.module.ts` imports.

- [ ] **Step 4: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test audit.service`

- [ ] **Step 5: Wire into AuthService**

Modify `auth.service.ts` so `login`, `register`, `reset-password`, `verify-email`, `logout` call `audit.record(...)` with appropriate `eventType` and the request IP/UA passed through from the controller (extend the controllers to pass `@Req() req` and forward `req.ip` + `req.headers["user-agent"]` to the service methods). Show a minimal example for `login`:

In `auth.controller.ts`:
```ts
import { Req } from "@nestjs/common";
import { Request } from "express";

@Public()
@Throttle({ default: { limit: 5, ttl: 900_000 } })
@Post("login")
@HttpCode(200)
login(@Body() dto: LoginDto, @Req() req: Request): Promise<{ accessToken: string; refreshToken: string }> {
  return this.auth.login(dto.email, dto.password, dto.deviceLabel, {
    ip: req.ip,
    userAgent: req.headers["user-agent"],
  });
}
```

Update `auth.service.ts` `login()` signature accordingly to accept the optional context and call `this.audit.record({ userId: user.id, eventType: "LOGIN", ip, userAgent })` after issuing tokens. Inject `AuditService` in `AuthService`.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/common apps/api/src/auth apps/api/src/app.module.ts
git commit -m "feat(api): audit service + log auth events"
```

---


## Milestone 4 — Vault + Crypto Package

### Task 24: Implement `@booksync/crypto` (XChaCha20-Poly1305 + Argon2id)

**Files:**
- Create: `packages/crypto/src/argon2.ts`
- Create: `packages/crypto/src/xchacha20.ts`
- Modify: `packages/crypto/src/index.ts`
- Create: `packages/crypto/src/argon2.spec.ts`
- Create: `packages/crypto/src/xchacha20.spec.ts`
- Create: `packages/crypto/jest.config.cjs`

- [ ] **Step 1: Create `packages/crypto/jest.config.cjs`**

```js
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  rootDir: "src",
  testRegex: ".*\\.spec\\.ts$",
  moduleFileExtensions: ["ts", "js"],
};
```

- [ ] **Step 2: Write failing test for argon2**

`packages/crypto/src/argon2.spec.ts`:
```ts
import { deriveVaultKey } from "./argon2";

describe("deriveVaultKey", () => {
  it("derives a 32-byte key deterministically from the same input", async () => {
    const salt = new Uint8Array(16).fill(7);
    const k1 = await deriveVaultKey("password", salt, { memLimit: 65536, opsLimit: 3 });
    const k2 = await deriveVaultKey("password", salt, { memLimit: 65536, opsLimit: 3 });
    expect(k1.length).toBe(32);
    expect(Buffer.from(k1).equals(Buffer.from(k2))).toBe(true);
  });
});
```

- [ ] **Step 3: Implement `deriveVaultKey`**

`packages/crypto/src/argon2.ts`:
```ts
import _sodium from "libsodium-wrappers";

export interface KdfParams {
  memLimit: number; // bytes
  opsLimit: number;
}

let ready: Promise<typeof _sodium> | null = null;
function sodium(): Promise<typeof _sodium> {
  if (!ready) ready = _sodium.ready.then(() => _sodium);
  return ready;
}

export async function deriveVaultKey(password: string, salt: Uint8Array, params: KdfParams): Promise<Uint8Array> {
  const s = await sodium();
  return s.crypto_pwhash(
    32,
    password,
    salt,
    params.opsLimit,
    params.memLimit,
    s.crypto_pwhash_ALG_ARGON2ID13,
  );
}
```

- [ ] **Step 4: Write failing test for xchacha20**

`packages/crypto/src/xchacha20.spec.ts`:
```ts
import { encrypt, decrypt, generateNonce, generateKey } from "./xchacha20";

describe("xchacha20-poly1305", () => {
  it("round-trips a payload", async () => {
    const key = await generateKey();
    const nonce = await generateNonce();
    const cipher = await encrypt(new TextEncoder().encode("hello, vault"), nonce, key);
    const plain = await decrypt(cipher, nonce, key);
    expect(new TextDecoder().decode(plain)).toBe("hello, vault");
  });

  it("rejects tampered ciphertext", async () => {
    const key = await generateKey();
    const nonce = await generateNonce();
    const cipher = await encrypt(new TextEncoder().encode("hello"), nonce, key);
    cipher[0] ^= 0xff;
    await expect(decrypt(cipher, nonce, key)).rejects.toThrow();
  });
});
```

- [ ] **Step 5: Implement xchacha20**

`packages/crypto/src/xchacha20.ts`:
```ts
import _sodium from "libsodium-wrappers";

let ready: Promise<typeof _sodium> | null = null;
function sodium(): Promise<typeof _sodium> {
  if (!ready) ready = _sodium.ready.then(() => _sodium);
  return ready;
}

export async function generateKey(): Promise<Uint8Array> {
  const s = await sodium();
  return s.crypto_aead_xchacha20poly1305_ietf_keygen();
}

export async function generateNonce(): Promise<Uint8Array> {
  const s = await sodium();
  return s.randombytes_buf(s.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES);
}

export async function encrypt(plain: Uint8Array, nonce: Uint8Array, key: Uint8Array, aad?: Uint8Array): Promise<Uint8Array> {
  const s = await sodium();
  return s.crypto_aead_xchacha20poly1305_ietf_encrypt(plain, aad ?? null, null, nonce, key);
}

export async function decrypt(cipher: Uint8Array, nonce: Uint8Array, key: Uint8Array, aad?: Uint8Array): Promise<Uint8Array> {
  const s = await sodium();
  return s.crypto_aead_xchacha20poly1305_ietf_decrypt(null, cipher, aad ?? null, nonce, key);
}
```

- [ ] **Step 6: Update `packages/crypto/src/index.ts`**

```ts
export * from "./argon2";
export * from "./xchacha20";
```

- [ ] **Step 7: Run tests + build**

Run: `pnpm --filter @booksync/crypto test && pnpm --filter @booksync/crypto build`
Expected: all tests pass; `dist/` populated.

- [ ] **Step 8: Commit**

```bash
git add packages/crypto
git commit -m "feat(crypto): implement XChaCha20-Poly1305 + Argon2id key derivation"
```

---

### Task 25: Implement `/vault/key` GET and PUT

**Files:**
- Create: `apps/api/src/vault/vault.module.ts`
- Create: `apps/api/src/vault/vault.service.ts`
- Create: `apps/api/src/vault/vault.controller.ts`
- Create: `apps/api/src/vault/dto/put-vault-key.dto.ts`
- Test: `apps/api/test/vault-key.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/vault-key.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Vault key (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "vk@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "vk@booksync.dev", code });
    access = v.body.accessToken;
  });
  afterAll(async () => { await app.close(); });

  it("PUT then GET returns the stored wrapped key", async () => {
    const wrappedKey = Buffer.from(new Uint8Array([1, 2, 3, 4])).toString("base64");
    const kdfParams = { memLimit: 65536, opsLimit: 3, salt: "deadbeef" };
    const put = await request(app.getHttpServer()).put("/api/v1/vault/key").set("Authorization", `Bearer ${access}`).send({ wrappedKey, kdfParams });
    expect(put.status).toBe(200);

    const get = await request(app.getHttpServer()).get("/api/v1/vault/key").set("Authorization", `Bearer ${access}`);
    expect(get.status).toBe(200);
    expect(get.body).toEqual({ wrappedKey, kdfParams });
  });

  it("GET returns 404 before any PUT", async () => {
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "vk2@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "vk2@booksync.dev", code });
    const fresh = v.body.accessToken;
    const res = await request(app.getHttpServer()).get("/api/v1/vault/key").set("Authorization", `Bearer ${fresh}`);
    expect(res.status).toBe(404);
  });
});
```

- [ ] **Step 2: Create DTO**

`apps/api/src/vault/dto/put-vault-key.dto.ts`:
```ts
import { IsObject, IsString } from "class-validator";

export class PutVaultKeyDto {
  @IsString() wrappedKey!: string;
  @IsObject() kdfParams!: Record<string, unknown>;
}
```

- [ ] **Step 3: Implement service**

`apps/api/src/vault/vault.service.ts`:
```ts
import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export interface VaultKeyResponse {
  wrappedKey: string;
  kdfParams: Record<string, unknown>;
}

@Injectable()
export class VaultService {
  constructor(private readonly prisma: PrismaService) {}

  async get(userId: string): Promise<VaultKeyResponse> {
    const v = await this.prisma.vaultKey.findUnique({ where: { userId } });
    if (!v || v.deletedAt) throw new NotFoundException({ code: "VAULT_NOT_FOUND" });
    return { wrappedKey: v.wrappedKey, kdfParams: v.kdfParams as Record<string, unknown> };
  }

  async put(userId: string, wrappedKey: string, kdfParams: Record<string, unknown>): Promise<{ status: "OK" }> {
    await this.prisma.vaultKey.upsert({
      where: { userId },
      update: { wrappedKey, kdfParams: kdfParams as Prisma.InputJsonValue, deletedAt: null },
      create: { userId, wrappedKey, kdfParams: kdfParams as Prisma.InputJsonValue },
    });
    return { status: "OK" };
  }
}
```

- [ ] **Step 4: Controller + module**

`apps/api/src/vault/vault.controller.ts`:
```ts
import { Body, Controller, Get, HttpCode, Put } from "@nestjs/common";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AccessPayload } from "../auth/jwt.service";
import { VaultService, VaultKeyResponse } from "./vault.service";
import { PutVaultKeyDto } from "./dto/put-vault-key.dto";

@Controller("vault")
export class VaultController {
  constructor(private readonly vault: VaultService) {}

  @Get("key")
  get(@CurrentUser() user: AccessPayload): Promise<VaultKeyResponse> {
    return this.vault.get(user.sub);
  }

  @Put("key")
  @HttpCode(200)
  put(@CurrentUser() user: AccessPayload, @Body() dto: PutVaultKeyDto): Promise<{ status: "OK" }> {
    return this.vault.put(user.sub, dto.wrappedKey, dto.kdfParams);
  }
}
```

`apps/api/src/vault/vault.module.ts`:
```ts
import { Module } from "@nestjs/common";
import { VaultController } from "./vault.controller";
import { VaultService } from "./vault.service";

@Module({
  controllers: [VaultController],
  providers: [VaultService],
})
export class VaultModule {}
```

Register `VaultModule` in `apps/api/src/app.module.ts` imports.

- [ ] **Step 5: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration vault-key`

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/vault apps/api/test/vault-key.e2e-spec.ts apps/api/src/app.module.ts
git commit -m "feat(api): GET + PUT /vault/key"
```

---

## Milestone 5 — Collections + Sync Targets

### Task 26: Add `FreemiumService` (limit assertions used across modules)

**Files:**
- Create: `apps/api/src/common/services/freemium.service.ts`
- Modify: `apps/api/src/common/common.module.ts`
- Test: `apps/api/src/common/services/freemium.service.spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/src/common/services/freemium.service.spec.ts`:
```ts
import { FreemiumService } from "./freemium.service";
import { PrismaService } from "../../prisma/prisma.service";
import { ForbiddenException } from "@nestjs/common";

describe("FreemiumService", () => {
  let svc: FreemiumService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      user: { findUniqueOrThrow: jest.fn().mockResolvedValue({ id: "u-1", plan: "FREE" }) },
      bookmark: { count: jest.fn() },
      collection: { count: jest.fn() },
      device: { count: jest.fn() },
    };
    svc = new FreemiumService(prisma as PrismaService);
  });

  it("allows free user with 49 bookmarks", async () => {
    prisma.bookmark.count.mockResolvedValue(49);
    await expect(svc.assertBookmarkLimit("u-1")).resolves.toBeUndefined();
  });

  it("rejects free user with 50 bookmarks", async () => {
    prisma.bookmark.count.mockResolvedValue(50);
    await expect(svc.assertBookmarkLimit("u-1")).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("never rejects premium user", async () => {
    prisma.user.findUniqueOrThrow.mockResolvedValue({ id: "u-1", plan: "PREMIUM" });
    prisma.bookmark.count.mockResolvedValue(1_000_000);
    await expect(svc.assertBookmarkLimit("u-1")).resolves.toBeUndefined();
  });
});
```

- [ ] **Step 2: Implement `FreemiumService`**

`apps/api/src/common/services/freemium.service.ts`:
```ts
import { ForbiddenException, Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";

export const LIMITS = { bookmarks: 50, collections: 3, devices: 2 } as const;

@Injectable()
export class FreemiumService {
  constructor(private readonly prisma: PrismaService) {}

  private async planOf(userId: string): Promise<"FREE" | "PREMIUM"> {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    return u.plan;
  }

  async assertBookmarkLimit(userId: string, extra = 1): Promise<void> {
    if ((await this.planOf(userId)) === "PREMIUM") return;
    const current = await this.prisma.bookmark.count({ where: { userId } });
    if (current + extra > LIMITS.bookmarks) {
      throw new ForbiddenException({ code: "LIMIT_REACHED", limit: LIMITS.bookmarks, current, scope: "BOOKMARKS" });
    }
  }

  async assertCollectionLimit(userId: string): Promise<void> {
    if ((await this.planOf(userId)) === "PREMIUM") return;
    const current = await this.prisma.collection.count({ where: { userId } });
    if (current + 1 > LIMITS.collections) {
      throw new ForbiddenException({ code: "LIMIT_REACHED", limit: LIMITS.collections, current, scope: "COLLECTIONS" });
    }
  }

  async assertDeviceLimit(userId: string): Promise<void> {
    if ((await this.planOf(userId)) === "PREMIUM") return;
    const current = await this.prisma.device.count({ where: { userId } });
    if (current + 1 > LIMITS.devices) {
      throw new ForbiddenException({ code: "DEVICE_LIMIT_REACHED", limit: LIMITS.devices, current });
    }
  }
}
```

- [ ] **Step 3: Export from `CommonModule`**

Update `apps/api/src/common/common.module.ts`:
```ts
import { Global, Module } from "@nestjs/common";
import { AuditService } from "./services/audit.service";
import { FreemiumService } from "./services/freemium.service";

@Global()
@Module({
  providers: [AuditService, FreemiumService],
  exports: [AuditService, FreemiumService],
})
export class CommonModule {}
```

- [ ] **Step 4: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test freemium.service`

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/common
git commit -m "feat(api): add FreemiumService with bookmark/collection/device limits"
```

---

### Task 27: Implement Collections CRUD

**Files:**
- Create: `apps/api/src/collections/collections.module.ts`
- Create: `apps/api/src/collections/collections.controller.ts`
- Create: `apps/api/src/collections/collections.service.ts`
- Create: `apps/api/src/collections/dto/create-collection.dto.ts`
- Create: `apps/api/src/collections/dto/update-collection.dto.ts`
- Test: `apps/api/test/collections-crud.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/collections-crud.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Collections CRUD (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "col@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "col@booksync.dev", code });
    access = v.body.accessToken;
  });
  afterAll(async () => { await app.close(); });

  it("creates, lists, updates, soft-deletes a collection", async () => {
    const create = await request(app.getHttpServer()).post("/api/v1/collections")
      .set("Authorization", `Bearer ${access}`)
      .send({ name: "Work", icon: "briefcase", color: "#6366F1" });
    expect(create.status).toBe(201);
    const id = create.body.id;

    const list = await request(app.getHttpServer()).get("/api/v1/collections").set("Authorization", `Bearer ${access}`);
    expect(list.body.length).toBe(1);

    const upd = await request(app.getHttpServer()).patch(`/api/v1/collections/${id}`)
      .set("Authorization", `Bearer ${access}`).send({ name: "Work v2" });
    expect(upd.body.name).toBe("Work v2");

    const del = await request(app.getHttpServer()).delete(`/api/v1/collections/${id}`).set("Authorization", `Bearer ${access}`);
    expect(del.status).toBe(200);

    const list2 = await request(app.getHttpServer()).get("/api/v1/collections").set("Authorization", `Bearer ${access}`);
    expect(list2.body.length).toBe(0);
  });

  it("enforces the 3-collection free limit on create", async () => {
    for (let i = 0; i < 3; i++) {
      await request(app.getHttpServer()).post("/api/v1/collections").set("Authorization", `Bearer ${access}`).send({ name: `C${i}` }).expect(201);
    }
    const res = await request(app.getHttpServer()).post("/api/v1/collections").set("Authorization", `Bearer ${access}`).send({ name: "C4" });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("LIMIT_REACHED");
  });
});
```

- [ ] **Step 2: Create DTOs**

`apps/api/src/collections/dto/create-collection.dto.ts`:
```ts
import { IsHexColor, IsOptional, IsString, MaxLength } from "class-validator";

export class CreateCollectionDto {
  @IsString() @MaxLength(80) name!: string;
  @IsOptional() @IsString() @MaxLength(40) icon?: string;
  @IsOptional() @IsHexColor() color?: string;
}
```

`apps/api/src/collections/dto/update-collection.dto.ts`:
```ts
import { IsHexColor, IsInt, IsOptional, IsString, MaxLength } from "class-validator";

export class UpdateCollectionDto {
  @IsOptional() @IsString() @MaxLength(80) name?: string;
  @IsOptional() @IsString() @MaxLength(40) icon?: string;
  @IsOptional() @IsHexColor() color?: string;
  @IsOptional() @IsInt() sortOrder?: number;
}
```

- [ ] **Step 3: Implement service**

`apps/api/src/collections/collections.service.ts`:
```ts
import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { FreemiumService } from "../common/services/freemium.service";
import { CreateCollectionDto } from "./dto/create-collection.dto";
import { UpdateCollectionDto } from "./dto/update-collection.dto";

@Injectable()
export class CollectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly freemium: FreemiumService,
  ) {}

  async list(userId: string) {
    return this.prisma.collection.findMany({ where: { userId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  }

  async create(userId: string, dto: CreateCollectionDto) {
    await this.freemium.assertCollectionLimit(userId);
    return this.prisma.collection.create({
      data: {
        userId,
        name: dto.name,
        icon: dto.icon ?? null,
        color: dto.color ?? null,
      },
    });
  }

  async update(userId: string, id: string, dto: UpdateCollectionDto) {
    const existing = await this.prisma.collection.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException({ code: "NOT_FOUND" });
    return this.prisma.collection.update({ where: { id }, data: dto });
  }

  async remove(userId: string, id: string): Promise<{ status: "OK" }> {
    const existing = await this.prisma.collection.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException({ code: "NOT_FOUND" });
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.bookmarkCollection.updateMany({ where: { collectionId: id, deletedAt: null }, data: { deletedAt: now } }),
      this.prisma.collection.update({ where: { id }, data: { deletedAt: now } }),
    ]);
    return { status: "OK" };
  }
}
```

- [ ] **Step 4: Controller + module**

`apps/api/src/collections/collections.controller.ts`:
```ts
import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from "@nestjs/common";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AccessPayload } from "../auth/jwt.service";
import { CollectionsService } from "./collections.service";
import { CreateCollectionDto } from "./dto/create-collection.dto";
import { UpdateCollectionDto } from "./dto/update-collection.dto";

@Controller("collections")
export class CollectionsController {
  constructor(private readonly svc: CollectionsService) {}

  @Get() list(@CurrentUser() u: AccessPayload) { return this.svc.list(u.sub); }

  @Post() create(@CurrentUser() u: AccessPayload, @Body() dto: CreateCollectionDto) { return this.svc.create(u.sub, dto); }

  @Patch(":id")
  update(@CurrentUser() u: AccessPayload, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateCollectionDto) {
    return this.svc.update(u.sub, id, dto);
  }

  @Delete(":id")
  @HttpCode(200)
  remove(@CurrentUser() u: AccessPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.remove(u.sub, id);
  }
}
```

`apps/api/src/collections/collections.module.ts`:
```ts
import { Module } from "@nestjs/common";
import { CollectionsController } from "./collections.controller";
import { CollectionsService } from "./collections.service";

@Module({
  controllers: [CollectionsController],
  providers: [CollectionsService],
  exports: [CollectionsService],
})
export class CollectionsModule {}
```

Register `CollectionsModule` in AppModule imports.

- [ ] **Step 5: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration collections-crud`

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/collections apps/api/test/collections-crud.e2e-spec.ts apps/api/src/app.module.ts
git commit -m "feat(api): collections CRUD with freemium gate"
```

---

### Task 28: Implement `CollectionSyncTarget` endpoints

**Files:**
- Modify: `apps/api/src/collections/collections.service.ts`
- Modify: `apps/api/src/collections/collections.controller.ts`
- Create: `apps/api/src/collections/dto/create-sync-target.dto.ts`
- Test: `apps/api/test/collections-sync-targets.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/collections-sync-targets.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Collection sync targets (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";
  let collectionId: string;

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "st@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "st@booksync.dev", code });
    access = v.body.accessToken;
    const c = await request(app.getHttpServer()).post("/api/v1/collections").set("Authorization", `Bearer ${access}`).send({ name: "Work" });
    collectionId = c.body.id;
  });
  afterAll(async () => { await app.close(); });

  it("creates, lists, deletes a sync target", async () => {
    const create = await request(app.getHttpServer()).post(`/api/v1/collections/${collectionId}/sync-targets`)
      .set("Authorization", `Bearer ${access}`).send({ browser: "CHROME", profileLabel: "Work Profile" });
    expect(create.status).toBe(201);
    const id = create.body.id;

    const list = await request(app.getHttpServer()).get(`/api/v1/collections/${collectionId}/sync-targets`).set("Authorization", `Bearer ${access}`);
    expect(list.body.length).toBe(1);

    const del = await request(app.getHttpServer()).delete(`/api/v1/collections/${collectionId}/sync-targets/${id}`).set("Authorization", `Bearer ${access}`);
    expect(del.status).toBe(200);
  });
});
```

- [ ] **Step 2: Create DTO**

`apps/api/src/collections/dto/create-sync-target.dto.ts`:
```ts
import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";

export class CreateSyncTargetDto {
  @IsIn(["CHROME", "BRAVE", "EDGE", "OPERA", "FIREFOX", "SAFARI"]) browser!: "CHROME" | "BRAVE" | "EDGE" | "OPERA" | "FIREFOX" | "SAFARI";
  @IsOptional() @IsString() @MaxLength(80) profileLabel?: string;
}
```

- [ ] **Step 3: Extend service**

Add to `apps/api/src/collections/collections.service.ts`:
```ts
import { CreateSyncTargetDto } from "./dto/create-sync-target.dto";
import { Browser } from "@prisma/client";

private async assertOwnsCollection(userId: string, collectionId: string): Promise<void> {
  const c = await this.prisma.collection.findFirst({ where: { id: collectionId, userId } });
  if (!c) throw new NotFoundException({ code: "NOT_FOUND" });
}

async listSyncTargets(userId: string, collectionId: string) {
  await this.assertOwnsCollection(userId, collectionId);
  return this.prisma.collectionSyncTarget.findMany({ where: { collectionId, isActive: true } });
}

async createSyncTarget(userId: string, collectionId: string, dto: CreateSyncTargetDto) {
  await this.assertOwnsCollection(userId, collectionId);
  return this.prisma.collectionSyncTarget.create({
    data: {
      collectionId,
      browser: dto.browser as Browser,
      profileLabel: dto.profileLabel ?? null,
    },
  });
}

async deleteSyncTarget(userId: string, collectionId: string, targetId: string): Promise<{ status: "OK" }> {
  await this.assertOwnsCollection(userId, collectionId);
  const t = await this.prisma.collectionSyncTarget.findFirst({ where: { id: targetId, collectionId } });
  if (!t) throw new NotFoundException({ code: "NOT_FOUND" });
  await this.prisma.collectionSyncTarget.update({ where: { id: targetId }, data: { deletedAt: new Date(), isActive: false } });
  return { status: "OK" };
}
```

- [ ] **Step 4: Add controller endpoints**

Add to `apps/api/src/collections/collections.controller.ts`:
```ts
import { CreateSyncTargetDto } from "./dto/create-sync-target.dto";

@Get(":id/sync-targets")
listTargets(@CurrentUser() u: AccessPayload, @Param("id", ParseUUIDPipe) id: string) {
  return this.svc.listSyncTargets(u.sub, id);
}

@Post(":id/sync-targets")
createTarget(@CurrentUser() u: AccessPayload, @Param("id", ParseUUIDPipe) id: string, @Body() dto: CreateSyncTargetDto) {
  return this.svc.createSyncTarget(u.sub, id, dto);
}

@Delete(":id/sync-targets/:targetId")
@HttpCode(200)
deleteTarget(@CurrentUser() u: AccessPayload, @Param("id", ParseUUIDPipe) id: string, @Param("targetId", ParseUUIDPipe) targetId: string) {
  return this.svc.deleteSyncTarget(u.sub, id, targetId);
}
```

- [ ] **Step 5: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration collections-sync-targets`

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/collections apps/api/test/collections-sync-targets.e2e-spec.ts
git commit -m "feat(api): per-collection sync target endpoints"
```

---

### Task 29: Ensure soft-delete cascades for collection membership rows

**Files:**
- Modify: `apps/api/src/collections/collections.service.spec.ts`
- (covered by Task 27 cascading logic; this task adds a regression test only)

- [ ] **Step 1: Write a test that proves `bookmark_collections` rows are soft-deleted when their parent collection is removed**

`apps/api/test/collections-cascade.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { PrismaClient } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Collection delete cascades to bookmark_collections (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";
  const prisma = new PrismaClient();

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "cas@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "cas@booksync.dev", code });
    access = v.body.accessToken;
  });
  afterAll(async () => { await app.close(); await prisma.$disconnect(); });

  it("soft-deletes membership rows when the parent collection is soft-deleted", async () => {
    const c = await request(app.getHttpServer()).post("/api/v1/collections").set("Authorization", `Bearer ${access}`).send({ name: "C" });
    // Bookmarks endpoint isn't built yet — create memberships directly via Prisma to keep the test self-contained:
    const user = await prisma.user.findFirstOrThrow({ where: { email: "cas@booksync.dev" } });
    const bm = await prisma.bookmark.create({ data: { userId: user.id, encryptedPayload: "x", urlHash: "h1" } });
    const m = await prisma.bookmarkCollection.create({ data: { bookmarkId: bm.id, collectionId: c.body.id } });

    await request(app.getHttpServer()).delete(`/api/v1/collections/${c.body.id}`).set("Authorization", `Bearer ${access}`).expect(200);

    const reread = await prisma.bookmarkCollection.findUnique({ where: { id: m.id } });
    expect(reread!.deletedAt).not.toBeNull();
    const bmStill = await prisma.bookmark.findUnique({ where: { id: bm.id } });
    expect(bmStill!.deletedAt).toBeNull(); // bookmark itself is NOT cascade-deleted
  });
});
```

- [ ] **Step 2: Run — expect PASS** (functionality already present in Task 27)

Run: `pnpm --filter @booksync/api test:integration collections-cascade`

- [ ] **Step 3: Commit**

```bash
git add apps/api/test/collections-cascade.e2e-spec.ts
git commit -m "test(api): regression for collection delete cascading to memberships"
```

---


## Milestone 6 — Bookmarks

### Task 30: Implement create, list, update, delete bookmark

**Files:**
- Create: `apps/api/src/bookmarks/bookmarks.module.ts`
- Create: `apps/api/src/bookmarks/bookmarks.controller.ts`
- Create: `apps/api/src/bookmarks/bookmarks.service.ts`
- Create: `apps/api/src/bookmarks/dto/create-bookmark.dto.ts`
- Create: `apps/api/src/bookmarks/dto/update-bookmark.dto.ts`
- Create: `apps/api/src/bookmarks/dto/list-bookmarks.dto.ts`
- Test: `apps/api/test/bookmarks-crud.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/bookmarks-crud.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Bookmarks CRUD (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";
  let collectionId: string;

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "bm@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "bm@booksync.dev", code });
    access = v.body.accessToken;
    const c = await request(app.getHttpServer()).post("/api/v1/collections").set("Authorization", `Bearer ${access}`).send({ name: "Work" });
    collectionId = c.body.id;
  });
  afterAll(async () => { await app.close(); });

  it("creates a bookmark, lists by collection, updates, deletes", async () => {
    const create = await request(app.getHttpServer()).post("/api/v1/bookmarks")
      .set("Authorization", `Bearer ${access}`)
      .send({
        collectionId,
        encryptedPayload: "ZW5jcnlwdGVk",
        urlHash: "h-1",
      });
    expect(create.status).toBe(201);
    const id = create.body.id;

    const list = await request(app.getHttpServer()).get(`/api/v1/bookmarks?collectionId=${collectionId}`).set("Authorization", `Bearer ${access}`);
    expect(list.body.items.length).toBe(1);

    const upd = await request(app.getHttpServer()).patch(`/api/v1/bookmarks/${id}`).set("Authorization", `Bearer ${access}`).send({ encryptedPayload: "dXBkYXRlZA==" });
    expect(upd.body.encryptedPayload).toBe("dXBkYXRlZA==");

    const del = await request(app.getHttpServer()).delete(`/api/v1/bookmarks/${id}`).set("Authorization", `Bearer ${access}`);
    expect(del.status).toBe(200);

    const list2 = await request(app.getHttpServer()).get(`/api/v1/bookmarks?collectionId=${collectionId}`).set("Authorization", `Bearer ${access}`);
    expect(list2.body.items.length).toBe(0);
  });
});
```

- [ ] **Step 2: Create DTOs**

`apps/api/src/bookmarks/dto/create-bookmark.dto.ts`:
```ts
import { IsBase64, IsString, IsUUID, MaxLength } from "class-validator";

export class CreateBookmarkDto {
  @IsUUID() collectionId!: string;
  @IsBase64() encryptedPayload!: string;
  @IsString() @MaxLength(128) urlHash!: string;
}
```

`apps/api/src/bookmarks/dto/update-bookmark.dto.ts`:
```ts
import { IsBase64, IsDateString, IsOptional, IsString, MaxLength } from "class-validator";

export class UpdateBookmarkDto {
  @IsOptional() @IsBase64() encryptedPayload?: string;
  @IsOptional() @IsString() @MaxLength(128) urlHash?: string;
  @IsOptional() @IsDateString() lastVisitedAt?: string;
  @IsOptional() @IsDateString() lastCheckedAt?: string;
}
```

`apps/api/src/bookmarks/dto/list-bookmarks.dto.ts`:
```ts
import { IsInt, IsOptional, IsUUID, Max, Min } from "class-validator";
import { Type } from "class-transformer";

export class ListBookmarksDto {
  @IsUUID() collectionId!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) offset?: number;
}
```

- [ ] **Step 3: Implement service**

`apps/api/src/bookmarks/bookmarks.service.ts`:
```ts
import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { FreemiumService } from "../common/services/freemium.service";
import { CreateBookmarkDto } from "./dto/create-bookmark.dto";
import { UpdateBookmarkDto } from "./dto/update-bookmark.dto";
import { ListBookmarksDto } from "./dto/list-bookmarks.dto";

@Injectable()
export class BookmarksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly freemium: FreemiumService,
  ) {}

  private async assertOwnsCollection(userId: string, collectionId: string): Promise<void> {
    const c = await this.prisma.collection.findFirst({ where: { id: collectionId, userId } });
    if (!c) throw new NotFoundException({ code: "COLLECTION_NOT_FOUND" });
  }

  private async assertOwnsBookmark(userId: string, bookmarkId: string) {
    const bm = await this.prisma.bookmark.findFirst({ where: { id: bookmarkId, userId } });
    if (!bm) throw new NotFoundException({ code: "BOOKMARK_NOT_FOUND" });
    return bm;
  }

  async list(userId: string, q: ListBookmarksDto) {
    await this.assertOwnsCollection(userId, q.collectionId);
    const limit = q.limit ?? 50;
    const offset = q.offset ?? 0;
    const memberships = await this.prisma.bookmarkCollection.findMany({
      where: { collectionId: q.collectionId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      skip: offset,
      take: limit,
      include: { bookmark: true },
    });
    return {
      items: memberships.map((m) => ({ ...m.bookmark, sortOrder: m.sortOrder, membershipId: m.id })),
      total: await this.prisma.bookmarkCollection.count({ where: { collectionId: q.collectionId } }),
    };
  }

  async create(userId: string, dto: CreateBookmarkDto) {
    await this.assertOwnsCollection(userId, dto.collectionId);
    await this.freemium.assertBookmarkLimit(userId);
    const bookmark = await this.prisma.bookmark.create({
      data: { userId, encryptedPayload: dto.encryptedPayload, urlHash: dto.urlHash },
    });
    await this.prisma.bookmarkCollection.create({
      data: { bookmarkId: bookmark.id, collectionId: dto.collectionId },
    });
    return bookmark;
  }

  async update(userId: string, id: string, dto: UpdateBookmarkDto) {
    await this.assertOwnsBookmark(userId, id);
    return this.prisma.bookmark.update({
      where: { id },
      data: {
        encryptedPayload: dto.encryptedPayload,
        urlHash: dto.urlHash,
        lastVisitedAt: dto.lastVisitedAt ? new Date(dto.lastVisitedAt) : undefined,
        lastCheckedAt: dto.lastCheckedAt ? new Date(dto.lastCheckedAt) : undefined,
      },
    });
  }

  async remove(userId: string, id: string): Promise<{ status: "OK" }> {
    await this.assertOwnsBookmark(userId, id);
    const memberships = await this.prisma.bookmarkCollection.findMany({ where: { bookmarkId: id } });
    const now = new Date();
    const ops = memberships.map((m) =>
      this.prisma.bookmarkCollection.update({ where: { id: m.id }, data: { deletedAt: now } }),
    );
    ops.push(this.prisma.bookmark.update({ where: { id }, data: { deletedAt: now } }) as any);
    await this.prisma.$transaction(ops);
    return { status: "OK" };
  }
}
```

- [ ] **Step 4: Controller + module**

`apps/api/src/bookmarks/bookmarks.controller.ts`:
```ts
import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AccessPayload } from "../auth/jwt.service";
import { BookmarksService } from "./bookmarks.service";
import { CreateBookmarkDto } from "./dto/create-bookmark.dto";
import { UpdateBookmarkDto } from "./dto/update-bookmark.dto";
import { ListBookmarksDto } from "./dto/list-bookmarks.dto";

@Controller("bookmarks")
export class BookmarksController {
  constructor(private readonly svc: BookmarksService) {}

  @Get() list(@CurrentUser() u: AccessPayload, @Query() q: ListBookmarksDto) { return this.svc.list(u.sub, q); }
  @Post() create(@CurrentUser() u: AccessPayload, @Body() dto: CreateBookmarkDto) { return this.svc.create(u.sub, dto); }

  @Patch(":id")
  update(@CurrentUser() u: AccessPayload, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateBookmarkDto) {
    return this.svc.update(u.sub, id, dto);
  }

  @Delete(":id")
  @HttpCode(200)
  remove(@CurrentUser() u: AccessPayload, @Param("id", ParseUUIDPipe) id: string) { return this.svc.remove(u.sub, id); }
}
```

`apps/api/src/bookmarks/bookmarks.module.ts`:
```ts
import { Module } from "@nestjs/common";
import { BookmarksController } from "./bookmarks.controller";
import { BookmarksService } from "./bookmarks.service";

@Module({ controllers: [BookmarksController], providers: [BookmarksService], exports: [BookmarksService] })
export class BookmarksModule {}
```

Register `BookmarksModule` in AppModule imports.

- [ ] **Step 5: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration bookmarks-crud`

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/bookmarks apps/api/test/bookmarks-crud.e2e-spec.ts apps/api/src/app.module.ts
git commit -m "feat(api): bookmarks CRUD with collection membership"
```

---

### Task 31: Implement bookmark Copy and Move between collections

**Files:**
- Modify: `apps/api/src/bookmarks/bookmarks.service.ts`
- Modify: `apps/api/src/bookmarks/bookmarks.controller.ts`
- Create: `apps/api/src/bookmarks/dto/move-or-copy.dto.ts`
- Test: `apps/api/test/bookmarks-copy-move.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/bookmarks-copy-move.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Bookmark copy/move (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";
  let cA: string;
  let cB: string;
  let bm: string;

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "cm@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "cm@booksync.dev", code });
    access = v.body.accessToken;
    cA = (await request(app.getHttpServer()).post("/api/v1/collections").set("Authorization", `Bearer ${access}`).send({ name: "A" })).body.id;
    cB = (await request(app.getHttpServer()).post("/api/v1/collections").set("Authorization", `Bearer ${access}`).send({ name: "B" })).body.id;
    bm = (await request(app.getHttpServer()).post("/api/v1/bookmarks").set("Authorization", `Bearer ${access}`).send({ collectionId: cA, encryptedPayload: "eA==", urlHash: "h" })).body.id;
  });
  afterAll(async () => { await app.close(); });

  it("copy adds a membership to target without removing from source", async () => {
    const res = await request(app.getHttpServer()).post(`/api/v1/bookmarks/${bm}/copy`).set("Authorization", `Bearer ${access}`).send({ targetCollectionId: cB });
    expect(res.status).toBe(200);
    const listA = await request(app.getHttpServer()).get(`/api/v1/bookmarks?collectionId=${cA}`).set("Authorization", `Bearer ${access}`);
    const listB = await request(app.getHttpServer()).get(`/api/v1/bookmarks?collectionId=${cB}`).set("Authorization", `Bearer ${access}`);
    expect(listA.body.items.length).toBe(1);
    expect(listB.body.items.length).toBe(1);
  });

  it("move adds membership to target and soft-deletes source membership", async () => {
    const res = await request(app.getHttpServer()).post(`/api/v1/bookmarks/${bm}/move`).set("Authorization", `Bearer ${access}`).send({ fromCollectionId: cA, toCollectionId: cB });
    expect(res.status).toBe(200);
    const listA = await request(app.getHttpServer()).get(`/api/v1/bookmarks?collectionId=${cA}`).set("Authorization", `Bearer ${access}`);
    expect(listA.body.items.length).toBe(0);
  });
});
```

- [ ] **Step 2: Create DTOs**

`apps/api/src/bookmarks/dto/move-or-copy.dto.ts`:
```ts
import { IsOptional, IsUUID } from "class-validator";

export class CopyDto { @IsUUID() targetCollectionId!: string; }
export class MoveDto {
  @IsUUID() fromCollectionId!: string;
  @IsUUID() toCollectionId!: string;
}
```

- [ ] **Step 3: Extend service**

Add to `apps/api/src/bookmarks/bookmarks.service.ts`:
```ts
import { ConflictException } from "@nestjs/common";

async copy(userId: string, bookmarkId: string, targetCollectionId: string): Promise<{ status: "OK" }> {
  await this.assertOwnsBookmark(userId, bookmarkId);
  await this.assertOwnsCollection(userId, targetCollectionId);
  const existing = await this.prisma.bookmarkCollection.findFirst({
    where: { bookmarkId, collectionId: targetCollectionId, deletedAt: null },
  });
  if (existing) throw new ConflictException({ code: "MEMBERSHIP_EXISTS" });
  await this.prisma.bookmarkCollection.create({ data: { bookmarkId, collectionId: targetCollectionId } });
  return { status: "OK" };
}

async move(userId: string, bookmarkId: string, fromCollectionId: string, toCollectionId: string): Promise<{ status: "OK" }> {
  await this.assertOwnsBookmark(userId, bookmarkId);
  await this.assertOwnsCollection(userId, fromCollectionId);
  await this.assertOwnsCollection(userId, toCollectionId);

  const source = await this.prisma.bookmarkCollection.findFirst({
    where: { bookmarkId, collectionId: fromCollectionId, deletedAt: null },
  });
  if (!source) throw new NotFoundException({ code: "MEMBERSHIP_NOT_FOUND" });

  const targetExists = await this.prisma.bookmarkCollection.findFirst({
    where: { bookmarkId, collectionId: toCollectionId, deletedAt: null },
  });

  await this.prisma.$transaction([
    this.prisma.bookmarkCollection.update({ where: { id: source.id }, data: { deletedAt: new Date() } }),
    ...(targetExists ? [] : [this.prisma.bookmarkCollection.create({ data: { bookmarkId, collectionId: toCollectionId } })]),
  ]);
  return { status: "OK" };
}
```

- [ ] **Step 4: Add controller endpoints**

Add to `apps/api/src/bookmarks/bookmarks.controller.ts`:
```ts
import { CopyDto, MoveDto } from "./dto/move-or-copy.dto";

@Post(":id/copy")
@HttpCode(200)
copy(@CurrentUser() u: AccessPayload, @Param("id", ParseUUIDPipe) id: string, @Body() dto: CopyDto) {
  return this.svc.copy(u.sub, id, dto.targetCollectionId);
}

@Post(":id/move")
@HttpCode(200)
move(@CurrentUser() u: AccessPayload, @Param("id", ParseUUIDPipe) id: string, @Body() dto: MoveDto) {
  return this.svc.move(u.sub, id, dto.fromCollectionId, dto.toCollectionId);
}
```

- [ ] **Step 5: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration bookmarks-copy-move`

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/bookmarks apps/api/test/bookmarks-copy-move.e2e-spec.ts
git commit -m "feat(api): bookmark copy + move between collections"
```

---

### Task 32: Implement bulk bookmark import (`POST /bookmarks/bulk`)

**Files:**
- Modify: `apps/api/src/bookmarks/bookmarks.service.ts`
- Modify: `apps/api/src/bookmarks/bookmarks.controller.ts`
- Create: `apps/api/src/bookmarks/dto/bulk-create-bookmark.dto.ts`
- Test: `apps/api/test/bookmarks-bulk.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/bookmarks-bulk.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("POST /bookmarks/bulk (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";
  let cId: string;

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "blk@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "blk@booksync.dev", code });
    access = v.body.accessToken;
    cId = (await request(app.getHttpServer()).post("/api/v1/collections").set("Authorization", `Bearer ${access}`).send({ name: "Bulk" })).body.id;
  });
  afterAll(async () => { await app.close(); });

  it("imports 10 bookmarks atomically", async () => {
    const items = Array.from({ length: 10 }, (_, i) => ({ encryptedPayload: Buffer.from(`p${i}`).toString("base64"), urlHash: `h${i}` }));
    const res = await request(app.getHttpServer()).post("/api/v1/bookmarks/bulk").set("Authorization", `Bearer ${access}`).send({ collectionId: cId, items });
    expect(res.status).toBe(201);
    expect(res.body.created).toBe(10);
  });

  it("rejects the entire batch if it would exceed the free 50-bookmark limit", async () => {
    const items = Array.from({ length: 60 }, (_, i) => ({ encryptedPayload: Buffer.from(`x${i}`).toString("base64"), urlHash: `xh${i}` }));
    const res = await request(app.getHttpServer()).post("/api/v1/bookmarks/bulk").set("Authorization", `Bearer ${access}`).send({ collectionId: cId, items });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("LIMIT_REACHED");
  });
});
```

- [ ] **Step 2: Create DTO**

`apps/api/src/bookmarks/dto/bulk-create-bookmark.dto.ts`:
```ts
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBase64, IsString, IsUUID, MaxLength, ValidateNested } from "class-validator";
import { Type } from "class-transformer";

export class BulkBookmarkItem {
  @IsBase64() encryptedPayload!: string;
  @IsString() @MaxLength(128) urlHash!: string;
}

export class BulkCreateBookmarksDto {
  @IsUUID() collectionId!: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => BulkBookmarkItem) items!: BulkBookmarkItem[];
}
```

- [ ] **Step 3: Extend service**

Add to `apps/api/src/bookmarks/bookmarks.service.ts`:
```ts
async bulkCreate(userId: string, collectionId: string, items: { encryptedPayload: string; urlHash: string }[]): Promise<{ created: number }> {
  await this.assertOwnsCollection(userId, collectionId);
  await this.freemium.assertBookmarkLimit(userId, items.length);

  const created = await this.prisma.$transaction(async (tx) => {
    const bms = await Promise.all(
      items.map((it) => tx.bookmark.create({ data: { userId, encryptedPayload: it.encryptedPayload, urlHash: it.urlHash } })),
    );
    await tx.bookmarkCollection.createMany({
      data: bms.map((b) => ({ bookmarkId: b.id, collectionId })),
    });
    return bms.length;
  });
  return { created };
}
```

- [ ] **Step 4: Add controller endpoint**

Add to `apps/api/src/bookmarks/bookmarks.controller.ts`:
```ts
import { BulkCreateBookmarksDto } from "./dto/bulk-create-bookmark.dto";

@Post("bulk")
bulk(@CurrentUser() u: AccessPayload, @Body() dto: BulkCreateBookmarksDto) {
  return this.svc.bulkCreate(u.sub, dto.collectionId, dto.items);
}
```

- [ ] **Step 5: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration bookmarks-bulk`

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/bookmarks apps/api/test/bookmarks-bulk.e2e-spec.ts
git commit -m "feat(api): bulk bookmark import with all-or-nothing freemium check"
```

---

### Task 33: Implement bulk soft-delete (`DELETE /bookmarks/bulk`)

**Files:**
- Modify: `apps/api/src/bookmarks/bookmarks.service.ts`
- Modify: `apps/api/src/bookmarks/bookmarks.controller.ts`
- Create: `apps/api/src/bookmarks/dto/bulk-delete.dto.ts`
- Test: `apps/api/test/bookmarks-bulk-delete.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/bookmarks-bulk-delete.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("DELETE /bookmarks/bulk (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";
  let cId: string;
  let ids: string[];

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "bd@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "bd@booksync.dev", code });
    access = v.body.accessToken;
    cId = (await request(app.getHttpServer()).post("/api/v1/collections").set("Authorization", `Bearer ${access}`).send({ name: "Delete" })).body.id;
    ids = [];
    for (let i = 0; i < 3; i++) {
      const r = await request(app.getHttpServer()).post("/api/v1/bookmarks").set("Authorization", `Bearer ${access}`).send({ collectionId: cId, encryptedPayload: `b${i}=`, urlHash: `dh${i}` });
      ids.push(r.body.id);
    }
  });
  afterAll(async () => { await app.close(); });

  it("bulk-deletes given bookmarks", async () => {
    const res = await request(app.getHttpServer())
      .delete("/api/v1/bookmarks/bulk")
      .set("Authorization", `Bearer ${access}`)
      .send({ bookmarkIds: ids });
    expect(res.status).toBe(200);
    expect(res.body.deleted).toBe(3);

    const list = await request(app.getHttpServer()).get(`/api/v1/bookmarks?collectionId=${cId}`).set("Authorization", `Bearer ${access}`);
    expect(list.body.items.length).toBe(0);
  });
});
```

- [ ] **Step 2: Create DTO**

`apps/api/src/bookmarks/dto/bulk-delete.dto.ts`:
```ts
import { ArrayMinSize, IsArray, IsUUID } from "class-validator";

export class BulkDeleteBookmarksDto {
  @IsArray() @ArrayMinSize(1) @IsUUID("4", { each: true })
  bookmarkIds!: string[];
}
```

- [ ] **Step 3: Extend service**

Add to `apps/api/src/bookmarks/bookmarks.service.ts`:
```ts
async bulkDelete(userId: string, bookmarkIds: string[]): Promise<{ deleted: number }> {
  const owned = await this.prisma.bookmark.findMany({ where: { id: { in: bookmarkIds }, userId } });
  if (owned.length !== bookmarkIds.length) throw new NotFoundException({ code: "SOME_BOOKMARKS_NOT_FOUND" });

  const now = new Date();
  const ids = owned.map((b) => b.id);
  await this.prisma.$transaction([
    this.prisma.bookmarkCollection.updateMany({ where: { bookmarkId: { in: ids }, deletedAt: null }, data: { deletedAt: now } }),
    this.prisma.bookmark.updateMany({ where: { id: { in: ids } }, data: { deletedAt: now } }),
  ]);
  return { deleted: ids.length };
}
```

- [ ] **Step 4: Add controller endpoint**

Add to `apps/api/src/bookmarks/bookmarks.controller.ts`:
```ts
import { BulkDeleteBookmarksDto } from "./dto/bulk-delete.dto";

@Delete("bulk")
@HttpCode(200)
bulkDelete(@CurrentUser() u: AccessPayload, @Body() dto: BulkDeleteBookmarksDto) {
  return this.svc.bulkDelete(u.sub, dto.bookmarkIds);
}
```

(Note: this route must be declared BEFORE `@Delete(":id")` or use a guard; NestJS path matching is order-sensitive. Place `bulkDelete` before `remove` in the controller file.)

- [ ] **Step 5: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration bookmarks-bulk-delete`

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/bookmarks apps/api/test/bookmarks-bulk-delete.e2e-spec.ts
git commit -m "feat(api): DELETE /bookmarks/bulk soft-delete"
```

---

### Task 34: Soft-delete bookmark only when last membership goes away

**Files:**
- Modify: `apps/api/src/bookmarks/bookmarks.service.ts` (refine `remove` semantics)
- Test: `apps/api/test/bookmarks-membership-semantics.e2e-spec.ts`

> The plan & spec say: deleting a bookmark from a Collection removes only that membership; the bookmark itself is soft-deleted only when no active memberships remain. The current `remove` deletes everything. Change it to delete a single membership, plus conditionally the bookmark.

- [ ] **Step 1: Write failing test**

`apps/api/test/bookmarks-membership-semantics.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { PrismaClient } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Bookmark soft-delete semantics (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";
  let cA: string;
  let cB: string;
  const prisma = new PrismaClient();

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "ms@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "ms@booksync.dev", code });
    access = v.body.accessToken;
    cA = (await request(app.getHttpServer()).post("/api/v1/collections").set("Authorization", `Bearer ${access}`).send({ name: "A" })).body.id;
    cB = (await request(app.getHttpServer()).post("/api/v1/collections").set("Authorization", `Bearer ${access}`).send({ name: "B" })).body.id;
  });
  afterAll(async () => { await app.close(); await prisma.$disconnect(); });

  it("DELETE /bookmarks/:id?collectionId=cA removes only the cA membership when also in cB", async () => {
    const bm = await request(app.getHttpServer()).post("/api/v1/bookmarks").set("Authorization", `Bearer ${access}`).send({ collectionId: cA, encryptedPayload: "eA==", urlHash: "hh" });
    await request(app.getHttpServer()).post(`/api/v1/bookmarks/${bm.body.id}/copy`).set("Authorization", `Bearer ${access}`).send({ targetCollectionId: cB }).expect(200);

    await request(app.getHttpServer()).delete(`/api/v1/bookmarks/${bm.body.id}?collectionId=${cA}`).set("Authorization", `Bearer ${access}`).expect(200);

    const inB = await request(app.getHttpServer()).get(`/api/v1/bookmarks?collectionId=${cB}`).set("Authorization", `Bearer ${access}`);
    expect(inB.body.items.length).toBe(1);

    const stored = await prisma.bookmark.findUnique({ where: { id: bm.body.id } });
    expect(stored!.deletedAt).toBeNull();
  });

  it("removing the last membership soft-deletes the bookmark", async () => {
    const bm = await request(app.getHttpServer()).post("/api/v1/bookmarks").set("Authorization", `Bearer ${access}`).send({ collectionId: cA, encryptedPayload: "ZQ==", urlHash: "h2" });
    await request(app.getHttpServer()).delete(`/api/v1/bookmarks/${bm.body.id}?collectionId=${cA}`).set("Authorization", `Bearer ${access}`).expect(200);
    const stored = await prisma.bookmark.findUnique({ where: { id: bm.body.id } });
    expect(stored!.deletedAt).not.toBeNull();
  });
});
```

- [ ] **Step 2: Replace `BookmarksService.remove`**

In `apps/api/src/bookmarks/bookmarks.service.ts`, replace the existing `remove` with:
```ts
async remove(userId: string, id: string, collectionId?: string): Promise<{ status: "OK" }> {
  await this.assertOwnsBookmark(userId, id);
  const now = new Date();

  if (collectionId) {
    await this.assertOwnsCollection(userId, collectionId);
    const membership = await this.prisma.bookmarkCollection.findFirst({ where: { bookmarkId: id, collectionId, deletedAt: null } });
    if (!membership) throw new NotFoundException({ code: "MEMBERSHIP_NOT_FOUND" });
    await this.prisma.bookmarkCollection.update({ where: { id: membership.id }, data: { deletedAt: now } });
  } else {
    await this.prisma.bookmarkCollection.updateMany({ where: { bookmarkId: id, deletedAt: null }, data: { deletedAt: now } });
  }

  const remaining = await this.prisma.bookmarkCollection.count({ where: { bookmarkId: id, deletedAt: null } });
  if (remaining === 0) {
    await this.prisma.bookmark.update({ where: { id }, data: { deletedAt: now } });
  }
  return { status: "OK" };
}
```

- [ ] **Step 3: Update controller signature**

In `apps/api/src/bookmarks/bookmarks.controller.ts`:
```ts
import { Query } from "@nestjs/common";

@Delete(":id")
@HttpCode(200)
remove(
  @CurrentUser() u: AccessPayload,
  @Param("id", ParseUUIDPipe) id: string,
  @Query("collectionId") collectionId?: string,
) {
  return this.svc.remove(u.sub, id, collectionId);
}
```

- [ ] **Step 4: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration bookmarks-membership-semantics`

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/bookmarks apps/api/test/bookmarks-membership-semantics.e2e-spec.ts
git commit -m "feat(api): scope bookmark delete to a collection; only soft-delete bookmark when no memberships remain"
```

---


## Milestone 7 — Devices + Login Device Tracking

### Task 35: Implement Devices module (`GET /devices`, `DELETE /devices/:id`)

**Files:**
- Create: `apps/api/src/devices/devices.module.ts`
- Create: `apps/api/src/devices/devices.controller.ts`
- Create: `apps/api/src/devices/devices.service.ts`
- Test: `apps/api/test/devices-crud.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/devices-crud.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { PrismaClient } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Devices (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";
  const prisma = new PrismaClient();

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "dv@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "dv@booksync.dev", code });
    access = v.body.accessToken;
  });
  afterAll(async () => { await app.close(); await prisma.$disconnect(); });

  it("lists devices created via login, then disconnects one", async () => {
    const user = await prisma.user.findFirstOrThrow({ where: { email: "dv@booksync.dev" } });
    const d = await prisma.device.create({ data: { userId: user.id, kind: "EXTENSION", browser: "CHROME", lastSeenAt: new Date() } });

    const list = await request(app.getHttpServer()).get("/api/v1/devices").set("Authorization", `Bearer ${access}`);
    expect(list.body.map((x: any) => x.id)).toContain(d.id);

    const del = await request(app.getHttpServer()).delete(`/api/v1/devices/${d.id}`).set("Authorization", `Bearer ${access}`);
    expect(del.status).toBe(200);

    const list2 = await request(app.getHttpServer()).get("/api/v1/devices").set("Authorization", `Bearer ${access}`);
    expect(list2.body.find((x: any) => x.id === d.id)).toBeUndefined();
  });
});
```

- [ ] **Step 2: Implement service**

`apps/api/src/devices/devices.service.ts`:
```ts
import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class DevicesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    return this.prisma.device.findMany({ where: { userId }, orderBy: { lastSeenAt: "desc" } });
  }

  async remove(userId: string, id: string): Promise<{ status: "OK" }> {
    const d = await this.prisma.device.findFirst({ where: { id, userId } });
    if (!d) throw new NotFoundException({ code: "NOT_FOUND" });
    await this.prisma.device.update({ where: { id }, data: { deletedAt: new Date() } });
    return { status: "OK" };
  }
}
```

- [ ] **Step 3: Controller + module**

`apps/api/src/devices/devices.controller.ts`:
```ts
import { Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe } from "@nestjs/common";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AccessPayload } from "../auth/jwt.service";
import { DevicesService } from "./devices.service";

@Controller("devices")
export class DevicesController {
  constructor(private readonly svc: DevicesService) {}

  @Get() list(@CurrentUser() u: AccessPayload) { return this.svc.list(u.sub); }

  @Delete(":id")
  @HttpCode(200)
  remove(@CurrentUser() u: AccessPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.remove(u.sub, id);
  }
}
```

`apps/api/src/devices/devices.module.ts`:
```ts
import { Module } from "@nestjs/common";
import { DevicesController } from "./devices.controller";
import { DevicesService } from "./devices.service";

@Module({ controllers: [DevicesController], providers: [DevicesService], exports: [DevicesService] })
export class DevicesModule {}
```

Register in AppModule imports.

- [ ] **Step 4: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration devices-crud`

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/devices apps/api/test/devices-crud.e2e-spec.ts apps/api/src/app.module.ts
git commit -m "feat(api): devices list + disconnect"
```

---

### Task 36: Device upsert on login + freemium device gate

**Files:**
- Modify: `apps/api/src/auth/auth.service.ts`
- Modify: `apps/api/src/auth/auth.module.ts` (import DevicesModule)
- Modify: `apps/api/src/auth/dto/login.dto.ts` (add `browser`, `kind`)
- Test: `apps/api/test/auth-login-device.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/auth-login-device.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { PrismaClient } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Login device tracking + freemium gate (e2e)", () => {
  let app: INestApplication;
  let code = "";
  const prisma = new PrismaClient();

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  afterAll(async () => { await app.close(); await prisma.$disconnect(); });

  async function makeUser(email: string): Promise<void> {
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email, password: "longenoughpassword" });
    await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email, code });
  }

  it("creates / updates Device row on login", async () => {
    await makeUser("dl@booksync.dev");
    await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email: "dl@booksync.dev", password: "longenoughpassword", browser: "CHROME", kind: "EXTENSION" }).expect(200);
    const user = await prisma.user.findFirstOrThrow({ where: { email: "dl@booksync.dev" } });
    const devices = await prisma.device.findMany({ where: { userId: user.id } });
    expect(devices.length).toBe(1);
    expect(devices[0].browser).toBe("CHROME");
  });

  it("rejects 3rd new device on FREE plan with DEVICE_LIMIT_REACHED", async () => {
    await makeUser("dl3@booksync.dev");
    await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email: "dl3@booksync.dev", password: "longenoughpassword", browser: "CHROME", kind: "EXTENSION" }).expect(200);
    await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email: "dl3@booksync.dev", password: "longenoughpassword", browser: "FIREFOX", kind: "EXTENSION" }).expect(200);
    const res = await request(app.getHttpServer()).post("/api/v1/auth/login").send({ email: "dl3@booksync.dev", password: "longenoughpassword", browser: "EDGE", kind: "EXTENSION" });
    expect(res.status).toBe(200);
    expect(res.body.deviceWarning).toBe("DEVICE_LIMIT_REACHED");
    const user = await prisma.user.findFirstOrThrow({ where: { email: "dl3@booksync.dev" } });
    const devices = await prisma.device.findMany({ where: { userId: user.id, deletedAt: null } });
    expect(devices.length).toBe(2);
  });
});
```

- [ ] **Step 2: Update `LoginDto`**

Edit `apps/api/src/auth/dto/login.dto.ts`:
```ts
import { IsEmail, IsIn, IsOptional, IsString } from "class-validator";

export class LoginDto {
  @IsEmail() email!: string;
  @IsString() password!: string;
  @IsOptional() @IsString() deviceLabel?: string;
  @IsOptional() @IsIn(["EXTENSION", "WEB"]) kind?: "EXTENSION" | "WEB";
  @IsOptional() @IsIn(["CHROME", "BRAVE", "EDGE", "OPERA", "FIREFOX", "SAFARI"]) browser?: "CHROME" | "BRAVE" | "EDGE" | "OPERA" | "FIREFOX" | "SAFARI";
}
```

- [ ] **Step 3: Modify `AuthService.login` to upsert Device + apply freemium gate**

Modify the `login` method in `apps/api/src/auth/auth.service.ts`:
```ts
import { FreemiumService } from "../common/services/freemium.service";
import { Browser, DeviceKind } from "@prisma/client";

// Inject FreemiumService in the constructor.

async login(
  email: string,
  password: string,
  deviceLabel?: string,
  ctx?: { ip?: string; userAgent?: string; kind?: DeviceKind; browser?: Browser },
): Promise<{ accessToken: string; refreshToken: string; deviceWarning?: "DEVICE_LIMIT_REACHED" }> {
  const pepper = this.config.get<string>("argon2Pepper")!;
  const user = await this.prisma.user.findUnique({ where: { email } });
  if (!user) throw new UnauthorizedException({ code: "INVALID_CREDENTIALS" });
  if (!user.emailVerified) throw new UnauthorizedException({ code: "EMAIL_NOT_VERIFIED" });
  if (user.status !== "ACTIVE") throw new UnauthorizedException({ code: "ACCOUNT_NOT_ACTIVE" });
  const ok = await verifyPassword(user.passwordHash, password, pepper);
  if (!ok) throw new UnauthorizedException({ code: "INVALID_CREDENTIALS" });

  let deviceWarning: "DEVICE_LIMIT_REACHED" | undefined;
  if (ctx?.kind && ctx.browser) {
    const existing = await this.prisma.device.findFirst({ where: { userId: user.id, kind: ctx.kind, browser: ctx.browser, deletedAt: null } });
    if (existing) {
      await this.prisma.device.update({ where: { id: existing.id }, data: { lastSeenAt: new Date() } });
    } else {
      try {
        await this.freemium.assertDeviceLimit(user.id);
        await this.prisma.device.create({ data: { userId: user.id, kind: ctx.kind, browser: ctx.browser, lastSeenAt: new Date() } });
      } catch (e: any) {
        if (e?.response?.code === "DEVICE_LIMIT_REACHED") {
          deviceWarning = "DEVICE_LIMIT_REACHED";
        } else {
          throw e;
        }
      }
    }
  }

  const tokens = await this.issueTokens(user.id, user.email, user.plan, deviceLabel);
  await this.audit.record({ userId: user.id, eventType: "LOGIN", ip: ctx?.ip, userAgent: ctx?.userAgent });
  return { ...tokens, ...(deviceWarning ? { deviceWarning } : {}) };
}
```

- [ ] **Step 4: Update controller to forward `browser` + `kind`**

In `apps/api/src/auth/auth.controller.ts`, update the login handler:
```ts
import { Browser, DeviceKind } from "@prisma/client";

@Public()
@Throttle({ default: { limit: 5, ttl: 900_000 } })
@Post("login")
@HttpCode(200)
login(@Body() dto: LoginDto, @Req() req: Request) {
  return this.auth.login(dto.email, dto.password, dto.deviceLabel, {
    ip: req.ip,
    userAgent: req.headers["user-agent"],
    kind: dto.kind as DeviceKind | undefined,
    browser: dto.browser as Browser | undefined,
  });
}
```

- [ ] **Step 5: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration auth-login-device`

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/auth apps/api/test/auth-login-device.e2e-spec.ts
git commit -m "feat(api): device upsert on login with freemium 2-device gate"
```

---

### Task 37: (skipped — covered by Tasks 26 + 36)

> The bookmark / collection / device freemium gates are wired into the respective services and tested in Tasks 27, 30, 32, 36. No additional work needed; this slot is intentionally empty to keep numbering stable.

---

## Milestone 8 — Sync (CRDT, Per-Collection)

### Task 38: Implement `SyncService.applyOp` (last-write-wins by lamport timestamp)

**Files:**
- Create: `apps/api/src/sync/sync.module.ts`
- Create: `apps/api/src/sync/sync.service.ts`
- Create: `apps/api/src/sync/sync.controller.ts`
- Create: `apps/api/src/sync/dto/push-op.dto.ts`
- Test: `apps/api/src/sync/sync.service.spec.ts`

- [ ] **Step 1: Write failing unit test**

`apps/api/src/sync/sync.service.spec.ts`:
```ts
import { SyncService, SyncOpInput } from "./sync.service";
import { PrismaService } from "../prisma/prisma.service";

describe("SyncService.applyOp", () => {
  let svc: SyncService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      syncLog: { findFirst: jest.fn(), create: jest.fn().mockResolvedValue({}) },
      bookmark: { update: jest.fn(), upsert: jest.fn() },
      bookmarkCollection: { upsert: jest.fn(), update: jest.fn() },
    };
    svc = new SyncService(prisma as PrismaService);
  });

  it("accepts a newer op (higher lamport ts)", async () => {
    prisma.syncLog.findFirst.mockResolvedValue({ lamportTs: 5n });
    const op: SyncOpInput = { entityType: "BOOKMARK", entityId: "11111111-1111-1111-1111-111111111111", op: "UPDATE", lamportTs: "10", encryptedPayload: "eA==", urlHash: "h" };
    const res = await svc.applyOp("u-1", "11111111-1111-1111-1111-111111111111", op);
    expect(res).toEqual({ status: "APPLIED" });
    expect(prisma.syncLog.create).toHaveBeenCalled();
  });

  it("rejects an older op (lower lamport ts)", async () => {
    prisma.syncLog.findFirst.mockResolvedValue({ lamportTs: 10n });
    const op: SyncOpInput = { entityType: "BOOKMARK", entityId: "11111111-1111-1111-1111-111111111111", op: "UPDATE", lamportTs: "5", encryptedPayload: "eA==", urlHash: "h" };
    const res = await svc.applyOp("u-1", "11111111-1111-1111-1111-111111111111", op);
    expect(res).toEqual({ status: "SKIPPED_STALE" });
    expect(prisma.bookmark.update).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Implement `SyncService`**

`apps/api/src/sync/sync.service.ts`:
```ts
import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, SyncOp, SyncEntityType } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export interface SyncOpInput {
  entityType: "BOOKMARK" | "COLLECTION" | "BOOKMARK_COLLECTION";
  entityId: string;
  op: "CREATE" | "UPDATE" | "DELETE";
  lamportTs: string; // sent as string to avoid JS number precision loss
  // payload depends on entityType
  encryptedPayload?: string;
  urlHash?: string;
  collectionId?: string;
  bookmarkId?: string;
  sortOrder?: number;
  name?: string;
  icon?: string;
  color?: string;
}

@Injectable()
export class SyncService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertOwnsCollection(userId: string, collectionId: string): Promise<void> {
    const c = await this.prisma.collection.findFirst({ where: { id: collectionId, userId } });
    if (!c) throw new NotFoundException({ code: "COLLECTION_NOT_FOUND" });
  }

  async applyOp(userId: string, collectionId: string, op: SyncOpInput): Promise<{ status: "APPLIED" | "SKIPPED_STALE" }> {
    const incoming = BigInt(op.lamportTs);

    const last = await this.prisma.syncLog.findFirst({
      where: { collectionId, entityType: op.entityType as SyncEntityType, entityId: op.entityId },
      orderBy: { lamportTs: "desc" },
    });
    if (last && last.lamportTs >= incoming) return { status: "SKIPPED_STALE" };

    if (op.entityType === "BOOKMARK" && op.op !== "DELETE") {
      await this.prisma.bookmark.upsert({
        where: { id: op.entityId },
        update: { encryptedPayload: op.encryptedPayload!, urlHash: op.urlHash!, deletedAt: null },
        create: { id: op.entityId, userId, encryptedPayload: op.encryptedPayload!, urlHash: op.urlHash! },
      });
    } else if (op.entityType === "BOOKMARK" && op.op === "DELETE") {
      await this.prisma.bookmark.updateMany({ where: { id: op.entityId, userId }, data: { deletedAt: new Date() } });
    } else if (op.entityType === "COLLECTION" && op.op !== "DELETE") {
      await this.prisma.collection.upsert({
        where: { id: op.entityId },
        update: { name: op.name, icon: op.icon ?? null, color: op.color ?? null, deletedAt: null },
        create: { id: op.entityId, userId, name: op.name ?? "Untitled", icon: op.icon ?? null, color: op.color ?? null },
      });
    } else if (op.entityType === "COLLECTION" && op.op === "DELETE") {
      await this.prisma.collection.updateMany({ where: { id: op.entityId, userId }, data: { deletedAt: new Date() } });
    } else if (op.entityType === "BOOKMARK_COLLECTION") {
      if (op.op === "DELETE") {
        await this.prisma.bookmarkCollection.updateMany({ where: { bookmarkId: op.bookmarkId!, collectionId: op.collectionId! }, data: { deletedAt: new Date() } });
      } else {
        await this.prisma.bookmarkCollection.upsert({
          where: { bookmarkId_collectionId: { bookmarkId: op.bookmarkId!, collectionId: op.collectionId! } },
          update: { sortOrder: op.sortOrder ?? 0, deletedAt: null },
          create: { bookmarkId: op.bookmarkId!, collectionId: op.collectionId!, sortOrder: op.sortOrder ?? 0 },
        });
      }
    }

    await this.prisma.syncLog.create({
      data: {
        userId,
        collectionId,
        entityType: op.entityType as SyncEntityType,
        entityId: op.entityId,
        op: op.op as SyncOp,
        lamportTs: incoming,
      },
    });
    return { status: "APPLIED" };
  }
}
```

- [ ] **Step 3: Run unit test — expect PASS**

Run: `pnpm --filter @booksync/api test sync.service`

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/sync/sync.service.ts apps/api/src/sync/sync.service.spec.ts
git commit -m "feat(api): SyncService.applyOp with LWW lamport ordering"
```

---

### Task 39: Implement `POST /sync/collections/:collectionId/push`

**Files:**
- Modify: `apps/api/src/sync/sync.controller.ts`
- Modify: `apps/api/src/sync/sync.module.ts`
- Create: `apps/api/src/sync/dto/push-batch.dto.ts`
- Test: `apps/api/test/sync-push.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/sync-push.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { PrismaClient } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Sync push (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";
  let cId: string;
  const prisma = new PrismaClient();

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "sp@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "sp@booksync.dev", code });
    access = v.body.accessToken;
    cId = (await request(app.getHttpServer()).post("/api/v1/collections").set("Authorization", `Bearer ${access}`).send({ name: "Sync" })).body.id;
  });
  afterAll(async () => { await app.close(); await prisma.$disconnect(); });

  it("applies a CREATE bookmark op and persists a SyncLog row", async () => {
    const entityId = "22222222-2222-2222-2222-222222222222";
    const res = await request(app.getHttpServer()).post(`/api/v1/sync/collections/${cId}/push`)
      .set("Authorization", `Bearer ${access}`)
      .send({
        ops: [
          { entityType: "BOOKMARK", entityId, op: "CREATE", lamportTs: "1", encryptedPayload: "eA==", urlHash: "h-sync" },
          { entityType: "BOOKMARK_COLLECTION", entityId: "33333333-3333-3333-3333-333333333333", op: "CREATE", lamportTs: "2", bookmarkId: entityId, collectionId: cId, sortOrder: 0 },
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([{ status: "APPLIED" }, { status: "APPLIED" }]);

    const logs = await prisma.syncLog.findMany({ where: { collectionId: cId } });
    expect(logs.length).toBe(2);
  });
});
```

- [ ] **Step 2: Create DTOs**

`apps/api/src/sync/dto/push-op.dto.ts`:
```ts
import { IsBase64, IsIn, IsInt, IsOptional, IsString, IsUUID, MaxLength, Matches } from "class-validator";

export class PushOpDto {
  @IsIn(["BOOKMARK", "COLLECTION", "BOOKMARK_COLLECTION"]) entityType!: "BOOKMARK" | "COLLECTION" | "BOOKMARK_COLLECTION";
  @IsUUID() entityId!: string;
  @IsIn(["CREATE", "UPDATE", "DELETE"]) op!: "CREATE" | "UPDATE" | "DELETE";
  @Matches(/^\d{1,20}$/) lamportTs!: string;

  @IsOptional() @IsBase64() encryptedPayload?: string;
  @IsOptional() @IsString() @MaxLength(128) urlHash?: string;
  @IsOptional() @IsUUID() collectionId?: string;
  @IsOptional() @IsUUID() bookmarkId?: string;
  @IsOptional() @IsInt() sortOrder?: number;
  @IsOptional() @IsString() @MaxLength(80) name?: string;
  @IsOptional() @IsString() @MaxLength(40) icon?: string;
  @IsOptional() @IsString() color?: string;
}
```

`apps/api/src/sync/dto/push-batch.dto.ts`:
```ts
import { ArrayMaxSize, ArrayMinSize, IsArray, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { PushOpDto } from "./push-op.dto";

export class PushBatchDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => PushOpDto)
  ops!: PushOpDto[];
}
```

- [ ] **Step 3: Controller + module**

`apps/api/src/sync/sync.controller.ts`:
```ts
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AccessPayload } from "../auth/jwt.service";
import { SyncService } from "./sync.service";
import { PushBatchDto } from "./dto/push-batch.dto";

@Controller("sync/collections/:collectionId")
export class SyncController {
  constructor(private readonly svc: SyncService) {}

  @Post("push")
  @HttpCode(200)
  async push(
    @CurrentUser() u: AccessPayload,
    @Param("collectionId", ParseUUIDPipe) collectionId: string,
    @Body() dto: PushBatchDto,
  ) {
    const results = [];
    for (const op of dto.ops) {
      results.push(await this.svc.applyOp(u.sub, collectionId, op));
    }
    return { results };
  }
}
```

`apps/api/src/sync/sync.module.ts`:
```ts
import { Module } from "@nestjs/common";
import { SyncController } from "./sync.controller";
import { SyncService } from "./sync.service";

@Module({ controllers: [SyncController], providers: [SyncService] })
export class SyncModule {}
```

Register `SyncModule` in AppModule imports.

- [ ] **Step 4: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration sync-push`

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/sync apps/api/test/sync-push.e2e-spec.ts apps/api/src/app.module.ts
git commit -m "feat(api): POST /sync/collections/:collectionId/push"
```

---

### Task 40: Implement `GET /sync/collections/:collectionId/pull`

**Files:**
- Modify: `apps/api/src/sync/sync.service.ts`
- Modify: `apps/api/src/sync/sync.controller.ts`
- Test: `apps/api/test/sync-pull.e2e-spec.ts`

- [ ] **Step 1: Write failing test**

`apps/api/test/sync-pull.e2e-spec.ts`:
```ts
import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Sync pull (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";
  let cId: string;

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t, c) => { code = c; return "msg"; }),
        sendEmailChangedNotice: jest.fn(),
      }).compile();
    app = m.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await request(app.getHttpServer()).post("/api/v1/auth/register").send({ email: "spl@booksync.dev", password: "longenoughpassword" });
    const v = await request(app.getHttpServer()).post("/api/v1/auth/verify-email").send({ email: "spl@booksync.dev", code });
    access = v.body.accessToken;
    cId = (await request(app.getHttpServer()).post("/api/v1/collections").set("Authorization", `Bearer ${access}`).send({ name: "P" })).body.id;
    const e = "44444444-4444-4444-4444-444444444444";
    await request(app.getHttpServer()).post(`/api/v1/sync/collections/${cId}/push`)
      .set("Authorization", `Bearer ${access}`)
      .send({ ops: [{ entityType: "BOOKMARK", entityId: e, op: "CREATE", lamportTs: "5", encryptedPayload: "eA==", urlHash: "h" }] });
  });
  afterAll(async () => { await app.close(); });

  it("returns ops newer than the provided lamportTs", async () => {
    const res = await request(app.getHttpServer()).get(`/api/v1/sync/collections/${cId}/pull?since=0`).set("Authorization", `Bearer ${access}`);
    expect(res.status).toBe(200);
    expect(res.body.ops.length).toBeGreaterThanOrEqual(1);
    expect(res.body.ops[0].lamportTs).toBe("5");
  });

  it("returns empty when since equals latest", async () => {
    const res = await request(app.getHttpServer()).get(`/api/v1/sync/collections/${cId}/pull?since=999`).set("Authorization", `Bearer ${access}`);
    expect(res.body.ops.length).toBe(0);
  });
});
```

- [ ] **Step 2: Extend service**

Add to `apps/api/src/sync/sync.service.ts`:
```ts
async pull(userId: string, collectionId: string, since: bigint, limit = 500) {
  await this.assertOwnsCollection(userId, collectionId);
  const rows = await this.prisma.syncLog.findMany({
    where: { collectionId, lamportTs: { gt: since } },
    orderBy: { lamportTs: "asc" },
    take: limit,
  });
  return {
    ops: rows.map((r) => ({
      entityType: r.entityType,
      entityId: r.entityId,
      op: r.op,
      lamportTs: r.lamportTs.toString(),
      createdAt: r.createdAt.toISOString(),
    })),
  };
}
```

- [ ] **Step 3: Add controller endpoint**

Add to `apps/api/src/sync/sync.controller.ts`:
```ts
@Get("pull")
pull(
  @CurrentUser() u: AccessPayload,
  @Param("collectionId", ParseUUIDPipe) collectionId: string,
  @Query("since") since = "0",
) {
  return this.svc.pull(u.sub, collectionId, BigInt(since));
}
```

- [ ] **Step 4: Run test — expect PASS**

Run: `pnpm --filter @booksync/api test:integration sync-pull`

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/sync apps/api/test/sync-pull.e2e-spec.ts
git commit -m "feat(api): GET /sync/collections/:collectionId/pull"
```

---


## Milestone 9 — Payments (Stripe lifetime)

### Task 41: Implement `POST /payments/checkout` (create Stripe checkout session)

**Files:**
- Create: `apps/api/src/payments/payments.module.ts`
- Create: `apps/api/src/payments/payments.controller.ts`
- Create: `apps/api/src/payments/payments.service.ts`
- Create: `apps/api/src/payments/stripe.service.ts`
- Test: `apps/api/src/payments/payments.service.spec.ts`

- [ ] **Step 1: Install Stripe SDK**

Run: `pnpm --filter @booksync/api add stripe`

- [ ] **Step 2: Write failing unit test**

`apps/api/src/payments/payments.service.spec.ts`:
```ts
import { PaymentsService } from "./payments.service";
import { StripeService } from "./stripe.service";
import { ConfigService } from "@nestjs/config";

describe("PaymentsService.createCheckout", () => {
  it("creates a Stripe checkout session for the given user", async () => {
    const create = jest.fn().mockResolvedValue({ id: "cs_test_123", url: "https://stripe/test" });
    const stripe = {
      client: { checkout: { sessions: { create } } } as any,
    } as unknown as StripeService;
    const cfg = { get: jest.fn().mockImplementation((k: string) => {
      if (k === "stripe") return { priceId: "price_x", secretKey: "sk_x", webhookSecret: "wh_x" };
      if (k === "appUrl") return "http://localhost:5173";
    }) } as unknown as ConfigService;
    const svc = new PaymentsService(stripe, cfg, {} as any);
    const res = await svc.createCheckout("u-1", "u@booksync.dev");
    expect(res.url).toBe("https://stripe/test");
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      mode: "payment",
      customer_email: "u@booksync.dev",
      client_reference_id: "u-1",
    }));
  });
});
```

- [ ] **Step 3: Implement `StripeService`**

`apps/api/src/payments/stripe.service.ts`:
```ts
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Stripe from "stripe";

@Injectable()
export class StripeService {
  public readonly client: Stripe;

  constructor(private readonly config: ConfigService) {
    const cfg = this.config.get<{ secretKey: string }>("stripe")!;
    this.client = new Stripe(cfg.secretKey, { apiVersion: "2024-06-20" });
  }
}
```

- [ ] **Step 4: Implement `PaymentsService.createCheckout`**

`apps/api/src/payments/payments.service.ts`:
```ts
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { StripeService } from "./stripe.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class PaymentsService {
  constructor(
    private readonly stripe: StripeService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async createCheckout(userId: string, email: string): Promise<{ url: string; sessionId: string }> {
    const { priceId } = this.config.get<{ priceId: string }>("stripe")!;
    const appUrl = this.config.get<string>("appUrl")!;
    const session = await this.stripe.client.checkout.sessions.create({
      mode: "payment",
      customer_email: email,
      client_reference_id: userId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${appUrl}/billing/success?session={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/billing/cancel`,
    });
    return { url: session.url!, sessionId: session.id };
  }
}
```

- [ ] **Step 5: Controller + module**

`apps/api/src/payments/payments.controller.ts`:
```ts
import { Controller, HttpCode, Post } from "@nestjs/common";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AccessPayload } from "../auth/jwt.service";
import { PaymentsService } from "./payments.service";

@Controller("payments")
export class PaymentsController {
  constructor(private readonly svc: PaymentsService) {}

  @Post("checkout")
  @HttpCode(200)
  checkout(@CurrentUser() u: AccessPayload) {
    return this.svc.createCheckout(u.sub, u.email);
  }
}
```

`apps/api/src/payments/payments.module.ts`:
```ts
import { Module } from "@nestjs/common";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";
import { StripeService } from "./stripe.service";

@Module({
  controllers: [PaymentsController],
  providers: [PaymentsService, StripeService],
  exports: [PaymentsService, StripeService],
})
export class PaymentsModule {}
```

Register `PaymentsModule` in AppModule imports.

- [ ] **Step 6: Run unit test — expect PASS**

Run: `pnpm --filter @booksync/api test payments.service`

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/payments apps/api/package.json apps/api/src/app.module.ts pnpm-lock.yaml
git commit -m "feat(api): POST /payments/checkout via Stripe"
```

---

### Task 42: Implement Stripe webhook (`POST /payments/webhook`)

**Files:**
- Modify: `apps/api/src/payments/payments.controller.ts`
- Modify: `apps/api/src/payments/payments.service.ts`
- Modify: `apps/api/src/main.ts` (preserve raw body for Stripe signature verification)
- Test: `apps/api/src/payments/payments.webhook.spec.ts`

- [ ] **Step 1: Write failing unit test for handler**

`apps/api/src/payments/payments.webhook.spec.ts`:
```ts
import { PaymentsService } from "./payments.service";

describe("PaymentsService.handleWebhookEvent", () => {
  it("on checkout.session.completed upgrades user + records Payment", async () => {
    const prisma: any = {
      payment: { create: jest.fn().mockResolvedValue({}) },
      user: { update: jest.fn().mockResolvedValue({ id: "u-1" }) },
      $transaction: jest.fn().mockImplementation(async (ops: Promise<any>[]) => Promise.all(ops)),
    };
    const svc = new PaymentsService({} as any, {} as any, prisma);
    await svc.handleWebhookEvent({
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_1",
          client_reference_id: "u-1",
          amount_total: 1000,
          currency: "eur",
          payment_intent: "pi_1",
          payment_status: "paid",
        },
      },
    } as any);
    expect(prisma.payment.create).toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: "u-1" }, data: { plan: "PREMIUM" } });
  });
});
```

- [ ] **Step 2: Implement webhook handler in `PaymentsService`**

Add to `apps/api/src/payments/payments.service.ts`:
```ts
import Stripe from "stripe";

async handleWebhookEvent(event: Stripe.Event): Promise<void> {
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status !== "paid") return;
    const userId = session.client_reference_id!;
    const paymentId = (typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id) ?? session.id;
    await this.prisma.$transaction([
      this.prisma.payment.create({
        data: {
          userId,
          stripePaymentId: paymentId,
          amount: session.amount_total ?? 0,
          currency: (session.currency ?? "eur").toUpperCase(),
          status: "COMPLETED",
        },
      }),
      this.prisma.user.update({ where: { id: userId }, data: { plan: "PREMIUM" } }),
    ]);
  }
}

verifyAndParseEvent(rawBody: Buffer, signature: string): Stripe.Event {
  const { webhookSecret } = this.config.get<{ webhookSecret: string }>("stripe")!;
  return this.stripe.client.webhooks.constructEvent(rawBody, signature, webhookSecret);
}
```

- [ ] **Step 3: Add controller endpoint with raw body**

Add to `apps/api/src/payments/payments.controller.ts`:
```ts
import { Headers, Req, BadRequestException } from "@nestjs/common";
import { Request } from "express";
import { Public } from "../common/decorators/public.decorator";

@Public()
@Post("webhook")
@HttpCode(200)
async webhook(@Req() req: Request, @Headers("stripe-signature") signature: string): Promise<{ received: true }> {
  if (!signature) throw new BadRequestException({ code: "MISSING_SIGNATURE" });
  const rawBody = (req as any).rawBody as Buffer | undefined;
  if (!rawBody) throw new BadRequestException({ code: "MISSING_RAW_BODY" });
  const event = this.svc.verifyAndParseEvent(rawBody, signature);
  await this.svc.handleWebhookEvent(event);
  return { received: true };
}
```

- [ ] **Step 4: Confirm `main.ts` keeps raw body**

Step 3 of Task 9 already passes `rawBody: true` to `NestFactory.create`. Verify it's still there.

- [ ] **Step 5: Run unit test — expect PASS**

Run: `pnpm --filter @booksync/api test payments.webhook`

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/payments
git commit -m "feat(api): Stripe webhook (checkout.session.completed → PREMIUM upgrade)"
```

---

### Task 43: Add `Throttle({ skip: true })` on the webhook + structure logs

**Files:**
- Modify: `apps/api/src/payments/payments.controller.ts`

- [ ] **Step 1: Skip throttler on the webhook route**

Add the `SkipThrottle()` decorator to the webhook handler:
```ts
import { SkipThrottle } from "@nestjs/throttler";

@SkipThrottle()
@Public()
@Post("webhook")
@HttpCode(200)
async webhook(/* ... */) { /* ... */ }
```

- [ ] **Step 2: Build to confirm**

Run: `pnpm --filter @booksync/api build`
Expected: clean build.

- [ ] **Step 3: Commit**

```bash
git add apps/api/src/payments
git commit -m "chore(api): exempt Stripe webhook from global throttler"
```

---

## Milestone 10 — Deployment (Docker + Nginx + CI/CD)

### Task 44: Add production `Dockerfile` for the API

**Files:**
- Create: `apps/api/Dockerfile`
- Create: `apps/api/.dockerignore`

- [ ] **Step 1: Create `apps/api/.dockerignore`**

```
node_modules
dist
.turbo
.env
.env.local
test
coverage
*.log
```

- [ ] **Step 2: Create `apps/api/Dockerfile`** (multi-stage, monorepo-aware)

```dockerfile
# syntax=docker/dockerfile:1.7
FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /repo

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json tsconfig.base.json ./
COPY apps/api/package.json ./apps/api/
COPY packages/shared/package.json ./packages/shared/
COPY packages/crypto/package.json ./packages/crypto/
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /repo /repo
COPY packages/ ./packages/
COPY apps/api/ ./apps/api/
RUN pnpm --filter @booksync/shared build \
  && pnpm --filter @booksync/crypto build \
  && pnpm --filter @booksync/api prisma:generate \
  && pnpm --filter @booksync/api build

FROM base AS runtime
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /repo/packages ./packages
COPY --from=build /repo/apps/api/package.json ./apps/api/package.json
COPY --from=build /repo/apps/api/dist ./apps/api/dist
COPY --from=build /repo/apps/api/prisma ./apps/api/prisma
USER node
WORKDIR /repo/apps/api
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
```

- [ ] **Step 3: Local build smoke test**

Run from repo root:
```bash
docker build -f apps/api/Dockerfile -t booksync-api:dev .
```
Expected: image builds with no errors.

- [ ] **Step 4: Commit**

```bash
git add apps/api/Dockerfile apps/api/.dockerignore
git commit -m "chore(api): add production Dockerfile (multi-stage)"
```

---

### Task 45: Add `docker-compose.prod.yml` + Nginx config

**Files:**
- Create: `docker-compose.prod.yml`
- Create: `infra/nginx/Dockerfile`
- Create: `infra/nginx/nginx.conf`
- Create: `infra/nginx/sites.d/booksync.conf`

- [ ] **Step 1: Create `infra/nginx/nginx.conf`**

```nginx
user nginx;
worker_processes auto;
events { worker_connections 1024; }
http {
  include /etc/nginx/mime.types;
  default_type application/octet-stream;
  sendfile on;
  keepalive_timeout 65;
  server_tokens off;
  proxy_http_version 1.1;
  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
  client_max_body_size 2m;

  add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
  add_header X-Content-Type-Options "nosniff" always;
  add_header X-Frame-Options "DENY" always;
  add_header Referrer-Policy "strict-origin-when-cross-origin" always;

  include /etc/nginx/sites.d/*.conf;
}
```

- [ ] **Step 2: Create `infra/nginx/sites.d/booksync.conf`**

```nginx
server {
  listen 80;
  server_name api.booksync.app;
  location /.well-known/acme-challenge/ { root /var/www/certbot; }
  location / { return 301 https://$host$request_uri; }
}

server {
  listen 443 ssl http2;
  server_name api.booksync.app;

  ssl_certificate     /etc/letsencrypt/live/api.booksync.app/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/api.booksync.app/privkey.pem;
  ssl_protocols TLSv1.2 TLSv1.3;
  ssl_ciphers HIGH:!aNULL:!MD5;
  ssl_prefer_server_ciphers on;

  location / {
    proxy_pass http://api:3000;
    proxy_read_timeout 60s;
  }
}
```

- [ ] **Step 3: Create `infra/nginx/Dockerfile`**

```dockerfile
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/nginx.conf
COPY sites.d/ /etc/nginx/sites.d/
```

- [ ] **Step 4: Create `docker-compose.prod.yml`**

```yaml
services:
  api:
    image: ghcr.io/${GH_OWNER}/booksync-api:${API_TAG:-latest}
    restart: unless-stopped
    env_file: .env.prod
    depends_on:
      postgres: { condition: service_healthy }
      redis: { condition: service_healthy }
    networks: [internal]

  postgres:
    image: postgres:17-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    volumes:
      - pg_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 5s
      timeout: 3s
      retries: 10
    networks: [internal]

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10
    networks: [internal]

  nginx:
    build: ./infra/nginx
    restart: unless-stopped
    ports: ["80:80", "443:443"]
    volumes:
      - /etc/letsencrypt:/etc/letsencrypt:ro
      - certbot_www:/var/www/certbot
    depends_on: [api]
    networks: [internal]

volumes:
  pg_data:
  redis_data:
  certbot_www:

networks:
  internal:
```

- [ ] **Step 5: Commit**

```bash
git add docker-compose.prod.yml infra/nginx
git commit -m "chore: production docker-compose + nginx config"
```

---

### Task 46: Add GitHub Actions CI (`test`, `build`)

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1: Create `.github/workflows/ci.yml`**

```yaml
name: CI

on:
  pull_request:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-24.04
    services:
      postgres:
        image: postgres:17-alpine
        env:
          POSTGRES_USER: booksync
          POSTGRES_PASSWORD: booksync_dev
          POSTGRES_DB: booksync
        ports: ["5432:5432"]
        options: >-
          --health-cmd="pg_isready -U booksync -d booksync"
          --health-interval=5s --health-timeout=3s --health-retries=10
      redis:
        image: redis:7-alpine
        ports: ["6379:6379"]
        options: >-
          --health-cmd="redis-cli ping" --health-interval=5s --health-timeout=3s --health-retries=10
    env:
      DATABASE_URL: postgresql://booksync:booksync_dev@localhost:5432/booksync?schema=public
      REDIS_URL: redis://localhost:6379
      JWT_PRIVATE_KEY: ${{ secrets.JWT_PRIVATE_KEY }}
      JWT_PUBLIC_KEY: ${{ secrets.JWT_PUBLIC_KEY }}
      ARGON2_PEPPER: ${{ secrets.ARGON2_PEPPER }}
      STRIPE_SECRET_KEY: sk_test_ci
      STRIPE_WEBHOOK_SECRET: whsec_ci
      STRIPE_PRICE_ID: price_ci
      RESEND_API_KEY: re_ci
      APP_URL: http://localhost:5173
      NODE_ENV: test
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 9.12.0 }
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm --filter @booksync/api prisma:generate
      - run: pnpm --filter @booksync/api prisma:deploy
      - run: pnpm typecheck
      - run: pnpm test
      - run: pnpm --filter @booksync/api test:integration
```

- [ ] **Step 2: Add the CI secrets in GitHub repo settings**

Create these repo secrets (one-time, via GitHub UI): `JWT_PRIVATE_KEY` (with `\n` real newlines preserved or `|`-encoded — match the local convention), `JWT_PUBLIC_KEY`, `ARGON2_PEPPER`.

- [ ] **Step 3: Verify the workflow runs**

Push to a branch; open a PR; confirm the `CI / test` job goes green.

- [ ] **Step 4: Commit**

```bash
git add .github/workflows/ci.yml
git commit -m "ci: add GitHub Actions test workflow"
```

---

### Task 47: Add GitHub Actions CD (build + push image + deploy to Rocky Linux)

**Files:**
- Create: `.github/workflows/cd.yml`

- [ ] **Step 1: Create `.github/workflows/cd.yml`**

```yaml
name: CD

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-24.04
    needs: []
    permissions:
      contents: read
      packages: write
    env:
      IMAGE: ghcr.io/${{ github.repository_owner }}/booksync-api
    steps:
      - uses: actions/checkout@v4
      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3
      - name: Login to GHCR
        uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - name: Build and push
        uses: docker/build-push-action@v6
        with:
          context: .
          file: apps/api/Dockerfile
          push: true
          tags: |
            ${{ env.IMAGE }}:latest
            ${{ env.IMAGE }}:${{ github.sha }}

      - name: Deploy on Rocky Linux server
        uses: appleboy/ssh-action@v1.0.3
        with:
          host: ${{ secrets.DEPLOY_HOST }}
          username: ${{ secrets.DEPLOY_USER }}
          key: ${{ secrets.DEPLOY_SSH_KEY }}
          script: |
            cd /opt/booksync
            export GH_OWNER=${{ github.repository_owner }}
            export API_TAG=${{ github.sha }}
            docker login ghcr.io -u ${{ github.actor }} -p ${{ secrets.GHCR_PULL_TOKEN }}
            docker compose -f docker-compose.prod.yml pull api
            docker compose -f docker-compose.prod.yml up -d --no-deps api
            docker compose -f docker-compose.prod.yml exec -T api npx prisma migrate deploy
```

- [ ] **Step 2: One-time server prep on the Rocky Linux 10 box** (manual, document in `infra/README.md` as part of this commit)

Create `infra/README.md`:
```markdown
# Server Setup (Rocky Linux 10)

One-time setup steps before the first CD deploy:

1. `sudo dnf install -y docker docker-compose-plugin git certbot`
2. `sudo systemctl enable --now docker`
3. `sudo usermod -aG docker $USER` then reconnect
4. `sudo mkdir -p /opt/booksync && sudo chown $USER:$USER /opt/booksync`
5. `cd /opt/booksync && git clone --depth 1 https://github.com/<org>/booksync.git .`
6. Create `/opt/booksync/.env.prod` with the production env vars (DATABASE_URL pointing at the postgres service name `postgres`, REDIS_URL at `redis`, JWT/Argon2/Stripe/Resend secrets).
7. Issue first Let's Encrypt cert: `sudo certbot certonly --webroot -w /var/www/certbot -d api.booksync.app`
8. `docker compose -f docker-compose.prod.yml up -d`

Add a cron job for cert renewal: `0 3 * * * certbot renew --quiet && docker compose -f /opt/booksync/docker-compose.prod.yml exec nginx nginx -s reload`
```

- [ ] **Step 3: Add the deployment secrets in GitHub**

In repo settings → Secrets and variables → Actions, add:
- `DEPLOY_HOST` — server IP / hostname
- `DEPLOY_USER` — SSH username (e.g. `booksync`)
- `DEPLOY_SSH_KEY` — private SSH key with access to that user
- `GHCR_PULL_TOKEN` — a PAT with `read:packages` scope used by the server to pull from GHCR

- [ ] **Step 4: Verify end-to-end**

Push a commit to `main`; watch the `CD` workflow build, push, and deploy. Then `curl https://api.booksync.app/api/v1/health` should return `{"status":"ok"}`.

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/cd.yml infra/README.md
git commit -m "ci: add CD pipeline + Rocky Linux server setup notes"
```

---

## Verification Checklist (end of Phase 1A)

Once all tasks above are complete, manually verify against the spec's Section 13 (Verification / Testing Plan in `Plan.md`):

- [ ] Backend `/health` endpoint returns 200 over HTTPS
- [ ] Registering 51 bookmarks as a free user → server rejects #51 with `LIMIT_REACHED`
- [ ] Pay €10 via Stripe test card → webhook flips `users.plan` to `PREMIUM`
- [ ] Change email → OTP sent to new address, old address receives a notice email
- [ ] Suspend a user (manually set `users.status = 'SUSPENDED'`) → password reset and login both blocked
- [ ] Inspect `bookmarks.encrypted_payload` in DB — confirm it is opaque ciphertext, not readable
- [ ] Run `testssl.sh https://api.booksync.app` → TLS 1.3 only, no weak ciphers
- [ ] Soft-delete a bookmark → row still exists with `deleted_at` set; GET hides it; restore via Prisma Studio → reappears
- [ ] Copy a bookmark to a 2nd collection → both lists show it, only one underlying `bookmarks` row
- [ ] Push a stale CRDT op (lower `lamportTs`) → `{status: "SKIPPED_STALE"}`
- [ ] Pull from a fresh device → receives all ops since `lamportTs = 0`

