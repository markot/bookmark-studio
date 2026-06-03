import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import request from "supertest";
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
