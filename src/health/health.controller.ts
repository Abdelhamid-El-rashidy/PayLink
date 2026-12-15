import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { Public } from '../common/api/public.decorator';
import { Clock } from '../common/domain/clock';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
  ) {}

  @Public()
  @Get()
  @ApiOperation({
    summary:
      'Liveness + database check (used by docker compose and the CD health check)',
  })
  async check() {
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      throw new ServiceUnavailableException('Database is not reachable');
    }
    return {
      status: 'ok',
      database: 'up',
      time: this.clock.now().toISOString(),
    };
  }
}
