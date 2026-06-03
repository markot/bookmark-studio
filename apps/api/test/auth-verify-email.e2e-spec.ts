import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import request from "supertest";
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
