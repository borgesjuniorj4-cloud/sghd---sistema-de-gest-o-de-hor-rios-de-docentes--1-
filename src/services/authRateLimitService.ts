const STORAGE_KEY = 'sghd_auth_rate_limits_v1';
const WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutos
const MAX_ACCOUNT_FAILURES = 5;
const MAX_GLOBAL_FAILURES = 10;

interface LocalBucket {
  failures: number;
  windowStartMs: number;
  lockedUntilMs: number;
}

type BucketMap = Record<string, LocalBucket>;

function readBuckets(): BucketMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeBuckets(map: BucketMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function normalizeKey(identifier?: string): string {
  return `acct:${(identifier || '').trim().toLowerCase()}`;
}

function getValidBucket(map: BucketMap, key: string, now: number): LocalBucket {
  const existing = map[key];
  if (!existing) {
    return { failures: 0, windowStartMs: now, lockedUntilMs: 0 };
  }
  if (existing.lockedUntilMs > 0 && now >= existing.lockedUntilMs) {
    return { failures: 0, windowStartMs: now, lockedUntilMs: 0 };
  }
  if (existing.lockedUntilMs === 0 && now - existing.windowStartMs > WINDOW_MS) {
    return { failures: 0, windowStartMs: now, lockedUntilMs: 0 };
  }
  return existing;
}

export interface ClientRateLimitStatus {
  allowed: boolean;
  retryAfterSeconds: number;
  message?: string;
}

export function checkClientAuthRateLimit(identifier?: string): ClientRateLimitStatus {
  const now = Date.now();
  const map = readBuckets();

  const globalBucket = getValidBucket(map, 'global', now);
  if (globalBucket.lockedUntilMs > now) {
    const retryAfterSeconds = Math.max(1, Math.ceil((globalBucket.lockedUntilMs - now) / 1000));
    const mins = Math.ceil(retryAfterSeconds / 60);
    return {
      allowed: false,
      retryAfterSeconds,
      message: `Demasiadas tentativas de acesso falhadas neste dispositivo. Aguarde ${mins} minuto(s) antes de tentar novamente.`,
    };
  }

  if (identifier && identifier.trim()) {
    const acctKey = normalizeKey(identifier);
    const acctBucket = getValidBucket(map, acctKey, now);
    if (acctBucket.lockedUntilMs > now) {
      const retryAfterSeconds = Math.max(1, Math.ceil((acctBucket.lockedUntilMs - now) / 1000));
      const mins = Math.ceil(retryAfterSeconds / 60);
      return {
        allowed: false,
        retryAfterSeconds,
        message: `Conta temporariamente bloqueada após ${MAX_ACCOUNT_FAILURES} tentativas incorretas. Tente novamente dentro de ${mins} minuto(s).`,
      };
    }
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordClientAuthFailure(identifier?: string): {
  locked: boolean;
  remainingAttempts: number;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const map = readBuckets();

  const globalBucket = getValidBucket(map, 'global', now);
  globalBucket.failures += 1;
  if (globalBucket.failures >= MAX_GLOBAL_FAILURES) {
    globalBucket.lockedUntilMs = now + LOCK_DURATION_MS;
  }
  map.global = globalBucket;

  let locked = globalBucket.lockedUntilMs > now;
  let retryAfterSeconds = locked ? Math.ceil(LOCK_DURATION_MS / 1000) : 0;
  let remainingAttempts = MAX_ACCOUNT_FAILURES;

  if (identifier && identifier.trim()) {
    const acctKey = normalizeKey(identifier);
    const acctBucket = getValidBucket(map, acctKey, now);
    acctBucket.failures += 1;
    remainingAttempts = Math.max(0, MAX_ACCOUNT_FAILURES - acctBucket.failures);
    if (acctBucket.failures >= MAX_ACCOUNT_FAILURES) {
      acctBucket.lockedUntilMs = now + LOCK_DURATION_MS;
      locked = true;
      retryAfterSeconds = Math.ceil(LOCK_DURATION_MS / 1000);
    }
    map[acctKey] = acctBucket;
  }

  writeBuckets(map);
  return { locked, remainingAttempts, retryAfterSeconds };
}

export function resetClientAuthRateLimit(identifier?: string): void {
  const map = readBuckets();
  delete map.global;
  if (identifier && identifier.trim()) {
    delete map[normalizeKey(identifier)];
  }
  writeBuckets(map);
}
