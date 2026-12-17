import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { Roles } from '../../../common/api/roles.decorator';
import { AuthenticatedUser, Role } from '../../auth';
import { RolesGuard } from '../../../common/api/roles.guard';
import { CurrentUser } from '../../../common/api/current-user.decorator';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { LimitsConfig } from '../../../config/limits.config';
import { VerificationLevel } from '../../accounts-wallet';
import { AuditLogService } from '../../audit';
import { SystemLimitEntity } from '../infrastructure/system-limit.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { requireAdminActor } from './admin-actor';
import { UpdateLimitDto } from './dto/update-limit.dto';

@Controller('admin/config/limits')
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
export class AdminLimitsController {
  constructor(
    private readonly limits: LimitsConfig,
    private readonly uow: UnitOfWork,
    private readonly audit: AuditLogService,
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
    @Body() dto: UpdateLimitDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    const actor = requireAdminActor(user);
    await this.uow.run(async (tx) => {
      const repo = tx.getRepository(SystemLimitEntity);
      const row = await repo.findOne({ where: { key: dto.key } });
      const oldValue = row?.value ?? null;
      const saved =
        row ??
        repo.create({
          key: dto.key,
          value: dto.value,
        });
      saved.value = dto.value;
      await repo.save(saved);
      await this.audit.record(
        {
          actorId: actor.id,
          actorRole: actor.role,
          action: 'SYSTEM_LIMIT_CHANGED',
          entityType: 'SystemLimit',
          entityId: dto.key,
          oldValue: { key: dto.key, value: oldValue },
          newValue: { key: dto.key, value: dto.value },
          reason: 'ADMIN_CONFIG',
        },
        tx,
      );
    });
    return { ok: true };
  }
}
