export interface TechnologyFeedCacheStore {
  get(key: string): Promise<string | null>;
  setEx(key: string, seconds: number, value: string): Promise<unknown>;
}

interface CachedTechnologyFeed<T> {
  generatedAt: string;
  value: T;
}

export interface TechnologyFeedCacheResult<T> {
  value: T;
  stale: boolean;
}

const FRESH_MS = 15 * 60_000;
const MAX_STALE_MS = 24 * 60 * 60_000;
const REDIS_TTL_SECONDS = 24 * 60 * 60;

export class TechnologyFeedCache<T> {
  private readonly memory = new Map<string, CachedTechnologyFeed<T>>();
  private readonly refreshes = new Map<string, Promise<void>>();
  private stopping = false;

  constructor(private readonly store?: TechnologyFeedCacheStore | null) {}

  async close(): Promise<void> {
    this.stopping = true;
    await Promise.all(this.refreshes.values());
  }

  async get(key: string, loader: () => Promise<T>, now = new Date()): Promise<TechnologyFeedCacheResult<T>> {
    const cached = await this.read(key);
    if (cached) {
      const age = now.getTime() - new Date(cached.generatedAt).getTime();
      if (Number.isFinite(age) && age >= 0 && age <= FRESH_MS) return { value: cached.value, stale: false };
      if (Number.isFinite(age) && age > FRESH_MS && age <= MAX_STALE_MS) {
        this.revalidate(key, loader);
        return { value: cached.value, stale: true };
      }
    }

    const value = await loader();
    await this.write(key, { generatedAt: now.toISOString(), value });
    return { value, stale: false };
  }

  private async read(key: string): Promise<CachedTechnologyFeed<T> | null> {
    try {
      const raw = await this.store?.get(key);
      if (raw) {
        const parsed = JSON.parse(raw) as CachedTechnologyFeed<T>;
        if (typeof parsed.generatedAt === 'string' && 'value' in parsed) return parsed;
      }
    } catch {
      // Redis cache remains optional.
    }
    return this.memory.get(key) ?? null;
  }

  private async write(key: string, value: CachedTechnologyFeed<T>): Promise<void> {
    this.memory.set(key, value);
    if (this.memory.size > 100) this.memory.delete(this.memory.keys().next().value as string);
    try {
      await this.store?.setEx(key, REDIS_TTL_SECONDS, JSON.stringify(value));
    } catch {
      // Cache failures never change the response.
    }
  }

  private revalidate(key: string, loader: () => Promise<T>): void {
    if (this.stopping || this.refreshes.has(key)) return;
    const refresh = loader()
      .then((value) => this.write(key, { generatedAt: new Date().toISOString(), value }))
      .catch(() => undefined)
      .finally(() => this.refreshes.delete(key));
    this.refreshes.set(key, refresh);
  }
}
