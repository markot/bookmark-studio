import { Injectable, OnModuleDestroy, OnModuleInit, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Redis } from "ioredis";

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  public client!: Redis;
  constructor(private readonly config: ConfigService) {}

  async onModuleInit(): Promise<void> {
    this.client = new Redis(this.config.get<string>("redisUrl")!, { maxRetriesPerRequest: 3 });
    this.client.on("error", (err) => this.logger.error("Redis error", err));
    await this.client.ping();
  }

  async onModuleDestroy(): Promise<void> { await this.client?.quit(); }
}
