import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";

export interface AuditEventInput {
  userId: string;
  eventType: string;
  ip?: string;
  userAgent?: string;
  detail?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: AuditEventInput): Promise<void> {
    await this.prisma.auditEvent.create({
      data: {
        userId: input.userId,
        eventType: input.eventType,
        ip: input.ip ?? null,
        userAgent: input.userAgent ?? null,
        detail: input.detail !== undefined
          ? (input.detail as Prisma.InputJsonValue)
          : undefined,
      },
    });
  }
}
