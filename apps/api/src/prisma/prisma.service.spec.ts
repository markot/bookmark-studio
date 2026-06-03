import "dotenv/config";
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
