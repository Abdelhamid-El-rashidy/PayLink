import { Logger } from '@nestjs/common';

export class PeriodicRunner {
  private readonly logger: Logger;
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly label: string,
    private readonly intervalMs: number,
    private readonly job: () => Promise<unknown>,
  ) {
    this.logger = new Logger(label);
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), this.intervalMs);
    this.timer.unref();
  }

  stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.job();
    } catch (error) {
      this.logger.error(
        `${this.label} run failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      this.running = false;
    }
  }
}
