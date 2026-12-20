import { Course, Department, Teacher, User, UserRole } from '../types';
import {
  generateInstitutionalUsername,
  generatePasswordFromDates,
  getRoleUsernamePrefix,
  getTodayIsoDate,
} from '../services/credentialService';

export interface LeadershipMutationResult {
  users: User[];
  teachers: Teacher[];
  departments: Department[];
  courses: Course[];
  targetUser?: User;
  targetTeacher?: Teacher;
  password?: string;
}

const ROLE_PRIORITY: Record<UserRole, number> = {
  admin: 6,
  gestor: 5,
  diretor: 4,
  coordenador: 3,
  docente: 2,
  estudante: 1,
};

export function pickHighestAuthorityUser(candidates: User[]): User | null {
  if (!candidates || candidates.length === 0) return null;
  return [...candidates].sort((a, b) => {
    const activeDiff = (b.status === 'Ativo' ? 1 : 0) - (a.status === 'Ativo' ? 1 : 0);
    if (activeDiff !== 0) return activeDiff;
    const roleDiff = (ROLE_PRIORITY[b.role] || 0) - (ROLE_PRIORITY[a.role] || 0);
    if (roleDiff !== 0) return roleDiff;
    return 0;
  })[0];
}

function normalizeEmail(raw?: string, fallbackName?: string): string {
  const clean = (raw || '').trim().toLowerCase();
  if (clean && clean.includes('@')) return clean;
  const slug = (fallbackName || 'docente')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return `${slug || 'docente'}@instituicao.edu`;
}

function findMatchingUser(
  users: User[],
  opts: { teacherId?: string; userId?: string; email?: string; name?: string }
): User | undefined {
  const emailLower = (opts.email || '').trim().toLowerCase();
  const candidates = users.filter(u => {
    if (u.role === 'estudante') return false;
    if (opts.userId && u.id === opts.userId) return true;
    if (opts.teacherId && (u.teacherId === opts.teacherId || u.id === opts.teacherId)) return true;
    if (emailLower && u.email && u.email.trim().toLowerCase() === emailLower) return true;
    return false;
  });
  return pickHighestAuthorityUser(candidates) || undefined;
}

function findMatchingTeacher(
  teachers: Teacher[],
  opts: { teacherId?: string; userId?: string; email?: string }
): Teacher | undefined {
  const emailLower = (opts.email || '').trim().toLowerCase();
  return (
    (opts.teacherId ? teachers.find(t => t.id === opts.teacherId || t.userId === opts.teacherId) : undefined) ||
    (opts.userId ? teachers.find(t => t.userId === opts.userId || t.id === opts.userId) : undefined) ||
    (emailLower ? teachers.find(t => t.email && t.email.trim().toLowerCase() === emailLower) : undefined)
  );
}

/**
 * Re-evaluates a formerly displaced or revoked leader against remaining
 * departments/courses so they keep any remaining leadership post or safely
 * revert to 'docente' when no longer holding any leadership seat.
 */
