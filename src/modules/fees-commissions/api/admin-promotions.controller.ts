import { Body, Controller, Get, Put, Query, UseGuards } from '@nestjs/common';
import { Roles } from '../../../common/api/roles.decorator';
import { AuthenticatedUser, Role } from '../../auth';
import { RolesGuard } from '../../../common/api/roles.guard';
import { CurrentUser } from '../../../common/api/current-user.decorator';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { FeeConfigStore } from '../application/fee-config.store';
import { requireAdminActor } from './admin-actor';
import { UpsertPromotionDto } from './dto/upsert-promotion.dto';

@Controller('admin/config/promotions')
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
export class AdminPromotionsController {
  constructor(
    private readonly store: FeeConfigStore,
    private readonly uow: UnitOfWork,
  ) {}

  @Get()
  async list(@Query('billerId') billerId?: string) {
    const all = await this.store.listPromotions();
    return billerId ? all.filter((item) => item.billerId === billerId) : all;
  }

  @Put()
  async upsert(
    @Body() dto: UpsertPromotionDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    const actor = requireAdminActor(user);
    await this.uow.run((tx) =>
      this.store.setPromotion(
        {
          billerId: dto.billerId,
          startDate: dto.startDate,
          endDate: dto.endDate,
          active: dto.active,
        },
        actor,
        tx,
      ),
    );
    return { ok: true };
  }
}
