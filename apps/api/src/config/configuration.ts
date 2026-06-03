export interface AppConfig {
  nodeEnv: "development" | "test" | "production";
  port: number;
  databaseUrl: string;
  redisUrl: string;
  jwt: { privateKey: string; publicKey: string };
  argon2Pepper: string;
  stripe: { secretKey: string; webhookSecret: string; priceId: string };
  resendApiKey: string;
  appUrl: string;
}

export const configuration = (): AppConfig => ({
  nodeEnv: process.env.NODE_ENV as AppConfig["nodeEnv"],
  port: Number(process.env.PORT),
  databaseUrl: process.env.DATABASE_URL!,
  redisUrl: process.env.REDIS_URL!,
  jwt: { privateKey: process.env.JWT_PRIVATE_KEY!, publicKey: process.env.JWT_PUBLIC_KEY! },
  argon2Pepper: process.env.ARGON2_PEPPER!,
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY!,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET!,
    priceId: process.env.STRIPE_PRICE_ID!,
  },
  resendApiKey: process.env.RESEND_API_KEY!,
  appUrl: process.env.APP_URL!,
});
