import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { Roles } from '../../../common/api/roles.decorator';
import { Role } from '../../auth/domain/role.enum';
import { RolesGuard } from '../../../common/api/roles.guard';
import { CurrentUser } from '../../../common/api/current-user.decorator';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { LimitsConfig } from '../../../config/limits.config';
import { VerificationLevel } from '../../accounts-wallet/domain/enums';
import { SystemLimitEntity } from '../infrastructure/system-limit.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

@Controller('admin/config/limits')
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
export class AdminLimitsController {
  constructor(
    private readonly limits: LimitsConfig,
    private readonly uow: UnitOfWork,
    @InjectRepository(SystemLimitEntity)
    private readonly systemLimits: Repository<SystemLimitEntity>,
  ) {}

  @Get()
  async getLimits() {
    const [basic, verified, minP, maxP] = await Promise.all([
      this.limits.dailyLimit(VerificationLevel.BASIC),
      this.limits.dailyLimit(VerificationLevel.VERIFIED),
      this.limits.minSinglePayment(),
      this.limits.maxSinglePayment(),
    ]);
    return {
      dailyLimitBasic: basic.toString(),
      dailyLimitVerified: verified.toString(),
      minSinglePayment: minP.toString(),
      maxSinglePayment: maxP.toString(),
    };
  }

  @Patch()
  async updateLimits(
    @Body() body: { key: string; value: string },
    @CurrentUser() _user?: { id: string; role: string },
  ) {
    void _user;
    await this.uow.run(async (tx) => {
      const repo = tx.getRepository(SystemLimitEntity);
      let row = await repo.findOne({ where: { key: body.key } });
      if (!row) {
        row = repo.create({ key: body.key, value: body.value });
      } else {
        row.value = body.value;
      }
      await repo.save(row);
    });
    return { ok: true };
  }
}
