import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { Roles } from '../../../common/api/roles.decorator';
import { Role } from '../../auth/domain/role.enum';
import { RolesGuard } from '../../../common/api/roles.guard';
import { FeeConfigStore } from '../application/fee-config.store';
import { CurrentUser } from '../../../common/api/current-user.decorator';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { ServiceType } from '../application/fee-policy.port';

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
    // minimal: return defaults note; full listing can be added later
    return { message: 'Use PUT to set rules (serviceType, billerId?, rule)' };
  }

  @Put()
  async putFee(
    @Body()
    body: { serviceType: ServiceType; billerId?: string | null; rule: any },
    @CurrentUser() user: { id: string; role: string } | undefined,
  ) {
    const actor = user ?? { id: 'system', role: 'ADMIN' };
    await this.uow.run((tx) =>
      this.store.setRule(
        body.serviceType,
        body.billerId ?? null,
        body.rule,
        actor.id,
        tx,
      ),
    );
    return { ok: true };
  }
}
