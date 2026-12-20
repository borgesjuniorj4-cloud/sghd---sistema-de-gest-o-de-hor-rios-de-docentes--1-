import { 
  User, Teacher, Department, Course, Subject, ClassGroup, 
  Room, AcademicPeriod, TeacherAvailability, ScheduleItem, 
  ChangeRequest, NotificationItem, AuditLog 
} from '../types';
import { 
  INITIAL_USERS, INITIAL_DEPARTMENTS, INITIAL_TEACHERS, 
  INITIAL_COURSES, INITIAL_SUBJECTS, INITIAL_CLASSES, 
  INITIAL_ROOMS, INITIAL_ACADEMIC_PERIODS, INITIAL_AVAILABILITIES, 
  INITIAL_SCHEDULES, INITIAL_CHANGE_REQUESTS, INITIAL_NOTIFICATIONS, 
  INITIAL_AUDIT_LOGS 
} from '../data/initialData';
import {
  generateInstitutionalUsername,
  generatePasswordFromDates,
  getRoleUsernamePrefix,
  addMinutesToTime,
} from './credentialService';
import { synchronizeAcademicPeriodsWithDate } from '../utils/academicPeriodUtils';

const STORAGE_KEYS = {
  USERS: 'sghd_users_v1',
  CURRENT_USER: 'sghd_current_user_v1',
  DEPARTMENTS: 'sghd_departments_v1',
  TEACHERS: 'sghd_teachers_v1',
  COURSES: 'sghd_courses_v1',
  SUBJECTS: 'sghd_subjects_v1',
  CLASSES: 'sghd_classes_v1',
  ROOMS: 'sghd_rooms_v1',
  PERIODS: 'sghd_periods_v1',
  AVAILABILITIES: 'sghd_availabilities_v1',
  SCHEDULES: 'sghd_schedules_v1',
  CHANGE_REQUESTS: 'sghd_change_requests_v1',
  NOTIFICATIONS: 'sghd_notifications_v1',
  AUDIT_LOGS: 'sghd_audit_logs_v1',
};

function loadItem<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw && raw !== 'undefined' && raw !== 'null') {
      const parsed = JSON.parse(raw);
      if (parsed !== null && parsed !== undefined) {
        if (Array.isArray(fallback)) {
          return (Array.isArray(parsed) ? parsed : fallback) as T;
        }
        return parsed;
      }
    }
  } catch (e) {
    console.warn(`Error reading localStorage for ${key}:`, e);
  }
  return fallback;
}

function saveItem<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.warn(`Error writing localStorage for ${key}:`, e);
  }
}

const CLEAR_TEACHERS_MIGRATION_KEY = 'sghd_clear_all_teachers_db_v1';

function ensureTeachersPurgedMigration(): void {
  try {
    if (localStorage.getItem(CLEAR_TEACHERS_MIGRATION_KEY) === 'done') return;

    // Clear teachers and dependent schedule/availability/request records
    localStorage.setItem(STORAGE_KEYS.TEACHERS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.AVAILABILITIES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.SCHEDULES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.CHANGE_REQUESTS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify([]));

    // Strip all docente-role accounts and teacherId links from stored users
    const rawUsers = localStorage.getItem(STORAGE_KEYS.USERS);
    if (rawUsers && rawUsers !== 'undefined' && rawUsers !== 'null') {
      const parsedUsers = JSON.parse(rawUsers);
      if (Array.isArray(parsedUsers)) {
        const cleanedUsers = parsedUsers
          .filter((u: User) => u && u.role !== 'docente')
          .map((u: User) => {
            const { teacherId: _removed, ...rest } = u;
            return rest;
          });
        localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(cleanedUsers));
      }
    }

    // If current session belongs to a deleted docente, reset session cleanly
    const rawCurrent = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
    if (rawCurrent) {
      try {
        const cur = JSON.parse(rawCurrent);
        if (cur?.role === 'docente') {
          localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
          localStorage.removeItem('sghd_authenticated');
          localStorage.removeItem('sghd_logged_user_id');
          sessionStorage.removeItem('sghd_authenticated');
          sessionStorage.removeItem('sghd_logged_user_id');
        }
      } catch {
        // ignore
      }
    }

    // Clean stale teacher simulated emails
    localStorage.removeItem('universidade_licungo_simulated_emails');
    localStorage.removeItem('universidade_tobas_simulated_emails');

    localStorage.setItem(CLEAR_TEACHERS_MIGRATION_KEY, 'done');
  } catch (e) {
    console.warn('Error executing teacher purge migration:', e);
  }
}

