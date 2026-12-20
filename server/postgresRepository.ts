import { and, count, eq, inArray, isNotNull, notInArray, sql } from 'drizzle-orm';
import { db, isSqlConfigured } from '../src/db/index.ts';
import {
  academicPeriods,
  auditLogs,
  changeRequests,
  classGroups,
  courses,
  departments,
  notifications,
  rooms,
  schedules,
  subjects,
  teacherAvailabilities,
  teachers,
  users,
} from '../src/db/schema.ts';
import { hashPassword, verifyPassword } from './authUtils.ts';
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

export const ADMIN_INSTITUTIONAL_EMAIL = 'borgesjuniorj4@gmail.com';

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

type DbExecutor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

function forbiddenError(message: string): Error {
  const err = new Error(message);
  (err as { statusCode?: number }).statusCode = 403;
  return err;
}

function conflictError(message: string): Error {
  const err = new Error(message);
  (err as { statusCode?: number }).statusCode = 409;
  return err;
}

function sanitizeDbError(context: string, error: unknown): Error {
  const status = (error as { statusCode?: number })?.statusCode;
  if (status && status < 500) {
    return error instanceof Error ? error : new Error(String(error));
  }
  console.error(`[SQL] ${context}:`, error);
  const sanitized = new Error('Ocorreu um erro ao processar os dados na base de dados. Tente novamente.', {
    cause: error,
  });
  (sanitized as { statusCode?: number }).statusCode = 500;
  return sanitized;
}

function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function mapUserRow(row: typeof users.$inferSelect): User {
  return {
    id: row.id,
    username: row.username ?? undefined,
    name: row.name,
    email: row.email,
    role: row.role as User['role'],
    roleTitle: row.roleTitle || '',
    status: (row.status || 'Ativo') as User['status'],
    birthDate: row.birthDate ?? undefined,
    registeredAt: row.registeredAt ?? undefined,
    avatarUrl: row.avatarUrl ?? undefined,
    teacherId: row.teacherId ?? undefined,
    classId: row.classId ?? undefined,
    departmentId: row.departmentId ?? undefined,
    courseId: row.courseId ?? undefined,
    academicYearNumber: row.academicYearNumber ?? undefined,
    appointedBy: row.appointedBy ?? undefined,
    appointedAt: row.appointedAt ?? undefined,
  };
}

function mapDepartmentRow(row: typeof departments.$inferSelect): Department {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description || '',
    manager: row.manager || '',
    director: row.director ?? undefined,
    directorId: row.directorId ?? undefined,
    directorEmail: row.directorEmail ?? undefined,
    appointedBy: row.appointedBy ?? undefined,
    appointedAt: row.appointedAt ?? undefined,
    status: (row.status || 'Ativo') as Department['status'],
  };
}

function mapTeacherRow(row: typeof teachers.$inferSelect): Teacher {
  return {
    id: row.id,
    userId: row.userId ?? undefined,
    code: row.code,
    name: row.name,
    gender: (row.gender || 'Masculino') as Teacher['gender'],
    birthDate: row.birthDate || '',
    email: row.email || '',
    phone: row.phone || '',
    departmentId: row.departmentId || '',
    category: row.category || 'Docente',
    specialization: row.specialization || '',
    contractType: (row.contractType || 'Tempo Integral') as Teacher['contractType'],
    workloadLimit: Number(row.workloadLimit ?? 16),
    currentWorkload: Number(row.currentWorkload ?? 0),
    status: (row.status || 'Ativo') as Teacher['status'],
    entryDate: row.entryDate || '',
    notes: row.notes ?? undefined,
  };
}

function mapCourseRow(row: typeof courses.$inferSelect): Course {
  return {
    id: row.id,
    departmentId: row.departmentId,
    code: row.code,
    name: row.name,
    degree: (row.degree || 'Licenciatura') as Course['degree'],
    duration: row.duration || '4 Anos',
    semesterCount: Number(row.semesterCount ?? 8),
    coordinator: row.coordinator ?? undefined,
    coordinatorId: row.coordinatorId ?? undefined,
    coordinatorEmail: row.coordinatorEmail ?? undefined,
    appointedBy: row.appointedBy ?? undefined,
    appointedAt: row.appointedAt ?? undefined,
    status: (row.status || 'Ativo') as Course['status'],
  };
}

function mapSubjectRow(row: typeof subjects.$inferSelect): Subject {
  return {
    id: row.id,
    courseId: row.courseId,
    departmentId: row.departmentId,
    code: row.code,
    name: row.name,
    description: row.description || '',
    credits: Number(row.credits ?? 4),
    weeklyHours: Number(row.weeklyHours ?? 4),
    semester: Number(row.semester ?? 1),
    type: (row.type || 'Obrigatória') as Subject['type'],
    status: (row.status || 'Ativo') as Subject['status'],
  };
}

function mapClassRow(row: typeof classGroups.$inferSelect): ClassGroup {
  return {
    id: row.id,
    courseId: row.courseId,
    code: row.code,
    name: row.name,
    year: Number(row.year ?? 1),
    semester: Number(row.semester ?? 1),
    shift: (row.shift || 'Manhã') as ClassGroup['shift'],
    studentCount: Number(row.studentCount ?? 30),
    status: (row.status || 'Ativo') as ClassGroup['status'],
  };
}

function mapRoomRow(row: typeof rooms.$inferSelect): Room {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    building: row.building || '',
    floor: row.floor || '',
    capacity: Number(row.capacity ?? 40),
    type: (row.type || 'Sala normal') as Room['type'],
    equipment: Array.isArray(row.equipment) ? row.equipment : [],
    status: (row.status || 'Disponível') as Room['status'],
  };
}

function mapPeriodRow(row: typeof academicPeriods.$inferSelect): AcademicPeriod {
  return {
    id: row.id,
    academicYear: row.academicYear,
    semester: row.semester,
    startDate: row.startDate,
    endDate: row.endDate,
    isCurrent: Boolean(row.isCurrent),
    status: (row.status || 'Ativo') as AcademicPeriod['status'],
    weeksCount: row.weeksCount ?? undefined,
    description: row.description ?? undefined,
  };
}

function mapAvailabilityRow(row: typeof teacherAvailabilities.$inferSelect): TeacherAvailability {
  return {
    id: row.id,
    teacherId: row.teacherId,
    dayOfWeek: row.dayOfWeek as TeacherAvailability['dayOfWeek'],
    timeSlot: row.timeSlot,
    status: (row.status || 'Disponível') as TeacherAvailability['status'],
  };
}

function mapScheduleRow(row: typeof schedules.$inferSelect): ScheduleItem {
  return {
    id: row.id,
    academicPeriodId: row.academicPeriodId,
    periodId: row.periodId ?? undefined,
    teacherId: row.teacherId,
    subjectId: row.subjectId,
    classId: row.classId,
    roomId: row.roomId,
    dayOfWeek: row.dayOfWeek as ScheduleItem['dayOfWeek'],
    startTime: row.startTime,
    endTime: row.endTime,
    lessonType: (row.lessonType || 'Teórica') as ScheduleItem['lessonType'],
    notes: row.notes ?? undefined,
    status: (row.status || 'Rascunho') as ScheduleItem['status'],
    createdAt: row.createdAt || '',
    updatedAt: row.updatedAt || '',
  };
}

function mapChangeRequestRow(row: typeof changeRequests.$inferSelect): ChangeRequest {
  const info =
    row.currentScheduleInfo && typeof row.currentScheduleInfo === 'object'
      ? (row.currentScheduleInfo as ChangeRequest['currentScheduleInfo'])
      : {
          subjectName: '',
          className: '',
          dayOfWeek: 'Segunda' as const,
          startTime: '07:00',
          endTime: '07:45',
          roomName: '',
        };
  return {
    id: row.id,
    scheduleId: row.scheduleId,
    requestedByUserId: row.requestedByUserId,
    requestedByName: row.requestedByName,
    teacherId: row.teacherId,
    currentScheduleInfo: info,
    newDayOfWeek: row.newDayOfWeek as ChangeRequest['newDayOfWeek'],
    newStartTime: row.newStartTime,
    newEndTime: row.newEndTime,
    newRoomId: row.newRoomId ?? undefined,
    reason: row.reason || '',
    status: (row.status || 'Pendente') as ChangeRequest['status'],
    reviewedBy: row.reviewedBy ?? undefined,
    reviewComment: row.reviewComment ?? undefined,
    createdAt: row.createdAt || '',
    reviewedAt: row.reviewedAt ?? undefined,
  };
}

