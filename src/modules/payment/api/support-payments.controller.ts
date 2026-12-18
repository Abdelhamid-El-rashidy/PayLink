import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../../common/api/roles.decorator';
import { Role } from '../../auth/domain/role.enum';
import { PaymentQueryService } from '../application/payment-query.service';
import {
  SupportPaymentDetailsDto,
  toPaymentDetailsDto,
} from './payment-query.dto';

@ApiTags('support-payments')
@ApiBearerAuth()
@Controller('support/payments')
export class SupportPaymentsController {
  constructor(private readonly queries: PaymentQueryService) {}

  @Get(':ref')
  @Roles(Role.SUPPORT, Role.ADMIN)
  @ApiOperation({ summary: 'Look up a payment by reference for support' })
  @ApiResponse({ status: 200, type: SupportPaymentDetailsDto })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Forbidden for current role' })
  @ApiResponse({ status: 404, description: 'Payment not found' })
  async getByRef(@Param('ref') ref: string): Promise<SupportPaymentDetailsDto> {
    const result = await this.queries.getSupportPaymentHistory(ref);
    return {
      ...toPaymentDetailsDto(result.record),
      stateHistory: result.stateHistory,
      ledgerEntries: result.ledgerEntries,
    };
  }
}
