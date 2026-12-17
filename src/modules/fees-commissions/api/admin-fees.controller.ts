import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { Roles } from '../../../common/api/roles.decorator';
import { AuthenticatedUser, Role } from '../../auth';
import { RolesGuard } from '../../../common/api/roles.guard';
import { CurrentUser } from '../../../common/api/current-user.decorator';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { FeeConfigStore } from '../application/fee-config.store';
import { parseFeeRule } from '../domain/fee-rule';
import { requireAdminActor } from './admin-actor';
import { UpdateFeeRuleDto } from './dto/update-fee-rule.dto';

@Controller('admin/config/fees')
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
export class AdminFeesController {
  constructor(
    private readonly store: FeeConfigStore,
    private readonly uow: UnitOfWork,
  ) {}

  @Get()
  async getFees() {
    return this.store.listRules();
  }

  @Put()
  async putFee(
    @Body() dto: UpdateFeeRuleDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    const actor = requireAdminActor(user);
    const rule = parseFeeRule(dto.rule);
    await this.uow.run((tx) =>
      this.store.setRule(
        dto.serviceType,
        dto.billerId ?? null,
        rule,
        actor,
        tx,
      ),
    );
    return { ok: true };
  }
}
