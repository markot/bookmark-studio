import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Password reset (e2e)", () => {
  let app: INestApplication;
  let lastCode = "";

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_to: string, c: string) => { lastCode = c; return "msg"; }),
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
