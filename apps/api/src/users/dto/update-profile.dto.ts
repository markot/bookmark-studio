import { IsOptional, IsString, Matches } from "class-validator";

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @Matches(/^\+?[1-9]\d{6,14}$/, { message: "phone must be E.164 format" })
  phone?: string;
}
