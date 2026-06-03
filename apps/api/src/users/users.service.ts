import { Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { hashPassword, verifyPassword } from "../auth/auth.utils";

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
}
