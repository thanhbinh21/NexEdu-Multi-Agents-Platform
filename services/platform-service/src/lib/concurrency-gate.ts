export type ReleaseConcurrencySlot = () => void;

export class ConcurrencyGate {
  private active = 0;

  constructor(private readonly limit: number) {
    if (!Number.isInteger(limit) || limit < 1) throw new Error('CONCURRENCY_LIMIT_INVALID');
  }

  tryAcquire(): ReleaseConcurrencySlot | null {
    if (this.active >= this.limit) return null;
    this.active += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.active -= 1;
    };
  }
}
