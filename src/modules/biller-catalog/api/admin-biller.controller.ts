import {
  Body,
  Controller,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { Roles } from '../../../common/api/roles.decorator';
import { AuthenticatedUser, Role } from '../../auth';
import { CurrentUser } from '../../../common/api/current-user.decorator';
import { RolesGuard } from '../../../common/api/roles.guard';
import { UnauthenticatedError } from '../../../common/domain/errors';
import { BillerCatalogService } from '../application/biller-catalog.service';
import { BillerServiceCatalogService } from '../application/biller-service-catalog.service';
import { CreateBillerDto } from './dto/create-biller.dto';
import { UpdateBillerDto } from './dto/update-biller.dto';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';

function requireActor(user: AuthenticatedUser | undefined): {
  id: string;
  role: string;
} {
  if (!user) throw new UnauthenticatedError();
  return { id: user.credentialId, role: user.role };
}

@Controller('admin/billers')
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
export class AdminBillerController {
  constructor(
    private readonly billers: BillerCatalogService,
    private readonly services: BillerServiceCatalogService,
    private readonly uow: UnitOfWork,
  ) {}

  @Post()
  async createBiller(
    @Body() dto: CreateBillerDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    const actor = requireActor(user);
    return this.uow.run((tx) => this.billers.createBiller(dto, actor, tx));
  }

  @Patch(':billerId')
  async updateBiller(
    @Param('billerId') billerId: string,
    @Body() dto: UpdateBillerDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    const actor = requireActor(user);
    return this.uow.run((tx) =>
      this.billers.updateBiller(billerId, dto, actor, tx),
    );
  }

  @Patch(':billerId/active')
  async setBillerActive(
    @Param('billerId') billerId: string,
    @Body() body: { active: boolean },
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    const actor = requireActor(user);
    await this.uow.run((tx) =>
      this.billers.setBillerActive(billerId, body.active, actor, tx),
    );
    return { ok: true };
  }

  @Post(':billerId/services')
  async createService(
    @Param('billerId') billerId: string,
    @Body() dto: CreateServiceDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    const actor = requireActor(user);
    const input = {
      serviceType: dto.serviceType,
      name: dto.name,
      subscriberLabel: dto.subscriberLabel,
      minAmount: dto.minAmount,
      maxAmount: dto.maxAmount,
      active: dto.active,
      fields: dto.fields?.map((f) => ({
        key: f.key,
        label: f.label,
        type: f.type,
        required: f.required ?? true,
        pattern: f.pattern,
        sortOrder: f.sortOrder,
      })),
    };
    return this.uow.run((tx) =>
      this.services.createService(billerId, input, actor, tx),
    );
  }

  @Patch('services/:serviceId')
  async updateService(
    @Param('serviceId') serviceId: string,
    @Body() dto: UpdateServiceDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    const actor = requireActor(user);
    const input = {
      serviceType: dto.serviceType,
      name: dto.name,
      subscriberLabel: dto.subscriberLabel,
      minAmount: dto.minAmount,
      maxAmount: dto.maxAmount,
      active: dto.active,
      fields: dto.fields?.map((f) => ({
        key: f.key,
        label: f.label,
        type: f.type,
        required: f.required ?? true,
        pattern: f.pattern,
        sortOrder: f.sortOrder,
      })),
    };
    return this.uow.run((tx) =>
      this.services.updateService(serviceId, input, actor, tx),
    );
  }

  @Patch('services/:serviceId/active')
  async setServiceActive(
    @Param('serviceId') serviceId: string,
    @Body() body: { active: boolean },
    @CurrentUser() user: AuthenticatedUser | undefined,
  ) {
    const actor = requireActor(user);
    await this.uow.run((tx) =>
      this.services.setServiceActive(serviceId, body.active, actor, tx),
    );
    return { ok: true };
  }
}
