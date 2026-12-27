export type FailureReason = 'offline' | 'timeout' | 'rate-limited' | 'server' | 'rejected' | 'bad-data' | 'paused';

export class ProviderError extends Error {
  constructor(readonly reason: FailureReason, message: string, readonly retryable = false) {
    super(message);
    this.name = 'ProviderError';
  }
}

export interface ProviderHealth {
  id: string;
  lastSuccess: number | null;
  lastFailure: number | null;
  lastError: string | null;
  failures: number;
  pausedUntil: number | null;
}

export interface ClientOptions {
  fetch?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  attempts?: number;
  timeoutMs?: number;
  breakAfter?: number;
  pauseMs?: number;
  onChange?: (h: ProviderHealth) => void;
}

/** Fetch with timeout, exponential backoff and a circuit breaker. One instance per provider. */
export class ResilientClient {
  readonly health: ProviderHealth;
  private o: Required<Omit<ClientOptions, 'onChange'>> & Pick<ClientOptions, 'onChange'>;

  constructor(id: string, o: ClientOptions = {}) {
    this.health = { id, lastSuccess: null, lastFailure: null, lastError: null, failures: 0, pausedUntil: null };
    this.o = {
      fetch: o.fetch ?? ((...a) => globalThis.fetch(...a)),
      now: o.now ?? Date.now,
      sleep: o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))),
      attempts: o.attempts ?? 3,
      timeoutMs: o.timeoutMs ?? 15_000,
      breakAfter: o.breakAfter ?? 3,
      pauseMs: o.pauseMs ?? 60_000,
      onChange: o.onChange,
    };
  }

  /** `parse` runs inside the guarded section so malformed data counts as a provider failure. */
  async request<T>(url: string, parse: (r: Response) => Promise<T>, signal?: AbortSignal): Promise<T> {
    const { now, sleep, attempts, breakAfter, pauseMs } = this.o;
    if (this.health.pausedUntil && now() < this.health.pausedUntil) {
      throw new ProviderError('paused', 'Paused after repeated failures. It will be tried again shortly.');
    }
    let last: ProviderError | undefined;
    for (let i = 0; i < attempts; i++) {
      if (i > 0) await sleep(500 * 2 ** (i - 1));
      signal?.throwIfAborted();
      try {
        const out = await this.once(url, parse, signal);
        Object.assign(this.health, { lastSuccess: now(), failures: 0, pausedUntil: null, lastError: null });
        this.o.onChange?.({ ...this.health });
        return out;
      } catch (e) {
        if (signal?.aborted) throw e;
        last = e instanceof ProviderError ? e : new ProviderError('bad-data', e instanceof Error ? e.message : String(e));
        if (!last.retryable) break;
      }
    }
    // Being offline says nothing about the provider, so it must not open the breaker.
    const failures = last!.reason === 'offline' ? this.health.failures : this.health.failures + 1;
    Object.assign(this.health, {
      lastFailure: now(), lastError: last!.message, failures,
      pausedUntil: last!.reason === 'rate-limited' || failures >= breakAfter ? now() + pauseMs : null,
    });
    this.o.onChange?.({ ...this.health });
    throw last!;
  }

  /** Records the outcome of work done outside `request`, such as reading map archives. */
  report(error: string | null) {
    const now = this.o.now();
    Object.assign(this.health, error === null ? { lastSuccess: now, lastError: null, failures: 0 } : { lastFailure: now, lastError: error, failures: this.health.failures + 1 });
    this.o.onChange?.({ ...this.health });
  }

  private async once<T>(url: string, parse: (r: Response) => Promise<T>, signal?: AbortSignal): Promise<T> {
    const timeout = AbortSignal.timeout(this.o.timeoutMs);
    let res: Response;
    try {
      res = await this.o.fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    } catch (e) {
      if (timeout.aborted) throw new ProviderError('timeout', 'The server took too long to answer.', true);
      throw new ProviderError('offline', 'Could not reach the server.', true);
    }
    if (res.status === 429) throw new ProviderError('rate-limited', 'Too many requests. The provider asked us to slow down.');
    if (res.status >= 500) throw new ProviderError('server', `The provider had a problem (${res.status}).`, true);
    if (!res.ok) {
      const reason = await res.json().then((j) => j?.reason, () => null);
      throw new ProviderError('rejected', reason ? `Request refused: ${reason}` : `Request refused (${res.status}).`);
    }
    return parse(res);
  }
}
