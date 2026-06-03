import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super();
    // $extends returns a new client; assign back so "this" carries the extensions
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (this as any).$extends({
      query: {
        $allModels: {
          async findMany({ args, query }: { args: any; query: (args: any) => Promise<any> }) {
            args.where = { deletedAt: null, ...args.where };
            return query(args);
          },
          async findFirst({ args, query }: { args: any; query: (args: any) => Promise<any> }) {
            args.where = { deletedAt: null, ...args.where };
            return query(args);
          },
          async count({ args, query }: { args: any; query: (args: any) => Promise<any> }) {
            args.where = { deletedAt: null, ...args.where };
            return query(args);
          },
        },
      },
    }) as PrismaService;
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
