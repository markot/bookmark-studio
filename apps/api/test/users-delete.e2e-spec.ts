import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import request from "supertest";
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
