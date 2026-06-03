import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { IS_PUBLIC_KEY } from "../../common/decorators/public.decorator";
import { PrismaService } from "../../prisma/prisma.service";
import { AuthedRequest } from "./jwt-auth.guard";

@Injectable()
export class EmailVerifiedGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()])) return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (!req.user) return true;
    const user = await this.prisma.user.findUnique({ where: { id: req.user.sub } });
    if (!user || !user.emailVerified) throw new ForbiddenException({ code: "EMAIL_NOT_VERIFIED" });
    if (user.status !== "ACTIVE") throw new ForbiddenException({ code: "ACCOUNT_NOT_ACTIVE" });
    return true;
  }
}
