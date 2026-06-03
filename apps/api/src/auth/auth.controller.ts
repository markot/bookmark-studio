import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { Public } from "../common/decorators/public.decorator";
import { AuthService } from "./auth.service";
import { RegisterDto } from "./dto/register.dto";
import { VerifyEmailDto } from "./dto/verify-email.dto";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post("register")
  @HttpCode(201)
  register(@Body() dto: RegisterDto): Promise<{ status: "OTP_SENT" }> {
    return this.auth.register(dto.email, dto.password);
  }

  @Public()
  @Post("verify-email")
  @HttpCode(200)
  verifyEmail(@Body() dto: VerifyEmailDto): Promise<{ accessToken: string; refreshToken: string }> {
    return this.auth.verifyEmail(dto.email, dto.code);
  }
}
