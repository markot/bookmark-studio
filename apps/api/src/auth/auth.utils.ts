import * as argon2 from "argon2";
import { randomBytes, randomInt } from "crypto";

const ARGON2_OPTS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
};

export async function hashPassword(plain: string, pepper: string): Promise<string> {
  return argon2.hash(plain + pepper, ARGON2_OPTS);
}

export async function verifyPassword(hash: string, plain: string, pepper: string): Promise<boolean> {
  try { return await argon2.verify(hash, plain + pepper); } catch { return false; }
}

export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export async function hashOtpCode(code: string): Promise<string> {
  return argon2.hash(code, ARGON2_OPTS);
}

export async function verifyOtpCode(hash: string, code: string): Promise<boolean> {
  try { return await argon2.verify(hash, code); } catch { return false; }
}

export function generateRefreshToken(): string {
  return randomBytes(32).toString("base64url");
}

export async function hashRefreshToken(token: string, pepper: string): Promise<string> {
  return argon2.hash(token + pepper, ARGON2_OPTS);
}

export async function verifyRefreshToken(hash: string, token: string, pepper: string): Promise<boolean> {
  try { return await argon2.verify(hash, token + pepper); } catch { return false; }
}
