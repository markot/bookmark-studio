import { Body, Controller, Get, Patch } from "@nestjs/common";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AccessPayload } from "../auth/jwt.service";
import { UpdateProfileDto } from "./dto/update-profile.dto";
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
}
