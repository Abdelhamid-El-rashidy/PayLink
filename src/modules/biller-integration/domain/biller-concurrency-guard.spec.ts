import { BillerConcurrencyGuard } from './biller-concurrency-guard';

describe('BillerConcurrencyGuard', () => {
  it('admits calls up to the limit and rejects the next one', () => {
    const guard = new BillerConcurrencyGuard(2);
    expect(guard.tryAcquire('electroco')).toBe(true);
    expect(guard.tryAcquire('electroco')).toBe(true);
    expect(guard.tryAcquire('electroco')).toBe(false);
    expect(guard.inFlightCount('electroco')).toBe(2);
  });

  it('frees a slot on release', () => {
    const guard = new BillerConcurrencyGuard(1);
    guard.tryAcquire('aquaco');
    guard.release('aquaco');
    expect(guard.tryAcquire('aquaco')).toBe(true);
  });

  it('keeps billers isolated from each other', () => {
    const guard = new BillerConcurrencyGuard(1);
    expect(guard.tryAcquire('aquaco')).toBe(true);
    expect(guard.tryAcquire('aquaco')).toBe(false);
    expect(guard.tryAcquire('electroco')).toBe(true);
  });

  it('never goes below zero when released too often', () => {
    const guard = new BillerConcurrencyGuard(1);
    guard.release('electroco');
    expect(guard.inFlightCount('electroco')).toBe(0);
    expect(guard.tryAcquire('electroco')).toBe(true);
  });
});
