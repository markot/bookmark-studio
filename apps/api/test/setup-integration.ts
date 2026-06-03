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
