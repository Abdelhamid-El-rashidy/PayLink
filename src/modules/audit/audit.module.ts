import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogService } from './application/audit-log.service';
import { AuditLogEntity } from './infrastructure/audit-log.entity';
import { AuditLogRepository } from './infrastructure/audit-log.repository';
import { AuditLogServiceImpl } from './infrastructure/audit-log.service.impl';

@Module({
  imports: [TypeOrmModule.forFeature([AuditLogEntity])],
  providers: [
    AuditLogRepository,
    { provide: AuditLogService, useClass: AuditLogServiceImpl },
  ],
  exports: [AuditLogService],
})
export class AuditModule {}
