import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/api/current-user.decorator';
import { Roles } from '../../../common/api/roles.decorator';
import { ForbiddenError } from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import { AuthenticatedUser } from '../../auth/domain/auth.types';
import { Role } from '../../auth/domain/role.enum';
import { AccountActor } from '../application/accounts.service';
import { WalletService } from '../application/wallet.service';
import { AgentCashTopUpDto, CardTopUpDto, HistoryQueryDto } from './wallet.dto';

@ApiTags('wallet')
@ApiBearerAuth()
@Controller('wallet')
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @Get()
  @Roles(Role.CUSTOMER, Role.AGENT)
  @ApiOperation({
    summary: 'Get wallet balances derived from the ledger',
  })
  balance(@CurrentUser() user: AuthenticatedUser) {
    return this.wallet.getBalance(this.requireAccountId(user));
  }

  @Get('history')
  @Roles(Role.CUSTOMER, Role.AGENT)
  @ApiOperation({
    summary: 'Get newest-first ledger history with offset pagination',
  })
  history(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: HistoryQueryDto,
  ) {
    return this.wallet.getHistory(this.requireAccountId(user), query);
  }

  @Post('top-up/card')
  @Roles(Role.CUSTOMER)
  @ApiOperation({ summary: 'Top up the customer wallet with a simulated card' })
  topUpByCard(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CardTopUpDto,
  ) {
    return this.wallet.topUpByCard({
      accountId: this.requireAccountId(user),
      amount: Money.of(dto.amount),
      idempotencyKey: dto.idempotencyKey,
      cardToken: dto.cardToken,
      actor: this.actorFor(user),
    });
  }

  @Post('top-up/cash')
  @Roles(Role.AGENT)
  @ApiOperation({ summary: 'Top up a customer wallet with cash at an agent' })
  topUpByCash(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AgentCashTopUpDto,
  ) {
    return this.wallet.topUpByCash({
      customerAccountId: dto.customerAccountId,
      agentAccountId: this.requireAccountId(user),
      amount: Money.of(dto.amount),
      idempotencyKey: dto.idempotencyKey,
      actor: this.actorFor(user),
    });
  }

  private actorFor(user: AuthenticatedUser): AccountActor {
    return { actorId: user.credentialId, actorRole: user.role };
  }

  private requireAccountId(user: AuthenticatedUser): string {
    if (!user.accountId) {
      throw new ForbiddenError('Authenticated user has no linked account');
    }
    return user.accountId;
  }
}
