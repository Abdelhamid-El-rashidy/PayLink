import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { BillerCatalogService } from './application/biller-catalog.service';
import { BillerServiceCatalogService } from './application/biller-service-catalog.service';
import { BillerCatalogQuery } from './application/biller-catalog.query';
import { BillerCatalogQueryImpl } from './infrastructure/biller-catalog.query.impl';
import { BillerEntity } from './infrastructure/biller.entity';
import { BillerServiceEntity } from './infrastructure/biller-service.entity';
import { BillerServiceFieldEntity } from './infrastructure/biller-service-field.entity';
import { BillerRepository } from './infrastructure/biller.repository';
import { BillerServiceRepository } from './infrastructure/biller-service.repository';
import { AdminBillerController } from './api/admin-biller.controller';
import { PublicBillerController } from './api/public-biller.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BillerEntity,
      BillerServiceEntity,
      BillerServiceFieldEntity,
    ]),
    AuditModule,
  ],
  providers: [
    BillerRepository,
    BillerServiceRepository,
    BillerCatalogService,
    BillerServiceCatalogService,
    { provide: BillerCatalogQuery, useClass: BillerCatalogQueryImpl },
  ],
  controllers: [AdminBillerController, PublicBillerController],
  exports: [BillerCatalogQuery],
})
export class BillerCatalogModule {}
