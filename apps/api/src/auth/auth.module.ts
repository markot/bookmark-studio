import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { JwtService } from "./jwt.service";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { EmailVerifiedGuard } from "./guards/email-verified.guard";

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: EmailVerifiedGuard },
  ],
  exports: [AuthService, JwtService],
})
export class AuthModule {}