const REMOVE_STUDENT_CREDENTIALS_MIGRATION_KEY = 'sghd_remove_student_credentials_v1';

function ensureStudentCredentialsRemovedMigration(): void {
  try {
    if (localStorage.getItem(REMOVE_STUDENT_CREDENTIALS_MIGRATION_KEY) === 'done') return;

    const rawUsers = localStorage.getItem(STORAGE_KEYS.USERS);
    if (rawUsers && rawUsers !== 'undefined' && rawUsers !== 'null') {
      const parsedUsers = JSON.parse(rawUsers);
      if (Array.isArray(parsedUsers)) {
        const cleanedUsers = parsedUsers.filter((u: User) => u && u.role !== 'estudante');
        localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(cleanedUsers));
      }
    }

    const rawCurrent = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
    if (rawCurrent) {
      try {
        const cur = JSON.parse(rawCurrent);
        if (cur?.role === 'estudante') {
          localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
          localStorage.removeItem('sghd_authenticated');
          localStorage.removeItem('sghd_logged_user_id');
          sessionStorage.removeItem('sghd_authenticated');
          sessionStorage.removeItem('sghd_logged_user_id');
        }
      } catch {
        // ignore
      }
    }

    localStorage.setItem(REMOVE_STUDENT_CREDENTIALS_MIGRATION_KEY, 'done');
  } catch (e) {
    console.warn('Error executing student credentials removal migration:', e);
  }
}

const PURGE_DIR_COORD_ROOMS_CLASSES_KEY = 'sghd_purge_dir_coord_rooms_classes_v1';

function ensureLeadershipRoomsClassesPurgedMigration(): void {
  try {
    if (localStorage.getItem(PURGE_DIR_COORD_ROOMS_CLASSES_KEY) === 'done') return;

    // 1. Remove all rooms/labs, classes, and dependent schedules
    localStorage.setItem(STORAGE_KEYS.ROOMS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.CLASSES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.SCHEDULES, JSON.stringify([]));

    // 2. Remove all diretor & coordenador accounts from stored users
    const rawUsers = localStorage.getItem(STORAGE_KEYS.USERS);
    if (rawUsers && rawUsers !== 'undefined' && rawUsers !== 'null') {
      const parsedUsers = JSON.parse(rawUsers);
      if (Array.isArray(parsedUsers)) {
        const cleanedUsers = parsedUsers.filter(
          (u: User) => u && u.role !== 'diretor' && u.role !== 'coordenador'
        );
        localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(cleanedUsers));
      }
    }

    // 3. Clear director fields from all stored departments
    const rawDepts = localStorage.getItem(STORAGE_KEYS.DEPARTMENTS);
    if (rawDepts && rawDepts !== 'undefined' && rawDepts !== 'null') {
      const parsedDepts = JSON.parse(rawDepts);
      if (Array.isArray(parsedDepts)) {
        const cleanedDepts = parsedDepts.map((d: Department) => {
          const {
            directorId: _dId,
            directorEmail: _dEmail,
            appointedBy: _aBy,
            appointedAt: _aAt,
            ...rest
          } = d;
          return {
            ...rest,
            manager: '',
            director: '',
          };
        });
        localStorage.setItem(STORAGE_KEYS.DEPARTMENTS, JSON.stringify(cleanedDepts));
      }
    }

    // 4. Clear coordinator fields from all stored courses
    const rawCourses = localStorage.getItem(STORAGE_KEYS.COURSES);
    if (rawCourses && rawCourses !== 'undefined' && rawCourses !== 'null') {
      const parsedCourses = JSON.parse(rawCourses);
      if (Array.isArray(parsedCourses)) {
        const cleanedCourses = parsedCourses.map((c: Course) => {
          const {
            coordinator: _coord,
            coordinatorId: _cId,
            coordinatorEmail: _cEmail,
            appointedBy: _aBy,
            appointedAt: _aAt,
            ...rest
          } = c;
          return rest;
        });
        localStorage.setItem(STORAGE_KEYS.COURSES, JSON.stringify(cleanedCourses));
      }
    }

    // 5. If current session belongs to a removed diretor or coordenador, reset auth session cleanly
    const rawCurrent = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
    if (rawCurrent) {
      try {
        const cur = JSON.parse(rawCurrent);
        if (cur?.role === 'diretor' || cur?.role === 'coordenador') {
          localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
          localStorage.removeItem('sghd_authenticated');
          localStorage.removeItem('sghd_logged_user_id');
          sessionStorage.removeItem('sghd_authenticated');
          sessionStorage.removeItem('sghd_logged_user_id');
        }
      } catch {
        // ignore
      }
    }

    localStorage.setItem(PURGE_DIR_COORD_ROOMS_CLASSES_KEY, 'done');
  } catch (e) {
    console.warn('Error executing leadership, rooms, and classes purge migration:', e);
  }
}

