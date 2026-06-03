import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { EmailService } from "../email/email.service";
import { generateOtpCode, hashOtpCode, verifyOtpCode, hashPassword, verifyPassword } from "../auth/auth.utils";

export interface UserProfile {
  id: string;
  email: string;
  plan: "FREE" | "PREMIUM";
  status: "ACTIVE" | "SUSPENDED" | "BANNED";
  emailVerified: boolean;
  phone: string | null;
  createdAt: Date;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly email: EmailService,
  ) {}

  async getProfile(userId: string): Promise<UserProfile> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException({ code: "USER_NOT_FOUND" });
    return {
      id: user.id,
      email: user.email,
      plan: user.plan,
      status: user.status,
      emailVerified: user.emailVerified,
      phone: user.phone,
      createdAt: user.createdAt,
    };
  }

  async updateProfile(userId: string, patch: { phone?: string }): Promise<UserProfile> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { phone: patch.phone },
    });
    return this.getProfile(user.id);
  }

  async startEmailChange(userId: string, newEmail: string): Promise<{ status: "OTP_SENT" }> {
    const existing = await this.prisma.user.findUnique({ where: { email: newEmail } });
    if (existing) throw new ConflictException({ code: "EMAIL_TAKEN" });

    const code = generateOtpCode();
    const codeHash = await hashOtpCode(code);
    await this.prisma.emailOtp.create({
      data: {
        userId,
        codeHash,
        purpose: "EMAIL_CHANGE",
        expiresAt: new Date(Date.now() + 15 * 60_000),
        meta: { newEmail },
      },
    });
    await this.email.sendOtp(newEmail, code, "EMAIL_CHANGE");
    return { status: "OTP_SENT" };
  }

  async verifyEmailChange(userId: string, code: string): Promise<{ status: "OK" }> {
    const otp = await this.prisma.emailOtp.findFirst({
      where: { userId, purpose: "EMAIL_CHANGE", usedAt: null },
      orderBy: { createdAt: "desc" },
    });
    if (!otp) throw new BadRequestException({ code: "INVALID_OTP" });
    if (otp.expiresAt < new Date()) throw new BadRequestException({ code: "OTP_EXPIRED" });
    const ok = await verifyOtpCode(otp.codeHash, code);
    if (!ok) {
      await this.prisma.emailOtp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      throw new BadRequestException({ code: "INVALID_OTP" });
    }

    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const newEmail = (otp.meta as { newEmail: string }).newEmail;
    const oldEmail = user.email;

    await this.prisma.$transaction([
      this.prisma.emailOtp.update({ where: { id: otp.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({ where: { id: userId }, data: { email: newEmail } }),
      this.prisma.auditEvent.create({ data: { userId, eventType: "EMAIL_CHANGE", detail: { oldEmail, newEmail } } }),
    ]);
    await this.email.sendEmailChangedNotice(oldEmail, newEmail);
    return { status: "OK" };
  }

  async changePassword(userId: string, current: string, next: string): Promise<{ status: "OK" }> {
    const pepper = this.config.get<string>("argon2Pepper")!;
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException({ code: "USER_NOT_FOUND" });
    const ok = await verifyPassword(user.passwordHash, current, pepper);
    if (!ok) throw new UnauthorizedException({ code: "INVALID_CREDENTIALS" });

    const newHash = await hashPassword(next, pepper);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash: newHash } }),
      this.prisma.auditEvent.create({ data: { userId, eventType: "PASSWORD_CHANGE" } }),
    ]);
    return { status: "OK" };
  }

  async eraseAccount(userId: string): Promise<{ status: "OK" }> {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
      this.prisma.bookmark.updateMany({ where: { userId, deletedAt: null }, data: { deletedAt: now } }),
      this.prisma.collection.updateMany({ where: { userId, deletedAt: null }, data: { deletedAt: now } }),
      this.prisma.device.updateMany({ where: { userId, deletedAt: null }, data: { deletedAt: now } }),
      this.prisma.vaultKey.updateMany({ where: { userId, deletedAt: null }, data: { deletedAt: now } }),
      this.prisma.user.update({ where: { id: userId }, data: { deletedAt: now } }),
      this.prisma.auditEvent.create({ data: { userId, eventType: "GDPR_ERASURE_REQUEST" } }),
    ]);
    return { status: "OK" };
  }
}
