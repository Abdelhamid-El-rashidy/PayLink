import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Clock } from '../../../common/domain/clock';
import { ConflictError, NotFoundError } from '../../../common/domain/errors';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import {
  PaymentOutcomePort,
  PaymentQueryPort,
} from '../../../common/ports/payment.ports';
import { AuditLogService } from '../../audit';
import { BillerGateway } from '../../biller-integration';
import {
  detectDifferences,
  Difference,
  Resolution,
} from '../domain/difference-detector';
import { ReconciliationDifferenceEntity } from '../infrastructure/reconciliation-difference.entity';
import { SettlementEntryEntity } from '../infrastructure/settlement-entry.entity';
import { SettlementFileEntity } from '../infrastructure/settlement-file.entity';
import { ReconciliationSettings } from './reconciliation.settings';

export interface ReconcileResult {
  billerCode: string;
  date: string;
  status: 'IMPORTED' | 'ALREADY_IMPORTED';
  matched: number;
  differences: number;
  resolved: number;
}

export type BillerReportStatus =
  'FULLY_MATCHED' | 'HAS_DIFFERENCES' | 'FILE_MISSING';

export interface BillerReportSection {
  billerCode: string;
  status: BillerReportStatus;
  entryCount: number;
  differences: ReconciliationDifferenceEntity[];
}

export interface ReconciliationReport {
  date: string;
  billers: BillerReportSection[];
}

@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger(ReconciliationService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly uow: UnitOfWork,
    private readonly clock: Clock,
    private readonly gateway: BillerGateway,
    private readonly payments: PaymentQueryPort,
    private readonly outcome: PaymentOutcomePort,
    private readonly audit: AuditLogService,
    private readonly settings: ReconciliationSettings,
  ) {}

  async reconcile(billerCode: string, date: string): Promise<ReconcileResult> {
    const existing = await this.dataSource
      .getRepository(SettlementFileEntity)
      .findOne({ where: { billerCode, settlementDate: date } });
    if (existing) {
      return {
        billerCode,
        date,
        status: 'ALREADY_IMPORTED',
        matched: 0,
        differences: 0,
        resolved: 0,
      };
    }
    const records = await this.gateway.fetchSettlement(billerCode, date);
    const payments = await this.payments.findByBillerAndDate(billerCode, date);
    const detection = detectDifferences(payments, records, {
      now: this.clock.now(),
      unknownGraceMs: this.settings.unknownGraceMs,
    });
    const resolved = await this.applyResolutions(detection.resolutions);
    await this.persist(billerCode, date, records, detection.differences);
    return {
      billerCode,
      date,
      status: 'IMPORTED',
      matched: detection.matched.length,
      differences: detection.differences.length,
      resolved,
    };
  }

  async buildReport(date: string): Promise<ReconciliationReport> {
    const billers: BillerReportSection[] = [];
    for (const billerCode of this.gateway.registeredCodes()) {
      const file = await this.dataSource
        .getRepository(SettlementFileEntity)
        .findOne({ where: { billerCode, settlementDate: date } });
      if (!file) {
        billers.push({
          billerCode,
          status: 'FILE_MISSING',
          entryCount: 0,
          differences: [],
        });
        continue;
      }
      const differences = await this.dataSource
        .getRepository(ReconciliationDifferenceEntity)
        .find({ where: { fileId: file.id }, order: { paymentRef: 'ASC' } });
      billers.push({
        billerCode,
        status: differences.length === 0 ? 'FULLY_MATCHED' : 'HAS_DIFFERENCES',
        entryCount: file.entryCount,
        differences,
      });
    }
    return { date, billers };
  }

  async listDifferences(filter: {
    reviewStatus?: string;
    billerCode?: string;
    date?: string;
  }): Promise<ReconciliationDifferenceEntity[]> {
    const where: Record<string, string> = {};
    if (filter.reviewStatus) where.reviewStatus = filter.reviewStatus;
    if (filter.billerCode) where.billerCode = filter.billerCode;
    if (filter.date) where.settlementDate = filter.date;
    return this.dataSource.getRepository(ReconciliationDifferenceEntity).find({
      where,
      order: { settlementDate: 'DESC', paymentRef: 'ASC' },
    });
  }

  async review(
    differenceId: string,
    note: string | undefined,
    actor: { credentialId: string; role: string },
  ): Promise<ReconciliationDifferenceEntity> {
    return this.uow.run(async (tx) => {
      const repository = tx.getRepository(ReconciliationDifferenceEntity);
      const difference = await repository.findOne({
        where: { id: differenceId },
      });
      if (!difference) {
        throw new NotFoundError('Difference not found', 'DIFFERENCE_NOT_FOUND');
      }
      if (difference.reviewStatus === 'REVIEWED') {
        throw new ConflictError(
          'Difference was already reviewed',
          'DIFFERENCE_ALREADY_REVIEWED',
        );
      }
      difference.reviewStatus = 'REVIEWED';
      difference.note = note ?? null;
      difference.reviewedBy = actor.credentialId;
      difference.reviewedAt = this.clock.now();
      const saved = await repository.save(difference);
      await this.audit.record(
        {
          actorId: actor.credentialId,
          actorRole: actor.role,
          action: 'RECONCILIATION_DIFFERENCE_REVIEWED',
          entityType: 'reconciliation_difference',
          entityId: saved.id,
          oldValue: { reviewStatus: 'OPEN' },
          newValue: { reviewStatus: 'REVIEWED', note: saved.note },
          referenceId: saved.paymentRef,
        },
        tx,
      );
      return saved;
    });
  }

  private async applyResolutions(resolutions: Resolution[]): Promise<number> {
    let applied = 0;
    for (const resolution of resolutions) {
      try {
        const result =
          resolution.action === 'COMPLETE'
            ? await this.outcome.complete(resolution.paymentRef, 'SETTLEMENT')
            : await this.outcome.fail(
                resolution.paymentRef,
                {
                  code: 'NOT_IN_SETTLEMENT',
                  message: 'The biller has no record of this payment',
                },
                'SETTLEMENT',
              );
        if (result.applied) applied += 1;
      } catch (error) {
        this.logger.error(
          `Could not resolve ${resolution.paymentRef}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    return applied;
  }

  private async persist(
    billerCode: string,
    date: string,
    records: {
      paymentRef: string;
      amount: { toString(): string };
      paidAt: Date;
    }[],
    differences: Difference[],
  ): Promise<void> {
    await this.uow.run(async (tx) => {
      const file = await tx.getRepository(SettlementFileEntity).save(
        tx.getRepository(SettlementFileEntity).create({
          billerCode,
          settlementDate: date,
          status: 'IMPORTED',
          entryCount: records.length,
        }),
      );
      if (records.length > 0) {
        await tx.getRepository(SettlementEntryEntity).insert(
          records.map((record) => ({
            fileId: file.id,
            paymentRef: record.paymentRef,
            amount: record.amount.toString(),
            paidAt: record.paidAt,
          })),
        );
      }
      if (differences.length > 0) {
        await tx.getRepository(ReconciliationDifferenceEntity).insert(
          differences.map((difference) => ({
            fileId: file.id,
            billerCode,
            settlementDate: date,
            paymentRef: difference.paymentRef,
            differenceType: difference.type,
            paylinkState: difference.paylinkState,
            paylinkAmount: difference.paylinkAmount?.toString() ?? null,
            billerAmount: difference.billerAmount?.toString() ?? null,
          })),
        );
      }
    });
  }
}