export const StorageService = {
  getUsers(): User[] {
    ensureTeachersPurgedMigration();
    ensureStudentCredentialsRemovedMigration();
    ensureLeadershipRoomsClassesPurgedMigration();
    const storedUsers = loadItem<User[]>(STORAGE_KEYS.USERS, INITIAL_USERS)
      .filter(u => u && u.role !== 'estudante');
    const storedTeachers = loadItem<Teacher[]>(STORAGE_KEYS.TEACHERS, INITIAL_TEACHERS);

    const teacherMap = new Map(storedTeachers.map(t => [t.id, t]));
    const LEGACY_PLACEHOLDER_PASSWORDS = new Set(['diretor123', 'coord123', 'docente123']);

    const ADMIN_INSTITUTIONAL_EMAIL = 'borgesjuniorj4@gmail.com';
    let usersModified = false;

    const normalized = storedUsers.map(u => {
      const defaultUser = INITIAL_USERS.find(iu => iu.id === u.id || iu.email.toLowerCase() === (u.email || '').toLowerCase());
      const linkedTeacher = u.teacherId ? teacherMap.get(u.teacherId) : storedTeachers.find(t => t.email && u.email && t.email.toLowerCase() === u.email.toLowerCase());
      let updated: User = u.name === 'Carlos Silva' ? { ...u, name: 'Borges Junior' } : { ...u };
      if (updated.name !== u.name) {
        usersModified = true;
      }

      if (
        updated.id === 'usr-admin' ||
        (updated.role === 'admin' && (!updated.email || updated.email.trim().toLowerCase() === 'admin@instituicao.edu'))
      ) {
        if (updated.email !== ADMIN_INSTITUTIONAL_EMAIL) {
          updated.email = ADMIN_INSTITUTIONAL_EMAIL;
          usersModified = true;
        }
      }

      if (!updated.birthDate && (defaultUser?.birthDate || linkedTeacher?.birthDate)) {
        updated.birthDate = defaultUser?.birthDate || linkedTeacher?.birthDate;
      }
      if (!updated.registeredAt) {
        updated.registeredAt = defaultUser?.registeredAt || linkedTeacher?.entryDate || (updated.appointedAt ? updated.appointedAt.slice(0, 10) : new Date().toISOString().slice(0, 10));
      }

      if (!updated.password || !updated.password.trim() || (['diretor', 'coordenador', 'docente'].includes(updated.role) && LEGACY_PLACEHOLDER_PASSWORDS.has(updated.password.trim()))) {
        if (updated.role === 'admin') {
          updated.password = defaultUser?.password || 'admin123';
        } else if (updated.role === 'gestor') {
          updated.password = defaultUser?.password || 'gestor123';
        } else {
          updated.password = defaultUser?.password || generatePasswordFromDates(updated.birthDate, updated.registeredAt).password;
        }
      }
      if (!updated.status) {
        updated.status = 'Ativo';
      }
      if (!updated.departmentId && defaultUser?.departmentId) {
        updated.departmentId = defaultUser.departmentId;
      }
      if (!updated.teacherId && defaultUser?.teacherId) {
        updated.teacherId = defaultUser.teacherId;
      }
      if (!updated.username && defaultUser?.username) {
        updated.username = defaultUser.username;
      }
      return updated;
    });

    // Ensure all initial users exist
    for (const iu of INITIAL_USERS) {
      const exists = normalized.some(
        u => u.id === iu.id || u.email.toLowerCase() === iu.email.toLowerCase() || (iu.teacherId && u.teacherId === iu.teacherId)
      );
      if (!exists) {
        normalized.push({ ...iu });
      }
    }

    // Ensure every teacher in storage has a valid user account for login validation
    for (const t of storedTeachers) {
      const hasUser = normalized.some(
        u => u.teacherId === t.id || (t.userId && u.id === t.userId) || (t.email && u.email.toLowerCase() === t.email.toLowerCase())
      );
      if (!hasUser && t.email) {
        const regDate = t.entryDate || new Date().toISOString().slice(0, 10);
        normalized.push({
          id: t.userId || `usr-doc-${t.id}`,
          username: generateInstitutionalUsername('docente', normalized),
          name: t.name,
          email: t.email.trim().toLowerCase(),
          role: 'docente',
          roleTitle: t.category || 'Docente',
          status: t.status === 'Inativo' ? 'Inativo' : 'Ativo',
          birthDate: t.birthDate || undefined,
          registeredAt: regDate,
          password: generatePasswordFromDates(t.birthDate, regDate).password,
          departmentId: t.departmentId,
          teacherId: t.id,
        });
      }
    }

    // Enforce institutional username prefix on diretor (00.0000.0000...), coordenador (10.1000.0000...), docente (90.0000.0000...)
    for (const u of normalized) {
      const requiredPrefix = getRoleUsernamePrefix(u.role);
      if (requiredPrefix && (!u.username || !u.username.startsWith(requiredPrefix))) {
        const defaultMatch = INITIAL_USERS.find(iu => iu.id === u.id && iu.username?.startsWith(requiredPrefix));
        u.username = defaultMatch?.username || generateInstitutionalUsername(u.role, normalized, u.id);
        usersModified = true;
      }
    }

    if (usersModified) {
      saveItem(STORAGE_KEYS.USERS, normalized);
    }

    return normalized;
  },
  saveUsers(users: User[]) {
    saveItem(STORAGE_KEYS.USERS, users);
  },

  getCurrentUser(): User {
    const stored = loadItem<User | null>(STORAGE_KEYS.CURRENT_USER, null);
    if (stored) {
      const allUsers = this.getUsers();
      const matched = allUsers.find(u => u.id === stored.id || u.email.toLowerCase() === (stored.email || '').toLowerCase());
      if (matched) return matched;
      const defaultUser = INITIAL_USERS.find(iu => iu.id === stored.id || iu.email === stored.email);
      let res = stored.name === 'Carlos Silva' ? { ...stored, name: 'Borges Junior' } : stored;
      if (res.role === 'admin' && (res.id === 'usr-admin' || !res.email || res.email.trim().toLowerCase() === 'admin@instituicao.edu')) {
        res = { ...res, email: 'borgesjuniorj4@gmail.com' };
      }
      if (!res.password && defaultUser?.password) {
        res = { ...res, password: defaultUser.password };
      }
      return res;
    }
    return INITIAL_USERS[0]; // Admin by default
  },
  setCurrentUser(user: User) {
    saveItem(STORAGE_KEYS.CURRENT_USER, user);
  },

  getDepartments(): Department[] {
    ensureLeadershipRoomsClassesPurgedMigration();
    return loadItem<Department[]>(STORAGE_KEYS.DEPARTMENTS, INITIAL_DEPARTMENTS);
  },
  saveDepartments(deps: Department[]) {
    saveItem(STORAGE_KEYS.DEPARTMENTS, deps);
  },

  getTeachers(): Teacher[] {
    ensureTeachersPurgedMigration();
    const stored = loadItem<Teacher[]>(STORAGE_KEYS.TEACHERS, INITIAL_TEACHERS);
    return stored.map(t => {
      const def = INITIAL_TEACHERS.find(it => it.id === t.id);
      if (!t.userId && def?.userId) {
        return { ...t, userId: def.userId };
      }
      return t;
    });
  },
  saveTeachers(teachers: Teacher[]) {
    saveItem(STORAGE_KEYS.TEACHERS, teachers);
  },

  getCourses(): Course[] {
    ensureLeadershipRoomsClassesPurgedMigration();
    return loadItem<Course[]>(STORAGE_KEYS.COURSES, INITIAL_COURSES);
  },
  saveCourses(courses: Course[]) {
    saveItem(STORAGE_KEYS.COURSES, courses);
  },

  getSubjects(): Subject[] {
    return loadItem<Subject[]>(STORAGE_KEYS.SUBJECTS, INITIAL_SUBJECTS);
  },
  saveSubjects(subs: Subject[]) {
    saveItem(STORAGE_KEYS.SUBJECTS, subs);
  },

  getClasses(): ClassGroup[] {
    ensureLeadershipRoomsClassesPurgedMigration();
    return loadItem<ClassGroup[]>(STORAGE_KEYS.CLASSES, INITIAL_CLASSES);
  },
  saveClasses(classes: ClassGroup[]) {
    saveItem(STORAGE_KEYS.CLASSES, classes);
  },

  getRooms(): Room[] {
    ensureLeadershipRoomsClassesPurgedMigration();
    return loadItem<Room[]>(STORAGE_KEYS.ROOMS, INITIAL_ROOMS);
  },
  saveRooms(rooms: Room[]) {
    saveItem(STORAGE_KEYS.ROOMS, rooms);
  },

  getPeriods(): AcademicPeriod[] {
    const periods = loadItem<AcademicPeriod[]>(STORAGE_KEYS.PERIODS, INITIAL_ACADEMIC_PERIODS);
    const updated = synchronizeAcademicPeriodsWithDate(periods);
    if (updated !== periods) {
      saveItem(STORAGE_KEYS.PERIODS, updated);
      return updated;
    }
    return periods;
  },
  savePeriods(periods: AcademicPeriod[]) {
    saveItem(STORAGE_KEYS.PERIODS, periods);
  },

  getAvailabilities(): TeacherAvailability[] {
    const avail = loadItem<TeacherAvailability[]>(STORAGE_KEYS.AVAILABILITIES, INITIAL_AVAILABILITIES);
    const LEGACY_TO_45_MAP: Record<string, string> = {
      '08:00-10:00': '07:00-07:45',
      '10:00-12:00': '09:30-10:15',
      '07:00-07:50': '07:00-07:45',
      '07:50-08:40': '07:45-08:30',
      '08:40-09:30': '08:30-09:15',
      '09:45-10:35': '09:30-10:15',
      '10:35-11:25': '10:15-11:00',
      '11:00-11:50': '11:00-11:45',
      '12:00-12:50': '12:00-12:45',
      '12:50-13:40': '12:45-13:30',
      '13:40-14:30': '13:30-14:15',
      '14:45-15:35': '14:30-15:15',
      '15:35-16:25': '15:15-16:00',
      '16:25-17:15': '16:00-16:45',
      '17:00-17:50': '16:45-17:30',
      '18:00-18:50': '18:00-18:45',
      '18:50-19:40': '18:45-19:30',
      '19:40-20:30': '19:30-20:15',
      '20:45-21:35': '20:30-21:15',
      '21:35-22:25': '21:15-22:00',
    };
    let changed = false;
    const migrated = avail.map(a => {
      const mapped = LEGACY_TO_45_MAP[a.timeSlot];
      if (mapped) {
        changed = true;
        return { ...a, timeSlot: mapped };
      }
      return a;
    });
    if (changed) {
      saveItem(STORAGE_KEYS.AVAILABILITIES, migrated);
      return migrated;
    }
    return avail;
  },
  saveAvailabilities(avail: TeacherAvailability[]) {
    saveItem(STORAGE_KEYS.AVAILABILITIES, avail);
  },

  getSchedules(): ScheduleItem[] {
    ensureLeadershipRoomsClassesPurgedMigration();
    const list = loadItem<ScheduleItem[]>(STORAGE_KEYS.SCHEDULES, INITIAL_SCHEDULES);
    const LEGACY_SLOT_MAP: Record<string, { startTime: string; endTime: string }> = {
      '08:00-10:00': { startTime: '07:00', endTime: '07:45' },
      '10:00-12:00': { startTime: '09:30', endTime: '10:15' },
      '14:00-16:00': { startTime: '12:00', endTime: '12:45' },
      '16:00-18:00': { startTime: '14:30', endTime: '15:15' },
      '07:00-07:50': { startTime: '07:00', endTime: '07:45' },
      '07:50-08:40': { startTime: '07:45', endTime: '08:30' },
      '08:40-09:30': { startTime: '08:30', endTime: '09:15' },
      '09:45-10:35': { startTime: '09:30', endTime: '10:15' },
      '10:35-11:25': { startTime: '10:15', endTime: '11:00' },
      '11:00-11:50': { startTime: '11:00', endTime: '11:45' },
      '12:00-12:50': { startTime: '12:00', endTime: '12:45' },
      '12:50-13:40': { startTime: '12:45', endTime: '13:30' },
      '13:40-14:30': { startTime: '13:30', endTime: '14:15' },
      '14:45-15:35': { startTime: '14:30', endTime: '15:15' },
      '15:35-16:25': { startTime: '15:15', endTime: '16:00' },
      '16:25-17:15': { startTime: '16:00', endTime: '16:45' },
      '17:00-17:50': { startTime: '16:45', endTime: '17:30' },
      '18:00-18:50': { startTime: '18:00', endTime: '18:45' },
      '18:50-19:40': { startTime: '18:45', endTime: '19:30' },
      '19:40-20:30': { startTime: '19:30', endTime: '20:15' },
      '20:45-21:35': { startTime: '20:30', endTime: '21:15' },
      '21:35-22:25': { startTime: '21:15', endTime: '22:00' },
    };

    let changed = false;
    const migrated = list.map(s => {
      const key = `${s.startTime}-${s.endTime}`;
      const mapped = LEGACY_SLOT_MAP[key];
      if (mapped) {
        changed = true;
        return { ...s, startTime: mapped.startTime, endTime: mapped.endTime };
      }
      const [sh, sm] = (s.startTime || '07:00').split(':').map(Number);
      const [eh, em] = (s.endTime || '').split(':').map(Number);
      if (!s.endTime || Number.isNaN(eh) || Number.isNaN(em) || (eh * 60 + em) <= (sh * 60 + sm)) {
        changed = true;
        return { ...s, endTime: addMinutesToTime(s.startTime || '07:00', 45) };
      }
      return s;
    });
    if (changed) {
      saveItem(STORAGE_KEYS.SCHEDULES, migrated);
      return migrated;
    }
    return list;
  },
  saveSchedules(schedules: ScheduleItem[]) {
    saveItem(STORAGE_KEYS.SCHEDULES, schedules);
  },

  getChangeRequests(): ChangeRequest[] {
    return loadItem<ChangeRequest[]>(STORAGE_KEYS.CHANGE_REQUESTS, INITIAL_CHANGE_REQUESTS);
  },
  saveChangeRequests(reqs: ChangeRequest[]) {
    saveItem(STORAGE_KEYS.CHANGE_REQUESTS, reqs);
  },

  getNotifications(): NotificationItem[] {
    return loadItem<NotificationItem[]>(STORAGE_KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
  },
  saveNotifications(notifs: NotificationItem[]) {
    saveItem(STORAGE_KEYS.NOTIFICATIONS, notifs);
  },

  getAuditLogs(): AuditLog[] {
    return loadItem<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
  },
  saveAuditLogs(logs: AuditLog[]) {
    saveItem(STORAGE_KEYS.AUDIT_LOGS, logs);
  },

  addAudit(
    currentUser: User,
    action: string,
    entity: string,
    entityId: string,
    oldData?: string,
    newData?: string
  ) {
    const logs = this.getAuditLogs();
    const newLog: AuditLog = {
      id: `aud-${Date.now()}`,
      userId: currentUser.id,
      userName: `${currentUser.name} (${currentUser.role})`,
      userRole: currentUser.roleTitle,
      action,
      entity,
      entityId,
      oldData: oldData || '---',
      newData: newData || '---',
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
    };
    const updated = [newLog, ...logs];
    this.saveAuditLogs(updated);
    return updated;
  },

  addNotification(title: string, message: string, type: 'info' | 'warning' | 'success' | 'alert' = 'info') {
    const notifs = this.getNotifications();
    const newNotif: NotificationItem = {
      id: `notif-${Date.now()}`,
      title,
      message,
      type,
      read: false,
      createdAt: new Date().toISOString(),
    };
    const updated = [newNotif, ...notifs];
    this.saveNotifications(updated);
    return updated;
  },

  resetAllData() {
    localStorage.removeItem(STORAGE_KEYS.USERS);
    localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    localStorage.removeItem(STORAGE_KEYS.DEPARTMENTS);
    localStorage.removeItem(STORAGE_KEYS.TEACHERS);
    localStorage.removeItem(STORAGE_KEYS.COURSES);
    localStorage.removeItem(STORAGE_KEYS.SUBJECTS);
    localStorage.removeItem(STORAGE_KEYS.CLASSES);
    localStorage.removeItem(STORAGE_KEYS.ROOMS);
    localStorage.removeItem(STORAGE_KEYS.PERIODS);
    localStorage.removeItem(STORAGE_KEYS.AVAILABILITIES);
    localStorage.removeItem(STORAGE_KEYS.SCHEDULES);
    localStorage.removeItem(STORAGE_KEYS.CHANGE_REQUESTS);
    localStorage.removeItem(STORAGE_KEYS.NOTIFICATIONS);
    localStorage.removeItem(STORAGE_KEYS.AUDIT_LOGS);
  },

  resetToDefaults() {
    this.resetAllData();
  },

  getStorageStatistics() {
    let totalKeys = 0;
    let sghdKeys = 0;
    let estimatedSizeBytes = 0;
    try {
      totalKeys = localStorage.length;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) {
          if (key.startsWith('sghd_')) sghdKeys++;
          const val = localStorage.getItem(key) || '';
          estimatedSizeBytes += (key.length + val.length) * 2;
        }
      }
    } catch (e) {
      console.warn('Error reading storage statistics:', e);
    }

    const currentData = this.loadInitialData();

    return {
      totalKeys,
      sghdKeys,
      estimatedSizeBytes,
      estimatedSizeKB: (estimatedSizeBytes / 1024).toFixed(2),
      counts: {
        users: currentData.users.length,
        teachers: currentData.teachers.length,
        departments: currentData.departments.length,
        courses: currentData.courses.length,
        subjects: currentData.subjects.length,
        classes: currentData.classes.length,
        rooms: currentData.rooms.length,
        periods: currentData.periods.length,
        availabilities: currentData.availabilities.length,
        schedules: currentData.schedules.length,
        changeRequests: currentData.changeRequests.length,
        notifications: currentData.notifications.length,
        auditLogs: currentData.auditLogs.length,
      },
    };
  },

  exportFullStorageBackup(currentUser?: User, downloadFile = true) {
    const rawLocalStorage: Record<string, string> = {};
    let totalKeys = 0;
    try {
      totalKeys = localStorage.length;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) {
          const val = localStorage.getItem(key);
          if (val !== null) {
            rawLocalStorage[key] = val;
          }
        }
      }
    } catch (e) {
      console.warn('Could not read full localStorage raw entries:', e);
    }

    const activeState = this.loadInitialData();

    const backupPayload = {
      metadata: {
        appName: 'Universidade Licungo - SGHD (Sistema de Gestão de Horários de Docentes)',
        version: '2.0',
        exportedAt: new Date().toISOString(),
        exportedBy: currentUser ? `${currentUser.name} (${currentUser.role})` : 'Administrador',
        totalStorageKeys: totalKeys,
        summary: {
          users: activeState.users.length,
          teachers: activeState.teachers.length,
          departments: activeState.departments.length,
          courses: activeState.courses.length,
          subjects: activeState.subjects.length,
          classes: activeState.classes.length,
          rooms: activeState.rooms.length,
          periods: activeState.periods.length,
          availabilities: activeState.availabilities.length,
          schedules: activeState.schedules.length,
          changeRequests: activeState.changeRequests.length,
          notifications: activeState.notifications.length,
          auditLogs: activeState.auditLogs.length,
        },
      },
      state: activeState,
      rawLocalStorage,
    };

    if (downloadFile && typeof window !== 'undefined') {
      try {
        const jsonString = JSON.stringify(backupPayload, null, 2);
        const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const nowStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
        a.href = url;
        a.download = `universidade_licungo_sghd_backup_${nowStr}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } catch (err) {
        console.error('Error triggering file download:', err);
      }
    }

    return backupPayload;
  },

  importFullStorageBackup(backupJson: any): {
    success: boolean;
    message: string;
    restoredData?: ReturnType<typeof StorageService.loadInitialData>;
    counts?: Record<string, number>;
  } {
    if (!backupJson || typeof backupJson !== 'object') {
      return { success: false, message: 'Ficheiro JSON inválido ou vazio.' };
    }

    try {
      // 1. If rawLocalStorage is present, restore all raw keys
      if (backupJson.rawLocalStorage && typeof backupJson.rawLocalStorage === 'object') {
        const entries = Object.entries(backupJson.rawLocalStorage);
        for (const [key, val] of entries) {
          if (typeof val === 'string') {
            localStorage.setItem(key, val);
          } else {
            localStorage.setItem(key, JSON.stringify(val));
          }
        }
      }

      // 2. Extract structured state either from backupJson.state or direct fields
      const stateObj = backupJson.state || backupJson;

      if (Array.isArray(stateObj.users)) this.saveUsers(stateObj.users);
      if (Array.isArray(stateObj.teachers)) this.saveTeachers(stateObj.teachers);
      if (Array.isArray(stateObj.departments)) this.saveDepartments(stateObj.departments);
      if (Array.isArray(stateObj.courses)) this.saveCourses(stateObj.courses);
      if (Array.isArray(stateObj.subjects)) this.saveSubjects(stateObj.subjects);
      if (Array.isArray(stateObj.classes)) this.saveClasses(stateObj.classes);
      if (Array.isArray(stateObj.rooms)) this.saveRooms(stateObj.rooms);
      if (Array.isArray(stateObj.periods)) this.savePeriods(stateObj.periods);
      if (Array.isArray(stateObj.availabilities)) this.saveAvailabilities(stateObj.availabilities);
      if (Array.isArray(stateObj.schedules)) this.saveSchedules(stateObj.schedules);
      if (Array.isArray(stateObj.changeRequests)) this.saveChangeRequests(stateObj.changeRequests);
      if (Array.isArray(stateObj.notifications)) this.saveNotifications(stateObj.notifications);
      if (Array.isArray(stateObj.auditLogs)) this.saveAuditLogs(stateObj.auditLogs);
      if (stateObj.currentUser && typeof stateObj.currentUser === 'object') {
        this.setCurrentUser(stateObj.currentUser);
      }

      // 3. Load fresh state to verify
      const freshData = this.loadInitialData();

      const counts = {
        users: freshData.users.length,
        teachers: freshData.teachers.length,
        departments: freshData.departments.length,
        courses: freshData.courses.length,
        subjects: freshData.subjects.length,
        classes: freshData.classes.length,
        rooms: freshData.rooms.length,
        periods: freshData.periods.length,
        availabilities: freshData.availabilities.length,
        schedules: freshData.schedules.length,
        changeRequests: freshData.changeRequests.length,
        notifications: freshData.notifications.length,
        auditLogs: freshData.auditLogs.length,
      };

      return {
        success: true,
        message: 'Estado do localStorage e dados do sistema restaurados com sucesso!',
        restoredData: freshData,
        counts,
      };
    } catch (err: any) {
      console.error('Error restoring backup into localStorage:', err);
      return {
        success: false,
        message: `Falha ao restaurar os dados do backup: ${err?.message || 'Erro desconhecido'}`,
      };
    }
  },

  loadInitialData() {
    ensureTeachersPurgedMigration();
    ensureStudentCredentialsRemovedMigration();
    ensureLeadershipRoomsClassesPurgedMigration();
    return {
      users: this.getUsers(),
      currentUser: this.getCurrentUser(),
      departments: this.getDepartments(),
      teachers: this.getTeachers(),
      courses: this.getCourses(),
      subjects: this.getSubjects(),
      classes: this.getClasses(),
      rooms: this.getRooms(),
      periods: this.getPeriods(),
      availabilities: this.getAvailabilities(),
      schedules: this.getSchedules(),
      changeRequests: this.getChangeRequests(),
      notifications: this.getNotifications(),
      auditLogs: this.getAuditLogs(),
    };
  },
};
