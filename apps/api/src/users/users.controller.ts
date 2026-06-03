import { Body, Controller, Delete, Get, HttpCode, Patch, Post } from "@nestjs/common";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AccessPayload } from "../auth/jwt.service";
import { UpdateProfileDto } from "./dto/update-profile.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { ChangeEmailDto } from "./dto/change-email.dto";
import { VerifyEmailChangeDto } from "./dto/verify-email-change.dto";
import { UsersService, UserProfile } from "./users.service";

@Controller("users/me")
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  me(@CurrentUser() user: AccessPayload): Promise<UserProfile> {
    return this.users.getProfile(user.sub);
  }

  @Patch()
  update(@CurrentUser() user: AccessPayload, @Body() dto: UpdateProfileDto): Promise<UserProfile> {
    return this.users.updateProfile(user.sub, dto);
  }

  @Post("change-password")
  @HttpCode(200)
  changePassword(@CurrentUser() user: AccessPayload, @Body() dto: ChangePasswordDto): Promise<{ status: "OK" }> {
    return this.users.changePassword(user.sub, dto.currentPassword, dto.newPassword);
  }

  @Post("change-email")
  @HttpCode(200)
  changeEmail(@CurrentUser() user: AccessPayload, @Body() dto: ChangeEmailDto): Promise<{ status: "OTP_SENT" }> {
    return this.users.startEmailChange(user.sub, dto.newEmail);
  }

  @Post("verify-email-change")
  @HttpCode(200)
  verifyEmailChange(@CurrentUser() user: AccessPayload, @Body() dto: VerifyEmailChangeDto): Promise<{ status: "OK" }> {
    return this.users.verifyEmailChange(user.sub, dto.code);
  }

  @Delete()
  @HttpCode(200)
  erase(@CurrentUser() user: AccessPayload): Promise<{ status: "OK" }> {
    return this.users.eraseAccount(user.sub);
  }
}
