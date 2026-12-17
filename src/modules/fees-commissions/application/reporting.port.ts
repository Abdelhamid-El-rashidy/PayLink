export interface BillerDailyTotals {
  billerId: string;
  paymentsCompletedCount: number;
  paymentsCompletedTotal: string;
  feesTotal: string;
  commissionsTotal: string;
  failures: {
    failed: number;
    rejected: number;
    unknown: number;
  };
}

export interface DailyTotalsReport {
  date: string;
  billers: BillerDailyTotals[];
  totals: Omit<BillerDailyTotals, 'billerId'>;
}

export abstract class ReportingPort {
  abstract dailyTotals(day: {
    start: Date;
    end: Date;
  }): Promise<DailyTotalsReport>;
}
