import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../../common/api/current-user.decorator';
import { Roles } from '../../../common/api/roles.decorator';
import { BadRequestError } from '../../../common/domain/errors';
import { AuthenticatedUser } from '../../auth/domain/auth.types';
import { Role } from '../../auth/domain/role.enum';
import { BillerGateway } from '../../biller-integration';
import { ReconciliationService } from '../application/reconciliation.service';
import {
  DifferenceQueryDto,
  DifferenceViewDto,
  ReconcileResultDto,
  ReconciliationReportDto,
  ReviewDifferenceDto,
  RunReconciliationDto,
} from './reconciliation.dto';

@ApiTags('reconciliation')
@ApiBearerAuth()
@Controller('reconciliation')
export class ReconciliationController {
  constructor(
    private readonly reconciliation: ReconciliationService,
    private readonly gateway: BillerGateway,
  ) {}

  @Post('runs')
  @Roles(Role.ADMIN, Role.SUPPORT)
  @ApiOperation({
    summary: 'Run reconciliation for a date, optionally for one biller',
  })
  @ApiResponse({ status: 201, type: [ReconcileResultDto] })
  async run(@Body() body: RunReconciliationDto): Promise<ReconcileResultDto[]> {
    const codes = body.billerCode
      ? [body.billerCode]
      : this.gateway.registeredCodes();
    if (body.billerCode && !this.gateway.isAvailable(body.billerCode)) {
      throw new BadRequestError('Unknown biller code', 'UNKNOWN_BILLER_CODE');
    }
    const results: ReconcileResultDto[] = [];
    for (const code of codes) {
      results.push(await this.reconciliation.reconcile(code, body.date));
    }
    return results;
  }

  @Get('reports/:date')
  @Roles(Role.ADMIN, Role.SUPPORT)
  @ApiOperation({
    summary: 'Unified reconciliation report for a date, per biller',
  })
  @ApiResponse({ status: 200, type: ReconciliationReportDto })
  async report(@Param('date') date: string): Promise<ReconciliationReportDto> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestError('date must be YYYY-MM-DD', 'INVALID_DATE');
    }
    return this.reconciliation.buildReport(date);
  }

  @Get('differences')
  @Roles(Role.ADMIN, Role.SUPPORT)
  @ApiOperation({ summary: 'List reconciliation differences' })
  @ApiResponse({ status: 200, type: [DifferenceViewDto] })
  async differences(
    @Query() query: DifferenceQueryDto,
  ): Promise<DifferenceViewDto[]> {
    return this.reconciliation.listDifferences(query);
  }

  @Patch('differences/:id/review')
  @Roles(Role.SUPPORT)
  @ApiOperation({
    summary: 'Mark a difference as reviewed (never changes ledger entries)',
  })
  @ApiResponse({ status: 200, type: DifferenceViewDto })
  @ApiResponse({ status: 404, description: 'Difference not found' })
  @ApiResponse({ status: 409, description: 'Difference was already reviewed' })
  async review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReviewDifferenceDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<DifferenceViewDto> {
    return this.reconciliation.review(id, body.note, {
      credentialId: user.credentialId,
      role: user.role,
    });
  }
}