function mapNotificationRow(row: typeof notifications.$inferSelect): NotificationItem {
  return {
    id: row.id,
    userId: row.userId ?? undefined,
    title: row.title,
    message: row.message,
    type: (row.type || 'info') as NotificationItem['type'],
    read: Boolean(row.isRead),
    createdAt: row.createdAt || '',
  };
}

function mapAuditRow(row: typeof auditLogs.$inferSelect): AuditLog {
  return {
    id: row.id,
    userId: row.userId,
    userName: row.userName,
    userRole: row.userRole,
    action: row.action,
    entity: row.entity ?? undefined,
    entityType: row.entityType ?? undefined,
    entityId: row.entityId,
    details: row.details ?? undefined,
    oldData: row.oldData ?? undefined,
    newData: row.newData ?? undefined,
    previousValues: (row.previousValues ?? undefined) as Record<string, unknown> | undefined,
    newValues: (row.newValues ?? undefined) as Record<string, unknown> | undefined,
    timestamp: row.timestamp || '',
  };
}

async function upsertUserRow(tx: DbExecutor, u: User, explicitHash?: string): Promise<void> {
  const normalizedEmail =
    u.role === 'admin' && (u.id === 'usr-admin' || !u.email || u.email.trim().toLowerCase() === 'admin@instituicao.edu')
      ? ADMIN_INSTITUTIONAL_EMAIL
      : (u.email || '').trim().toLowerCase();

  let finalHash: string | null = explicitHash ?? null;
  if (!finalHash && typeof u.password === 'string' && u.password.trim().length > 0) {
    finalHash = hashPassword(u.password.trim());
  }

  await tx
    .insert(users)
    .values({
      id: u.id,
      username: u.username ?? null,
      name: u.name,
      email: normalizedEmail,
      role: u.role,
      roleTitle: u.roleTitle || '',
      status: u.status || 'Ativo',
      passwordHash: finalHash,
      birthDate: u.birthDate ?? null,
      registeredAt: u.registeredAt ?? null,
      avatarUrl: u.avatarUrl ?? null,
      teacherId: u.teacherId ?? null,
      classId: u.classId ?? null,
      departmentId: u.departmentId ?? null,
      courseId: u.courseId ?? null,
      academicYearNumber: u.academicYearNumber ?? null,
      appointedBy: u.appointedBy ?? null,
      appointedAt: u.appointedAt ?? null,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: users.id,
      set: {
        username: sql`excluded.username`,
        name: sql`excluded.name`,
        email: sql`excluded.email`,
        role: sql`excluded.role`,
        roleTitle: sql`excluded.role_title`,
        status: sql`excluded.status`,
        passwordHash: sql`COALESCE(excluded.password_hash, ${users.passwordHash})`,
        birthDate: sql`excluded.birth_date`,
        registeredAt: sql`excluded.registered_at`,
        avatarUrl: sql`excluded.avatar_url`,
        teacherId: sql`excluded.teacher_id`,
        classId: sql`excluded.class_id`,
        departmentId: sql`excluded.department_id`,
        courseId: sql`excluded.course_id`,
        academicYearNumber: sql`excluded.academic_year_number`,
        appointedBy: sql`excluded.appointed_by`,
        appointedAt: sql`excluded.appointed_at`,
        updatedAt: new Date(),
      },
    });
}

async function syncDepartmentsTx(tx: DbExecutor, list: Department[]): Promise<void> {
  for (const d of list) {
    await tx
      .insert(departments)
      .values({
        id: d.id,
        code: d.code,
        name: d.name,
        description: d.description || '',
        manager: d.manager || '',
        director: d.director ?? null,
        directorId: d.directorId ?? null,
        directorEmail: d.directorEmail ?? null,
        appointedBy: d.appointedBy ?? null,
        appointedAt: d.appointedAt ?? null,
        status: d.status || 'Ativo',
      })
      .onConflictDoUpdate({
        target: departments.id,
        set: {
          code: sql`excluded.code`,
          name: sql`excluded.name`,
          description: sql`excluded.description`,
          manager: sql`excluded.manager`,
          director: sql`excluded.director`,
          directorId: sql`excluded.director_id`,
          directorEmail: sql`excluded.director_email`,
          appointedBy: sql`excluded.appointed_by`,
          appointedAt: sql`excluded.appointed_at`,
          status: sql`excluded.status`,
        },
      });
  }
  const keepIds = list.map((d) => d.id);
  if (keepIds.length === 0) {
    await tx.delete(departments);
  } else {
    await tx.delete(departments).where(notInArray(departments.id, keepIds));
  }
}

async function syncCoursesTx(
  tx: DbExecutor,
  list: Course[],
  deleteAllMissing = true,
  existingScopedIds?: string[]
): Promise<void> {
  for (const c of list) {
    await tx
      .insert(courses)
      .values({
        id: c.id,
        departmentId: c.departmentId,
        code: c.code,
        name: c.name,
        degree: c.degree || 'Licenciatura',
        duration: c.duration || '4 Anos',
        semesterCount: Number(c.semesterCount ?? 8),
        coordinator: c.coordinator ?? null,
        coordinatorId: c.coordinatorId ?? null,
        coordinatorEmail: c.coordinatorEmail ?? null,
        appointedBy: c.appointedBy ?? null,
        appointedAt: c.appointedAt ?? null,
        status: c.status || 'Ativo',
      })
      .onConflictDoUpdate({
        target: courses.id,
        set: {
          departmentId: sql`excluded.department_id`,
          code: sql`excluded.code`,
          name: sql`excluded.name`,
          degree: sql`excluded.degree`,
          duration: sql`excluded.duration`,
          semesterCount: sql`excluded.semester_count`,
          coordinator: sql`excluded.coordinator`,
          coordinatorId: sql`excluded.coordinator_id`,
          coordinatorEmail: sql`excluded.coordinator_email`,
          appointedBy: sql`excluded.appointed_by`,
          appointedAt: sql`excluded.appointed_at`,
          status: sql`excluded.status`,
        },
      });
  }
  const keepIds = list.map((c) => c.id);
  if (deleteAllMissing) {
    if (keepIds.length === 0) {
      await tx.delete(courses);
    } else {
      await tx.delete(courses).where(notInArray(courses.id, keepIds));
    }
  } else if (existingScopedIds) {
    const keepSet = new Set(keepIds);
    const toDelete = existingScopedIds.filter((id) => !keepSet.has(id));
    if (toDelete.length > 0) {
      await tx.delete(courses).where(inArray(courses.id, toDelete));
    }
  }
}

async function syncSubjectsTx(
  tx: DbExecutor,
  list: Subject[],
  deleteAllMissing = true,
  existingScopedIds?: string[]
): Promise<void> {
  for (const s of list) {
    await tx
      .insert(subjects)
      .values({
        id: s.id,
        courseId: s.courseId,
        departmentId: s.departmentId,
        code: s.code,
        name: s.name,
        description: s.description || '',
        credits: Number(s.credits ?? 4),
        weeklyHours: Number(s.weeklyHours ?? 4),
        semester: Number(s.semester ?? 1),
        type: s.type || 'Obrigatória',
        status: s.status || 'Ativo',
      })
      .onConflictDoUpdate({
        target: subjects.id,
        set: {
          courseId: sql`excluded.course_id`,
          departmentId: sql`excluded.department_id`,
          code: sql`excluded.code`,
          name: sql`excluded.name`,
          description: sql`excluded.description`,
          credits: sql`excluded.credits`,
          weeklyHours: sql`excluded.weekly_hours`,
          semester: sql`excluded.semester`,
          type: sql`excluded.type`,
          status: sql`excluded.status`,
        },
      });
  }
  const keepIds = list.map((s) => s.id);
  if (deleteAllMissing) {
    if (keepIds.length === 0) {
      await tx.delete(subjects);
    } else {
      await tx.delete(subjects).where(notInArray(subjects.id, keepIds));
    }
  } else if (existingScopedIds) {
    const keepSet = new Set(keepIds);
    const toDelete = existingScopedIds.filter((id) => !keepSet.has(id));
    if (toDelete.length > 0) {
      await tx.delete(subjects).where(inArray(subjects.id, toDelete));
    }
  }
}

