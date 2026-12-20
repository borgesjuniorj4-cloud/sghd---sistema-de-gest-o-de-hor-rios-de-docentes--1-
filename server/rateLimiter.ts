import type { Request, Response } from 'express';

interface AttemptBucket {
  failures: number;
  windowStartMs: number;
  lockedUntilMs: number;
}

const ipBuckets = new Map<string, AttemptBucket>();
const accountBuckets = new Map<string, AttemptBucket>();

const WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutos de bloqueio temporário
const MAX_IP_FAILURES = 10;
const MAX_ACCOUNT_FAILURES = 5;

function cleanupExpiredBuckets(map: Map<string, AttemptBucket>, now: number) {
  if (map.size < 500) return;
  for (const [key, bucket] of map.entries()) {
    const expiredWindow = now - bucket.windowStartMs > WINDOW_MS;
    const expiredLock = bucket.lockedUntilMs <= now;
    if (expiredWindow && expiredLock) {
      map.delete(key);
    }
  }
}

export function getClientSocketIp(req: Request): string {
  // Rely on socket remoteAddress (not spoofable X-Forwarded-For headers)
  const raw = req.socket?.remoteAddress || req.ip || 'unknown';
  return String(raw).replace(/^::ffff:/, '').trim() || 'unknown';
}

function getOrResetBucket(map: Map<string, AttemptBucket>, key: string, now: number): AttemptBucket {
  const existing = map.get(key);
  if (!existing) {
    const fresh: AttemptBucket = { failures: 0, windowStartMs: now, lockedUntilMs: 0 };
    map.set(key, fresh);
    return fresh;
  }
  if (existing.lockedUntilMs > 0 && now >= existing.lockedUntilMs) {
    // Lock expired -> reset bucket cleanly
    const fresh: AttemptBucket = { failures: 0, windowStartMs: now, lockedUntilMs: 0 };
    map.set(key, fresh);
    return fresh;
  }
  if (existing.lockedUntilMs === 0 && now - existing.windowStartMs > WINDOW_MS) {
    const fresh: AttemptBucket = { failures: 0, windowStartMs: now, lockedUntilMs: 0 };
    map.set(key, fresh);
    return fresh;
  }
  return existing;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  retryAfterSeconds: number;
  message?: string;
}

export function checkAuthRateLimit(ip: string, identifier?: string): RateLimitCheckResult {
  const now = Date.now();
  cleanupExpiredBuckets(ipBuckets, now);
  cleanupExpiredBuckets(accountBuckets, now);

  const ipBucket = getOrResetBucket(ipBuckets, `ip:${ip}`, now);
  if (ipBucket.lockedUntilMs > now) {
    const retryAfterSeconds = Math.max(1, Math.ceil((ipBucket.lockedUntilMs - now) / 1000));
    const mins = Math.ceil(retryAfterSeconds / 60);
    return {
      allowed: false,
      retryAfterSeconds,
      message: `Demasiadas tentativas de acesso falhadas a partir deste endereço. Aguarde ${mins} minuto(s) antes de tentar novamente.`,
    };
  }

  if (identifier && identifier.trim()) {
    const acctKey = `acct:${identifier.trim().toLowerCase()}`;
    const acctBucket = getOrResetBucket(accountBuckets, acctKey, now);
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

export function recordAuthFailure(ip: string, identifier?: string): { locked: boolean; remainingAttempts: number; retryAfterSeconds: number } {
  const now = Date.now();
  const ipBucket = getOrResetBucket(ipBuckets, `ip:${ip}`, now);
  ipBucket.failures += 1;
  if (ipBucket.failures >= MAX_IP_FAILURES) {
    ipBucket.lockedUntilMs = now + LOCK_DURATION_MS;
  }

  let acctRemaining = MAX_ACCOUNT_FAILURES;
  let locked = ipBucket.lockedUntilMs > now;
  let retryAfterSeconds = locked ? Math.ceil(LOCK_DURATION_MS / 1000) : 0;

  if (identifier && identifier.trim()) {
    const acctKey = `acct:${identifier.trim().toLowerCase()}`;
    const acctBucket = getOrResetBucket(accountBuckets, acctKey, now);
    acctBucket.failures += 1;
    acctRemaining = Math.max(0, MAX_ACCOUNT_FAILURES - acctBucket.failures);
    if (acctBucket.failures >= MAX_ACCOUNT_FAILURES) {
      acctBucket.lockedUntilMs = now + LOCK_DURATION_MS;
      locked = true;
      retryAfterSeconds = Math.ceil(LOCK_DURATION_MS / 1000);
    }
  }

  return { locked, remainingAttempts: acctRemaining, retryAfterSeconds };
}

export function resetAuthRateLimit(ip: string, identifier?: string): void {
  ipBuckets.delete(`ip:${ip}`);
  if (identifier && identifier.trim()) {
    accountBuckets.delete(`acct:${identifier.trim().toLowerCase()}`);
  }
}

export function sendRateLimitResponse(res: Response, check: RateLimitCheckResult): void {
  res.setHeader('Retry-After', String(check.retryAfterSeconds));
  res.status(429).json({
    error: check.message || 'Demasiadas tentativas falhadas. Aguarde antes de tentar novamente.',
    retryAfterSeconds: check.retryAfterSeconds,
  });
}
