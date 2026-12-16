import {
  Controller,
  Get,
  Inject,
  Optional,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../../../common/api/roles.decorator';
import { Role } from '../../auth/domain/role.enum';
import { RolesGuard } from '../../../common/api/roles.guard';

export abstract class ReportingPort {
  abstract dailyTotals(day: { start: Date; end: Date }): Promise<{
    paymentsCompletedCount: number;
    paymentsCompletedTotal: string;
    feesTotal: string;
    commissionsTotal: string;
    topUpsTotal: string;
  }>;
}

@Controller('admin/reports')
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
export class AdminReportsController {
  constructor(
    @Optional()
    @Inject(ReportingPort)
    private readonly reporting?: ReportingPort,
  ) {}

  @Get('daily-totals')
  async dailyTotals(@Query('date') date?: string) {
    if (!this.reporting) {
      return {
        message: 'Reporting not available yet (P3 not wired)',
        date: date ?? null,
      };
    }
    if (!date) {
      return { message: 'date query param required (YYYY-MM-DD)' };
    }
    const start = new Date(`${date}T00:00:00.000Z`);
    const end = new Date(`${date}T23:59:59.999Z`);
    return this.reporting.dailyTotals({ start, end });
  }
}