async function syncPeriodsTx(tx: DbExecutor, list: AcademicPeriod[]): Promise<void> {
  for (const p of list) {
    await tx
      .insert(academicPeriods)
      .values({
        id: p.id,
        academicYear: p.academicYear,
        semester: p.semester,
        startDate: p.startDate,
        endDate: p.endDate,
        isCurrent: Boolean(p.isCurrent),
        status: p.status || 'Ativo',
        weeksCount: p.weeksCount ?? null,
        description: p.description ?? null,
      })
      .onConflictDoUpdate({
        target: academicPeriods.id,
        set: {
          academicYear: sql`excluded.academic_year`,
          semester: sql`excluded.semester`,
          startDate: sql`excluded.start_date`,
          endDate: sql`excluded.end_date`,
          isCurrent: sql`excluded.is_current`,
          status: sql`excluded.status`,
          weeksCount: sql`excluded.weeks_count`,
          description: sql`excluded.description`,
        },
      });
  }
  const keepIds = list.map((p) => p.id);
  if (keepIds.length === 0) {
    await tx.delete(academicPeriods);
  } else {
    await tx.delete(academicPeriods).where(notInArray(academicPeriods.id, keepIds));
  }
}

export async function getSqlHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  needsBootstrap: boolean;
}> {
  if (!isSqlConfigured()) {
    return { configured: false, connected: false, needsBootstrap: false };
  }
  try {
    const [row] = await db.select({ cnt: count() }).from(users);
    return {
      configured: true,
      connected: true,
      needsBootstrap: Number(row?.cnt ?? 0) === 0,
    };
  } catch (err) {
    console.error('[SQL] Health query failed:', err);
    return { configured: true, connected: false, needsBootstrap: false };
  }
}

export async function hasAnySqlUsers(): Promise<boolean> {
  try {
    const [row] = await db.select({ cnt: count() }).from(users);
    return Number(row?.cnt ?? 0) > 0;
  } catch (err) {
    throw sanitizeDbError('hasAnySqlUsers', err);
  }
}

export async function bootstrapInitialAdminInSql(
  adminPassword: string,
  initialSeed?: Partial<AppStatePayload>
): Promise<{ user: User }> {
  const trimmedPass = adminPassword.trim();
  if (trimmedPass.length < 6) {
    const err = new Error('A senha do administrador deve ter pelo menos 6 caracteres.');
    (err as { statusCode?: number }).statusCode = 400;
    throw err;
  }

  try {
    return await db.transaction(async (tx) => {
      // Lock users table briefly so concurrent first-run setups cannot race
      await tx.execute(sql`LOCK TABLE users IN EXCLUSIVE MODE`);
      const [cntRow] = await tx.select({ cnt: count() }).from(users);
      if (Number(cntRow?.cnt ?? 0) > 0) {
        throw conflictError('O administrador inicial já foi configurado na base de dados.');
      }

      const adminUser: User = {
        id: 'usr-admin',
        username: 'admin',
        name: 'Borges Junior',
        email: ADMIN_INSTITUTIONAL_EMAIL,
        role: 'admin',
        roleTitle: 'Administrador do Sistema',
        status: 'Ativo',
        registeredAt: new Date().toISOString().slice(0, 10),
      };

      const adminHash = hashPassword(trimmedPass);
      await upsertUserRow(tx, adminUser, adminHash);

      if (initialSeed?.departments?.length) {
        await syncDepartmentsTx(tx, initialSeed.departments);
      }
      if (initialSeed?.courses?.length) {
        await syncCoursesTx(tx, initialSeed.courses);
      }
      if (initialSeed?.subjects?.length) {
        await syncSubjectsTx(tx, initialSeed.subjects);
      }
      if (initialSeed?.periods?.length) {
        await syncPeriodsTx(tx, initialSeed.periods);
      }

      return { user: adminUser };
    });
  } catch (err) {
    throw sanitizeDbError('bootstrapInitialAdminInSql', err);
  }
}

export async function authenticateSqlUser(
  identifier: string,
  password: string
): Promise<{ user: User | null; error?: string }> {
  try {
    const rawId = identifier.trim();
    const cleanIdentifier = rawId.toLowerCase();
    const normIdentifier = normalizeText(rawId);

    const [userRows, teacherRows, deptRows, courseRows] = await Promise.all([
      db.select().from(users),
      db.select().from(teachers),
      db.select().from(departments),
      db.select().from(courses),
    ]);

    const mappedTeachers = teacherRows.map(mapTeacherRow);
    const mappedDepts = deptRows.map(mapDepartmentRow);
    const mappedCourses = courseRows.map(mapCourseRow);
    const teacherIdMap = new Map(mappedTeachers.map((t) => [t.id.toLowerCase(), t]));
    const teacherCodeMap = new Map(mappedTeachers.map((t) => [(t.code || '').toLowerCase(), t]));

    const candidateRows = userRows.filter((row) => {
      if (row.role === 'estudante') return false;
      const uUsername = (row.username || '').toLowerCase().trim();
      const uEmail = (row.email || '').toLowerCase().trim();
      const uEmailPrefix = uEmail.split('@')[0];
      const uId = row.id.toLowerCase().trim();
      const uIdShort = uId.replace(/^usr-/, '');
      const uNameNorm = normalizeText(row.name || '');

      if (uUsername && uUsername === cleanIdentifier) return true;
      if (uEmail === cleanIdentifier || uEmailPrefix === cleanIdentifier) return true;
      if (
        cleanIdentifier === ADMIN_INSTITUTIONAL_EMAIL &&
        (uEmail === 'admin@instituicao.edu' || row.role === 'admin')
      ) {
        return true;
      }
      if (uId === cleanIdentifier || uIdShort === cleanIdentifier) return true;
      if (uNameNorm === normIdentifier) return true;

      if (row.teacherId) {
        const tId = row.teacherId.toLowerCase();
        if (tId === cleanIdentifier) return true;
        const linkedTeacher = teacherIdMap.get(tId);
        if (linkedTeacher) {
          if (linkedTeacher.code && linkedTeacher.code.toLowerCase() === cleanIdentifier) return true;
          if (linkedTeacher.email && linkedTeacher.email.toLowerCase() === cleanIdentifier) return true;
          if (normalizeText(linkedTeacher.name) === normIdentifier) return true;
        }
      }

      const teacherByCode = teacherCodeMap.get(cleanIdentifier);
      if (
        teacherByCode &&
        (teacherByCode.id === row.teacherId ||
          teacherByCode.userId === row.id ||
          teacherByCode.email.toLowerCase() === cleanIdentifier)
      ) {
        return true;
      }

      return false;
    });

    if (candidateRows.length === 0) {
      return { user: null, error: 'Credenciais inválidas. Verifique os seus dados de acesso.' };
    }

    const rolePriority: Record<string, number> = {
      admin: 5,
      gestor: 4,
      diretor: 3,
      coordenador: 2,
      docente: 1,
      estudante: 0,
    };

    const sortedCandidates = [...candidateRows].sort((a, b) => {
      const aActive = (a.status || 'Ativo') === 'Ativo' ? 1 : 0;
      const bActive = (b.status || 'Ativo') === 'Ativo' ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;

      const aRole = rolePriority[a.role] ?? 0;
      const bRole = rolePriority[b.role] ?? 0;
      if (aRole !== bRole) return bRole - aRole;

      const aHasValidTeacher = !a.teacherId || teacherIdMap.has(a.teacherId.toLowerCase()) ? 1 : 0;
      const bHasValidTeacher = !b.teacherId || teacherIdMap.has(b.teacherId.toLowerCase()) ? 1 : 0;
      if (aHasValidTeacher !== bHasValidTeacher) return bHasValidTeacher - aHasValidTeacher;

      const aTime = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const bTime = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return bTime - aTime;
    });

    const activeCandidates = sortedCandidates.filter((row) => (row.status || 'Ativo') === 'Ativo');
    if (activeCandidates.length === 0) {
      const inactiveUser = mapUserRow(sortedCandidates[0]);
      return {
        user: null,
        error: `A conta encontra-se ${inactiveUser.status.toLowerCase()}. Contacte o Administrador.`,
      };
    }

    const cleanPassword = password.trim();
    const validMatch = activeCandidates.find((row) => verifyPassword(cleanPassword, row.passwordHash));
    if (!validMatch) {
      return { user: null, error: 'Credenciais inválidas. Verifique a sua senha.' };
    }

    return {
      user: reconcileUserLeadershipRole(
        mapUserRow(validMatch),
        mappedDepts,
        mappedCourses,
        mappedTeachers
      ),
    };
  } catch (err) {
    throw sanitizeDbError('authenticateSqlUser', err);
  }
}

