import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { EmailService } from "../email/email.service";
import { JwtService } from "./jwt.service";
import {
  generateOtpCode, hashOtpCode, hashPassword,
  generateRefreshToken, hashRefreshToken, verifyOtpCode,
} from "./auth.utils";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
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

  async verifyEmail(email: string, code: string): Promise<{ accessToken: string; refreshToken: string }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new BadRequestException({ code: "INVALID_OTP" });

    const otp = await this.prisma.emailOtp.findFirst({
      where: { userId: user.id, purpose: "EMAIL_VERIFY", usedAt: null },
      orderBy: { createdAt: "desc" },
    });
    if (!otp) throw new BadRequestException({ code: "INVALID_OTP" });
    if (otp.expiresAt < new Date()) throw new BadRequestException({ code: "OTP_EXPIRED" });
    if (otp.attempts >= 5) throw new BadRequestException({ code: "TOO_MANY_ATTEMPTS" });

    const ok = await verifyOtpCode(otp.codeHash, code);
    if (!ok) {
      await this.prisma.emailOtp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      throw new BadRequestException({ code: "INVALID_OTP" });
    }

    await this.prisma.$transaction([
      this.prisma.emailOtp.update({ where: { id: otp.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({ where: { id: user.id }, data: { emailVerified: true } }),
    ]);

    return this.issueTokens(user.id, user.email, user.plan);
  }

  private async issueTokens(userId: string, email: string, plan: "FREE" | "PREMIUM", deviceLabel?: string): Promise<{ accessToken: string; refreshToken: string }> {
    const pepper = this.config.get<string>("argon2Pepper")!;
    const accessToken = await this.jwt.signAccess({ sub: userId, email, plan });
    const refreshToken = generateRefreshToken();
    const refreshTokenHash = await hashRefreshToken(refreshToken, pepper);
    await this.prisma.session.create({
      data: {
        userId,
        refreshTokenHash,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        deviceLabel: deviceLabel ?? null,
      },
    });
    return { accessToken, refreshToken };
  }
}
