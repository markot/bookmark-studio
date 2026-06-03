import { AuditService } from "./audit.service";
import { PrismaService } from "../../prisma/prisma.service";

describe("AuditService", () => {
  let svc: AuditService;
  let prisma: { auditEvent: { create: jest.Mock } };

  beforeEach(() => {
    prisma = { auditEvent: { create: jest.fn().mockResolvedValue({}) } };
    svc = new AuditService(prisma as unknown as PrismaService);
  });

  it("records an event with the standard shape", async () => {
    await svc.record({ userId: "u-1", eventType: "LOGIN", ip: "1.2.3.4", userAgent: "x", detail: { plan: "FREE" } });
    expect(prisma.auditEvent.create).toHaveBeenCalledWith({
      data: { userId: "u-1", eventType: "LOGIN", ip: "1.2.3.4", userAgent: "x", detail: { plan: "FREE" } },
    });
  });
});
