import { ExecutionContext, createParamDecorator } from "@nestjs/common";
import { AuthedRequest } from "../../auth/guards/jwt-auth.guard";
import { AccessPayload } from "../../auth/jwt.service";

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AccessPayload =>
    ctx.switchToHttp().getRequest<AuthedRequest>().user,
);
