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

export interface MysqlHealthInfo {
  configured: boolean;
  connected: boolean;
  needsBootstrap?: boolean;
  host?: string;
  port?: number;
  database?: string;
  error?: string;
}

export interface MysqlFullState {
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

export interface MysqlPublicCatalog {
  departments: Department[];
  courses: Course[];
  classes: ClassGroup[];
  periods: AcademicPeriod[];
  subjects: Subject[];
  rooms: Room[];
  schedules: ScheduleItem[];
}

export type MysqlResourceName =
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

export interface MysqlRequestError extends Error {
  status?: number;
  retryAfterSeconds?: number;
  remainingAttempts?: number;
}

function buildMysqlError(
  message: string,
  status: number,
  data?: { retryAfterSeconds?: number; remainingAttempts?: number },
  retryAfterHeader?: string | null
): MysqlRequestError {
  const err = new Error(message) as MysqlRequestError;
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

export function hasMysqlAuthToken(): boolean {
  return Boolean(inMemoryAuthToken);
}

export function clearMysqlAuthToken(): void {
  inMemoryAuthToken = null;
}

export async function checkMysqlBackendStatus(): Promise<MysqlHealthInfo> {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) {
      return { configured: false, connected: false };
    }
    const data = await res.json();
    return data?.mysql || { configured: false, connected: false };
  } catch {
    return { configured: false, connected: false };
  }
}

export async function fetchMysqlPublicCatalog(): Promise<MysqlPublicCatalog | null> {
  try {
    const res = await fetch('/api/public/catalog', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as MysqlPublicCatalog;
  } catch {
    return null;
  }
}

export async function bootstrapMysqlAdmin(
  password: string,
  initialSeed?: Partial<MysqlFullState>
): Promise<{ user: User }> {
  const res = await fetch('/api/auth/bootstrap-admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, initialSeed }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw buildMysqlError(
      data?.error || 'Não foi possível inicializar o administrador no MySQL.',
      res.status,
      data,
      res.headers.get('Retry-After')
    );
  }

  inMemoryAuthToken = data.token;
  return { user: data.user as User };
}

export async function loginWithMysql(identifier: string, password: string): Promise<{ user: User }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw buildMysqlError(
      data?.error || 'Credenciais inválidas no MySQL.',
      res.status,
      data,
      res.headers.get('Retry-After')
    );
  }

  inMemoryAuthToken = data.token;
  return { user: data.user as User };
}

export async function fetchMysqlFullState(): Promise<MysqlFullState | null> {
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

  return (await res.json()) as MysqlFullState;
}

export async function syncMysqlResource(
  resource: MysqlResourceName,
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
        error: data?.error || `Erro ao sincronizar ${resource}.`,
      };
    }

    return { ok: true, status: res.status };
  } catch {
    return { ok: false, status: 0, error: 'Falha de ligação ao servidor.' };
  }
}
