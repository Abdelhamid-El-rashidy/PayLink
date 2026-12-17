import { Body, Controller, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/api/current-user.decorator';
import { Roles } from '../../../common/api/roles.decorator';
import { AuthenticatedUser } from '../../auth/domain/auth.types';
import { Role } from '../../auth/domain/role.enum';
import { AccountActor, AccountsService } from '../application/accounts.service';
import {
  BlockAccountDto,
  SupportAccountParamsDto,
  UnblockAccountDto,
} from './accounts.dto';

@ApiTags('support-accounts')
@ApiBearerAuth()
@Roles(Role.SUPPORT)
@Controller('support/accounts')
export class SupportAccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Post(':accountId/block')
  @ApiOperation({ summary: 'Block an account (Support only)' })
  block(
    @Param() params: SupportAccountParamsDto,
    @Body() dto: BlockAccountDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.accounts.blockAccountForSupport(params.accountId, {
      actor: this.actorFor(user),
      reason: dto.reason,
      referenceId: dto.referenceId,
    });
  }

  @Post(':accountId/unblock')
  @ApiOperation({ summary: 'Unblock an account (Support only)' })
  unblock(
    @Param() params: SupportAccountParamsDto,
    @Body() dto: UnblockAccountDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.accounts.unblockAccountForSupport(params.accountId, {
      actor: this.actorFor(user),
      reason: dto.reason,
      referenceId: dto.referenceId,
    });
  }

  private actorFor(user: AuthenticatedUser): AccountActor {
    return { actorId: user.credentialId, actorRole: user.role };
  }
}
