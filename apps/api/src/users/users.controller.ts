import { Body, Controller, Get, HttpCode, Patch, Post } from "@nestjs/common";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AccessPayload } from "../auth/jwt.service";
import { UpdateProfileDto } from "./dto/update-profile.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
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
}
