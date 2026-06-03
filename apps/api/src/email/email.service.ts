import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Resend } from "resend";

export type OtpPurpose = "EMAIL_VERIFY" | "PASSWORD_RESET" | "EMAIL_CHANGE";

const SUBJECTS: Record<OtpPurpose, string> = {
  EMAIL_VERIFY: "Verify your BookSync email",
  PASSWORD_RESET: "Reset your BookSync password",
  EMAIL_CHANGE: "Confirm your new BookSync email",
};

@Injectable()
export class EmailService {
  private readonly resend: Resend;

  constructor(private readonly config: ConfigService) {
    this.resend = new Resend(this.config.get<string>("resendApiKey")!);
  }

  async sendOtp(to: string, code: string, purpose: OtpPurpose): Promise<string> {
    const { data, error } = await this.resend.emails.send({
      from: "BookSync <noreply@booksync.app>",
      to,
      subject: SUBJECTS[purpose],
      html: `<p>Your verification code is <strong>${code}</strong>. It expires in 15 minutes.</p>`,
    });
    if (error || !data) throw new Error(`Resend failed: ${error?.message ?? "unknown"}`);
    return data.id;
  }

  async sendEmailChangedNotice(oldEmail: string, newEmail: string): Promise<void> {
    await this.resend.emails.send({
      from: "BookSync <noreply@booksync.app>",
      to: oldEmail,
      subject: "Your BookSync email was changed",
      html: `<p>Your email was changed to <strong>${newEmail}</strong>. If this wasn't you, contact support immediately.</p>`,
    });
  }
}
