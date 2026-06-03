import { ConflictException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { EmailService } from "../email/email.service";
import { generateOtpCode, hashOtpCode, hashPassword } from "./auth.utils";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly config: ConfigService,
  ) {}

  async register(email: string, password: string): Promise<{ status: "OTP_SENT" }> {
    const pepper = this.config.get<string>("argon2Pepper")!;
    const passwordHash = await hashPassword(password, pepper);

    try {
      const user = await this.prisma.user.create({ data: { email, passwordHash } });
      const code = generateOtpCode();
      const codeHash = await hashOtpCode(code);
      await this.prisma.emailOtp.create({
        data: {
          userId: user.id,
          codeHash,
          purpose: "EMAIL_VERIFY",
          expiresAt: new Date(Date.now() + 15 * 60_000),
        },
      });
      await this.email.sendOtp(email, code, "EMAIL_VERIFY");
      return { status: "OTP_SENT" };
    } catch (e: any) {
      if (e?.code === "P2002") throw new ConflictException({ code: "EMAIL_TAKEN" });
      throw e;
    }
  }
}
