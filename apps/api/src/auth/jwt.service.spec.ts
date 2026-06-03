import { ConfigService } from "@nestjs/config";
import { generateKeyPair, exportPKCS8, exportSPKI } from "jose";
import { JwtService } from "./jwt.service";

describe("JwtService", () => {
  let jwt: JwtService;

  beforeAll(async () => {
    const { privateKey, publicKey } = await generateKeyPair("RS256");
    const priv = (await exportPKCS8(privateKey)).replace(/\n/g, "|");
    const pub = (await exportSPKI(publicKey)).replace(/\n/g, "|");
    const config = {
      get: jest.fn((key: string) => key === "jwt" ? { privateKey: priv, publicKey: pub } : undefined),
    } as unknown as ConfigService;
    jwt = new JwtService(config);
    await jwt.onModuleInit();
  });

  it("signs and verifies an access token", async () => {
    const token = await jwt.signAccess({ sub: "u-1", plan: "FREE", email: "a@b.dev" });
    const decoded = await jwt.verifyAccess(token);
    expect(decoded.sub).toBe("u-1");
    expect(decoded.plan).toBe("FREE");
  });
});
