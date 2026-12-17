import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/api/current-user.decorator';
import { Roles } from '../../../common/api/roles.decorator';
import { AuthenticatedUser } from '../../auth/domain/auth.types';
import { Role } from '../../auth/domain/role.enum';
import { AccountActor, AccountsService } from '../application/accounts.service';
import { ConfirmOtpDto } from './accounts.dto';

@ApiTags('accounts')
@ApiBearerAuth()
@Roles(Role.CUSTOMER)
@Controller('accounts')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get('me')
  @ApiOperation({
    summary: 'Get current customer account profile and daily-limit metadata',
  })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.accounts.getAccountProfile(this.requireAccountId(user));
  }

  @Post('me/verification/request-otp')
  @ApiOperation({
    summary: 'Request an OTP to verify the current customer account',
  })
  requestOtp(@CurrentUser() user: AuthenticatedUser) {
    return this.accounts.requestVerificationOtp(
      this.requireAccountId(user),
      this.actorFor(user),
    );
  }

  @Post('me/verification/confirm')
  @ApiOperation({ summary: 'Confirm OTP and upgrade account to VERIFIED' })
  confirmOtp(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ConfirmOtpDto,
  ) {
    return this.accounts.confirmVerificationOtp(
      this.requireAccountId(user),
      dto.code,
      this.actorFor(user),
    );
  }

  private actorFor(user: AuthenticatedUser): AccountActor {
    return { actorId: user.credentialId, actorRole: user.role };
  }

  private requireAccountId(user: AuthenticatedUser): string {
    if (!user.accountId) {
      throw new Error('Authenticated customer is missing accountId');
    }
    return user.accountId;
  }
}
