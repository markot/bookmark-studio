import {
  hashPassword, verifyPassword,
  generateOtpCode, hashOtpCode, verifyOtpCode,
  generateRefreshToken, hashRefreshToken,
} from "./auth.utils";

const PEPPER = "x".repeat(32);

describe("auth utils", () => {
  it("hashes and verifies a password using a pepper", async () => {
    const hash = await hashPassword("hunter2hunter2", PEPPER);
    expect(await verifyPassword(hash, "hunter2hunter2", PEPPER)).toBe(true);
    expect(await verifyPassword(hash, "wrong", PEPPER)).toBe(false);
  });

  it("generates a 6-digit OTP and verifies it", async () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);
    const hash = await hashOtpCode(code);
    expect(await verifyOtpCode(hash, code)).toBe(true);
    expect(await verifyOtpCode(hash, "000000")).toBe(false);
  });

  it("generates and hashes a 256-bit refresh token", async () => {
    const token = generateRefreshToken();
    expect(token.length).toBeGreaterThanOrEqual(43);
    const hash = await hashRefreshToken(token, PEPPER);
    expect(hash).not.toBe(token);
  });
});
