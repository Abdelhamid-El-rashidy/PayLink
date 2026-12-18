import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { Roles } from '../../../common/api/roles.decorator';
import { Role } from '../../auth';
import { RolesGuard } from '../../../common/api/roles.guard';
import { BadRequestError } from '../../../common/domain/errors';
import { cairoDayBoundsForDate } from '../../../common/domain/cairo-time';
import { ReportingPort } from '../application/reporting.port';

@Controller('admin/reports')
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
export class AdminReportsController {
  constructor(
    @Inject(ReportingPort)
    private readonly reporting: ReportingPort,
  ) {}

  @Get('daily-totals')
  async dailyTotals(@Query('date') date?: string) {
    if (!date) {
      throw new BadRequestError('date query param required (YYYY-MM-DD)');
    }
    const { start, end } = cairoDayBoundsForDate(date);
    return this.reporting.dailyTotals({ start, end });
  }
}
