import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import request from "supertest";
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
