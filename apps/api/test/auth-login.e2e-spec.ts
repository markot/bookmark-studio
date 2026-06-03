import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { EmailService } from "../src/email/email.service";

describe("Login / refresh / logout (e2e)", () => {
  let app: INestApplication;
  let code = "";

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EmailService).useValue({
        sendOtp: jest.fn().mockImplementation(async (_to: string, c: string) => { code = c; return "msg"; }),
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
