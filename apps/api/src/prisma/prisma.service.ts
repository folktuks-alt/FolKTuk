import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { getRuntimeDatabaseUrl } from './database-config';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    const connectionUrl = new URL(getRuntimeDatabaseUrl());
    connectionUrl.searchParams.set('sslmode', 'verify-full');
    const pool = new Pool({
      connectionString: connectionUrl.toString(),
      connectionTimeoutMillis: 15_000,
      keepAlive: true,
    });
    const adapter = new PrismaPg(pool, { disposeExternalPool: true });
    super({ adapter });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