export function demoteUnassignedLeaderInLists(
  users: User[],
  teachers: Teacher[],
  departments: Department[],
  courses: Course[],
  formerLeader: { teacherId?: string; userId?: string; email?: string }
): User[] {
  const emailLower = (formerLeader.email || '').trim().toLowerCase();
  if (!formerLeader.teacherId && !formerLeader.userId && !emailLower) return users;

  const user = findMatchingUser(users, {
    teacherId: formerLeader.teacherId,
    userId: formerLeader.userId,
    email: emailLower,
  });
  if (!user || user.role === 'admin' || user.role === 'gestor' || user.role === 'estudante') {
    return users;
  }

  const matchIds = new Set([user.id, user.teacherId, formerLeader.teacherId, formerLeader.userId].filter(Boolean) as string[]);
  const userEmailLower = (user.email || emailLower).trim().toLowerCase();

  const stillDirectsDept = departments.find(
    d =>
      (d.directorId && matchIds.has(d.directorId)) ||
      (d.directorEmail && userEmailLower && d.directorEmail.trim().toLowerCase() === userEmailLower)
  );

  if (stillDirectsDept) {
    if (user.role === 'diretor' && user.departmentId === stillDirectsDept.id) return users;
    const prefix = getRoleUsernamePrefix('diretor') || '00.0000.0000';
    const nextUsername =
      user.username && user.username.startsWith(prefix)
        ? user.username
        : generateInstitutionalUsername('diretor', users, user.id);
    return users.map(u =>
      u.id === user.id
        ? {
            ...u,
            role: 'diretor',
            roleTitle: `Diretor do ${stillDirectsDept.name}`,
            departmentId: stillDirectsDept.id,
            courseId: undefined,
            username: nextUsername,
          }
        : u
    );
  }

  const stillCoordinatesCourse = courses.find(
    c =>
      (c.coordinatorId && matchIds.has(c.coordinatorId)) ||
      (c.coordinatorEmail && userEmailLower && c.coordinatorEmail.trim().toLowerCase() === userEmailLower)
  );

  if (stillCoordinatesCourse) {
    if (user.role === 'coordenador' && user.courseId === stillCoordinatesCourse.id) return users;
    const prefix = getRoleUsernamePrefix('coordenador') || '10.1000.0000';
    const nextUsername =
      user.username && user.username.startsWith(prefix)
        ? user.username
        : generateInstitutionalUsername('coordenador', users, user.id);
    return users.map(u =>
      u.id === user.id
        ? {
            ...u,
            role: 'coordenador',
            roleTitle: `Coordenador de ${stillCoordinatesCourse.name}`,
            departmentId: stillCoordinatesCourse.departmentId,
            courseId: stillCoordinatesCourse.id,
            username: nextUsername,
          }
        : u
    );
  }

  if (user.role === 'docente') return users;

  const linkedTeacher = findMatchingTeacher(teachers, {
    teacherId: user.teacherId,
    userId: user.id,
    email: userEmailLower,
  });
  const docPrefix = getRoleUsernamePrefix('docente') || '90.0000.0000';
  const nextUsername =
    user.username && user.username.startsWith(docPrefix)
      ? user.username
      : generateInstitutionalUsername('docente', users, user.id);

  return users.map(u =>
    u.id === user.id
      ? {
          ...u,
          role: 'docente',
          roleTitle: linkedTeacher?.category || 'Docente',
          departmentId: linkedTeacher?.departmentId || u.departmentId,
          courseId: undefined,
          username: nextUsername,
        }
      : u
  );
}

/**
 * Unified director assignment synchronization across Departments, Teachers, and Users.
 */
