import crypto from 'node:crypto';
import mysql from 'mysql2/promise';

export interface MysqlConfigStatus {
  configured: boolean;
  connected: boolean;
  host?: string;
  port?: number;
  database?: string;
  error?: string;
}

export interface SessionPayload {
  userId: string;
  role: string;
  email: string;
  exp: number;
}

const RUNTIME_SESSION_SECRET = crypto.randomBytes(32);

function getSessionSecret(): Buffer {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return Buffer.from(envSecret, 'utf8');
  }
  return RUNTIME_SESSION_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !password) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, hexKey] = parts;
  try {
    const keyBuf = Buffer.from(hexKey, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, keyBuf.length);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>, ttlMs = 12 * 60 * 60 * 1000): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + ttlMs,
  };
  const body = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(body)
      .digest('base64url');

    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed?.userId || !parsed?.role || !parsed?.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getSafeDbName(raw: string): string {
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9_]{1,64}$/.test(trimmed)) {
    throw new Error('Nome de base de dados MYSQL_DATABASE inválido.');
  }
  return trimmed;
}

export function isMysqlEnvConfigured(): boolean {
  const host = process.env.MYSQL_HOST?.trim();
  const database = process.env.MYSQL_DATABASE?.trim();
  return Boolean(host && database);
}

let cachedPool: mysql.Pool | null = null;
let schemaInitializedForKey: string | null = null;

