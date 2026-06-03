import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import request from "supertest";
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