function reconcileUserLeadershipRole(
  user: User,
  mappedDepts: Department[],
  mappedCourses: Course[],
  mappedTeachers: Teacher[]
): User {
  // Never downgrade global managers or alter students
  if (user.role === 'admin' || user.role === 'gestor' || user.role === 'estudante') {
    return user;
  }

  const matchedTeacher =
    (user.teacherId ? mappedTeachers.find((t) => t.id === user.teacherId) : undefined) ||
    mappedTeachers.find(
      (t) =>
        (t.userId && t.userId === user.id) ||
        (t.email && user.email && t.email.toLowerCase() === user.email.toLowerCase())
    );

  const matchIds = new Set(
    [user.teacherId, matchedTeacher?.id, user.id].filter(Boolean) as string[]
  );
  const emails = new Set(
    [user.email, matchedTeacher?.email]
      .filter((e): e is string => Boolean(e && e.trim()))
      .map((e) => e.trim().toLowerCase())
  );

  const directedDept = mappedDepts.find(
    (d) =>
      (d.directorId && matchIds.has(d.directorId)) ||
      (d.directorEmail && emails.has(d.directorEmail.trim().toLowerCase()))
  );

  if (directedDept) {
    return {
      ...user,
      role: 'diretor',
      departmentId: directedDept.id,
      teacherId: user.teacherId || matchedTeacher?.id,
      roleTitle:
        user.role === 'diretor' && user.roleTitle
          ? user.roleTitle
          : `Diretor do ${directedDept.name}`,
    };
  }

  const coordinatedCourse = mappedCourses.find(
    (c) =>
      (c.coordinatorId && matchIds.has(c.coordinatorId)) ||
      (c.coordinatorEmail && emails.has(c.coordinatorEmail.trim().toLowerCase()))
  );

  if (coordinatedCourse) {
    return {
      ...user,
      role: 'coordenador',
      departmentId: coordinatedCourse.departmentId,
      courseId: coordinatedCourse.id,
      teacherId: user.teacherId || matchedTeacher?.id,
      roleTitle:
        user.role === 'coordenador' && user.roleTitle
          ? user.roleTitle
          : `Coordenador do Curso ${coordinatedCourse.name}`,
    };
  }

  return user;
}

async function reconcileCourseCoordinatorsInDbTx(
  tx: DbExecutor,
  scopeDepartmentId?: string
): Promise<void> {
  const [courseRows, teacherRows, userRows] = await Promise.all([
    scopeDepartmentId
      ? tx.select().from(courses).where(eq(courses.departmentId, scopeDepartmentId))
      : tx.select().from(courses),
    scopeDepartmentId
      ? tx.select().from(teachers).where(eq(teachers.departmentId, scopeDepartmentId))
      : tx.select().from(teachers),
    scopeDepartmentId
      ? tx.select().from(users).where(eq(users.departmentId, scopeDepartmentId))
      : tx.select().from(users),
  ]);

  const mappedCourses = courseRows.map(mapCourseRow);
  const mappedTeachers = teacherRows.map(mapTeacherRow);
  const mappedUsers = userRows.map(mapUserRow);

  const promotedUserIds = new Set<string>();

  for (const c of mappedCourses) {
    const coordId = (c.coordinatorId || '').trim();
    const coordEmail = (c.coordinatorEmail || '').trim().toLowerCase();
    if (!coordId && !coordEmail) continue;

    const matchedTeacher =
      (coordId ? mappedTeachers.find((t) => t.id === coordId && t.departmentId === c.departmentId) : undefined) ||
      (coordEmail
        ? mappedTeachers.find((t) => t.departmentId === c.departmentId && t.email.trim().toLowerCase() === coordEmail)
        : undefined);

    // Fix stale coordinator_id on the course row if resolved via email
    if (matchedTeacher && matchedTeacher.id !== c.coordinatorId) {
      await tx
        .update(courses)
        .set({ coordinatorId: matchedTeacher.id })
        .where(eq(courses.id, c.id));
    }

    const matchUserIds = new Set(
      [coordId, matchedTeacher?.id, matchedTeacher?.userId].filter(Boolean) as string[]
    );

    const matchedUser =
      mappedUsers.find(
        (u) =>
          u.departmentId === c.departmentId &&
          (matchUserIds.has(u.id) || (u.teacherId && matchUserIds.has(u.teacherId)))
      ) ||
      (coordEmail
        ? mappedUsers.find(
            (u) =>
              u.departmentId === c.departmentId &&
              u.email.trim().toLowerCase() === coordEmail
          )
        : undefined);

    if (!matchedUser) continue;
    // Never downgrade admin, gestor, or diretor
    if (matchedUser.role !== 'docente' && matchedUser.role !== 'coordenador') continue;

    promotedUserIds.add(matchedUser.id);
    const nextRoleTitle = `Coordenador do Curso ${c.name}`;
    if (
      matchedUser.role !== 'coordenador' ||
      matchedUser.courseId !== c.id ||
      matchedUser.departmentId !== c.departmentId ||
      matchedUser.roleTitle !== nextRoleTitle ||
      (matchedTeacher && matchedUser.teacherId !== matchedTeacher.id)
    ) {
      await tx
        .update(users)
        .set({
          role: 'coordenador',
          courseId: c.id,
          departmentId: c.departmentId,
          teacherId: matchedTeacher?.id ?? matchedUser.teacherId ?? null,
          roleTitle: nextRoleTitle,
          updatedAt: new Date(),
        })
        .where(eq(users.id, matchedUser.id));
    }
  }

  // Demote coordinators in scope who are no longer assigned to any course
  for (const u of mappedUsers) {
    if (u.role !== 'coordenador') continue;
    if (promotedUserIds.has(u.id)) continue;
    const matchedTeacher =
      (u.teacherId ? mappedTeachers.find((t) => t.id === u.teacherId) : undefined) ||
      mappedTeachers.find((t) => t.userId === u.id);
    await tx
      .update(users)
      .set({
        role: 'docente',
        courseId: null,
        roleTitle: matchedTeacher?.category || 'Docente',
        updatedAt: new Date(),
      })
      .where(eq(users.id, u.id));
  }
}

async function reconcileDepartmentDirectorsInDbTx(tx: DbExecutor): Promise<void> {
  const [deptRows, teacherRows, userRows] = await Promise.all([
    tx.select().from(departments),
    tx.select().from(teachers),
    tx.select().from(users),
  ]);

  const mappedDepts = deptRows.map(mapDepartmentRow);
  const mappedTeachers = teacherRows.map(mapTeacherRow);
  const mappedUsers = userRows.map(mapUserRow);

  for (const d of mappedDepts) {
    const dirId = (d.directorId || '').trim();
    const dirEmail = (d.directorEmail || '').trim().toLowerCase();
    if (!dirId && !dirEmail) continue;

    const matchedTeacher =
      (dirId ? mappedTeachers.find((t) => t.id === dirId) : undefined) ||
      (dirEmail ? mappedTeachers.find((t) => t.email.trim().toLowerCase() === dirEmail) : undefined);

    if (matchedTeacher && matchedTeacher.id !== d.directorId) {
      await tx
        .update(departments)
        .set({ directorId: matchedTeacher.id })
        .where(eq(departments.id, d.id));
    }

    const matchUserIds = new Set(
      [dirId, matchedTeacher?.id, matchedTeacher?.userId].filter(Boolean) as string[]
    );
    const matchedUser =
      mappedUsers.find((u) => matchUserIds.has(u.id) || (u.teacherId && matchUserIds.has(u.teacherId))) ||
      (dirEmail ? mappedUsers.find((u) => u.email.trim().toLowerCase() === dirEmail) : undefined);

    if (!matchedUser) continue;
    if (matchedUser.role === 'admin' || matchedUser.role === 'gestor') continue;

    const nextRoleTitle = `Diretor do ${d.name}`;
    if (matchedUser.role !== 'diretor' || matchedUser.departmentId !== d.id) {
      await tx
        .update(users)
        .set({
          role: 'diretor',
          departmentId: d.id,
          courseId: null,
          teacherId: matchedTeacher?.id ?? matchedUser.teacherId ?? null,
          roleTitle: nextRoleTitle,
          updatedAt: new Date(),
        })
        .where(eq(users.id, matchedUser.id));
    }
  }
}

