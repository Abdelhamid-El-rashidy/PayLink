import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  DailyTotalsReport,
  ReportingPort,
} from '../application/reporting.port';

type ReportRow = {
  biller_id: string;
  completed_count: string;
  completed_total: string;
  fees_total: string;
  commissions_total: string;
  failed_count: string;
  rejected_count: string;
  unknown_count: string;
};

@Injectable()
export class TypeOrmReportingAdapter implements ReportingPort {
  constructor(private readonly dataSource: DataSource) {}

  async dailyTotals(day: {
    start: Date;
    end: Date;
  }): Promise<DailyTotalsReport> {
    const rows: ReportRow[] = await this.dataSource.query(
      `SELECT p.biller_id::text AS biller_id,
         COUNT(*) FILTER (WHERE p.state = 'COMPLETED')::text AS completed_count,
         COALESCE(SUM(p.bill_amount) FILTER (WHERE p.state = 'COMPLETED'), 0)::text AS completed_total,
         COALESCE(SUM(p.service_fee) FILTER (WHERE p.state = 'COMPLETED'), 0)::text AS fees_total,
         COALESCE((SELECT SUM(le.amount) FROM ledger_entry le
           JOIN payment cp ON le.reference_id = cp.payment_id::text
           WHERE le.entry_type = 'COMMISSION_CREDIT' AND cp.biller_id = p.biller_id
             AND cp.created_at >= $1 AND cp.created_at < $2
             AND cp.state = 'COMPLETED'), 0)::text AS commissions_total,
         COUNT(*) FILTER (WHERE p.state = 'FAILED')::text AS failed_count,
         COUNT(*) FILTER (WHERE p.state = 'REJECTED')::text AS rejected_count,
         COUNT(*) FILTER (WHERE p.state = 'UNKNOWN')::text AS unknown_count
       FROM payment p
       WHERE p.created_at >= $1 AND p.created_at < $2
       GROUP BY p.biller_id ORDER BY p.biller_id`,
      [day.start, day.end],
    );

    const billers = rows.map((row) => ({
      billerId: row.biller_id,
      paymentsCompletedCount: Number(row.completed_count),
      paymentsCompletedTotal: formatMoney(row.completed_total),
      feesTotal: formatMoney(row.fees_total),
      commissionsTotal: formatMoney(row.commissions_total),
      failures: {
        failed: Number(row.failed_count),
        rejected: Number(row.rejected_count),
        unknown: Number(row.unknown_count),
      },
    }));
    return {
      date: day.start.toLocaleDateString('sv-SE', {
        timeZone: 'Africa/Cairo',
      }),
      billers,
      totals: billers.reduce(
        (total, biller) => ({
          paymentsCompletedCount:
            total.paymentsCompletedCount + biller.paymentsCompletedCount,
          paymentsCompletedTotal: addMoney(
            total.paymentsCompletedTotal,
            biller.paymentsCompletedTotal,
          ),
          feesTotal: addMoney(total.feesTotal, biller.feesTotal),
          commissionsTotal: addMoney(
            total.commissionsTotal,
            biller.commissionsTotal,
          ),
          failures: {
            failed: total.failures.failed + biller.failures.failed,
            rejected: total.failures.rejected + biller.failures.rejected,
            unknown: total.failures.unknown + biller.failures.unknown,
          },
        }),
        {
          paymentsCompletedCount: 0,
          paymentsCompletedTotal: '0.00',
          feesTotal: '0.00',
          commissionsTotal: '0.00',
          failures: { failed: 0, rejected: 0, unknown: 0 },
        },
      ),
    };
  }
}

function addMoney(left: string, right: string): string {
  const [leftWhole, leftFraction = ''] = left.split('.');
  const [rightWhole, rightFraction = ''] = right.split('.');
  const cents =
    BigInt(leftWhole) * 100n +
    BigInt(leftFraction.padEnd(2, '0').slice(0, 2)) +
    BigInt(rightWhole) * 100n +
    BigInt(rightFraction.padEnd(2, '0').slice(0, 2));
  return `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}`;
}

function formatMoney(value: string): string {
  const [whole, fraction = ''] = value.split('.');
  return `${whole}.${fraction.padEnd(2, '0').slice(0, 2)}`;
}
