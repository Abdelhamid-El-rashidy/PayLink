export class DeferEventError extends Error {
  constructor(readonly delayMs: number) {
    super(`Event deferred for ${delayMs} ms`);
    this.name = 'DeferEventError';
  }
}