export async function resolveActorScope(userId: string): Promise<ActorScope | null> {
  try {
    const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!userRow) return null;

    const rawUser = mapUserRow(userRow);
    if (rawUser.status !== 'Ativo') return null;

    const [teacherRows, deptRows, courseRows, subjectRows, classRows] = await Promise.all([
      db.select().from(teachers),
      db.select().from(departments),
      db.select().from(courses),
      db.select().from(subjects),
      db.select().from(classGroups),
    ]);

    const mappedTeachers = teacherRows.map(mapTeacherRow);
    const mappedDepts = deptRows.map(mapDepartmentRow);
    const mappedCourses = courseRows.map(mapCourseRow);
    const mappedSubjects = subjectRows.map(mapSubjectRow);
    const mappedClasses = classRows.map(mapClassRow);

    const user = reconcileUserLeadershipRole(rawUser, mappedDepts, mappedCourses, mappedTeachers);
    const isGlobal = user.role === 'admin' || user.role === 'gestor';
    const isDirector = user.role === 'diretor';
    const isCoordinator = user.role === 'coordenador';
    const isTeacher = user.role === 'docente';

    const matchedTeacher =
      (user.teacherId ? mappedTeachers.find((t) => t.id === user.teacherId) : undefined) ||
      mappedTeachers.find(
        (t) =>
          (t.userId && t.userId === user.id) ||
          (t.email && user.email && t.email.toLowerCase() === user.email.toLowerCase())
      );

    const teacherId = user.teacherId || matchedTeacher?.id;
    let departmentId = user.departmentId || matchedTeacher?.departmentId;

    if (!departmentId && !isGlobal) {
      const dirDept = mappedDepts.find(
        (d) =>
          (teacherId && d.directorId === teacherId) ||
          d.directorId === user.id ||
          (d.directorEmail && user.email && d.directorEmail.toLowerCase() === user.email.toLowerCase())
      );
      if (dirDept) {
        departmentId = dirDept.id;
      } else {
        const coordCourse = mappedCourses.find(
          (c) =>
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
      departmentId ? mappedCourses.filter((c) => c.departmentId === departmentId).map((c) => c.id) : []
    );
    const departmentTeacherIds = new Set(
      departmentId ? mappedTeachers.filter((t) => t.departmentId === departmentId).map((t) => t.id) : []
    );
    const departmentSubjectIds = new Set(
      departmentId
        ? mappedSubjects
            .filter((s) => s.departmentId === departmentId || departmentCourseIds.has(s.courseId))
            .map((s) => s.id)
        : []
    );
    const departmentClassIds = new Set(
      departmentId ? mappedClasses.filter((c) => departmentCourseIds.has(c.courseId)).map((c) => c.id) : []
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
  } catch (err) {
    throw sanitizeDbError('resolveActorScope', err);
  }
}

export async function getSqlPublicCatalog(): Promise<PublicCatalogPayload> {
  try {
    const [deptRows, courseRows, classRows, periodRows, subjectRows, roomRows, scheduleRows] =
      await Promise.all([
        db.select().from(departments),
        db.select().from(courses),
        db.select().from(classGroups),
        db.select().from(academicPeriods),
        db.select().from(subjects),
        db.select().from(rooms),
        db.select().from(schedules).where(eq(schedules.status, 'Publicado')),
      ]);

    return {
      departments: deptRows.map((d) => ({
        ...mapDepartmentRow(d),
        directorEmail: undefined,
      })),
      courses: courseRows.map((c) => ({
        ...mapCourseRow(c),
        coordinatorEmail: undefined,
      })),
      classes: classRows.map(mapClassRow),
      periods: periodRows.map(mapPeriodRow),
      subjects: subjectRows.map(mapSubjectRow),
      rooms: roomRows.map(mapRoomRow),
      schedules: scheduleRows.map(mapScheduleRow),
    };
  } catch (err) {
    throw sanitizeDbError('getSqlPublicCatalog', err);
  }
}

export async function getScopedStateFromSql(actor: ActorScope): Promise<AppStatePayload> {
  try {
    const [
      userRows,
      deptRows,
      teacherRows,
      courseRows,
      subjectRows,
      classRows,
      roomRows,
      periodRows,
      availRows,
      scheduleRows,
      requestRows,
      notifRows,
      auditRows,
    ] = await Promise.all([
      db.select().from(users),
      db.select().from(departments),
      db.select().from(teachers),
      db.select().from(courses),
      db.select().from(subjects),
      db.select().from(classGroups),
      db.select().from(rooms),
      db.select().from(academicPeriods),
      db.select().from(teacherAvailabilities),
      db.select().from(schedules),
      db.select().from(changeRequests),
      db.select().from(notifications),
      db.select().from(auditLogs),
    ]);

    const mappedDepts = deptRows.map(mapDepartmentRow);
    const mappedTeachers = teacherRows.map(mapTeacherRow);
    const mappedCourses = courseRows.map(mapCourseRow);
    const allUsers = userRows.map((row) =>
      reconcileUserLeadershipRole(mapUserRow(row), mappedDepts, mappedCourses, mappedTeachers)
    );
    const mappedSubjects = subjectRows.map(mapSubjectRow);
    const mappedClasses = classRows.map(mapClassRow);
    const mappedRooms = roomRows.map(mapRoomRow);
    const mappedPeriods = periodRows.map(mapPeriodRow);
    const allAvailabilities = availRows.map(mapAvailabilityRow);
    const allSchedules = scheduleRows.map(mapScheduleRow);
    const allRequests = requestRows.map(mapChangeRequestRow);
    const allNotifications = notifRows.map(mapNotificationRow);
    const allAudits = auditRows.map(mapAuditRow);

    if (actor.isGlobal) {
      return {
        users: allUsers,
        departments: mappedDepts,
        teachers: mappedTeachers,
        courses: mappedCourses,
        subjects: mappedSubjects,
        classes: mappedClasses,
        rooms: mappedRooms,
        periods: mappedPeriods,
        availabilities: allAvailabilities,
        schedules: allSchedules,
        changeRequests: allRequests,
        notifications: allNotifications,
        auditLogs: allAudits,
      };
    }

    if (actor.isDirector || actor.isCoordinator) {
      const scopedUsers = allUsers.filter(
        (u) => u.id === actor.user.id || (actor.departmentId && u.departmentId === actor.departmentId)
      );
      const scopedAvailabilities = allAvailabilities.filter((a) =>
        actor.departmentTeacherIds.has(a.teacherId)
      );
      const scopedRequests = allRequests.filter((r) => actor.departmentTeacherIds.has(r.teacherId));
      const scopedNotifications = allNotifications.filter(
        (n) => !n.userId || n.userId === actor.user.id
      );
      const deptUserIds = new Set(scopedUsers.map((u) => u.id));
      const scopedAudits = allAudits.filter((a) => deptUserIds.has(a.userId));

      return {
        users: scopedUsers,
        departments: mappedDepts,
        teachers: mappedTeachers,
        courses: mappedCourses,
        subjects: mappedSubjects,
        classes: mappedClasses,
        rooms: mappedRooms,
        periods: mappedPeriods,
        availabilities: scopedAvailabilities,
        schedules: allSchedules,
        changeRequests: scopedRequests,
        notifications: scopedNotifications,
        auditLogs: scopedAudits,
      };
    }

    return {
      users: [actor.user],
      departments: mappedDepts,
      teachers: mappedTeachers,
      courses: mappedCourses,
      subjects: mappedSubjects,
      classes: mappedClasses,
      rooms: mappedRooms,
      periods: mappedPeriods,
      availabilities: actor.teacherId
        ? allAvailabilities.filter((a) => a.teacherId === actor.teacherId)
        : [],
      schedules: allSchedules.filter(
        (s) => s.status === 'Publicado' || (actor.teacherId && s.teacherId === actor.teacherId)
      ),
      changeRequests: actor.teacherId
        ? allRequests.filter((r) => r.teacherId === actor.teacherId)
        : [],
      notifications: allNotifications.filter((n) => !n.userId || n.userId === actor.user.id),
      auditLogs: [],
    };
  } catch (err) {
    throw sanitizeDbError('getScopedStateFromSql', err);
  }
}

export async function syncUsersResource(list: User[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para gerir contas de utilizadores.');
  }
  const cleanList = list.filter((u) => u && u.role !== 'estudante' && typeof u.id === 'string' && u.id.trim());

  if (actor.isGlobal) {
    const hasAdmin = cleanList.some((u) => u.role === 'admin' && u.status === 'Ativo');
    if (!hasAdmin) {
      throw forbiddenError('O sistema deve manter pelo menos um Administrador ativo.');
    }

    try {
      await db.transaction(async (tx) => {
        for (const u of cleanList) {
          await upsertUserRow(tx, u);
        }
        const keepIds = cleanList.map((u) => u.id);
        if (keepIds.length > 0) {
          await tx.delete(users).where(notInArray(users.id, keepIds));
        }
      });
    } catch (err) {
      throw sanitizeDbError('syncUsersResource', err);
    }
    return;
  }

  // Director or Coordinator: strictly scoped to docente accounts in their own department (no deletes, no role escalation)
  if (!actor.departmentId) {
    throw forbiddenError('Conta sem departamento associado.');
  }
  if (cleanList.some((u) => u.role !== 'docente' || u.departmentId !== actor.departmentId)) {
    throw forbiddenError('Acesso negado: só pode registar ou atualizar contas de docentes do seu próprio departamento.');
  }
  if (cleanList.length === 0) return;

  try {
    await db.transaction(async (tx) => {
      const incomingIds = cleanList.map((u) => u.id);
      const existingRows = await tx
        .select({
          id: users.id,
          role: users.role,
          departmentId: users.departmentId,
        })
        .from(users)
        .where(inArray(users.id, incomingIds));
      const existingById = new Map(existingRows.map((r) => [r.id, r]));

      for (const u of cleanList) {
        const existing = existingById.get(u.id);
        if (existing) {
          if (existing.role !== 'docente' || existing.departmentId !== actor.departmentId) {
            throw forbiddenError('Acesso negado: não pode alterar esta conta de utilizador.');
          }
        }
        await upsertUserRow(tx, u);
      }

      // Clean up orphaned docente accounts in this department whose teacher record no longer exists
      const deptTeacherRows = await tx
        .select({ id: teachers.id })
        .from(teachers)
        .where(eq(teachers.departmentId, actor.departmentId));
      const liveTeacherIds = new Set(deptTeacherRows.map((t) => t.id));
      const deptDocenteUsers = await tx
        .select({ id: users.id, teacherId: users.teacherId })
        .from(users)
        .where(
          and(
            eq(users.role, 'docente'),
            eq(users.departmentId, actor.departmentId),
            isNotNull(users.teacherId)
          )
        );
      const keepSet = new Set(incomingIds);
      const orphanUserIds = deptDocenteUsers
        .filter((r) => r.teacherId && !liveTeacherIds.has(r.teacherId) && !keepSet.has(r.id))
        .map((r) => r.id);
      if (orphanUserIds.length > 0) {
        await tx.delete(users).where(inArray(users.id, orphanUserIds));
      }
    });
  } catch (err) {
    throw sanitizeDbError('syncUsersResource', err);
  }
}

export async function syncDepartmentsResource(list: Department[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector) {
    throw forbiddenError('Apenas a administração global ou o Diretor do Departamento pode alterar dados departamentais.');
  }
  if (!actor.isGlobal) {
    if (!actor.departmentId) throw forbiddenError('Conta sem departamento associado.');
    if (list.length !== 1 || list.some((d) => d.id !== actor.departmentId)) {
      throw forbiddenError('Acesso negado: o Diretor só pode atualizar o seu próprio departamento.');
    }
  }

  try {
    await db.transaction(async (tx) => {
      if (actor.isGlobal) {
        await syncDepartmentsTx(tx, list);
        await reconcileDepartmentDirectorsInDbTx(tx);
      } else {
        const target = list[0];
        await tx
          .update(departments)
          .set({
            code: target.code,
            name: target.name,
            description: target.description || '',
            status: target.status || 'Ativo',
          })
          .where(eq(departments.id, actor.departmentId!));
      }
    });
  } catch (err) {
    throw sanitizeDbError('syncDepartmentsResource', err);
  }
}

export async function syncCoursesResource(list: Course[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para gerir cursos.');
  }
  if (!actor.isGlobal) {
    if (!actor.departmentId) throw forbiddenError('Conta sem departamento associado.');
    if (list.some((c) => c.departmentId !== actor.departmentId)) {
      throw forbiddenError('Acesso negado: só pode gerir cursos do seu próprio departamento.');
    }
  }

  try {
    await db.transaction(async (tx) => {
      let payload = list;
      if (!actor.isGlobal && actor.isCoordinator && !actor.isDirector) {
        const existingRows = await tx
          .select()
          .from(courses)
          .where(eq(courses.departmentId, actor.departmentId!));
        const existingMap = new Map(existingRows.map(mapCourseRow).map((c) => [c.id, c]));
        payload = list.map((c) => {
          const ex = existingMap.get(c.id);
          return {
            ...c,
            coordinator: ex?.coordinator,
            coordinatorId: ex?.coordinatorId,
            coordinatorEmail: ex?.coordinatorEmail,
            appointedBy: ex?.appointedBy,
            appointedAt: ex?.appointedAt,
          };
        });
      }
      await syncCoursesTx(
        tx,
        payload,
        actor.isGlobal,
        actor.isGlobal ? undefined : Array.from(actor.departmentCourseIds)
      );
      if (actor.isGlobal || actor.isDirector) {
        await reconcileCourseCoordinatorsInDbTx(
          tx,
          actor.isGlobal ? undefined : actor.departmentId
        );
      }
    });
  } catch (err) {
    throw sanitizeDbError('syncCoursesResource', err);
  }
}

export async function syncPeriodsResource(list: AcademicPeriod[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para alterar períodos académicos.');
  }
  const allowedStatuses = new Set<AcademicPeriod['status']>(['Ativo', 'Planeamento', 'Encerrado']);
  for (const p of list) {
    if (p.status && !allowedStatuses.has(p.status)) {
      throw forbiddenError('Estado de período lectivo inválido.');
    }
  }
  const canChangePeriodState = actor.user.role === 'admin' || actor.isDirector;
  try {
    await db.transaction(async (tx) => {
      if (!canChangePeriodState) {
        const existingRows = await tx
          .select({
            id: academicPeriods.id,
            status: academicPeriods.status,
            isCurrent: academicPeriods.isCurrent,
          })
          .from(academicPeriods);
        const existingById = new Map(existingRows.map((r) => [r.id, r]));
        for (const p of list) {
          const prev = existingById.get(p.id);
          if (prev !== undefined) {
            if (prev.status !== (p.status || 'Ativo')) {
              throw forbiddenError('Apenas o Administrador e o Diretor do Departamento podem alterar o estado do período lectivo.');
            }
            if (Boolean(prev.isCurrent) !== Boolean(p.isCurrent)) {
              throw forbiddenError('Apenas o Administrador e o Diretor do Departamento podem alterar o período atual.');
            }
          } else if (p.isCurrent) {
            throw forbiddenError('Apenas o Administrador e o Diretor do Departamento podem definir um período como atual.');
          }
        }
      }
      await syncPeriodsTx(tx, list);
    });
  } catch (err) {
    throw sanitizeDbError('syncPeriodsResource', err);
  }
}

export async function syncTeachersResource(list: Teacher[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para gerir docentes.');
  }
  if (!actor.isGlobal) {
    if (!actor.departmentId) throw forbiddenError('Conta sem departamento associado.');
    if (list.some((t) => t.departmentId !== actor.departmentId)) {
      throw forbiddenError('Acesso negado: só pode gerir docentes do seu próprio departamento.');
    }
  }

  try {
    await db.transaction(async (tx) => {
      for (const t of list) {
        await tx
          .insert(teachers)
          .values({
            id: t.id,
            userId: t.userId ?? null,
            code: t.code,
            name: t.name,
            gender: t.gender || 'Masculino',
            birthDate: t.birthDate || '',
            email: t.email || '',
            phone: t.phone || '',
            departmentId: t.departmentId || '',
            category: t.category || 'Docente',
            specialization: t.specialization || '',
            contractType: t.contractType || 'Tempo Integral',
            workloadLimit: Number(t.workloadLimit ?? 16),
            currentWorkload: Number(t.currentWorkload ?? 0),
            status: t.status || 'Ativo',
            entryDate: t.entryDate || '',
            notes: t.notes ?? null,
          })
          .onConflictDoUpdate({
            target: teachers.id,
            set: {
              userId: sql`excluded.user_id`,
              code: sql`excluded.code`,
              name: sql`excluded.name`,
              gender: sql`excluded.gender`,
              birthDate: sql`excluded.birth_date`,
              email: sql`excluded.email`,
              phone: sql`excluded.phone`,
              departmentId: sql`excluded.department_id`,
              category: sql`excluded.category`,
              specialization: sql`excluded.specialization`,
              contractType: sql`excluded.contract_type`,
              workloadLimit: sql`excluded.workload_limit`,
              currentWorkload: sql`excluded.current_workload`,
              status: sql`excluded.status`,
              entryDate: sql`excluded.entry_date`,
              notes: sql`excluded.notes`,
            },
          });
      }

      const keepIds = list.map((t) => t.id);
      if (actor.isGlobal) {
        if (keepIds.length === 0) await tx.delete(teachers);
        else await tx.delete(teachers).where(notInArray(teachers.id, keepIds));
      } else {
        const keepSet = new Set(keepIds);
        const toDelete = Array.from(actor.departmentTeacherIds).filter((id) => !keepSet.has(id));
        if (toDelete.length > 0) {
          await tx.delete(teachers).where(inArray(teachers.id, toDelete));
          if (actor.departmentId) {
            await tx
              .delete(users)
              .where(
                and(
                  eq(users.role, 'docente'),
                  eq(users.departmentId, actor.departmentId),
                  inArray(users.teacherId, toDelete)
                )
              );
          }
        }
      }
    });
  } catch (err) {
    throw sanitizeDbError('syncTeachersResource', err);
  }
}

export async function syncSubjectsResource(list: Subject[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para gerir disciplinas.');
  }
  if (!actor.isGlobal) {
    if (!actor.departmentId) throw forbiddenError('Conta sem departamento associado.');
    if (list.some((s) => s.departmentId !== actor.departmentId || !actor.departmentCourseIds.has(s.courseId))) {
      throw forbiddenError('Acesso negado: só pode gerir disciplinas do seu departamento e cursos.');
    }
  }

  try {
    await db.transaction(async (tx) => {
      await syncSubjectsTx(
        tx,
        list,
        actor.isGlobal,
        actor.isGlobal ? undefined : Array.from(actor.departmentSubjectIds)
      );
    });
  } catch (err) {
    throw sanitizeDbError('syncSubjectsResource', err);
  }
}

export async function syncClassesResource(list: ClassGroup[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para gerir turmas.');
  }
  if (!actor.isGlobal) {
    if (!actor.departmentId) throw forbiddenError('Conta sem departamento associado.');
    if (list.some((c) => !actor.departmentCourseIds.has(c.courseId))) {
      throw forbiddenError('Acesso negado: só pode gerir turmas dos cursos do seu departamento.');
    }
  }

  try {
    await db.transaction(async (tx) => {
      for (const c of list) {
        await tx
          .insert(classGroups)
          .values({
            id: c.id,
            courseId: c.courseId,
            code: c.code,
            name: c.name,
            year: Number(c.year ?? 1),
            semester: Number(c.semester ?? 1),
            shift: c.shift || 'Manhã',
            studentCount: Number(c.studentCount ?? 30),
            status: c.status || 'Ativo',
          })
          .onConflictDoUpdate({
            target: classGroups.id,
            set: {
              courseId: sql`excluded.course_id`,
              code: sql`excluded.code`,
              name: sql`excluded.name`,
              year: sql`excluded.year`,
              semester: sql`excluded.semester`,
              shift: sql`excluded.shift`,
              studentCount: sql`excluded.student_count`,
              status: sql`excluded.status`,
            },
          });
      }

      const keepIds = list.map((c) => c.id);
      if (actor.isGlobal) {
        if (keepIds.length === 0) await tx.delete(classGroups);
        else await tx.delete(classGroups).where(notInArray(classGroups.id, keepIds));
      } else {
        const keepSet = new Set(keepIds);
        const toDelete = Array.from(actor.departmentClassIds).filter((id) => !keepSet.has(id));
        if (toDelete.length > 0) await tx.delete(classGroups).where(inArray(classGroups.id, toDelete));
      }
    });
  } catch (err) {
    throw sanitizeDbError('syncClassesResource', err);
  }
}

export async function syncRoomsResource(list: Room[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para gerir salas.');
  }

  try {
    await db.transaction(async (tx) => {
      for (const r of list) {
        await tx
          .insert(rooms)
          .values({
            id: r.id,
            code: r.code,
            name: r.name,
            building: r.building || '',
            floor: r.floor || '',
            capacity: Number(r.capacity ?? 40),
            type: r.type || 'Sala normal',
            equipment: Array.isArray(r.equipment) ? r.equipment : [],
            status: r.status || 'Disponível',
          })
          .onConflictDoUpdate({
            target: rooms.id,
            set: {
              code: sql`excluded.code`,
              name: sql`excluded.name`,
              building: sql`excluded.building`,
              floor: sql`excluded.floor`,
              capacity: sql`excluded.capacity`,
              type: sql`excluded.type`,
              equipment: sql`excluded.equipment`,
              status: sql`excluded.status`,
            },
          });
      }

      const keepIds = list.map((r) => r.id);
      if (keepIds.length === 0) await tx.delete(rooms);
      else await tx.delete(rooms).where(notInArray(rooms.id, keepIds));
    });
  } catch (err) {
    throw sanitizeDbError('syncRoomsResource', err);
  }
}

export async function syncSchedulesResource(list: ScheduleItem[], actor: ActorScope): Promise<void> {
  if (!actor.isGlobal && !actor.isDirector && !actor.isCoordinator) {
    throw forbiddenError('Sem permissão para alterar horários letivos.');
  }

  try {
    await db.transaction(async (tx) => {
      let existingScopedIds: string[] = [];
      if (!actor.isGlobal) {
        if (!actor.departmentId) throw forbiddenError('Conta sem departamento associado.');
        const existingRows = await tx.select().from(schedules);
        const belongsToDept = (s: { subjectId: string; classId: string; teacherId: string }) =>
          actor.departmentSubjectIds.has(s.subjectId) ||
          actor.departmentClassIds.has(s.classId) ||
          actor.departmentTeacherIds.has(s.teacherId);

        existingScopedIds = existingRows.filter(belongsToDept).map((s) => s.id);
        if (list.some((s) => !belongsToDept(s))) {
          throw forbiddenError('Acesso negado: não pode criar ou editar horários de outro departamento.');
        }
      }

      for (const s of list) {
        await tx
          .insert(schedules)
          .values({
            id: s.id,
            academicPeriodId: s.academicPeriodId,
            periodId: s.periodId ?? null,
            teacherId: s.teacherId,
            subjectId: s.subjectId,
            classId: s.classId,
            roomId: s.roomId,
            dayOfWeek: s.dayOfWeek,
            startTime: s.startTime,
            endTime: s.endTime,
            lessonType: s.lessonType || 'Teórica',
            notes: s.notes ?? null,
            status: s.status || 'Rascunho',
            createdAt: s.createdAt || '',
            updatedAt: s.updatedAt || '',
          })
          .onConflictDoUpdate({
            target: schedules.id,
            set: {
              academicPeriodId: sql`excluded.academic_period_id`,
              periodId: sql`excluded.period_id`,
              teacherId: sql`excluded.teacher_id`,
              subjectId: sql`excluded.subject_id`,
              classId: sql`excluded.class_id`,
              roomId: sql`excluded.room_id`,
              dayOfWeek: sql`excluded.day_of_week`,
              startTime: sql`excluded.start_time`,
              endTime: sql`excluded.end_time`,
              lessonType: sql`excluded.lesson_type`,
              notes: sql`excluded.notes`,
              status: sql`excluded.status`,
              createdAt: sql`excluded.created_at`,
              updatedAt: sql`excluded.updated_at`,
            },
          });
      }

      const keepIds = list.map((s) => s.id);
      if (actor.isGlobal) {
        if (keepIds.length === 0) await tx.delete(schedules);
        else await tx.delete(schedules).where(notInArray(schedules.id, keepIds));
      } else {
        const keepSet = new Set(keepIds);
        const toDelete = existingScopedIds.filter((id) => !keepSet.has(id));
        if (toDelete.length > 0) await tx.delete(schedules).where(inArray(schedules.id, toDelete));
      }
    });
  } catch (err) {
    throw sanitizeDbError('syncSchedulesResource', err);
  }
}

export async function syncAvailabilitiesResource(
  list: TeacherAvailability[],
  actor: ActorScope
): Promise<void> {
  if (!actor.isGlobal) {
    if (actor.isTeacher) {
      if (!actor.teacherId) throw forbiddenError('Conta docente sem identificador associado.');
      if (list.some((a) => a.teacherId !== actor.teacherId)) {
        throw forbiddenError('Acesso negado: só pode alterar a sua própria disponibilidade.');
      }
    } else if (actor.isDirector || actor.isCoordinator) {
      if (!actor.departmentId) throw forbiddenError('Conta sem departamento associado.');
      if (list.some((a) => !actor.departmentTeacherIds.has(a.teacherId))) {
        throw forbiddenError('Acesso negado: só pode gerir disponibilidades de docentes do seu departamento.');
      }
    } else {
      throw forbiddenError('Sem permissão.');
    }
  }

  try {
    await db.transaction(async (tx) => {
      let existingScopedIds: string[] = [];
      if (!actor.isGlobal) {
        const existingRows = await tx
          .select({ id: teacherAvailabilities.id, teacherId: teacherAvailabilities.teacherId })
          .from(teacherAvailabilities);
        existingScopedIds = existingRows
          .filter((r) =>
            actor.isTeacher ? r.teacherId === actor.teacherId : actor.departmentTeacherIds.has(r.teacherId)
          )
          .map((r) => r.id);
      }

      for (const a of list) {
        await tx
          .insert(teacherAvailabilities)
          .values({
            id: a.id,
            teacherId: a.teacherId,
            dayOfWeek: a.dayOfWeek,
            timeSlot: a.timeSlot,
            status: a.status || 'Disponível',
          })
          .onConflictDoUpdate({
            target: teacherAvailabilities.id,
            set: {
              teacherId: sql`excluded.teacher_id`,
              dayOfWeek: sql`excluded.day_of_week`,
              timeSlot: sql`excluded.time_slot`,
              status: sql`excluded.status`,
            },
          });
      }

      const keepIds = list.map((a) => a.id);
      if (actor.isGlobal) {
        if (keepIds.length === 0) await tx.delete(teacherAvailabilities);
        else await tx.delete(teacherAvailabilities).where(notInArray(teacherAvailabilities.id, keepIds));
      } else {
        const keepSet = new Set(keepIds);
        const toDelete = existingScopedIds.filter((id) => !keepSet.has(id));
        if (toDelete.length > 0) {
          await tx.delete(teacherAvailabilities).where(inArray(teacherAvailabilities.id, toDelete));
        }
      }
    });
  } catch (err) {
    throw sanitizeDbError('syncAvailabilitiesResource', err);
  }
}

export async function syncChangeRequestsResource(
  list: ChangeRequest[],
  actor: ActorScope
): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      let existingScopedIds: string[] = [];
      if (!actor.isGlobal) {
        const existingRows = await tx
          .select({
            id: changeRequests.id,
            teacherId: changeRequests.teacherId,
            status: changeRequests.status,
          })
          .from(changeRequests);
        const statusMap = new Map(existingRows.map((r) => [r.id, r.status]));

        if (actor.isTeacher) {
          if (!actor.teacherId) throw forbiddenError('Conta docente sem identificador associado.');
          for (const r of list) {
            if (r.teacherId !== actor.teacherId || r.requestedByUserId !== actor.user.id) {
              throw forbiddenError('Acesso negado: só pode gerir as suas próprias solicitações.');
            }
            const prevStatus = statusMap.get(r.id);
            if (!prevStatus && r.status !== 'Pendente') {
              throw forbiddenError('Docentes não podem criar solicitações já aprovadas ou rejeitadas.');
            }
            if (prevStatus && r.status !== prevStatus) {
              throw forbiddenError('Docentes não podem aprovar ou rejeitar as suas próprias solicitações.');
            }
          }
          existingScopedIds = existingRows
            .filter((r) => r.teacherId === actor.teacherId)
            .map((r) => r.id);
        } else if (actor.isDirector || actor.isCoordinator) {
          if (!actor.departmentId) throw forbiddenError('Conta sem departamento associado.');
          if (list.some((r) => !actor.departmentTeacherIds.has(r.teacherId))) {
            throw forbiddenError('Acesso negado: só pode gerir solicitações do seu departamento.');
          }
          existingScopedIds = existingRows
            .filter((r) => actor.departmentTeacherIds.has(r.teacherId))
            .map((r) => r.id);
        } else {
          throw forbiddenError('Sem permissão.');
        }
      }

      for (const r of list) {
        await tx
          .insert(changeRequests)
          .values({
            id: r.id,
            scheduleId: r.scheduleId,
            requestedByUserId: r.requestedByUserId,
            requestedByName: r.requestedByName,
            teacherId: r.teacherId,
            currentScheduleInfo: r.currentScheduleInfo || {},
            newDayOfWeek: r.newDayOfWeek,
            newStartTime: r.newStartTime,
            newEndTime: r.newEndTime,
            newRoomId: r.newRoomId ?? null,
            reason: r.reason || '',
            status: r.status || 'Pendente',
            reviewedBy: r.reviewedBy ?? null,
            reviewComment: r.reviewComment ?? null,
            createdAt: r.createdAt || '',
            reviewedAt: r.reviewedAt ?? null,
          })
          .onConflictDoUpdate({
            target: changeRequests.id,
            set: {
              scheduleId: sql`excluded.schedule_id`,
              requestedByUserId: sql`excluded.requested_by_user_id`,
              requestedByName: sql`excluded.requested_by_name`,
              teacherId: sql`excluded.teacher_id`,
              currentScheduleInfo: sql`excluded.current_schedule_info`,
              newDayOfWeek: sql`excluded.new_day_of_week`,
              newStartTime: sql`excluded.new_start_time`,
              newEndTime: sql`excluded.new_end_time`,
              newRoomId: sql`excluded.new_room_id`,
              reason: sql`excluded.reason`,
              status: sql`excluded.status`,
              reviewedBy: sql`excluded.reviewed_by`,
              reviewComment: sql`excluded.review_comment`,
              createdAt: sql`excluded.created_at`,
              reviewedAt: sql`excluded.reviewed_at`,
            },
          });
      }

      const keepIds = list.map((r) => r.id);
      if (actor.isGlobal) {
        if (keepIds.length === 0) await tx.delete(changeRequests);
        else await tx.delete(changeRequests).where(notInArray(changeRequests.id, keepIds));
      } else {
        const keepSet = new Set(keepIds);
        const toDelete = existingScopedIds.filter((id) => !keepSet.has(id));
        if (toDelete.length > 0) await tx.delete(changeRequests).where(inArray(changeRequests.id, toDelete));
      }
    });
  } catch (err) {
    throw sanitizeDbError('syncChangeRequestsResource', err);
  }
}

