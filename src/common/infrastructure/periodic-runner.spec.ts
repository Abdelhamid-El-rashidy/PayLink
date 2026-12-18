import { PeriodicRunner } from './periodic-runner';

describe('PeriodicRunner', () => {
  it('runs the job on every tick', async () => {
    let runs = 0;
    const runner = new PeriodicRunner('Test', 1000, async () => {
      runs += 1;
    });
    await runner.tick();
    await runner.tick();
    expect(runs).toBe(2);
  });

  it('skips a tick while the previous run is still going', async () => {
    let runs = 0;
    let release: () => void = () => undefined;
    const runner = new PeriodicRunner('Test', 1000, async () => {
      runs += 1;
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    });
    const first = runner.tick();
    await runner.tick();
    expect(runs).toBe(1);
    release();
    await first;
    const third = runner.tick();
    release();
    await third;
    expect(runs).toBe(2);
  });

  it('survives a failing job and keeps running afterwards', async () => {
    let runs = 0;
    const runner = new PeriodicRunner('Test', 1000, async () => {
      runs += 1;
      if (runs === 1) throw new Error('transient');
    });
    await runner.tick();
    await runner.tick();
    expect(runs).toBe(2);
  });

  it('starts and stops its timer without leaking handles', async () => {
    jest.useFakeTimers();
    let runs = 0;
    const runner = new PeriodicRunner('Test', 1000, async () => {
      runs += 1;
    });
    runner.start();
    runner.start();
    await jest.advanceTimersByTimeAsync(3000);
    runner.stop();
    await jest.advanceTimersByTimeAsync(3000);
    jest.useRealTimers();
    expect(runs).toBe(3);
  });
});
