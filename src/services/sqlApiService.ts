import type {
  AcademicPeriod,
  AuditLog,
  ChangeRequest,
  ClassGroup,
  Course,
  Department,
  NotificationItem,
  Room,
  ScheduleItem,
  Subject,
  Teacher,
  TeacherAvailability,
  User,
} from '../types';

export interface SqlHealthInfo {
  configured: boolean;
  connected: boolean;
  needsBootstrap?: boolean;
}

export interface SqlFullState {
  users: User[];
  departments: Department[];
  teachers: Teacher[];
  courses: Course[];
  subjects: Subject[];
  classes: ClassGroup[];
  rooms: Room[];
  periods: AcademicPeriod[];
  availabilities: TeacherAvailability[];
  schedules: ScheduleItem[];
  changeRequests: ChangeRequest[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
}

export interface SqlPublicCatalog {
  departments: Department[];
  courses: Course[];
  classes: ClassGroup[];
  periods: AcademicPeriod[];
  subjects: Subject[];
  rooms: Room[];
  schedules: ScheduleItem[];
}

export type SqlResourceName =
  | 'users'
  | 'departments'
  | 'courses'
  | 'periods'
  | 'teachers'
  | 'subjects'
  | 'classes'
  | 'rooms'
  | 'schedules'
  | 'availabilities'
  | 'change-requests'
  | 'notifications'
  | 'audit-logs';

export interface SqlRequestError extends Error {
  status?: number;
  retryAfterSeconds?: number;
  remainingAttempts?: number;
}

function buildSqlError(
  message: string,
  status: number,
  data?: { retryAfterSeconds?: number; remainingAttempts?: number },
  retryAfterHeader?: string | null
): SqlRequestError {
  const err = new Error(message) as SqlRequestError;
  err.status = status;
  const headerSeconds = retryAfterHeader ? parseInt(retryAfterHeader, 10) : NaN;
  if (typeof data?.retryAfterSeconds === 'number') {
    err.retryAfterSeconds = data.retryAfterSeconds;
  } else if (Number.isFinite(headerSeconds) && headerSeconds > 0) {
    err.retryAfterSeconds = headerSeconds;
  }
  if (typeof data?.remainingAttempts === 'number') {
    err.remainingAttempts = data.remainingAttempts;
  }
  return err;
}

// Held strictly in JS memory (never localStorage or sessionStorage)
let inMemoryAuthToken: string | null = null;

export function hasSqlAuthToken(): boolean {
  return Boolean(inMemoryAuthToken);
}

export function clearSqlAuthToken(): void {
  inMemoryAuthToken = null;
}

export async function checkSqlBackendStatus(): Promise<SqlHealthInfo> {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) {
      return { configured: false, connected: false };
    }
    const data = await res.json();
    return data?.sql || { configured: false, connected: false };
  } catch {
    return { configured: false, connected: false };
  }
}

export async function fetchSqlPublicCatalog(): Promise<SqlPublicCatalog | null> {
  try {
    const res = await fetch('/api/public/catalog', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as SqlPublicCatalog;
  } catch {
    return null;
  }
}

export async function bootstrapSqlAdmin(
  password: string,
  initialSeed?: Partial<SqlFullState>
): Promise<{ user: User }> {
  const res = await fetch('/api/auth/bootstrap-admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, initialSeed }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw buildSqlError(
      data?.error || 'Não foi possível configurar o administrador inicial.',
      res.status,
      data,
      res.headers.get('Retry-After')
    );
  }

  inMemoryAuthToken = data.token;
  return { user: data.user as User };
}

export async function loginWithSql(identifier: string, password: string): Promise<{ user: User }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw buildSqlError(
      data?.error || 'Credenciais inválidas.',
      res.status,
      data,
      res.headers.get('Retry-After')
    );
  }

  inMemoryAuthToken = data.token;
  return { user: data.user as User };
}

export async function fetchSqlFullState(): Promise<SqlFullState | null> {
  if (!inMemoryAuthToken) return null;

  const res = await fetch('/api/state', {
    headers: {
      Authorization: `Bearer ${inMemoryAuthToken}`,
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    if (res.status === 401) {
      inMemoryAuthToken = null;
    }
    return null;
  }

  return (await res.json()) as SqlFullState;
}

export async function syncSqlResource(
  resource: SqlResourceName,
  items: unknown[]
): Promise<{ ok: boolean; status: number; error?: string }> {
  if (!inMemoryAuthToken) {
    return { ok: false, status: 401, error: 'Sessão não autenticada.' };
  }

  try {
    const res = await fetch(`/api/resources/${resource}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${inMemoryAuthToken}`,
      },
      body: JSON.stringify({ items }),
    });

    if (!res.ok) {
      if (res.status === 401) {
        inMemoryAuthToken = null;
      }
      const data = await res.json().catch(() => ({}));
      return {
        ok: false,
        status: res.status,
        error: data?.error || `Erro ao gravar ${resource}.`,
      };
    }

    return { ok: true, status: res.status };
  } catch {
    return { ok: false, status: 0, error: 'Falha de ligação ao servidor.' };
  }
}
