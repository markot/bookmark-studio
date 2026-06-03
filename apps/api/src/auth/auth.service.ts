import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { EmailService } from "../email/email.service";
import { JwtService } from "./jwt.service";
import { AuditService } from "../common/services/audit.service";
import {
  generateOtpCode, hashOtpCode, hashPassword,
  generateRefreshToken, hashRefreshToken, verifyOtpCode,
  verifyPassword, verifyRefreshToken,
} from "./auth.utils";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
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
      await this.audit.record({ userId: user.id, eventType: "REGISTER", detail: { email } });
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

    const tokens = await this.issueTokens(user.id, user.email, user.plan);
    await this.audit.record({ userId: user.id, eventType: "EMAIL_VERIFIED" });
    return tokens;
  }

  async login(email: string, password: string, deviceLabel?: string): Promise<{ accessToken: string; refreshToken: string }> {
    const pepper = this.config.get<string>("argon2Pepper")!;
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new UnauthorizedException({ code: "INVALID_CREDENTIALS" });
    if (!user.emailVerified) throw new UnauthorizedException({ code: "EMAIL_NOT_VERIFIED" });
    if (user.status !== "ACTIVE") throw new UnauthorizedException({ code: "ACCOUNT_NOT_ACTIVE" });
    const ok = await verifyPassword(user.passwordHash, password, pepper);
    if (!ok) throw new UnauthorizedException({ code: "INVALID_CREDENTIALS" });
    const tokens = await this.issueTokens(user.id, user.email, user.plan, deviceLabel);
    await this.audit.record({ userId: user.id, eventType: "LOGIN" });
    return tokens;
  }

  async refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    const pepper = this.config.get<string>("argon2Pepper")!;
    const sessions = await this.prisma.session.findMany({
      where: { revokedAt: null, expiresAt: { gt: new Date() } },
      include: { user: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    for (const s of sessions) {
      if (await verifyRefreshToken(s.refreshTokenHash, refreshToken, pepper)) {
        await this.prisma.session.update({ where: { id: s.id }, data: { revokedAt: new Date() } });
        return this.issueTokens(s.user.id, s.user.email, s.user.plan, s.deviceLabel ?? undefined);
      }
    }
    throw new UnauthorizedException({ code: "INVALID_REFRESH_TOKEN" });
  }

  async logout(refreshToken: string): Promise<{ status: "OK" }> {
    const pepper = this.config.get<string>("argon2Pepper")!;
    const sessions = await this.prisma.session.findMany({ where: { revokedAt: null } });
    for (const s of sessions) {
      if (await verifyRefreshToken(s.refreshTokenHash, refreshToken, pepper)) {
        await this.prisma.session.update({ where: { id: s.id }, data: { revokedAt: new Date() } });
        break;
      }
    }
    return { status: "OK" };
  }

  async forgotPassword(email: string): Promise<{ status: "OK" }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && user.emailVerified && user.status === "ACTIVE") {
      const code = generateOtpCode();
      const codeHash = await hashOtpCode(code);
      await this.prisma.emailOtp.create({
        data: {
          userId: user.id,
          codeHash,
          purpose: "PASSWORD_RESET",
          expiresAt: new Date(Date.now() + 15 * 60_000),
        },
      });
      await this.email.sendOtp(email, code, "PASSWORD_RESET");
    }
    return { status: "OK" };
  }

  async resetPassword(email: string, code: string, newPassword: string): Promise<{ status: "OK" }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new BadRequestException({ code: "INVALID_OTP" });

    const otp = await this.prisma.emailOtp.findFirst({
      where: { userId: user.id, purpose: "PASSWORD_RESET", usedAt: null },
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

    const pepper = this.config.get<string>("argon2Pepper")!;
    const newHash = await hashPassword(newPassword, pepper);

    await this.prisma.$transaction([
      this.prisma.emailOtp.update({ where: { id: otp.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: newHash } }),
      this.prisma.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
      this.prisma.auditEvent.create({ data: { userId: user.id, eventType: "PASSWORD_RESET" } }),
    ]);
    return { status: "OK" };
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
