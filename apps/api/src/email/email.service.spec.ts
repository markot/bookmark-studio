import { ConfigService } from "@nestjs/config";
import { EmailService } from "./email.service";

jest.mock("resend", () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: { send: jest.fn().mockResolvedValue({ data: { id: "msg_123" }, error: null }) },
  })),
}));

describe("EmailService", () => {
  let svc: EmailService;
  beforeEach(() => {
    const config = { get: jest.fn().mockReturnValue("re_test") } as unknown as ConfigService;
    svc = new EmailService(config);
  });

  it("sends an OTP email and returns the provider message id", async () => {
    const id = await svc.sendOtp("user@example.dev", "123456", "EMAIL_VERIFY");
    expect(id).toBe("msg_123");
  });
});
