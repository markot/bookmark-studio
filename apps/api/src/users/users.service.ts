import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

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
  constructor(private readonly prisma: PrismaService) {}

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
}
