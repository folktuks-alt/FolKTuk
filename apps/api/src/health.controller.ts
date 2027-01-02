import {
  Controller,
  Get,
  Inject,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';
import type { MediaMalwareScanner } from './media/provider-contracts';
import { MEDIA_MALWARE_SCANNER } from './media/provider-tokens';

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(MEDIA_MALWARE_SCANNER)
    private readonly scanner?: MediaMalwareScanner,
  ) {}

  @Get('live')
  liveness() {
    return { status: 'ok' };
  }

  @Get('ready')
  async readiness() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      if (this.scanner?.healthCheck) {
        const scannerReady = await this.scanner.healthCheck();
        if (!scannerReady) {
          throw new ServiceUnavailableException({
            status: 'unavailable',
            database: 'ok',
            scanner: 'unavailable',
          });
        }
        return { status: 'ok', database: 'ok', scanner: 'ok' };
      }
      return { status: 'ok', database: 'ok', scanner: 'not-configured' };
    } catch {
      throw new ServiceUnavailableException({
        status: 'unavailable',
        database: 'unavailable',
      });
    }
  }
}
