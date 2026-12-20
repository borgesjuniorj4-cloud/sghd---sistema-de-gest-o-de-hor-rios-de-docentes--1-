import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { getMysqlPool, hashPassword, verifyPassword } from './mysqlDb.ts';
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
} from '../src/types.ts';

export interface AppStatePayload {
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

export interface PublicCatalogPayload {
  departments: Department[];
  courses: Course[];
  classes: ClassGroup[];
  periods: AcademicPeriod[];
  subjects: Subject[];
  rooms: Room[];
  schedules: ScheduleItem[];
}

export interface ActorScope {
  user: User;
  isGlobal: boolean;
  isDirector: boolean;
  isCoordinator: boolean;
  isTeacher: boolean;
  departmentId?: string;
  teacherId?: string;
  departmentCourseIds: Set<string>;
  departmentTeacherIds: Set<string>;
  departmentSubjectIds: Set<string>;
  departmentClassIds: Set<string>;
}

function forbiddenError(message: string): Error {
  const err = new Error(message);
  (err as any).statusCode = 403;
  return err;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapUserRow(row: RowDataPacket): User {
  return {
    id: String(row.id),
    username: row.username ? String(row.username) : undefined,
    name: String(row.name || ''),
    email: String(row.email || ''),
    role: String(row.role) as User['role'],
    roleTitle: String(row.role_title || ''),
    status: (row.status || 'Ativo') as User['status'],
    birthDate: row.birth_date ? String(row.birth_date) : undefined,
    registeredAt: row.registered_at ? String(row.registered_at) : undefined,
    avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
    teacherId: row.teacher_id ? String(row.teacher_id) : undefined,
    classId: row.class_id ? String(row.class_id) : undefined,
    departmentId: row.department_id ? String(row.department_id) : undefined,
    courseId: row.course_id ? String(row.course_id) : undefined,
    academicYearNumber: row.academic_year_number !== null && row.academic_year_number !== undefined
      ? Number(row.academic_year_number)
      : undefined,
    appointedBy: row.appointed_by ? String(row.appointed_by) : undefined,
    appointedAt: row.appointed_at ? String(row.appointed_at) : undefined,
  };
}

function mapDepartmentRow(row: RowDataPacket): Department {
  return {
    id: String(row.id),
    code: String(row.code || ''),
    name: String(row.name || ''),
    description: String(row.description || ''),
    manager: String(row.manager || ''),
    director: row.director ? String(row.director) : undefined,
    directorId: row.director_id ? String(row.director_id) : undefined,
    directorEmail: row.director_email ? String(row.director_email) : undefined,
    appointedBy: row.appointed_by ? String(row.appointed_by) : undefined,
    appointedAt: row.appointed_at ? String(row.appointed_at) : undefined,
    status: (row.status || 'Ativo') as Department['status'],
  };
}

function mapTeacherRow(row: RowDataPacket): Teacher {
  return {
    id: String(row.id),
    userId: row.user_id ? String(row.user_id) : undefined,
    code: String(row.code || ''),
    name: String(row.name || ''),
    gender: (row.gender || 'Masculino') as Teacher['gender'],
    birthDate: String(row.birth_date || ''),
    email: String(row.email || ''),
    phone: String(row.phone || ''),
    departmentId: String(row.department_id || ''),
    category: String(row.category || 'Docente'),
    specialization: String(row.specialization || ''),
    contractType: (row.contract_type || 'Tempo Integral') as Teacher['contractType'],
    workloadLimit: Number(row.workload_limit ?? 16),
    currentWorkload: Number(row.current_workload ?? 0),
    status: (row.status || 'Ativo') as Teacher['status'],
    entryDate: String(row.entry_date || ''),
    notes: row.notes ? String(row.notes) : undefined,
  };
}

function mapCourseRow(row: RowDataPacket): Course {
  return {
    id: String(row.id),
    departmentId: String(row.department_id || ''),
    code: String(row.code || ''),
    name: String(row.name || ''),
    degree: (row.degree || 'Licenciatura') as Course['degree'],
    duration: String(row.duration || '4 Anos'),
    semesterCount: Number(row.semester_count ?? 8),
    coordinator: row.coordinator ? String(row.coordinator) : undefined,
    coordinatorId: row.coordinator_id ? String(row.coordinator_id) : undefined,
    coordinatorEmail: row.coordinator_email ? String(row.coordinator_email) : undefined,
    appointedBy: row.appointed_by ? String(row.appointed_by) : undefined,
    appointedAt: row.appointed_at ? String(row.appointed_at) : undefined,
    status: (row.status || 'Ativo') as Course['status'],
  };
}

function mapSubjectRow(row: RowDataPacket): Subject {
  return {
    id: String(row.id),
    courseId: String(row.course_id || ''),
    departmentId: String(row.department_id || ''),
    code: String(row.code || ''),
    name: String(row.name || ''),
    description: String(row.description || ''),
    credits: Number(row.credits ?? 4),
    weeklyHours: Number(row.weekly_hours ?? 4),
    semester: Number(row.semester ?? 1),
    type: (row.type || 'Obrigatória') as Subject['type'],
    status: (row.status || 'Ativo') as Subject['status'],
  };
}

function mapClassRow(row: RowDataPacket): ClassGroup {
  return {
    id: String(row.id),
    courseId: String(row.course_id || ''),
    code: String(row.code || ''),
    name: String(row.name || ''),
    year: Number(row.year ?? 1),
    semester: Number(row.semester ?? 1),
    shift: (row.shift || 'Manhã') as ClassGroup['shift'],
    studentCount: Number(row.student_count ?? 30),
    status: (row.status || 'Ativo') as ClassGroup['status'],
  };
}

function mapRoomRow(row: RowDataPacket): Room {
  return {
    id: String(row.id),
    code: String(row.code || ''),
    name: String(row.name || ''),
    building: String(row.building || ''),
    floor: String(row.floor || ''),
    capacity: Number(row.capacity ?? 40),
    type: (row.type || 'Sala normal') as Room['type'],
    equipment: safeJsonParse<string[]>(row.equipment_json, []),
    status: (row.status || 'Disponível') as Room['status'],
  };
}

function mapPeriodRow(row: RowDataPacket): AcademicPeriod {
  return {
    id: String(row.id),
    academicYear: String(row.academic_year || ''),
    semester: String(row.semester || ''),
    startDate: String(row.start_date || ''),
    endDate: String(row.end_date || ''),
    isCurrent: Boolean(row.is_current),
    status: (row.status || 'Ativo') as AcademicPeriod['status'],
    weeksCount: row.weeks_count !== null && row.weeks_count !== undefined ? Number(row.weeks_count) : undefined,
    description: row.description ? String(row.description) : undefined,
  };
}

function mapAvailabilityRow(row: RowDataPacket): TeacherAvailability {
  return {
    id: String(row.id),
    teacherId: String(row.teacher_id || ''),
    dayOfWeek: String(row.day_of_week) as TeacherAvailability['dayOfWeek'],
    timeSlot: String(row.time_slot || ''),
    status: (row.status || 'Disponível') as TeacherAvailability['status'],
  };
}

function mapScheduleRow(row: RowDataPacket): ScheduleItem {
  return {
    id: String(row.id),
    academicPeriodId: String(row.academic_period_id || ''),
    periodId: row.period_id ? String(row.period_id) : undefined,
    teacherId: String(row.teacher_id || ''),
    subjectId: String(row.subject_id || ''),
    classId: String(row.class_id || ''),
    roomId: String(row.room_id || ''),
    dayOfWeek: String(row.day_of_week) as ScheduleItem['dayOfWeek'],
    startTime: String(row.start_time || ''),
    endTime: String(row.end_time || ''),
    lessonType: (row.lesson_type || 'Teórica') as ScheduleItem['lessonType'],
    notes: row.notes ? String(row.notes) : undefined,
    status: (row.status || 'Rascunho') as ScheduleItem['status'],
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function mapChangeRequestRow(row: RowDataPacket): ChangeRequest {
  return {
    id: String(row.id),
    scheduleId: String(row.schedule_id || ''),
    requestedByUserId: String(row.requested_by_user_id || ''),
    requestedByName: String(row.requested_by_name || ''),
    teacherId: String(row.teacher_id || ''),
    currentScheduleInfo: safeJsonParse<ChangeRequest['currentScheduleInfo']>(row.current_schedule_info_json, {
      subjectName: '',
      className: '',
      dayOfWeek: 'Segunda',
      startTime: '07:00',
      endTime: '07:45',
      roomName: '',
    }),
    newDayOfWeek: String(row.new_day_of_week) as ChangeRequest['newDayOfWeek'],
    newStartTime: String(row.new_start_time || ''),
    newEndTime: String(row.new_end_time || ''),
    newRoomId: row.new_room_id ? String(row.new_room_id) : undefined,
    reason: String(row.reason || ''),
    status: (row.status || 'Pendente') as ChangeRequest['status'],
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : undefined,
    reviewComment: row.review_comment ? String(row.review_comment) : undefined,
    createdAt: String(row.created_at || ''),
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : undefined,
  };
}

function mapNotificationRow(row: RowDataPacket): NotificationItem {
  return {
    id: String(row.id),
    userId: row.user_id ? String(row.user_id) : undefined,
    title: String(row.title || ''),
    message: String(row.message || ''),
    type: (row.type || 'info') as NotificationItem['type'],
    read: Boolean(row.is_read),
    createdAt: String(row.created_at || ''),
  };
}

function mapAuditRow(row: RowDataPacket): AuditLog {
  return {
    id: String(row.id),
    userId: String(row.user_id || ''),
    userName: String(row.user_name || ''),
    userRole: String(row.user_role || ''),
    action: String(row.action || ''),
    entity: row.entity ? String(row.entity) : undefined,
    entityType: row.entity_type ? String(row.entity_type) : undefined,
    entityId: String(row.entity_id || ''),
    details: row.details ? String(row.details) : undefined,
    oldData: row.old_data ? String(row.old_data) : undefined,
    newData: row.new_data ? String(row.new_data) : undefined,
    previousValues: safeJsonParse(row.previous_values_json, undefined),
    newValues: safeJsonParse(row.new_values_json, undefined),
    timestamp: String(row.timestamp || ''),
  };
}

export async function resolveActorScope(userId: string): Promise<ActorScope | null> {
  const pool = await getMysqlPool();
  if (!pool) return null;

  const [userRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM users WHERE id = ? LIMIT 1', [userId]);
  if (userRows.length === 0) return null;

  const user = mapUserRow(userRows[0]);
  if (user.status !== 'Ativo') return null;

  const isGlobal = user.role === 'admin' || user.role === 'gestor';
  const isDirector = user.role === 'diretor';
  const isCoordinator = user.role === 'coordenador';
  const isTeacher = user.role === 'docente';

  const [[teacherRows], [deptRows], [courseRows], [subjectRows], [classRows]] = await Promise.all([
    pool.query<RowDataPacket[]>('SELECT * FROM teachers'),
    pool.query<RowDataPacket[]>('SELECT * FROM departments'),
    pool.query<RowDataPacket[]>('SELECT * FROM courses'),
    pool.query<RowDataPacket[]>('SELECT * FROM subjects'),
    pool.query<RowDataPacket[]>('SELECT * FROM class_groups'),
  ]);

  const teachers = teacherRows.map(mapTeacherRow);
  const departments = deptRows.map(mapDepartmentRow);
  const courses = courseRows.map(mapCourseRow);
  const subjects = subjectRows.map(mapSubjectRow);
  const classes = classRows.map(mapClassRow);

  const matchedTeacher =
    (user.teacherId ? teachers.find(t => t.id === user.teacherId) : undefined) ||
    teachers.find(t => (t.userId && t.userId === user.id) || (t.email && user.email && t.email.toLowerCase() === user.email.toLowerCase()));

  const teacherId = user.teacherId || matchedTeacher?.id;

  let departmentId = user.departmentId || matchedTeacher?.departmentId;
  if (!departmentId && !isGlobal) {
    const dirDept = departments.find(
      d =>
        (teacherId && d.directorId === teacherId) ||
        d.directorId === user.id ||
        (d.directorEmail && user.email && d.directorEmail.toLowerCase() === user.email.toLowerCase())
    );
    if (dirDept) {
      departmentId = dirDept.id;
    } else {
      const coordCourse = courses.find(
        c =>
          (user.courseId && c.id === user.courseId) ||
          (teacherId && c.coordinatorId === teacherId) ||
          c.coordinatorId === user.id ||
          (c.coordinatorEmail && user.email && c.coordinatorEmail.toLowerCase() === user.email.toLowerCase())
      );
      if (coordCourse) {
        departmentId = coordCourse.departmentId;
      }
    }
  }

  const departmentCourseIds = new Set(
    departmentId ? courses.filter(c => c.departmentId === departmentId).map(c => c.id) : []
  );
  const departmentTeacherIds = new Set(
    departmentId ? teachers.filter(t => t.departmentId === departmentId).map(t => t.id) : []
  );
  const departmentSubjectIds = new Set(
    departmentId
      ? subjects
          .filter(s => s.departmentId === departmentId || departmentCourseIds.has(s.courseId))
          .map(s => s.id)
      : []
  );
  const departmentClassIds = new Set(
    departmentId ? classes.filter(c => departmentCourseIds.has(c.courseId)).map(c => c.id) : []
  );

  return {
    user,
    isGlobal,
    isDirector,
    isCoordinator,
    isTeacher,
    departmentId,
    teacherId,
    departmentCourseIds,
    departmentTeacherIds,
    departmentSubjectIds,
    departmentClassIds,
  };
}

export async function hasAnyMysqlUsers(): Promise<boolean> {
  const pool = await getMysqlPool();
  if (!pool) return false;
  const [rows] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM users');
  return Number(rows[0]?.cnt ?? 0) > 0;
}

export async function bootstrapInitialAdminInMysql(
  adminPassword: string,
  initialSeed?: Partial<AppStatePayload>
): Promise<{ user: User }> {
  const pool = await getMysqlPool();
  if (!pool) {
    throw new Error('Base de dados MySQL não está configurada.');
  }

  const trimmedPass = adminPassword.trim();
  if (trimmedPass.length < 6) {
    throw new Error('A senha do administrador deve ter pelo menos 6 caracteres.');
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [countRows] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM users FOR UPDATE');
    if (Number(countRows[0]?.cnt ?? 0) > 0) {
      await conn.rollback();
      const conflictErr = new Error('O administrador inicial já foi configurado no MySQL.');
      (conflictErr as any).statusCode = 409;
      throw conflictErr;
    }

    const adminUser: User = {
      id: 'usr-admin-01',
      username: 'admin',
      name: 'Borges Junior',
      email: 'borgesjuniorj4@gmail.com',
      role: 'admin',
      roleTitle: 'Administrador do Sistema',
      status: 'Ativo',
      registeredAt: new Date().toISOString().slice(0, 10),
    };

    const adminHash = hashPassword(trimmedPass);
    await upsertUserRow(conn, adminUser, adminHash);

    if (initialSeed?.departments?.length) {
      await syncDepartmentsTable(conn, initialSeed.departments);
    }
    if (initialSeed?.courses?.length) {
      await syncCoursesTable(conn, initialSeed.courses);
    }
    if (initialSeed?.subjects?.length) {
      await syncSubjectsTable(conn, initialSeed.subjects);
    }
    if (initialSeed?.periods?.length) {
      await syncPeriodsTable(conn, initialSeed.periods);
    }

    await conn.commit();
    return { user: adminUser };
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // ignore
    }
    throw err;
  } finally {
    conn.release();
  }
}

function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export async function authenticateMysqlUser(
  identifier: string,
  password: string
): Promise<{ user: User | null; error?: string }> {
  const pool = await getMysqlPool();
  if (!pool) {
    return { user: null, error: 'MySQL não ligado.' };
  }

  const rawId = identifier.trim();
  const cleanIdentifier = rawId.toLowerCase();
  const normIdentifier = normalizeText(rawId);

  const [userRows] = await pool.query<RowDataPacket[]>('SELECT * FROM users');
  const [teacherRows] = await pool.query<RowDataPacket[]>('SELECT * FROM teachers');

  const teachers = teacherRows.map(mapTeacherRow);
  const teacherIdMap = new Map(teachers.map(t => [t.id.toLowerCase(), t]));
  const teacherCodeMap = new Map(teachers.map(t => [(t.code || '').toLowerCase(), t]));

  const matchedRow = userRows.find(row => {
    const role = String(row.role || '');
    if (role === 'estudante') return false;
    const uUsername = String(row.username || '').toLowerCase().trim();
    const uEmail = String(row.email || '').toLowerCase().trim();
    const uEmailPrefix = uEmail.split('@')[0];
    const uId = String(row.id || '').toLowerCase().trim();
    const uIdShort = uId.replace(/^usr-/, '');
    const uNameNorm = normalizeText(String(row.name || ''));

    if (uUsername && uUsername === cleanIdentifier) return true;
    if (uEmail === cleanIdentifier || uEmailPrefix === cleanIdentifier) return true;
    if (cleanIdentifier === 'borgesjuniorj4@gmail.com' && (uEmail === 'admin@instituicao.edu' || role === 'admin')) return true;
    if (uId === cleanIdentifier || uIdShort === cleanIdentifier) return true;
    if (uNameNorm === normIdentifier) return true;

    const teacherId = row.teacher_id ? String(row.teacher_id).toLowerCase() : '';
    if (teacherId) {
      if (teacherId === cleanIdentifier) return true;
      const linkedTeacher = teacherIdMap.get(teacherId);
      if (linkedTeacher) {
        if (linkedTeacher.code && linkedTeacher.code.toLowerCase() === cleanIdentifier) return true;
        if (linkedTeacher.email && linkedTeacher.email.toLowerCase() === cleanIdentifier) return true;
        if (normalizeText(linkedTeacher.name) === normIdentifier) return true;
      }
    }

    const teacherByCode = teacherCodeMap.get(cleanIdentifier);
    if (teacherByCode && (teacherByCode.id === row.teacher_id || teacherByCode.userId === row.id || teacherByCode.email.toLowerCase() === cleanIdentifier)) {
      return true;
    }

    return false;
  });

  if (!matchedRow) {
    return { user: null, error: 'Credenciais inválidas. Verifique os seus dados de acesso.' };
  }

  const mappedUser = mapUserRow(matchedRow);
  if (mappedUser.status && mappedUser.status !== 'Ativo') {
    return {
      user: null,
      error: `A conta encontra-se ${mappedUser.status.toLowerCase()}. Contacte o Administrador.`,
    };
  }

  const storedHash = matchedRow.password_hash ? String(matchedRow.password_hash) : '';
  if (!verifyPassword(password.trim(), storedHash)) {
    return { user: null, error: 'Credenciais inválidas. Verifique a sua senha.' };
  }

  return { user: mappedUser };
}

export async function getMysqlPublicCatalog(): Promise<PublicCatalogPayload> {
  const pool = await getMysqlPool();
  if (!pool) {
    throw new Error('MySQL não configurado.');
  }

  const [
    [deptRows],
    [courseRows],
    [classRows],
    [periodRows],
    [subjectRows],
    [roomRows],
    [scheduleRows],
  ] = await Promise.all([
    pool.query<RowDataPacket[]>('SELECT * FROM departments'),
    pool.query<RowDataPacket[]>('SELECT * FROM courses'),
    pool.query<RowDataPacket[]>('SELECT * FROM class_groups'),
    pool.query<RowDataPacket[]>('SELECT * FROM academic_periods'),
    pool.query<RowDataPacket[]>('SELECT * FROM subjects'),
    pool.query<RowDataPacket[]>('SELECT * FROM rooms'),
    pool.query<RowDataPacket[]>("SELECT * FROM schedules WHERE status = 'Publicado'"),
  ]);

  return {
    departments: deptRows.map(mapDepartmentRow),
    courses: courseRows.map(mapCourseRow),
    classes: classRows.map(mapClassRow),
    periods: periodRows.map(mapPeriodRow),
    subjects: subjectRows.map(mapSubjectRow),
    rooms: roomRows.map(mapRoomRow),
    schedules: scheduleRows.map(mapScheduleRow),
  };
}

export async function getScopedStateFromMysql(actor: ActorScope): Promise<AppStatePayload> {
  const pool = await getMysqlPool();
  if (!pool) {
    throw new Error('MySQL não configurado.');
  }

  const [
    [userRows],
    [deptRows],
    [teacherRows],
    [courseRows],
    [subjectRows],
    [classRows],
    [roomRows],
    [periodRows],
    [availRows],
    [scheduleRows],
    [requestRows],
    [notifRows],
    [auditRows],
  ] = await Promise.all([
    pool.query<RowDataPacket[]>('SELECT * FROM users'),
    pool.query<RowDataPacket[]>('SELECT * FROM departments'),
    pool.query<RowDataPacket[]>('SELECT * FROM teachers'),
    pool.query<RowDataPacket[]>('SELECT * FROM courses'),
    pool.query<RowDataPacket[]>('SELECT * FROM subjects'),
    pool.query<RowDataPacket[]>('SELECT * FROM class_groups'),
    pool.query<RowDataPacket[]>('SELECT * FROM rooms'),
    pool.query<RowDataPacket[]>('SELECT * FROM academic_periods'),
    pool.query<RowDataPacket[]>('SELECT * FROM teacher_availabilities'),
    pool.query<RowDataPacket[]>('SELECT * FROM schedules'),
    pool.query<RowDataPacket[]>('SELECT * FROM change_requests'),
    pool.query<RowDataPacket[]>('SELECT * FROM notifications'),
    pool.query<RowDataPacket[]>('SELECT * FROM audit_logs'),
  ]);

  const allUsers = userRows.map(mapUserRow);
  const departments = deptRows.map(mapDepartmentRow);
  const teachers = teacherRows.map(mapTeacherRow);
  const courses = courseRows.map(mapCourseRow);
  const subjects = subjectRows.map(mapSubjectRow);
  const classes = classRows.map(mapClassRow);
  const rooms = roomRows.map(mapRoomRow);
  const periods = periodRows.map(mapPeriodRow);
  const allAvailabilities = availRows.map(mapAvailabilityRow);
  const allSchedules = scheduleRows.map(mapScheduleRow);
  const allRequests = requestRows.map(mapChangeRequestRow);
  const allNotifications = notifRows.map(mapNotificationRow);
  const allAudits = auditRows.map(mapAuditRow);

  if (actor.isGlobal) {
    return {
      users: allUsers,
      departments,
      teachers,
      courses,
      subjects,
      classes,
      rooms,
      periods,
      availabilities: allAvailabilities,
      schedules: allSchedules,
      changeRequests: allRequests,
      notifications: allNotifications,
      auditLogs: allAudits,
    };
  }

  if (actor.isDirector || actor.isCoordinator) {
    const scopedUsers = allUsers.filter(
      u => u.id === actor.user.id || (actor.departmentId && u.departmentId === actor.departmentId)
    );
    const scopedAvailabilities = allAvailabilities.filter(a => actor.departmentTeacherIds.has(a.teacherId));
    const scopedRequests = allRequests.filter(r => actor.departmentTeacherIds.has(r.teacherId));
    const scopedNotifications = allNotifications.filter(n => !n.userId || n.userId === actor.user.id);
    const deptUserIds = new Set(scopedUsers.map(u => u.id));
    const scopedAudits = allAudits.filter(a => deptUserIds.has(a.userId));

    return {
      users: scopedUsers,
      departments,
      teachers,
      courses,
      subjects,
      classes,
      rooms,
      periods,
      availabilities: scopedAvailabilities,
      schedules: allSchedules, // Needed for room/teacher cross-dept conflict detection (RN01/RN02)
      changeRequests: scopedRequests,
      notifications: scopedNotifications,
      auditLogs: scopedAudits,
    };
  }

  // Docente scope
  return {
    users: [actor.user],
    departments,
    teachers,
    courses,
    subjects,
    classes,
    rooms,
    periods,
    availabilities: actor.teacherId ? allAvailabilities.filter(a => a.teacherId === actor.teacherId) : [],
    schedules: allSchedules.filter(
      s => s.status === 'Publicado' || (actor.teacherId && s.teacherId === actor.teacherId)
    ),
    changeRequests: actor.teacherId ? allRequests.filter(r => r.teacherId === actor.teacherId) : [],
    notifications: allNotifications.filter(n => !n.userId || n.userId === actor.user.id),
    auditLogs: [],
  };
}

type AllowedTableName =
  | 'users'
  | 'departments'
  | 'teachers'
  | 'courses'
  | 'subjects'
  | 'class_groups'
  | 'rooms'
  | 'academic_periods'
  | 'teacher_availabilities'
  | 'schedules'
  | 'change_requests'
  | 'notifications'
  | 'audit_logs';

async function deleteMissingIdsAll(
  conn: PoolConnection,
  table: AllowedTableName,
  keepIds: string[]
): Promise<void> {
  if (keepIds.length === 0) {
    await conn.execute(`DELETE FROM \`${table}\``);
    return;
  }
  const placeholders = keepIds.map(() => '?').join(', ');
  await conn.execute(`DELETE FROM \`${table}\` WHERE id NOT IN (${placeholders})`, keepIds);
}

async function deleteMissingIdsWithinScope(
  conn: PoolConnection,
  table: AllowedTableName,
  existingScopedIds: string[],
  keepIds: string[]
): Promise<void> {
  const keepSet = new Set(keepIds);
  const toDelete = existingScopedIds.filter(id => !keepSet.has(id));
  if (toDelete.length === 0) return;
  const placeholders = toDelete.map(() => '?').join(', ');
  await conn.execute(`DELETE FROM \`${table}\` WHERE id IN (${placeholders})`, toDelete);
}

async function upsertUserRow(conn: PoolConnection, u: User, explicitHash?: string): Promise<void> {
  let finalHash = explicitHash ?? null;
  if (!finalHash && u.password && u.password.trim()) {
    finalHash = hashPassword(u.password.trim());
  }

  await conn.execute(
    `INSERT INTO users (
      id, username, name, email, role, role_title, status, password_hash,
      birth_date, registered_at, avatar_url, teacher_id, class_id,
      department_id, course_id, academic_year_number, appointed_by, appointed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      username = VALUES(username),
      name = VALUES(name),
      email = VALUES(email),
      role = VALUES(role),
      role_title = VALUES(role_title),
      status = VALUES(status),
      password_hash = COALESCE(VALUES(password_hash), password_hash),
      birth_date = VALUES(birth_date),
      registered_at = VALUES(registered_at),
      avatar_url = VALUES(avatar_url),
      teacher_id = VALUES(teacher_id),
      class_id = VALUES(class_id),
      department_id = VALUES(department_id),
      course_id = VALUES(course_id),
      academic_year_number = VALUES(academic_year_number),
      appointed_by = VALUES(appointed_by),
      appointed_at = VALUES(appointed_at)`,
    [
      u.id,
      u.username ?? null,
      u.name,
      u.email,
      u.role,
      u.roleTitle || '',
      u.status || 'Ativo',
      finalHash,
      u.birthDate ?? null,
      u.registeredAt ?? null,
      u.avatarUrl ?? null,
      u.teacherId ?? null,
      u.classId ?? null,
      u.departmentId ?? null,
      u.courseId ?? null,
      u.academicYearNumber ?? null,
      u.appointedBy ?? null,
      u.appointedAt ?? null,
    ]
  );
}

async function syncDepartmentsTable(conn: PoolConnection, list: Department[]): Promise<void> {
  for (const d of list) {
    await conn.execute(
      `INSERT INTO departments (
        id, code, name, description, manager, director, director_id,
        director_email, appointed_by, appointed_at, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        code = VALUES(code),
        name = VALUES(name),
        description = VALUES(description),
        manager = VALUES(manager),
        director = VALUES(director),
        director_id = VALUES(director_id),
        director_email = VALUES(director_email),
        appointed_by = VALUES(appointed_by),
        appointed_at = VALUES(appointed_at),
        status = VALUES(status)`,
      [
        d.id,
        d.code,
        d.name,
        d.description || '',
        d.manager || '',
        d.director ?? null,
        d.directorId ?? null,
        d.directorEmail ?? null,
        d.appointedBy ?? null,
        d.appointedAt ?? null,
        d.status || 'Ativo',
      ]
    );
  }
  await deleteMissingIdsAll(conn, 'departments', list.map(d => d.id));
}

async function syncCoursesTable(
  conn: PoolConnection,
  list: Course[],
  deleteAllMissing = true,
  existingScopedIds?: string[]
): Promise<void> {
  for (const c of list) {
    await conn.execute(
      `INSERT INTO courses (
        id, department_id, code, name, degree, duration, semester_count,
        coordinator, coordinator_id, coordinator_email, appointed_by, appointed_at, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        department_id = VALUES(department_id),
        code = VALUES(code),
        name = VALUES(name),
        degree = VALUES(degree),
        duration = VALUES(duration),
        semester_count = VALUES(semester_count),
        coordinator = VALUES(coordinator),
        coordinator_id = VALUES(coordinator_id),
        coordinator_email = VALUES(coordinator_email),
        appointed_by = VALUES(appointed_by),
        appointed_at = VALUES(appointed_at),
        status = VALUES(status)`,
      [
        c.id,
        c.departmentId,
        c.code,
        c.name,
        c.degree || 'Licenciatura',
        c.duration || '4 Anos',
        Number(c.semesterCount ?? 8),
        c.coordinator ?? null,
        c.coordinatorId ?? null,
        c.coordinatorEmail ?? null,
        c.appointedBy ?? null,
        c.appointedAt ?? null,
        c.status || 'Ativo',
      ]
    );
  }
  if (deleteAllMissing) {
    await deleteMissingIdsAll(conn, 'courses', list.map(c => c.id));
  } else if (existingScopedIds) {
    await deleteMissingIdsWithinScope(conn, 'courses', existingScopedIds, list.map(c => c.id));
  }
}

async function syncSubjectsTable(conn: PoolConnection, list: Subject[], deleteAllMissing = true, existingScopedIds?: string[]): Promise<void> {
  for (const s of list) {
    await conn.execute(
      `INSERT INTO subjects (
        id, course_id, department_id, code, name, description,
        credits, weekly_hours, semester, type, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        course_id = VALUES(course_id),
        department_id = VALUES(department_id),
        code = VALUES(code),
        name = VALUES(name),
        description = VALUES(description),
        credits = VALUES(credits),
        weekly_hours = VALUES(weekly_hours),
        semester = VALUES(semester),
        type = VALUES(type),
        status = VALUES(status)`,
      [
        s.id,
        s.courseId,
        s.departmentId,
        s.code,
        s.name,
        s.description || '',
        Number(s.credits ?? 4),
        Number(s.weeklyHours ?? 4),
        Number(s.semester ?? 1),
        s.type || 'Obrigatória',
        s.status || 'Ativo',
      ]
    );
  }
  if (deleteAllMissing) {
    await deleteMissingIdsAll(conn, 'subjects', list.map(s => s.id));
  } else if (existingScopedIds) {
    await deleteMissingIdsWithinScope(conn, 'subjects', existingScopedIds, list.map(s => s.id));
  }
}

async function syncPeriodsTable(conn: PoolConnection, list: AcademicPeriod[]): Promise<void> {
  for (const p of list) {
    await conn.execute(
      `INSERT INTO academic_periods (
        id, academic_year, semester, start_date, end_date, is_current, status, weeks_count, description
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        academic_year = VALUES(academic_year),
        semester = VALUES(semester),
        start_date = VALUES(start_date),
        end_date = VALUES(end_date),
        is_current = VALUES(is_current),
        status = VALUES(status),
        weeks_count = VALUES(weeks_count),
        description = VALUES(description)`,
      [
        p.id,
        p.academicYear,
        p.semester,
        p.startDate,
        p.endDate,
        p.isCurrent ? 1 : 0,
        p.status || 'Ativo',
        p.weeksCount ?? null,
        p.description ?? null,
      ]
    );
  }
  await deleteMissingIdsAll(conn, 'academic_periods', list.map(p => p.id));
}

// ---------------------------------------------------------------------------
// Dedicated Resource Endpoints with Server-Side Role & Department Ownership
// ---------------------------------------------------------------------------

export async function syncUsersResource(list: User[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal) {
    throw forbiddenError('Apenas o Administrador ou Gestor Geral pode gerir contas de utilizadores.');
  }
  const pool = await getMysqlPool();
  if (!pool) throw new Error('MySQL não configurado.');

  const cleanList = list.filter(u => u && u.role !== 'estudante');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const u of cleanList) {
      await upsertUserRow(conn, u);
    }
    await deleteMissingIdsAll(conn, 'users', cleanList.map(u => u.id));
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function syncDepartmentsResource(list: Department[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector) {
    throw forbiddenError('Apenas a administração global ou o Diretor do Departamento pode alterar dados departamentais.');
  }
  if (!actor.isGlobal) {
    if (!actor.departmentId) {
      throw forbiddenError('Conta sem departamento associado.');
    }
    const invalidTarget = list.length !== 1 || list.some(d => d.id !== actor.departmentId);
    if (invalidTarget) {
      throw forbiddenError('Acesso negado: o Diretor só pode atualizar os dados do seu próprio departamento.');
    }
  }

  const pool = await getMysqlPool();
  if (!pool) throw new Error('MySQL não configurado.');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    if (actor.isGlobal) {
      await syncDepartmentsTable(conn, list);
    } else {
      const target = list[0];
      await conn.execute(
        `UPDATE departments
         SET code = ?, name = ?, description = ?, status = ?
         WHERE id = ?`,
        [
          target.code,
          target.name,
          target.description || '',
          target.status || 'Ativo',
          actor.departmentId,
        ]
      );
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function syncCoursesResource(list: Course[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para gerir cursos.');
  }
  if (!actor.isGlobal) {
    if (!actor.departmentId) {
      throw forbiddenError('Conta sem departamento associado.');
    }
    const unauthorized = list.some(c => c.departmentId !== actor.departmentId);
    if (unauthorized) {
      throw forbiddenError('Acesso negado: só pode gerir cursos do seu próprio departamento.');
    }
  }

  const pool = await getMysqlPool();
  if (!pool) throw new Error('MySQL não configurado.');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let payloadToSync = list;
    if (!actor.isGlobal && actor.isCoordinator && !actor.isDirector) {
      const [existingRows] = await conn.query<RowDataPacket[]>(
        'SELECT * FROM courses WHERE department_id = ?',
        [actor.departmentId]
      );
      const existingMap = new Map(existingRows.map(mapCourseRow).map(c => [c.id, c]));
      payloadToSync = list.map(c => {
        const existing = existingMap.get(c.id);
        return {
          ...c,
          coordinator: existing?.coordinator,
          coordinatorId: existing?.coordinatorId,
          coordinatorEmail: existing?.coordinatorEmail,
          appointedBy: existing?.appointedBy,
          appointedAt: existing?.appointedAt,
        };
      });
    }
    await syncCoursesTable(
      conn,
      payloadToSync,
      actor.isGlobal,
      actor.isGlobal ? undefined : Array.from(actor.departmentCourseIds)
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function syncPeriodsResource(list: AcademicPeriod[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para alterar períodos académicos.');
  }
  const pool = await getMysqlPool();
  if (!pool) throw new Error('MySQL não configurado.');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await syncPeriodsTable(conn, list);
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function syncTeachersResource(list: Teacher[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para gerir docentes.');
  }
  if (!actor.isGlobal && !actor.departmentId) {
    throw forbiddenError('Conta sem departamento associado para validação de docentes.');
  }
  if (!actor.isGlobal) {
    const unauthorized = list.some(t => t.departmentId !== actor.departmentId);
    if (unauthorized) {
      throw forbiddenError('Acesso negado: só pode gerir docentes do seu próprio departamento.');
    }
  }

  const pool = await getMysqlPool();
  if (!pool) throw new Error('MySQL não configurado.');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const t of list) {
      await conn.execute(
        `INSERT INTO teachers (
          id, user_id, code, name, gender, birth_date, email, phone,
          department_id, category, specialization, contract_type,
          workload_limit, current_workload, status, entry_date, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          user_id = VALUES(user_id),
          code = VALUES(code),
          name = VALUES(name),
          gender = VALUES(gender),
          birth_date = VALUES(birth_date),
          email = VALUES(email),
          phone = VALUES(phone),
          department_id = VALUES(department_id),
          category = VALUES(category),
          specialization = VALUES(specialization),
          contract_type = VALUES(contract_type),
          workload_limit = VALUES(workload_limit),
          current_workload = VALUES(current_workload),
          status = VALUES(status),
          entry_date = VALUES(entry_date),
          notes = VALUES(notes)`,
        [
          t.id,
          t.userId ?? null,
          t.code,
          t.name,
          t.gender || 'Masculino',
          t.birthDate || '',
          t.email || '',
          t.phone || '',
          t.departmentId || '',
          t.category || 'Docente',
          t.specialization || '',
          t.contractType || 'Tempo Integral',
          Number(t.workloadLimit ?? 16),
          Number(t.currentWorkload ?? 0),
          t.status || 'Ativo',
          t.entryDate || '',
          t.notes ?? null,
        ]
      );
    }

    if (actor.isGlobal) {
      await deleteMissingIdsAll(conn, 'teachers', list.map(t => t.id));
    } else {
      await deleteMissingIdsWithinScope(conn, 'teachers', Array.from(actor.departmentTeacherIds), list.map(t => t.id));
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function syncSubjectsResource(list: Subject[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para gerir disciplinas.');
  }
  if (!actor.isGlobal) {
    if (!actor.departmentId) {
      throw forbiddenError('Conta sem departamento associado.');
    }
    const unauthorized = list.some(
      s => s.departmentId !== actor.departmentId || !actor.departmentCourseIds.has(s.courseId)
    );
    if (unauthorized) {
      throw forbiddenError('Acesso negado: só pode gerir disciplinas do seu departamento e cursos.');
    }
  }

  const pool = await getMysqlPool();
  if (!pool) throw new Error('MySQL não configurado.');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await syncSubjectsTable(
      conn,
      list,
      actor.isGlobal,
      actor.isGlobal ? undefined : Array.from(actor.departmentSubjectIds)
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function syncClassesResource(list: ClassGroup[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para gerir turmas.');
  }
  if (!actor.isGlobal) {
    if (!actor.departmentId) {
      throw forbiddenError('Conta sem departamento associado.');
    }
    const unauthorized = list.some(c => !actor.departmentCourseIds.has(c.courseId));
    if (unauthorized) {
      throw forbiddenError('Acesso negado: só pode gerir turmas dos cursos do seu departamento.');
    }
  }

  const pool = await getMysqlPool();
  if (!pool) throw new Error('MySQL não configurado.');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const c of list) {
      await conn.execute(
        `INSERT INTO class_groups (
          id, course_id, code, name, year, semester, shift, student_count, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          course_id = VALUES(course_id),
          code = VALUES(code),
          name = VALUES(name),
          year = VALUES(year),
          semester = VALUES(semester),
          shift = VALUES(shift),
          student_count = VALUES(student_count),
          status = VALUES(status)`,
        [
          c.id,
          c.courseId,
          c.code,
          c.name,
          Number(c.year ?? 1),
          Number(c.semester ?? 1),
          c.shift || 'Manhã',
          Number(c.studentCount ?? 30),
          c.status || 'Ativo',
        ]
      );
    }

    if (actor.isGlobal) {
      await deleteMissingIdsAll(conn, 'class_groups', list.map(c => c.id));
    } else {
      await deleteMissingIdsWithinScope(conn, 'class_groups', Array.from(actor.departmentClassIds), list.map(c => c.id));
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function syncRoomsResource(list: Room[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para gerir salas.');
  }
  const pool = await getMysqlPool();
  if (!pool) throw new Error('MySQL não configurado.');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const r of list) {
      await conn.execute(
        `INSERT INTO rooms (
          id, code, name, building, floor, capacity, type, equipment_json, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          code = VALUES(code),
          name = VALUES(name),
          building = VALUES(building),
          floor = VALUES(floor),
          capacity = VALUES(capacity),
          type = VALUES(type),
          equipment_json = VALUES(equipment_json),
          status = VALUES(status)`,
        [
          r.id,
          r.code,
          r.name,
          r.building || '',
          r.floor || '',
          Number(r.capacity ?? 40),
          r.type || 'Sala normal',
          JSON.stringify(r.equipment || []),
          r.status || 'Disponível',
        ]
      );
    }
    await deleteMissingIdsAll(conn, 'rooms', list.map(r => r.id));
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function syncSchedulesResource(list: ScheduleItem[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para alterar horários letivos.');
  }

  const pool = await getMysqlPool();
  if (!pool) throw new Error('MySQL não configurado.');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let existingScopedIds: string[] = [];
    if (!actor.isGlobal) {
      if (!actor.departmentId) {
        throw forbiddenError('Conta sem departamento associado.');
      }

      const [existingRows] = await conn.query<RowDataPacket[]>('SELECT * FROM schedules');
      const existingSchedules = existingRows.map(mapScheduleRow);

      const belongsToDept = (s: ScheduleItem) =>
        actor.departmentSubjectIds.has(s.subjectId) ||
        actor.departmentClassIds.has(s.classId) ||
        actor.departmentTeacherIds.has(s.teacherId);

      existingScopedIds = existingSchedules.filter(belongsToDept).map(s => s.id);

      for (const s of list) {
        if (!belongsToDept(s)) {
          throw forbiddenError('Acesso negado: não pode criar ou editar horários de outro departamento.');
        }
      }
    }

    for (const s of list) {
      await conn.execute(
        `INSERT INTO schedules (
          id, academic_period_id, period_id, teacher_id, subject_id, class_id, room_id,
          day_of_week, start_time, end_time, lesson_type, notes, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          academic_period_id = VALUES(academic_period_id),
          period_id = VALUES(period_id),
          teacher_id = VALUES(teacher_id),
          subject_id = VALUES(subject_id),
          class_id = VALUES(class_id),
          room_id = VALUES(room_id),
          day_of_week = VALUES(day_of_week),
          start_time = VALUES(start_time),
          end_time = VALUES(end_time),
          lesson_type = VALUES(lesson_type),
          notes = VALUES(notes),
          status = VALUES(status),
          created_at = VALUES(created_at),
          updated_at = VALUES(updated_at)`,
        [
          s.id,
          s.academicPeriodId,
          s.periodId ?? null,
          s.teacherId,
          s.subjectId,
          s.classId,
          s.roomId,
          s.dayOfWeek,
          s.startTime,
          s.endTime,
          s.lessonType || 'Teórica',
          s.notes ?? null,
          s.status || 'Rascunho',
          s.createdAt || '',
          s.updatedAt || '',
        ]
      );
    }

    if (actor.isGlobal) {
      await deleteMissingIdsAll(conn, 'schedules', list.map(s => s.id));
    } else {
      await deleteMissingIdsWithinScope(conn, 'schedules', existingScopedIds, list.map(s => s.id));
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function syncAvailabilitiesResource(list: TeacherAvailability[], actor: ActorScope): Promise<void> {
  const pool = await getMysqlPool();
  if (!pool) throw new Error('MySQL não configurado.');

  if (!actor.isGlobal) {
    if (actor.isTeacher) {
      if (!actor.teacherId) throw forbiddenError('Conta docente sem identificador associado.');
      if (list.some(a => a.teacherId !== actor.teacherId)) {
        throw forbiddenError('Acesso negado: só pode alterar a sua própria disponibilidade.');
      }
    } else if (actor.isDirector || actor.isCoordinator) {
      if (!actor.departmentId) throw forbiddenError('Conta sem departamento associado.');
      if (list.some(a => !actor.departmentTeacherIds.has(a.teacherId))) {
        throw forbiddenError('Acesso negado: só pode gerir disponibilidades de docentes do seu departamento.');
      }
    } else {
      throw forbiddenError('Sem permissão.');
    }
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let existingScopedIds: string[] = [];
    if (!actor.isGlobal) {
      const [existingRows] = await conn.query<RowDataPacket[]>('SELECT id, teacher_id FROM teacher_availabilities');
      existingScopedIds = existingRows
        .filter(r => {
          const tid = String(r.teacher_id || '');
          return actor.isTeacher ? tid === actor.teacherId : actor.departmentTeacherIds.has(tid);
        })
        .map(r => String(r.id));
    }

    for (const a of list) {
      await conn.execute(
        `INSERT INTO teacher_availabilities (
          id, teacher_id, day_of_week, time_slot, status
        ) VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          teacher_id = VALUES(teacher_id),
          day_of_week = VALUES(day_of_week),
          time_slot = VALUES(time_slot),
          status = VALUES(status)`,
        [a.id, a.teacherId, a.dayOfWeek, a.timeSlot, a.status || 'Disponível']
      );
    }

    if (actor.isGlobal) {
      await deleteMissingIdsAll(conn, 'teacher_availabilities', list.map(a => a.id));
    } else {
      await deleteMissingIdsWithinScope(conn, 'teacher_availabilities', existingScopedIds, list.map(a => a.id));
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function syncChangeRequestsResource(list: ChangeRequest[], actor: ActorScope): Promise<void> {
  const pool = await getMysqlPool();
  if (!pool) throw new Error('MySQL não configurado.');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let existingScopedIds: string[] = [];
    if (!actor.isGlobal) {
      const [existingRows] = await conn.query<RowDataPacket[]>('SELECT id, teacher_id, status FROM change_requests');
      const existingStatusMap = new Map(existingRows.map(r => [String(r.id), String(r.status)]));

      if (actor.isTeacher) {
        if (!actor.teacherId) throw forbiddenError('Conta docente sem identificador associado.');
        for (const r of list) {
          if (r.teacherId !== actor.teacherId || r.requestedByUserId !== actor.user.id) {
            throw forbiddenError('Acesso negado: só pode gerir as suas próprias solicitações.');
          }
          const prevStatus = existingStatusMap.get(r.id);
          if (!prevStatus && r.status !== 'Pendente') {
            throw forbiddenError('Docentes não podem criar solicitações já aprovadas ou rejeitadas.');
          }
          if (prevStatus && r.status !== prevStatus) {
            throw forbiddenError('Docentes não podem aprovar ou rejeitar as suas próprias solicitações.');
          }
        }
        existingScopedIds = existingRows
          .filter(r => String(r.teacher_id || '') === actor.teacherId)
          .map(r => String(r.id));
      } else if (actor.isDirector || actor.isCoordinator) {
        if (!actor.departmentId) throw forbiddenError('Conta sem departamento associado.');
        if (list.some(r => !actor.departmentTeacherIds.has(r.teacherId))) {
          throw forbiddenError('Acesso negado: só pode gerir solicitações do seu departamento.');
        }
        existingScopedIds = existingRows
          .filter(r => actor.departmentTeacherIds.has(String(r.teacher_id || '')))
          .map(r => String(r.id));
      } else {
        throw forbiddenError('Sem permissão.');
      }
    }

    for (const r of list) {
      await conn.execute(
        `INSERT INTO change_requests (
          id, schedule_id, requested_by_user_id, requested_by_name, teacher_id,
          current_schedule_info_json, new_day_of_week, new_start_time, new_end_time,
          new_room_id, reason, status, reviewed_by, review_comment, created_at, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          schedule_id = VALUES(schedule_id),
          requested_by_user_id = VALUES(requested_by_user_id),
          requested_by_name = VALUES(requested_by_name),
          teacher_id = VALUES(teacher_id),
          current_schedule_info_json = VALUES(current_schedule_info_json),
          new_day_of_week = VALUES(new_day_of_week),
          new_start_time = VALUES(new_start_time),
          new_end_time = VALUES(new_end_time),
          new_room_id = VALUES(new_room_id),
          reason = VALUES(reason),
          status = VALUES(status),
          reviewed_by = VALUES(reviewed_by),
          review_comment = VALUES(review_comment),
          created_at = VALUES(created_at),
          reviewed_at = VALUES(reviewed_at)`,
        [
          r.id,
          r.scheduleId,
          r.requestedByUserId,
          r.requestedByName,
          r.teacherId,
          JSON.stringify(r.currentScheduleInfo || {}),
          r.newDayOfWeek,
          r.newStartTime,
          r.newEndTime,
          r.newRoomId ?? null,
          r.reason || '',
          r.status || 'Pendente',
          r.reviewedBy ?? null,
          r.reviewComment ?? null,
          r.createdAt || '',
          r.reviewedAt ?? null,
        ]
      );
    }

    if (actor.isGlobal) {
      await deleteMissingIdsAll(conn, 'change_requests', list.map(r => r.id));
    } else {
      await deleteMissingIdsWithinScope(conn, 'change_requests', existingScopedIds, list.map(r => r.id));
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function syncNotificationsResource(list: NotificationItem[], actor: ActorScope): Promise<void> {
  const pool = await getMysqlPool();
  if (!pool) throw new Error('MySQL não configurado.');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (actor.isGlobal) {
      for (const n of list) {
        await conn.execute(
          `INSERT INTO notifications (
            id, user_id, title, message, type, is_read, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            user_id = VALUES(user_id),
            title = VALUES(title),
            message = VALUES(message),
            type = VALUES(type),
            is_read = VALUES(is_read),
            created_at = VALUES(created_at)`,
          [n.id, n.userId ?? null, n.title, n.message, n.type || 'info', n.read ? 1 : 0, n.createdAt || '']
        );
      }
      await deleteMissingIdsAll(conn, 'notifications', list.map(n => n.id));
    } else {
      // Non-global users can only upsert notifications for themselves (or broadcast targets) without deleting other users' notifications
      const allowedList = list.filter(n => !n.userId || n.userId === actor.user.id);
      for (const n of allowedList) {
        await conn.execute(
          `INSERT INTO notifications (
            id, user_id, title, message, type, is_read, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            is_read = VALUES(is_read)`,
          [n.id, n.userId ?? actor.user.id, n.title, n.message, n.type || 'info', n.read ? 1 : 0, n.createdAt || '']
        );
      }
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function syncAuditLogsResource(list: AuditLog[], actor: ActorScope): Promise<void> {
  const pool = await getMysqlPool();
  if (!pool) throw new Error('MySQL não configurado.');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (actor.isGlobal) {
      for (const a of list) {
        await conn.execute(
          `INSERT INTO audit_logs (
            id, user_id, user_name, user_role, action, entity, entity_type,
            entity_id, details, old_data, new_data, previous_values_json, new_values_json, timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            details = VALUES(details),
            timestamp = VALUES(timestamp)`,
          [
            a.id,
            a.userId,
            a.userName,
            a.userRole,
            a.action,
            a.entity ?? null,
            a.entityType ?? null,
            a.entityId,
            a.details ?? null,
            a.oldData ?? null,
            a.newData ?? null,
            a.previousValues !== undefined ? JSON.stringify(a.previousValues) : null,
            a.newValues !== undefined ? JSON.stringify(a.newValues) : null,
            a.timestamp || '',
          ]
        );
      }
      await deleteMissingIdsAll(conn, 'audit_logs', list.map(a => a.id));
    } else {
      // Non-global staff can only append audit logs stamped with their own authenticated identity
      for (const a of list) {
        if (a.userId !== actor.user.id) continue;
        await conn.execute(
          `INSERT IGNORE INTO audit_logs (
            id, user_id, user_name, user_role, action, entity, entity_type,
            entity_id, details, old_data, new_data, previous_values_json, new_values_json, timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            a.id,
            actor.user.id,
            actor.user.name,
            actor.user.role,
            a.action,
            a.entity ?? null,
            a.entityType ?? null,
            a.entityId,
            a.details ?? null,
            a.oldData ?? null,
            a.newData ?? null,
            a.previousValues !== undefined ? JSON.stringify(a.previousValues) : null,
            a.newValues !== undefined ? JSON.stringify(a.newValues) : null,
            a.timestamp || '',
          ]
        );
      }
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}
