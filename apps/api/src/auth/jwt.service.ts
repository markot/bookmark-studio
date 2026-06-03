import { Injectable, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { SignJWT, jwtVerify, importPKCS8, importSPKI, KeyLike } from "jose";

export interface AccessPayload {
  sub: string;
  plan: "FREE" | "PREMIUM";
  email: string;
}

const ALG = "RS256";
const ACCESS_TTL = "15m";
const ISSUER = "booksync";

@Injectable()
export class JwtService implements OnModuleInit {
  private privateKey!: KeyLike;
  private publicKey!: KeyLike;
  constructor(private readonly config: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const cfg = this.config.get<{ privateKey: string; publicKey: string }>("jwt")!;
    const priv = cfg.privateKey.replace(/\|/g, "\n");
    const pub = cfg.publicKey.replace(/\|/g, "\n");
    this.privateKey = await importPKCS8(priv, ALG);
    this.publicKey = await importSPKI(pub, ALG);
  }

  async signAccess(payload: AccessPayload): Promise<string> {
    return new SignJWT({ ...payload })
      .setProtectedHeader({ alg: ALG })
      .setIssuer(ISSUER)
      .setIssuedAt()
      .setExpirationTime(ACCESS_TTL)
      .setSubject(payload.sub)
      .sign(this.privateKey);
  }

  async verifyAccess(token: string): Promise<AccessPayload> {
    const { payload } = await jwtVerify(token, this.publicKey, { issuer: ISSUER });
    return {
      sub: payload.sub as string,
      plan: (payload as any).plan,
      email: (payload as any).email,
    };
  }
}