export function applyDirectorAssignment(params: {
  users: User[];
  teachers: Teacher[];
  departments: Department[];
  courses: Course[];
  department: Department;
  directorName: string;
  directorEmail?: string;
  teacherId?: string;
  customPassword?: string;
  teacherCategory?: string;
  birthDate?: string;
  customUsername?: string;
  appointedByName: string;
  appointedByLabel: string;
}): LeadershipMutationResult {
  const {
    users,
    teachers,
    departments,
    courses,
    department,
    directorName,
    directorEmail,
    teacherId,
    customPassword,
    teacherCategory,
    birthDate,
    customUsername,
    appointedByName,
    appointedByLabel,
  } = params;

  const todayIso = getTodayIsoDate();
  const cleanName = directorName.trim();
  const existingTeacher = findMatchingTeacher(teachers, {
    teacherId,
    email: directorEmail,
  });
  const email = normalizeEmail(directorEmail || existingTeacher?.email, cleanName);
  const existingUser = findMatchingUser(users, {
    teacherId: existingTeacher?.id || teacherId,
    userId: existingTeacher?.userId,
    email,
  });

  const effectiveBirthDate = (birthDate || existingTeacher?.birthDate || existingUser?.birthDate || '').trim();
  const effectiveRegisteredAt = existingUser?.registeredAt || existingTeacher?.entryDate || todayIso;
  const password =
    (customPassword || '').trim() ||
    (existingUser?.password && existingUser.password.trim().length >= 4 ? existingUser.password : '') ||
    generatePasswordFromDates(effectiveBirthDate, effectiveRegisteredAt).password;

  const directorPrefix = getRoleUsernamePrefix('diretor') || '00.0000.0000';
  const assignedUsername =
    customUsername && customUsername.trim().startsWith(directorPrefix)
      ? customUsername.trim()
      : existingUser?.username && existingUser.username.startsWith(directorPrefix)
        ? existingUser.username
        : generateInstitutionalUsername('diretor', users, existingUser?.id);

  const userId = existingUser?.id || `usr-dir-${Date.now()}`;
  const targetTeacherId = existingTeacher?.id || `doc-dir-${Date.now()}`;

  const targetTeacher: Teacher = existingTeacher
    ? {
        ...existingTeacher,
        userId: existingTeacher.userId || userId,
        name: cleanName,
        email,
        birthDate: effectiveBirthDate || existingTeacher.birthDate,
        departmentId: department.id,
        category: teacherCategory || existingTeacher.category || 'Professor Catedrático',
        status: existingTeacher.status || 'Ativo',
      }
    : {
        id: targetTeacherId,
        userId,
        code: `DOC-DIR-${Math.floor(100 + Math.random() * 900)}`,
        name: cleanName,
        gender: 'Masculino',
        birthDate: effectiveBirthDate,
        email,
        phone: '+258 84 000 0000',
        departmentId: department.id,
        category: teacherCategory || 'Professor Catedrático',
        specialization: `Direção e Gestão Académica - ${department.name}`,
        contractType: 'Tempo Integral',
        workloadLimit: 14,
        currentWorkload: 0,
        status: 'Ativo',
        entryDate: effectiveRegisteredAt,
        notes: `Diretor do ${department.name}.`,
      };

  const nextTeachers = existingTeacher
    ? teachers.map(t => (t.id === existingTeacher.id ? targetTeacher : t))
    : [targetTeacher, ...teachers];

  const nowIso = new Date().toISOString();
  const updatedDept: Department = {
    ...department,
    manager: cleanName,
    director: cleanName,
    directorEmail: email,
    directorId: targetTeacher.id,
    appointedBy: appointedByLabel,
    appointedAt: nowIso,
  };

  const deptExists = departments.some(d => d.id === department.id);
  const nextDepartments = deptExists
    ? departments.map(d => (d.id === department.id ? updatedDept : d))
    : [...departments, updatedDept];

  // Preserve admin/gestor global privilege if they are also assuming leadership, otherwise set 'diretor'
  const preserveGlobal = existingUser && (existingUser.role === 'admin' || existingUser.role === 'gestor');
  const provisionedUser: User = existingUser
    ? {
        ...existingUser,
        username: preserveGlobal ? existingUser.username : assignedUsername,
        name: cleanName,
        email,
        role: preserveGlobal ? existingUser.role : 'diretor',
        roleTitle: preserveGlobal ? existingUser.roleTitle : `Diretor do ${department.name}`,
        departmentId: department.id,
        courseId: undefined,
        teacherId: targetTeacher.id,
        birthDate: effectiveBirthDate || existingUser.birthDate,
        registeredAt: effectiveRegisteredAt,
        password,
        status: 'Ativo',
        appointedBy: appointedByName,
        appointedAt: nowIso,
      }
    : {
        id: userId,
        username: assignedUsername,
        name: cleanName,
        email,
        role: 'diretor',
        roleTitle: `Diretor do ${department.name}`,
        status: 'Ativo',
        birthDate: effectiveBirthDate || undefined,
        registeredAt: effectiveRegisteredAt,
        password,
        departmentId: department.id,
        teacherId: targetTeacher.id,
        appointedBy: appointedByName,
        appointedAt: nowIso,
      };

  let nextUsers = existingUser
    ? users.map(u => (u.id === existingUser.id ? provisionedUser : u))
    : [...users, provisionedUser];

  // If the department previously had a different director, re-evaluate their role cleanly
  const formerChanged =
    (department.directorId && department.directorId !== targetTeacher.id) ||
    (department.directorEmail && department.directorEmail.trim().toLowerCase() !== email);

  if (formerChanged) {
    nextUsers = demoteUnassignedLeaderInLists(nextUsers, nextTeachers, nextDepartments, courses, {
      teacherId: department.directorId,
      email: department.directorEmail,
    });
  }

  return {
    users: nextUsers,
    teachers: nextTeachers,
    departments: nextDepartments,
    courses,
    targetUser: provisionedUser,
    targetTeacher,
    password,
  };
}

/**
 * Unified coordinator assignment synchronization across Courses, Teachers, and Users.
 */
