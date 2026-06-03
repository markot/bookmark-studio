import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("POST /users/me/change-password (e2e)", () => {
  let app: INestApplication;
  let access: string;
  let code = "";

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_t: string, c: string) => { code = c; return "msg"; }),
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
