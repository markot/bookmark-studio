import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Request } from "express";
import { IS_PUBLIC_KEY } from "../../common/decorators/public.decorator";
import { JwtService, AccessPayload } from "../jwt.service";

export interface AuthedRequest extends Request { user: AccessPayload; }

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly jwt: JwtService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers["authorization"];
    if (!header?.startsWith("Bearer ")) throw new UnauthorizedException({ code: "MISSING_TOKEN" });

    try { req.user = await this.jwt.verifyAccess(header.slice(7)); return true; }
    catch { throw new UnauthorizedException({ code: "INVALID_TOKEN" }); }
  }
}
