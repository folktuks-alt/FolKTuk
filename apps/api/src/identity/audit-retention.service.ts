import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';

const AUDIT_EVENT_RETENTION_DAYS = 180;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class AuditRetentionService {
  private readonly logger = new Logger(AuditRetentionService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handleAuditCleanup(): Promise<void> {
    if (process.env.NODE_ENV === 'test' || process.env.APP_ENV === 'test') return;

    const cutoffDate = new Date(
      Date.now() - AUDIT_EVENT_RETENTION_DAYS * MILLISECONDS_PER_DAY,
    );

    try {
      const [authentication, verification] = await Promise.all([
        this.prisma.authAuditEvent.deleteMany({
          where: { createdAt: { lt: cutoffDate } },
        }),
        this.prisma.verificationAuditEvent.deleteMany({
          where: { createdAt: { lt: cutoffDate } },
        }),
      ]);
      this.logger.log(
        `Deleted ${authentication.count + verification.count} expired authentication and verification audit events.`,
      );
    } catch (error) {
      this.logger.error('Authentication and verification audit-event cleanup failed.');
      throw error;
    }
  }
}
