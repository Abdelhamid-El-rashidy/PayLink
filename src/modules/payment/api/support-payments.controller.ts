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
import { PaymentDetailsDto, toPaymentDetailsDto } from './payment-query.dto';

@ApiTags('support-payments')
@ApiBearerAuth()
@Controller('support/payments')
export class SupportPaymentsController {
  constructor(private readonly queries: PaymentQueryService) {}

  @Get(':ref')
  @Roles(Role.SUPPORT, Role.ADMIN)
  @ApiOperation({ summary: 'Look up a payment by reference for support' })
  @ApiResponse({ status: 200, type: PaymentDetailsDto })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Forbidden for current role' })
  @ApiResponse({ status: 404, description: 'Payment not found' })
  async getByRef(@Param('ref') ref: string): Promise<PaymentDetailsDto> {
    // TODO: state transition history and ledger entries (FR-20) need a history table and P1's ledger reader.
    const record = await this.queries.findByRefForSupport(ref);
    return toPaymentDetailsDto(record);
  }
}