export async function syncNotificationsResource(
  list: NotificationItem[],
  actor: ActorScope
): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      if (actor.isGlobal) {
        for (const n of list) {
          await tx
            .insert(notifications)
            .values({
              id: n.id,
              userId: n.userId ?? null,
              title: n.title,
              message: n.message,
              type: n.type || 'info',
              isRead: Boolean(n.read),
              createdAt: n.createdAt || '',
            })
            .onConflictDoUpdate({
              target: notifications.id,
              set: {
                userId: sql`excluded.user_id`,
                title: sql`excluded.title`,
                message: sql`excluded.message`,
                type: sql`excluded.type`,
                isRead: sql`excluded.is_read`,
                createdAt: sql`excluded.created_at`,
              },
            });
        }
        const keepIds = list.map((n) => n.id);
        if (keepIds.length === 0) await tx.delete(notifications);
        else await tx.delete(notifications).where(notInArray(notifications.id, keepIds));
      } else {
        const allowedList = list.filter((n) => !n.userId || n.userId === actor.user.id);
        for (const n of allowedList) {
          await tx
            .insert(notifications)
            .values({
              id: n.id,
              userId: n.userId ?? actor.user.id,
              title: n.title,
              message: n.message,
              type: n.type || 'info',
              isRead: Boolean(n.read),
              createdAt: n.createdAt || '',
            })
            .onConflictDoUpdate({
              target: notifications.id,
              set: {
                isRead: sql`excluded.is_read`,
              },
            });
        }
      }
    });
  } catch (err) {
    throw sanitizeDbError('syncNotificationsResource', err);
  }
}