function getMysqlCredentials() {
  const host = (process.env.MYSQL_HOST || '').trim();
  const portRaw = Number(process.env.MYSQL_PORT || '3306');
  const port = Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 3306;
  const user = (process.env.MYSQL_USER || 'root').trim();
  const password = process.env.MYSQL_PASSWORD ?? '';
  const database = getSafeDbName(process.env.MYSQL_DATABASE || 'sghd_unilicungo');
  return { host, port, user, password, database };
}

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(100) NOT NULL,
    username VARCHAR(100) NULL,
    name VARCHAR(200) NOT NULL,
    email VARCHAR(200) NOT NULL,
    role VARCHAR(40) NOT NULL,
    role_title VARCHAR(150) NOT NULL DEFAULT '',
    status VARCHAR(40) NOT NULL DEFAULT 'Ativo',
    password_hash VARCHAR(255) NULL,
    birth_date VARCHAR(20) NULL,
    registered_at VARCHAR(30) NULL,
    avatar_url TEXT NULL,
    teacher_id VARCHAR(100) NULL,
    class_id VARCHAR(100) NULL,
    department_id VARCHAR(100) NULL,
    course_id VARCHAR(100) NULL,
    academic_year_number INT NULL,
    appointed_by VARCHAR(200) NULL,
    appointed_at VARCHAR(40) NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_users_email (email),
    INDEX idx_users_username (username),
    INDEX idx_users_role (role)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS departments (
    id VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(200) NOT NULL,
    description TEXT NULL,
    manager VARCHAR(200) NOT NULL DEFAULT '',
    director VARCHAR(200) NULL,
    director_id VARCHAR(100) NULL,
    director_email VARCHAR(200) NULL,
    appointed_by VARCHAR(200) NULL,
    appointed_at VARCHAR(40) NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'Ativo',
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS teachers (
    id VARCHAR(100) NOT NULL,
    user_id VARCHAR(100) NULL,
    code VARCHAR(60) NOT NULL,
    name VARCHAR(200) NOT NULL,
    gender VARCHAR(30) NOT NULL DEFAULT 'Masculino',
    birth_date VARCHAR(20) NOT NULL DEFAULT '',
    email VARCHAR(200) NOT NULL DEFAULT '',
    phone VARCHAR(60) NOT NULL DEFAULT '',
    department_id VARCHAR(100) NOT NULL,
    category VARCHAR(120) NOT NULL DEFAULT 'Docente',
    specialization VARCHAR(200) NOT NULL DEFAULT '',
    contract_type VARCHAR(60) NOT NULL DEFAULT 'Tempo Integral',
    workload_limit INT NOT NULL DEFAULT 16,
    current_workload DOUBLE NOT NULL DEFAULT 0,
    status VARCHAR(40) NOT NULL DEFAULT 'Ativo',
    entry_date VARCHAR(20) NOT NULL DEFAULT '',
    notes TEXT NULL,
    PRIMARY KEY (id),
    INDEX idx_teachers_dept (department_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS courses (
    id VARCHAR(100) NOT NULL,
    department_id VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(200) NOT NULL,
    degree VARCHAR(60) NOT NULL DEFAULT 'Licenciatura',
    duration VARCHAR(50) NOT NULL DEFAULT '4 Anos',
    semester_count INT NOT NULL DEFAULT 8,
    coordinator VARCHAR(200) NULL,
    coordinator_id VARCHAR(100) NULL,
    coordinator_email VARCHAR(200) NULL,
    appointed_by VARCHAR(200) NULL,
    appointed_at VARCHAR(40) NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'Ativo',
    PRIMARY KEY (id),
    INDEX idx_courses_dept (department_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS subjects (
    id VARCHAR(100) NOT NULL,
    course_id VARCHAR(100) NOT NULL,
    department_id VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(200) NOT NULL,
    description TEXT NULL,
    credits INT NOT NULL DEFAULT 4,
    weekly_hours INT NOT NULL DEFAULT 4,
    semester INT NOT NULL DEFAULT 1,
    type VARCHAR(40) NOT NULL DEFAULT 'Obrigatória',
    status VARCHAR(40) NOT NULL DEFAULT 'Ativo',
    PRIMARY KEY (id),
    INDEX idx_subjects_course (course_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS class_groups (
    id VARCHAR(100) NOT NULL,
    course_id VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(150) NOT NULL,
    year INT NOT NULL DEFAULT 1,
    semester INT NOT NULL DEFAULT 1,
    shift VARCHAR(30) NOT NULL DEFAULT 'Manhã',
    student_count INT NOT NULL DEFAULT 30,
    status VARCHAR(40) NOT NULL DEFAULT 'Ativo',
    PRIMARY KEY (id),
    INDEX idx_classes_course (course_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS rooms (
    id VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(150) NOT NULL,
    building VARCHAR(150) NOT NULL DEFAULT '',
    floor VARCHAR(50) NOT NULL DEFAULT '',
    capacity INT NOT NULL DEFAULT 40,
    type VARCHAR(60) NOT NULL DEFAULT 'Sala normal',
    equipment_json LONGTEXT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'Disponível',
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS academic_periods (
    id VARCHAR(100) NOT NULL,
    academic_year VARCHAR(20) NOT NULL,
    semester VARCHAR(50) NOT NULL,
    start_date VARCHAR(20) NOT NULL,
    end_date VARCHAR(20) NOT NULL,
    is_current TINYINT(1) NOT NULL DEFAULT 0,
    status VARCHAR(40) NOT NULL DEFAULT 'Ativo',
    weeks_count INT NULL,
    description TEXT NULL,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS teacher_availabilities (
    id VARCHAR(100) NOT NULL,
    teacher_id VARCHAR(100) NOT NULL,
    day_of_week VARCHAR(30) NOT NULL,
    time_slot VARCHAR(40) NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'Disponível',
    PRIMARY KEY (id),
    INDEX idx_avail_teacher (teacher_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS schedules (
    id VARCHAR(100) NOT NULL,
    academic_period_id VARCHAR(100) NOT NULL,
    period_id VARCHAR(100) NULL,
    teacher_id VARCHAR(100) NOT NULL,
    subject_id VARCHAR(100) NOT NULL,
    class_id VARCHAR(100) NOT NULL,
    room_id VARCHAR(100) NOT NULL,
    day_of_week VARCHAR(30) NOT NULL,
    start_time VARCHAR(15) NOT NULL,
    end_time VARCHAR(15) NOT NULL,
    lesson_type VARCHAR(50) NOT NULL DEFAULT 'Teórica',
    notes TEXT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'Rascunho',
    created_at VARCHAR(40) NOT NULL DEFAULT '',
    updated_at VARCHAR(40) NOT NULL DEFAULT '',
    PRIMARY KEY (id),
    INDEX idx_sched_period (academic_period_id),
    INDEX idx_sched_teacher (teacher_id),
    INDEX idx_sched_class (class_id),
    INDEX idx_sched_room (room_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS change_requests (
    id VARCHAR(100) NOT NULL,
    schedule_id VARCHAR(100) NOT NULL,
    requested_by_user_id VARCHAR(100) NOT NULL,
    requested_by_name VARCHAR(200) NOT NULL,
    teacher_id VARCHAR(100) NOT NULL,
    current_schedule_info_json LONGTEXT NOT NULL,
    new_day_of_week VARCHAR(30) NOT NULL,
    new_start_time VARCHAR(15) NOT NULL,
    new_end_time VARCHAR(15) NOT NULL,
    new_room_id VARCHAR(100) NULL,
    reason TEXT NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'Pendente',
    reviewed_by VARCHAR(200) NULL,
    review_comment TEXT NULL,
    created_at VARCHAR(40) NOT NULL DEFAULT '',
    reviewed_at VARCHAR(40) NULL,
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS notifications (
    id VARCHAR(100) NOT NULL,
    user_id VARCHAR(100) NULL,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(30) NOT NULL DEFAULT 'info',
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at VARCHAR(40) NOT NULL DEFAULT '',
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(100) NOT NULL,
    user_id VARCHAR(100) NOT NULL,
    user_name VARCHAR(200) NOT NULL,
    user_role VARCHAR(100) NOT NULL,
    action VARCHAR(100) NOT NULL,
    entity VARCHAR(100) NULL,
    entity_type VARCHAR(100) NULL,
    entity_id VARCHAR(100) NOT NULL,
    details TEXT NULL,
    old_data TEXT NULL,
    new_data TEXT NULL,
    previous_values_json LONGTEXT NULL,
    new_values_json LONGTEXT NULL,
    timestamp VARCHAR(40) NOT NULL DEFAULT '',
    PRIMARY KEY (id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export async function getMysqlPool(): Promise<mysql.Pool | null> {
  if (!isMysqlEnvConfigured()) {
    return null;
  }

  const creds = getMysqlCredentials();
  const key = `${creds.host}:${creds.port}/${creds.database}`;

  if (!cachedPool) {
    // Ensure target database exists on XAMPP MySQL/MariaDB before creating DB-scoped pool
    const bootstrapConn = await mysql.createConnection({
      host: creds.host,
      port: creds.port,
      user: creds.user,
      password: creds.password,
      connectTimeout: 3500,
    });
    try {
      await bootstrapConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${creds.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
    } finally {
      await bootstrapConn.end();
    }

    cachedPool = mysql.createPool({
      host: creds.host,
      port: creds.port,
      user: creds.user,
      password: creds.password,
      database: creds.database,
      waitForConnections: true,
      connectionLimit: 10,
      connectTimeout: 4000,
      charset: 'utf8mb4',
    });
  }

  if (schemaInitializedForKey !== key) {
    for (const stmt of SCHEMA_STATEMENTS) {
      await cachedPool.query(stmt);
    }
    schemaInitializedForKey = key;
  }

  return cachedPool;
}

export async function checkMysqlHealth(): Promise<MysqlConfigStatus> {
  if (!isMysqlEnvConfigured()) {
    return { configured: false, connected: false };
  }
  const creds = getMysqlCredentials();
  try {
    const pool = await getMysqlPool();
    if (!pool) {
      return { configured: false, connected: false };
    }
    await pool.query('SELECT 1');
    return {
      configured: true,
      connected: true,
      host: creds.host,
      port: creds.port,
      database: creds.database,
    };
  } catch (err: any) {
    // Reset cached pool if connectivity changed
    if (cachedPool) {
      try {
        await cachedPool.end();
      } catch {
        // ignore
      }
      cachedPool = null;
      schemaInitializedForKey = null;
    }
    return {
      configured: true,
      connected: false,
      host: creds.host,
      port: creds.port,
      database: creds.database,
      error: err?.code || 'MYSQL_UNREACHABLE',
    };
  }
}
