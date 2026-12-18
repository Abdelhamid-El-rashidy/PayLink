export class BillerConcurrencyGuard {
  private readonly inFlight = new Map<string, number>();

  constructor(private readonly maxPerBiller: number) {}

  tryAcquire(billerCode: string): boolean {
    const current = this.inFlightCount(billerCode);
    if (current >= this.maxPerBiller) return false;
    this.inFlight.set(billerCode, current + 1);
    return true;
  }

  release(billerCode: string): void {
    const current = this.inFlightCount(billerCode);
    if (current <= 1) {
      this.inFlight.delete(billerCode);
      return;
    }
    this.inFlight.set(billerCode, current - 1);
  }

  inFlightCount(billerCode: string): number {
    return this.inFlight.get(billerCode) ?? 0;
  }
}