export function applyCoordinatorAssignment(params: {
  users: User[];
  teachers: Teacher[];
  departments: Department[];
  courses: Course[];
  course: Course;
  coordinatorName: string;
  coordinatorEmail?: string;
  teacherId?: string;
  customPassword?: string;
  teacherCategory?: string;
  birthDate?: string;
  customUsername?: string;
  appointedByName: string;
  appointedByLabel: string;
}): LeadershipMutationResult {
  const {
    users,
    teachers,
    departments,
    courses,
    course,
    coordinatorName,
    coordinatorEmail,
    teacherId,
    customPassword,
    teacherCategory,
    birthDate,
    customUsername,
    appointedByName,
    appointedByLabel,
  } = params;

  const todayIso = getTodayIsoDate();
  const cleanName = coordinatorName.trim();
  const existingTeacher = findMatchingTeacher(teachers, {
    teacherId,
    email: coordinatorEmail,
  });
  const email = normalizeEmail(coordinatorEmail || existingTeacher?.email, cleanName);
  const existingUser = findMatchingUser(users, {
    teacherId: existingTeacher?.id || teacherId,
    userId: existingTeacher?.userId,
    email,
  });

  const effectiveBirthDate = (birthDate || existingTeacher?.birthDate || existingUser?.birthDate || '').trim();
  const effectiveRegisteredAt = existingUser?.registeredAt || existingTeacher?.entryDate || todayIso;
  const password =
    (customPassword || '').trim() ||
    (existingUser?.password && existingUser.password.trim().length >= 4 ? existingUser.password : '') ||
    generatePasswordFromDates(effectiveBirthDate, effectiveRegisteredAt).password;

  const coordPrefix = getRoleUsernamePrefix('coordenador') || '10.1000.0000';
  const assignedUsername =
    customUsername && customUsername.trim().startsWith(coordPrefix)
      ? customUsername.trim()
      : existingUser?.username && existingUser.username.startsWith(coordPrefix)
        ? existingUser.username
        : generateInstitutionalUsername('coordenador', users, existingUser?.id);

  const userId = existingUser?.id || `usr-coord-${Date.now()}`;
  const targetTeacherId = existingTeacher?.id || `doc-coord-${Date.now()}`;

  const targetTeacher: Teacher = existingTeacher
    ? {
        ...existingTeacher,
        userId: existingTeacher.userId || userId,
        name: cleanName,
        email,
        birthDate: effectiveBirthDate || existingTeacher.birthDate,
        departmentId: course.departmentId || existingTeacher.departmentId,
        category: teacherCategory || existingTeacher.category || 'Professor Associado',
        status: existingTeacher.status || 'Ativo',
      }
    : {
        id: targetTeacherId,
        userId,
        code: `DOC-CRD-${Math.floor(100 + Math.random() * 900)}`,
        name: cleanName,
        gender: 'Masculino',
        birthDate: effectiveBirthDate,
        email,
        phone: '+258 84 000 0000',
        departmentId: course.departmentId,
        category: teacherCategory || 'Professor Associado',
        specialization: `Coordenação e Pedagogia - ${course.name}`,
        contractType: 'Tempo Integral',
        workloadLimit: 16,
        currentWorkload: 0,
        status: 'Ativo',
        entryDate: effectiveRegisteredAt,
        notes: `Coordenador de ${course.name}.`,
      };

  const nextTeachers = existingTeacher
    ? teachers.map(t => (t.id === existingTeacher.id ? targetTeacher : t))
    : [targetTeacher, ...teachers];

  const nowIso = new Date().toISOString();
  const updatedCourse: Course = {
    ...course,
    coordinator: cleanName,
    coordinatorEmail: email,
    coordinatorId: targetTeacher.id,
    appointedBy: appointedByLabel,
    appointedAt: nowIso,
  };

  const courseExists = courses.some(c => c.id === course.id);
  const nextCourses = courseExists
    ? courses.map(c => (c.id === course.id ? updatedCourse : c))
    : [...courses, updatedCourse];

  // Preserve admin/gestor/diretor higher authority if they also coordinate a course
  const preserveHigherRole =
    existingUser && (existingUser.role === 'admin' || existingUser.role === 'gestor' || existingUser.role === 'diretor');

  const provisionedUser: User = existingUser
    ? {
        ...existingUser,
        username: preserveHigherRole ? existingUser.username : assignedUsername,
        name: cleanName,
        email,
        role: preserveHigherRole ? existingUser.role : 'coordenador',
        roleTitle: preserveHigherRole ? existingUser.roleTitle : `Coordenador de ${course.name}`,
        courseId: course.id,
        departmentId: course.departmentId || existingUser.departmentId,
        teacherId: targetTeacher.id,
        birthDate: effectiveBirthDate || existingUser.birthDate,
        registeredAt: effectiveRegisteredAt,
        password,
        status: 'Ativo',
        appointedBy: appointedByName,
        appointedAt: nowIso,
      }
    : {
        id: userId,
        username: assignedUsername,
        name: cleanName,
        email,
        role: 'coordenador',
        roleTitle: `Coordenador de ${course.name}`,
        status: 'Ativo',
        birthDate: effectiveBirthDate || undefined,
        registeredAt: effectiveRegisteredAt,
        password,
        courseId: course.id,
        departmentId: course.departmentId,
        teacherId: targetTeacher.id,
        appointedBy: appointedByName,
        appointedAt: nowIso,
      };

  let nextUsers = existingUser
    ? users.map(u => (u.id === existingUser.id ? provisionedUser : u))
    : [...users, provisionedUser];

  const formerChanged =
    (course.coordinatorId && course.coordinatorId !== targetTeacher.id) ||
    (course.coordinatorEmail && course.coordinatorEmail.trim().toLowerCase() !== email);

  if (formerChanged) {
    nextUsers = demoteUnassignedLeaderInLists(nextUsers, nextTeachers, departments, nextCourses, {
      teacherId: course.coordinatorId,
      email: course.coordinatorEmail,
    });
  }

  return {
    users: nextUsers,
    teachers: nextTeachers,
    departments,
    courses: nextCourses,
    targetUser: provisionedUser,
    targetTeacher,
    password,
  };
}