export async function syncAuditLogsResource(list: AuditLog[], actor: ActorScope): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      if (actor.isGlobal) {
        for (const a of list) {
          await tx
            .insert(auditLogs)
            .values({
              id: a.id,
              userId: a.userId,
              userName: a.userName,
              userRole: a.userRole,
              action: a.action,
              entity: a.entity ?? null,
              entityType: a.entityType ?? null,
              entityId: a.entityId,
              details: a.details ?? null,
              oldData: a.oldData ?? null,
              newData: a.newData ?? null,
              previousValues: a.previousValues ?? null,
              newValues: a.newValues ?? null,
              timestamp: a.timestamp || '',
            })
            .onConflictDoUpdate({
              target: auditLogs.id,
              set: {
                details: sql`excluded.details`,
                timestamp: sql`excluded.timestamp`,
              },
            });
        }
        const keepIds = list.map((a) => a.id);
        if (keepIds.length === 0) await tx.delete(auditLogs);
        else await tx.delete(auditLogs).where(notInArray(auditLogs.id, keepIds));
      } else {
        for (const a of list) {
          if (a.userId !== actor.user.id) continue;
          await tx
            .insert(auditLogs)
            .values({
              id: a.id,
              userId: actor.user.id,
              userName: actor.user.name,
              userRole: actor.user.role,
              action: a.action,
              entity: a.entity ?? null,
              entityType: a.entityType ?? null,
              entityId: a.entityId,
              details: a.details ?? null,
              oldData: a.oldData ?? null,
              newData: a.newData ?? null,
              previousValues: a.previousValues ?? null,
              newValues: a.newValues ?? null,
              timestamp: a.timestamp || '',
            })
            .onConflictDoNothing({ target: auditLogs.id });
        }
      }
    });
  } catch (err) {
    throw sanitizeDbError('syncAuditLogsResource', err);
  }
}
