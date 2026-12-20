import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { 
  ScheduleItem, Teacher, Department, Course, Subject, 
  ClassGroup, Room, AcademicPeriod, TeacherAvailability, 
  ChangeRequest, AuditLogEntry, NotificationItem, UserRole, 
  ScheduleStatus, User 
} from './types';
import { 
  INITIAL_USERS, INITIAL_DEPARTMENTS, INITIAL_COURSES, 
  INITIAL_SUBJECTS, INITIAL_CLASSES, INITIAL_ROOMS, 
  INITIAL_PERIODS, INITIAL_TEACHERS, INITIAL_SCHEDULES, 
  INITIAL_AVAILABILITIES, INITIAL_CHANGE_REQUESTS, 
  INITIAL_AUDIT_LOGS, INITIAL_NOTIFICATIONS 
} from './data/initialData';
import { StorageService } from './services/storageService';
import { ConflictService } from './services/conflictService';
import {
  generateInstitutionalUsername,
  validateRoleUsername,
  generatePasswordFromDates,
  getTodayIsoDate,
  getRoleUsernamePrefix,
  addMinutesToTime,
  LESSON_DURATION_MINUTES,
} from './services/credentialService';
import { useIdleTimer } from './hooks/useIdleTimer';

// Subcomponents
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { SchedulesView } from './components/SchedulesView';
import { ConflictsView } from './components/ConflictsView';
import { AvailabilityView } from './components/AvailabilityView';
import { TeachersView } from './components/TeachersView';
import { AcademicDataView } from './components/AcademicDataView';
import { ChangeRequestsView } from './components/ChangeRequestsView';
import { AuditLogsView } from './components/AuditLogsView';
import { ReportsView } from './components/ReportsView';
import { AdminView } from './components/AdminView';
import { ScheduleModal } from './components/ScheduleModal';
import { AutoGenerateModal } from './components/AutoGenerateModal';
import { LockScreen } from './components/LockScreen';
import { LoginScreen } from './components/LoginScreen';
import { TeacherSchedulePdfModal } from './components/TeacherSchedulePdfModal';
import { SimulatedEmailToast } from './components/SimulatedEmailToast';
import { SimulatedEmailsModal } from './components/SimulatedEmailsModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { 
  sendScheduleEmailNotification, 
  SimulatedEmail, 
  getStoredSimulatedEmails 
} from './services/emailNotificationService';
import {
  checkSqlBackendStatus,
  clearSqlAuthToken,
  fetchSqlFullState,
  fetchSqlPublicCatalog,
  hasSqlAuthToken,
  syncSqlResource,
  type SqlHealthInfo,
  type SqlResourceName,
} from './services/sqlApiService';
import {
  BackupExportService,
  computeNextExportIso,
  type AutoBackupConfig,
} from './services/backupExportService';
import {
  getActiveAcademicPeriod,
  getLocalTodayIsoDate,
  synchronizeAcademicPeriodsWithDate,
} from './utils/academicPeriodUtils';
import {
  applyCoordinatorAssignment,
  applyDirectorAssignment,
  demoteUnassignedLeaderInLists,
} from './utils/leadershipSync';

const BOOTSTRAPPED_ADMIN_EMAIL = 'borgesjuniorj4@gmail.com';

export default function App() {
  // Load data or initialize
  const [dataLoaded, setDataLoaded] = useState(false);
  const [sqlStatus, setSqlStatus] = useState<SqlHealthInfo>({ configured: false, connected: false });
  const [sqlHydrated, setSqlHydrated] = useState(false);
  const justHydratedResourcesRef = useRef<Set<SqlResourceName>>(new Set());
  const [autoBackupConfig, setAutoBackupConfig] = useState<AutoBackupConfig>(() =>
    BackupExportService.getAutoBackupConfig()
  );
  const isAutoExportingRef = useRef(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Authentication State: Require password on entry
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('sghd_authenticated') === 'true';
    } catch {
      return false;
    }
  });

  const [users, setUsers] = useState<User[]>(() => {
    try {
      const stored = StorageService.getUsers();
      if (stored && stored.length) return stored;
    } catch {
      // ignore
    }
    return INITIAL_USERS;
  });

  const [currentUser, setCurrentUser] = useState<User>(() => {
    try {
      const studentJson = sessionStorage.getItem('sghd_student_session_user');
      if (studentJson) {
        const parsedStudent = JSON.parse(studentJson);
        if (parsedStudent && parsedStudent.role === 'estudante') {
          return parsedStudent;
        }
      }
      const storedId = sessionStorage.getItem('sghd_logged_user_id');
      if (storedId) {
        const storedUsers = StorageService.getUsers();
        const found = (storedUsers.length ? storedUsers : INITIAL_USERS).find(u => u.id === storedId);
        if (found) return found;
      }
    } catch {
      // ignore
    }
    return INITIAL_USERS[0]; // Admin by default
  });

  const [currentTab, setCurrentTab] = useState<string>(() => {
    try {
      const studentJson = sessionStorage.getItem('sghd_student_session_user');
      if (studentJson) {
        const parsedStudent = JSON.parse(studentJson);
        if (parsedStudent?.role === 'estudante') return 'schedules';
      }
    } catch {
      // ignore
    }
    return 'dashboard';
  });

  const [schedules, setSchedules] = useState<ScheduleItem[]>(INITIAL_SCHEDULES);
  const [teachers, setTeachers] = useState<Teacher[]>(INITIAL_TEACHERS);
  const [departments, setDepartments] = useState<Department[]>(INITIAL_DEPARTMENTS);
  const [courses, setCourses] = useState<Course[]>(INITIAL_COURSES);
  const [subjects, setSubjects] = useState<Subject[]>(INITIAL_SUBJECTS);
  const [classes, setClasses] = useState<ClassGroup[]>(INITIAL_CLASSES);
  const [rooms, setRooms] = useState<Room[]>(INITIAL_ROOMS);
  const [periods, setPeriods] = useState<AcademicPeriod[]>(INITIAL_PERIODS);
  const activePeriod = useMemo(() => getActiveAcademicPeriod(periods), [periods]);
  const lastPeriodDateRef = useRef<string>(getLocalTodayIsoDate());
  const [availabilities, setAvailabilities] = useState<TeacherAvailability[]>(INITIAL_AVAILABILITIES);
  const [changeRequests, setChangeRequests] = useState<ChangeRequest[]>(INITIAL_CHANGE_REQUESTS);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(INITIAL_AUDIT_LOGS);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);

  // Modal helpers for global triggers
  const [globalScheduleModalOpen, setGlobalScheduleModalOpen] = useState(false);
  const [globalEditingSchedule, setGlobalEditingSchedule] = useState<ScheduleItem | null>(null);
  const [globalAutoModalOpen, setGlobalAutoModalOpen] = useState(false);

  // Teacher Schedule PDF Generation Modal (RN06 & Official Printing)
  const [teacherPdfModalOpen, setTeacherPdfModalOpen] = useState(false);
  const [teacherPdfModalTeacherId, setTeacherPdfModalTeacherId] = useState<string | undefined>(undefined);
  const [teacherPdfModalPeriodId, setTeacherPdfModalPeriodId] = useState<string | undefined>(undefined);

  const handleOpenTeacherPdfModal = (teacherId?: string, periodId?: string) => {
    if (currentUser.role === 'estudante') return;
    const enforcedTeacherId = currentUser.role === 'docente' ? effectiveTeacherId : teacherId;
    setTeacherPdfModalTeacherId(enforcedTeacherId);
    setTeacherPdfModalPeriodId(periodId);
    setTeacherPdfModalOpen(true);
  };

  // Simulated Email Notification System State
  const [simulatedEmailsModalOpen, setSimulatedEmailsModalOpen] = useState(false);
  const [previewSimulatedEmail, setPreviewSimulatedEmail] = useState<SimulatedEmail | null>(null);
  const [simulatedEmailsCount, setSimulatedEmailsCount] = useState<number>(() => getStoredSimulatedEmails().length);

  useEffect(() => {
    const handleEmailsUpdated = () => {
      setSimulatedEmailsCount(getStoredSimulatedEmails().length);
    };
    window.addEventListener('sghd:simulated_emails_updated', handleEmailsUpdated);
    return () => window.removeEventListener('sghd:simulated_emails_updated', handleEmailsUpdated);
  }, []);

  // Session Lock & 30-minute Idle Timer
  const IDLE_TIMEOUT_MINUTES = 30;
  const IDLE_TIMEOUT_MS = IDLE_TIMEOUT_MINUTES * 60 * 1000;

  const [isLocked, setIsLocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sghd_session_locked') === 'true';
    } catch {
      return false;
    }
  });

  const handleLockSession = useCallback(() => {
    setIsLocked(true);
    try {
      localStorage.setItem('sghd_session_locked', 'true');
    } catch {
      // ignore
    }
  }, []);

  const { resetTimer } = useIdleTimer({
    timeoutMs: IDLE_TIMEOUT_MS,
    onIdle: handleLockSession,
    enabled: !isLocked && currentUser.role !== 'estudante',
  });

  const handleUnlockSession = useCallback(() => {
    setIsLocked(false);
    try {
      localStorage.removeItem('sghd_session_locked');
    } catch {
      // ignore
    }
    resetTimer();
  }, [resetTimer]);

  // Load from local storage on mount
  useEffect(() => {
    try {
      const stored = StorageService.loadInitialData();
      setUsers(stored.users);
      setSchedules(stored.schedules);
      setTeachers(stored.teachers);
      setDepartments(stored.departments);
      setCourses(stored.courses);
      setSubjects(stored.subjects);
      setClasses(stored.classes);
      setRooms(stored.rooms);
      setPeriods(stored.periods);
      setAvailabilities(stored.availabilities);
      setChangeRequests(stored.changeRequests);
      setAuditLogs((stored.auditLogs || []).map(log => ({
        ...log,
        userName: log.userName?.replace('Carlos Silva', 'Borges Junior'),
        details: log.details?.replace('Carlos Silva', 'Borges Junior'),
      })));
      setNotifications(stored.notifications);

      const activeStillExists = currentUser.role === 'estudante' || stored.users.some(u => u.id === currentUser.id);
      if (!activeStillExists) {
        setCurrentUser(stored.users[0] || INITIAL_USERS[0]);
        setIsAuthenticated(false);
        try {
          sessionStorage.removeItem('sghd_authenticated');
          sessionStorage.removeItem('sghd_logged_user_id');
          sessionStorage.removeItem('sghd_student_session_user');
          localStorage.removeItem('sghd_authenticated');
          localStorage.removeItem('sghd_logged_user_id');
        } catch {
          // ignore
        }
      } else {
        setCurrentUser(prev => {
          let next = prev.name === 'Carlos Silva' ? { ...prev, name: 'Borges Junior' } : prev;
          if (
            next.role === 'admin' &&
            (next.id === 'usr-admin' || !next.email || next.email.trim().toLowerCase() === 'admin@instituicao.edu')
          ) {
            const syncedAdmin = stored.users.find(u => u.id === next.id || u.role === 'admin');
            next = syncedAdmin
              ? { ...next, ...syncedAdmin, email: BOOTSTRAPPED_ADMIN_EMAIL }
              : { ...next, email: BOOTSTRAPPED_ADMIN_EMAIL };
          }
          return next;
        });
      }
    } catch (e) {
      console.warn('Could not load localStorage, using defaults', e);
    } finally {
      setDataLoaded(true);
    }

    let cancelled = false;
    void (async () => {
      const status = await checkSqlBackendStatus();
      if (cancelled) return;
      setSqlStatus(status);
      if (status.connected) {
        try {
          const studentSession = sessionStorage.getItem('sghd_student_session_user');
          if (!studentSession && !hasSqlAuthToken()) {
            setIsAuthenticated(false);
          }
        } catch {
          // ignore
        }

        const catalog = await fetchSqlPublicCatalog();
        if (!cancelled && catalog) {
          if (catalog.departments.length > 0) setDepartments(catalog.departments);
          if (catalog.courses.length > 0) setCourses(catalog.courses);
          if (catalog.subjects.length > 0) setSubjects(catalog.subjects);
          if (catalog.periods.length > 0) setPeriods(synchronizeAcademicPeriodsWithDate(catalog.periods));
          setClasses(catalog.classes);
          setRooms(catalog.rooms);
          setSchedules(catalog.schedules);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const hydrateStateFromSql = useCallback(async () => {
    const state = await fetchSqlFullState();
    if (!state) return;
    justHydratedResourcesRef.current = new Set<SqlResourceName>([
      'users',
      'departments',
      'courses',
      'periods',
      'teachers',
      'subjects',
      'classes',
      'rooms',
      'schedules',
      'availabilities',
      'change-requests',
      'notifications',
      'audit-logs',
    ]);
    if (state.users.length > 0) {
      setUsers(state.users);
      setCurrentUser(prev => {
        const matched = state.users.find(
          u => u.id === prev.id || (prev.email && u.email && u.email.toLowerCase() === prev.email.toLowerCase())
        );
        if (
          matched &&
          (matched.role !== prev.role ||
            matched.courseId !== prev.courseId ||
            matched.departmentId !== prev.departmentId ||
            matched.roleTitle !== prev.roleTitle)
        ) {
          return { ...prev, ...matched };
        }
        return prev;
      });
    }
    setDepartments(state.departments);
    setTeachers(state.teachers);
    setCourses(state.courses);
    setSubjects(state.subjects);
    setClasses(state.classes);
    setRooms(state.rooms);
    setPeriods(synchronizeAcademicPeriodsWithDate(state.periods));
    setAvailabilities(state.availabilities);
    setSchedules(state.schedules);
    setChangeRequests(state.changeRequests);
    setNotifications(state.notifications);
    setAuditLogs(state.auditLogs);
    setSqlHydrated(true);
  }, []);

  useEffect(() => {
    if (!dataLoaded) return;
    StorageService.saveUsers(users);
  }, [users, dataLoaded]);

  // Sync state changes to storage
  useEffect(() => {
    if (!dataLoaded) return;
    StorageService.saveSchedules(schedules);
  }, [schedules, dataLoaded]);

  useEffect(() => {
    if (!dataLoaded) return;
    StorageService.saveTeachers(teachers);
  }, [teachers, dataLoaded]);

  useEffect(() => {
    if (!dataLoaded) return;
    StorageService.saveAvailabilities(availabilities);
  }, [availabilities, dataLoaded]);

  useEffect(() => {
    if (!dataLoaded) return;
    StorageService.saveChangeRequests(changeRequests);
  }, [changeRequests, dataLoaded]);

  useEffect(() => {
    if (!dataLoaded) return;
    StorageService.saveAuditLogs(auditLogs);
  }, [auditLogs, dataLoaded]);

  useEffect(() => {
    if (!dataLoaded) return;
    StorageService.saveNotifications(notifications);
  }, [notifications, dataLoaded]);

  useEffect(() => {
    if (!dataLoaded) return;
    StorageService.saveDepartments(departments);
  }, [departments, dataLoaded]);

  useEffect(() => {
    if (!dataLoaded) return;
    StorageService.saveCourses(courses);
  }, [courses, dataLoaded]);

  useEffect(() => {
    if (!dataLoaded) return;
    StorageService.saveSubjects(subjects);
  }, [subjects, dataLoaded]);

  useEffect(() => {
    if (!dataLoaded) return;
    StorageService.saveClasses(classes);
  }, [classes, dataLoaded]);

  useEffect(() => {
    if (!dataLoaded) return;
    StorageService.saveRooms(rooms);
  }, [rooms, dataLoaded]);

  useEffect(() => {
    if (!dataLoaded) return;
    StorageService.savePeriods(periods);
  }, [periods, dataLoaded]);

  // Automatic calendar-date synchronization for academic periods (year & semester rollover)
  useEffect(() => {
    if (!dataLoaded) return;

    const syncPeriodsForCurrentDate = () => {
      const today = getLocalTodayIsoDate();
      const prevDate = lastPeriodDateRef.current;
      lastPeriodDateRef.current = today;

      setPeriods(prev => {
        const synchronized = synchronizeAcademicPeriodsWithDate(prev, today, prevDate !== today);
        if (synchronized === prev) return prev;

        const prevActive = prev.find(p => p.isCurrent);
        const nextActive = synchronized.find(p => p.isCurrent);
        if (prevDate !== today && nextActive && prevActive?.id !== nextActive.id) {
          const label = `${nextActive.academicYear} · ${nextActive.semester}`;
          setAuditLogs(prevLogs => [
            {
              id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
              userId: currentUser.id,
              userName: currentUser.name,
              userRole: currentUser.role,
              action: 'UPDATE',
              entityType: 'PeriodoLectivo',
              entityId: nextActive.id,
              timestamp: new Date().toISOString(),
              details: `Período lectivo atualizado automaticamente para ${label} de acordo com a data do sistema (${today}).`,
            },
            ...prevLogs,
          ]);
          setNotifications(prevNotifs => [
            {
              id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              userId: currentUser.id,
              title: 'Período Lectivo Atualizado Automaticamente',
              message: `Com a mudança de data (${today}), o sistema ativou automaticamente o período ${label}.`,
              type: 'info',
              read: false,
              createdAt: new Date().toISOString(),
            },
            ...prevNotifs,
          ]);
        }
        return synchronized;
      });
    };

    syncPeriodsForCurrentDate();
    const intervalId = window.setInterval(syncPeriodsForCurrentDate, 30000);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncPeriodsForCurrentDate();
      }
    };
    window.addEventListener('focus', syncPeriodsForCurrentDate);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncPeriodsForCurrentDate);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [dataLoaded, currentUser.id, currentUser.name, currentUser.role]);

  // Dynamic calculation of conflicts using the validation engine (RN01 - RN07)
  const conflicts = useMemo(() => {
    return ConflictService.validateAllSchedules(
      schedules,
      teachers,
      rooms,
      classes,
      subjects,
      availabilities
    );
  }, [schedules, teachers, rooms, classes, subjects, availabilities]);

  // Helper to push notification to local state
  const pushNotification = useCallback((notif: NotificationItem) => {
    setNotifications(prev => [notif, ...prev]);
  }, []);

  // Quick helper to log audit entry
  const logAudit = (action: AuditLogEntry['action'], entityType: string, entityId: string, details: string, prev?: any, next?: any) => {
    const newLog: AuditLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      action,
      entityType,
      entityId,
      timestamp: new Date().toISOString(),
      details,
      previousValues: prev,
      newValues: next,
    };
    setAuditLogs(prevLogs => [newLog, ...prevLogs]);
  };

  // Global management permissions: Exclusively Admin and Gestor Geral have full institutional access across all departments
  const isGlobalManager = currentUser.role === 'admin' || currentUser.role === 'gestor';

  // Strictly resolved teacher ID for authenticated user confidentiality
  const effectiveTeacherId = useMemo(() => {
    if (currentUser.teacherId) return currentUser.teacherId;
    const byEmail = teachers.find(t =>
      (currentUser.email && t.email && t.email.toLowerCase() === currentUser.email.toLowerCase()) ||
      (t.userId && t.userId === currentUser.id)
    );
    return byEmail?.id;
  }, [currentUser, teachers]);

  // Department identification for department isolation
  const userDepartmentId = useMemo(() => {
    if (isGlobalManager) return undefined;
    if (currentUser.departmentId) return currentUser.departmentId;
    const resolvedTeacherId = effectiveTeacherId || currentUser.teacherId;
    if (resolvedTeacherId) {
      const t = teachers.find(teacher => teacher.id === resolvedTeacherId);
      if (t?.departmentId) return t.departmentId;
    }
    const matchIds = new Set([resolvedTeacherId, currentUser.teacherId, currentUser.id].filter(Boolean) as string[]);
    const userEmailLower = currentUser.email?.trim().toLowerCase();

    const dept = departments.find(d =>
      (d.directorId && matchIds.has(d.directorId)) ||
      (d.directorEmail && userEmailLower && d.directorEmail.trim().toLowerCase() === userEmailLower)
    );
    if (dept) return dept.id;

    const course = courses.find(c =>
      (c.coordinatorId && matchIds.has(c.coordinatorId)) ||
      (c.coordinatorEmail && userEmailLower && c.coordinatorEmail.trim().toLowerCase() === userEmailLower)
    );
    if (course) return course.departmentId;
    return undefined;
  }, [currentUser, isGlobalManager, effectiveTeacherId, teachers, departments, courses]);

  // Dedicated role- & department-scoped payloads for server SQL resource endpoints
  const isDeptManagerRole = currentUser.role === 'diretor' || currentUser.role === 'coordenador';
  const isTeacherOnlyRole = currentUser.role === 'docente';
  const isStaffSession = currentUser.role !== 'estudante';

  const deptCourseIdsSet = useMemo(
    () => new Set(userDepartmentId ? courses.filter(c => c.departmentId === userDepartmentId).map(c => c.id) : []),
    [courses, userDepartmentId]
  );
  const deptTeacherIdsSet = useMemo(
    () => new Set(userDepartmentId ? teachers.filter(t => t.departmentId === userDepartmentId).map(t => t.id) : []),
    [teachers, userDepartmentId]
  );
  const deptSubjectIdsSet = useMemo(
    () =>
      new Set(
        userDepartmentId
          ? subjects
              .filter(s => s.departmentId === userDepartmentId || deptCourseIdsSet.has(s.courseId))
              .map(s => s.id)
          : []
      ),
    [subjects, userDepartmentId, deptCourseIdsSet]
  );
  const deptClassIdsSet = useMemo(
    () => new Set(userDepartmentId ? classes.filter(c => deptCourseIdsSet.has(c.courseId)).map(c => c.id) : []),
    [classes, userDepartmentId, deptCourseIdsSet]
  );

  const sqlSyncReady = Boolean(dataLoaded && sqlStatus.connected && sqlHydrated && isStaffSession);

  const scopedUsersSync = useMemo(() => {
    if (isGlobalManager) return users;
    if (isDeptManagerRole && userDepartmentId) {
      return users.filter(u => u.role === 'docente' && u.departmentId === userDepartmentId);
    }
    return null;
  }, [isGlobalManager, isDeptManagerRole, userDepartmentId, users]);
  const scopedDepartmentsSync = useMemo(() => {
    if (isGlobalManager) return departments;
    if (currentUser.role === 'diretor' && userDepartmentId) {
      return departments.filter(d => d.id === userDepartmentId);
    }
    return null;
  }, [isGlobalManager, currentUser.role, userDepartmentId, departments]);
  const scopedCoursesSync = useMemo(() => {
    if (isGlobalManager) return courses;
    if (isDeptManagerRole && userDepartmentId) {
      return courses.filter(c => c.departmentId === userDepartmentId);
    }
    return null;
  }, [isGlobalManager, isDeptManagerRole, userDepartmentId, courses]);
  const scopedPeriodsSync = useMemo(
    () => (isGlobalManager || isDeptManagerRole ? periods : null),
    [isGlobalManager, isDeptManagerRole, periods]
  );

  const scopedTeachersSync = useMemo(() => {
    if (isGlobalManager) return teachers;
    if (isDeptManagerRole && userDepartmentId) {
      return teachers.filter(t => t.departmentId === userDepartmentId);
    }
    return null;
  }, [isGlobalManager, isDeptManagerRole, userDepartmentId, teachers]);

  const scopedSubjectsSync = useMemo(() => {
    if (isGlobalManager) return subjects;
    if (isDeptManagerRole && userDepartmentId) {
      return subjects.filter(s => s.departmentId === userDepartmentId && deptCourseIdsSet.has(s.courseId));
    }
    return null;
  }, [isGlobalManager, isDeptManagerRole, userDepartmentId, subjects, deptCourseIdsSet]);

  const scopedClassesSync = useMemo(() => {
    if (isGlobalManager) return classes;
    if (isDeptManagerRole && userDepartmentId) {
      return classes.filter(c => deptCourseIdsSet.has(c.courseId));
    }
    return null;
  }, [isGlobalManager, isDeptManagerRole, userDepartmentId, classes, deptCourseIdsSet]);

  const scopedRoomsSync = useMemo(
    () => (isGlobalManager || isDeptManagerRole ? rooms : null),
    [isGlobalManager, isDeptManagerRole, rooms]
  );

  const scopedSchedulesSync = useMemo(() => {
    if (isGlobalManager) return schedules;
    if (isDeptManagerRole && userDepartmentId) {
      return schedules.filter(
        s =>
          deptSubjectIdsSet.has(s.subjectId) ||
          deptClassIdsSet.has(s.classId) ||
          deptTeacherIdsSet.has(s.teacherId)
      );
    }
    return null;
  }, [isGlobalManager, isDeptManagerRole, userDepartmentId, schedules, deptSubjectIdsSet, deptClassIdsSet, deptTeacherIdsSet]);

  const scopedAvailabilitiesSync = useMemo(() => {
    if (isGlobalManager) return availabilities;
    if (isDeptManagerRole && userDepartmentId) {
      return availabilities.filter(a => deptTeacherIdsSet.has(a.teacherId));
    }
    if (isTeacherOnlyRole && effectiveTeacherId) {
      return availabilities.filter(a => a.teacherId === effectiveTeacherId);
    }
    return null;
  }, [isGlobalManager, isDeptManagerRole, isTeacherOnlyRole, userDepartmentId, effectiveTeacherId, availabilities, deptTeacherIdsSet]);

  const scopedRequestsSync = useMemo(() => {
    if (isGlobalManager) return changeRequests;
    if (isDeptManagerRole && userDepartmentId) {
      return changeRequests.filter(r => deptTeacherIdsSet.has(r.teacherId));
    }
    if (isTeacherOnlyRole && effectiveTeacherId) {
      return changeRequests.filter(r => r.teacherId === effectiveTeacherId && r.requestedByUserId === currentUser.id);
    }
    return null;
  }, [isGlobalManager, isDeptManagerRole, isTeacherOnlyRole, userDepartmentId, effectiveTeacherId, currentUser.id, changeRequests, deptTeacherIdsSet]);

  const scopedNotificationsSync = useMemo(() => {
    if (!isStaffSession) return null;
    return isGlobalManager ? notifications : notifications.filter(n => !n.userId || n.userId === currentUser.id);
  }, [isStaffSession, isGlobalManager, notifications, currentUser.id]);

  const scopedAuditsSync = useMemo(() => {
    if (!isStaffSession) return null;
    return isGlobalManager ? auditLogs : auditLogs.filter(a => a.userId === currentUser.id);
  }, [isStaffSession, isGlobalManager, auditLogs, currentUser.id]);

  useEffect(() => {
    if (!sqlSyncReady || !scopedUsersSync || !hasSqlAuthToken()) return;
    if (justHydratedResourcesRef.current.delete('users')) return;
    const t = window.setTimeout(() => void syncSqlResource('users', scopedUsersSync), 350);
    return () => window.clearTimeout(t);
  }, [sqlSyncReady, scopedUsersSync]);

  useEffect(() => {
    if (!sqlSyncReady || !scopedDepartmentsSync || !hasSqlAuthToken()) return;
    if (justHydratedResourcesRef.current.delete('departments')) return;
    const t = window.setTimeout(() => void syncSqlResource('departments', scopedDepartmentsSync), 350);
    return () => window.clearTimeout(t);
  }, [sqlSyncReady, scopedDepartmentsSync]);

  useEffect(() => {
    if (!sqlSyncReady || !scopedCoursesSync || !hasSqlAuthToken()) return;
    if (justHydratedResourcesRef.current.delete('courses')) return;
    const t = window.setTimeout(() => void syncSqlResource('courses', scopedCoursesSync), 350);
    return () => window.clearTimeout(t);
  }, [sqlSyncReady, scopedCoursesSync]);

  useEffect(() => {
    if (!sqlSyncReady || !scopedPeriodsSync || !hasSqlAuthToken()) return;
    if (justHydratedResourcesRef.current.delete('periods')) return;
    const t = window.setTimeout(() => void syncSqlResource('periods', scopedPeriodsSync), 350);
    return () => window.clearTimeout(t);
  }, [sqlSyncReady, scopedPeriodsSync]);

  useEffect(() => {
    if (!sqlSyncReady || !scopedTeachersSync || !hasSqlAuthToken()) return;
    if (justHydratedResourcesRef.current.delete('teachers')) return;
    const t = window.setTimeout(() => void syncSqlResource('teachers', scopedTeachersSync), 350);
    return () => window.clearTimeout(t);
  }, [sqlSyncReady, scopedTeachersSync]);

  useEffect(() => {
    if (!sqlSyncReady || !scopedSubjectsSync || !hasSqlAuthToken()) return;
    if (justHydratedResourcesRef.current.delete('subjects')) return;
    const t = window.setTimeout(() => void syncSqlResource('subjects', scopedSubjectsSync), 350);
    return () => window.clearTimeout(t);
  }, [sqlSyncReady, scopedSubjectsSync]);

  useEffect(() => {
    if (!sqlSyncReady || !scopedClassesSync || !hasSqlAuthToken()) return;
    if (justHydratedResourcesRef.current.delete('classes')) return;
    const t = window.setTimeout(() => void syncSqlResource('classes', scopedClassesSync), 350);
    return () => window.clearTimeout(t);
  }, [sqlSyncReady, scopedClassesSync]);

  useEffect(() => {
    if (!sqlSyncReady || !scopedRoomsSync || !hasSqlAuthToken()) return;
    if (justHydratedResourcesRef.current.delete('rooms')) return;
    const t = window.setTimeout(() => void syncSqlResource('rooms', scopedRoomsSync), 350);
    return () => window.clearTimeout(t);
  }, [sqlSyncReady, scopedRoomsSync]);

  useEffect(() => {
    if (!sqlSyncReady || !scopedSchedulesSync || !hasSqlAuthToken()) return;
    if (justHydratedResourcesRef.current.delete('schedules')) return;
    const t = window.setTimeout(() => void syncSqlResource('schedules', scopedSchedulesSync), 350);
    return () => window.clearTimeout(t);
  }, [sqlSyncReady, scopedSchedulesSync]);

  useEffect(() => {
    if (!sqlSyncReady || !scopedAvailabilitiesSync || !hasSqlAuthToken()) return;
    if (justHydratedResourcesRef.current.delete('availabilities')) return;
    const t = window.setTimeout(() => void syncSqlResource('availabilities', scopedAvailabilitiesSync), 350);
    return () => window.clearTimeout(t);
  }, [sqlSyncReady, scopedAvailabilitiesSync]);

  useEffect(() => {
    if (!sqlSyncReady || !scopedRequestsSync || !hasSqlAuthToken()) return;
    if (justHydratedResourcesRef.current.delete('change-requests')) return;
    const t = window.setTimeout(() => void syncSqlResource('change-requests', scopedRequestsSync), 350);
    return () => window.clearTimeout(t);
  }, [sqlSyncReady, scopedRequestsSync]);

  useEffect(() => {
    if (!sqlSyncReady || !scopedNotificationsSync || !hasSqlAuthToken()) return;
    if (justHydratedResourcesRef.current.delete('notifications')) return;
    const t = window.setTimeout(() => void syncSqlResource('notifications', scopedNotificationsSync), 350);
    return () => window.clearTimeout(t);
  }, [sqlSyncReady, scopedNotificationsSync]);

  useEffect(() => {
    if (!sqlSyncReady || !scopedAuditsSync || !hasSqlAuthToken()) return;
    if (justHydratedResourcesRef.current.delete('audit-logs')) return;
    const t = window.setTimeout(() => void syncSqlResource('audit-logs', scopedAuditsSync), 350);
    return () => window.clearTimeout(t);
  }, [sqlSyncReady, scopedAuditsSync]);

  // Switch role helper
  const handleSwitchRole = (role: UserRole) => {
    const userForRole = users.find(u => u.role === role) || INITIAL_USERS.find(u => u.role === role) || {
      id: `usr-${role}`,
      name: `Utilizador ${role.toUpperCase()}`,
      email: role === 'admin' ? BOOTSTRAPPED_ADMIN_EMAIL : `${role}@instituicao.edu`,
      role,
      departmentId: departments[0]?.id,
    };
    setCurrentUser(userForRole);

    // If teacher or student, set appropriate default views if current is restricted
    if (role === 'docente') {
      if (['departments', 'courses', 'audit_logs'].includes(currentTab)) {
        setCurrentTab('schedules');
      }
    } else if (role === 'estudante') {
      if (!['dashboard', 'schedules'].includes(currentTab)) {
        setCurrentTab('schedules');
      }
    }
  };

  const handleSwitchUser = (user: User) => {
    setCurrentUser(user);
    if (user.role === 'docente') {
      if (['departments', 'courses', 'audit_logs'].includes(currentTab)) {
        setCurrentTab('schedules');
      }
    } else if (user.role === 'estudante') {
      if (!['dashboard', 'schedules'].includes(currentTab)) {
        setCurrentTab('schedules');
      }
    }
    const notif: NotificationItem = {
      id: `notif-${Date.now()}`,
      userId: user.id,
      title: 'Sessão Alternada',
      message: `A sessão foi alternada para ${user.name} (${user.roleTitle || user.role}).`,
      type: 'info',
      read: false,
      createdAt: new Date().toISOString(),
    };
    setNotifications(prev => [notif, ...prev]);
  };

  // Authentication Handlers
  const handleLoginSuccess = useCallback((user: User, rememberMe: boolean) => {
    if (user.role !== 'estudante') {
      setUsers(prev => {
        const idx = prev.findIndex(u => u.id === user.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...user };
          return next;
        }
        return [user, ...prev];
      });
    }
    setCurrentUser(user);
    if (user.role === 'docente') {
      if (['departments', 'courses', 'audit_logs'].includes(currentTab)) {
        setCurrentTab('schedules');
      }
    } else if (user.role === 'estudante') {
      setCurrentTab('schedules');
    }
    setIsAuthenticated(true);
    setIsLocked(false);
    try {
      sessionStorage.setItem('sghd_authenticated', 'true');
      sessionStorage.setItem('sghd_logged_user_id', user.id);
      if (user.role === 'estudante') {
        sessionStorage.setItem('sghd_student_session_user', JSON.stringify(user));
      } else {
        sessionStorage.removeItem('sghd_student_session_user');
        if (rememberMe) {
          localStorage.setItem('sghd_authenticated', 'true');
          localStorage.setItem('sghd_logged_user_id', user.id);
        }
      }
      localStorage.removeItem('sghd_session_locked');
    } catch {
      // ignore
    }
    resetTimer();
    if (sqlStatus.connected && user.role !== 'estudante') {
      void hydrateStateFromSql();
    }
    if (user.role === 'estudante') {
      logAudit('LOGIN' as any, 'ConsultaEstudante', user.id, `Estudante acedeu ao horário público de ${user.roleTitle} (sem credenciais).`);
    } else {
      logAudit('LOGIN' as any, 'Autenticação', user.id, `Utilizador ${user.name} (${user.roleTitle}) iniciou sessão com validação de credenciais.`);
    }
  }, [resetTimer, currentTab, sqlStatus.connected, hydrateStateFromSql]);

  const handleLogout = useCallback(() => {
    clearSqlAuthToken();
    setSqlHydrated(false);
    setIsAuthenticated(false);
    setIsLocked(false);
    try {
      sessionStorage.removeItem('sghd_authenticated');
      sessionStorage.removeItem('sghd_logged_user_id');
      sessionStorage.removeItem('sghd_student_session_user');
      localStorage.removeItem('sghd_authenticated');
      localStorage.removeItem('sghd_logged_user_id');
      localStorage.removeItem('sghd_session_locked');
    } catch {
      // ignore
    }
    logAudit('LOGOUT' as any, 'Autenticação', currentUser.id, `Utilizador ${currentUser.name} terminou sessão no sistema.`);
  }, [currentUser]);

  // Schedule CRUD
  const handleSaveSchedule = (scheduleData: Partial<ScheduleItem>) => {
    let updatedSchedules: ScheduleItem[];
    const isEdit = !!scheduleData.id;
    let oldItem: ScheduleItem | undefined;

    if (isEdit) {
      oldItem = schedules.find(s => s.id === scheduleData.id);
      const effectiveStartTime = scheduleData.startTime || oldItem?.startTime || '07:00';
      const candidateEndTime = scheduleData.endTime || oldItem?.endTime;
      const effectiveEndTime =
        candidateEndTime && candidateEndTime > effectiveStartTime
          ? candidateEndTime
          : addMinutesToTime(effectiveStartTime, LESSON_DURATION_MINUTES);
      const normalizedData = {
        ...scheduleData,
        startTime: effectiveStartTime,
        endTime: effectiveEndTime,
      };
      const updatedItem = { ...oldItem, ...normalizedData, updatedAt: new Date().toISOString() } as ScheduleItem;
      updatedSchedules = schedules.map(s => 
        s.id === scheduleData.id ? updatedItem : s
      );
      logAudit('UPDATE', 'Horário', scheduleData.id!, `Aula atualizada para ${scheduleData.dayOfWeek || oldItem?.dayOfWeek} das ${effectiveStartTime} às ${effectiveEndTime}`, oldItem, normalizedData);
    } else {
      const effectiveStartTime = scheduleData.startTime || '07:00';
      const candidateEndTime = scheduleData.endTime;
      const effectiveEndTime =
        candidateEndTime && candidateEndTime > effectiveStartTime
          ? candidateEndTime
          : addMinutesToTime(effectiveStartTime, LESSON_DURATION_MINUTES);
      const newItem: ScheduleItem = {
        id: `sch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        subjectId: scheduleData.subjectId!,
        teacherId: scheduleData.teacherId!,
        classId: scheduleData.classId!,
        roomId: scheduleData.roomId!,
        academicPeriodId: scheduleData.academicPeriodId || scheduleData.periodId || activePeriod.id,
        periodId: scheduleData.academicPeriodId || scheduleData.periodId || activePeriod.id,
        dayOfWeek: scheduleData.dayOfWeek!,
        startTime: effectiveStartTime,
        endTime: effectiveEndTime,
        lessonType: scheduleData.lessonType || 'Teórica',
        status: scheduleData.status || 'Rascunho',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      updatedSchedules = [...schedules, newItem];
      logAudit('CREATE', 'Horário', newItem.id, `Nova aula agendada em ${newItem.dayOfWeek} ${newItem.startTime}-${newItem.endTime}`);
    }

    setSchedules(updatedSchedules);

    // If there was an in-app notification to create
    const targetTeacherId = scheduleData.teacherId || oldItem?.teacherId;
    const teacher = teachers.find(t => t.id === targetTeacherId);
    if (teacher) {
      const notif: NotificationItem = {
        id: `notif-${Date.now()}`,
        userId: currentUser.id,
        title: isEdit ? 'Horário Atualizado' : 'Nova Aula Atribuída',
        message: `Aula em ${scheduleData.dayOfWeek} às ${scheduleData.startTime} foi ${isEdit ? 'atualizada' : 'adicionada'}.`,
        type: 'info',
        read: false,
        createdAt: new Date().toISOString(),
      };
      pushNotification(notif);
    }

    // DISPATCH SIMULATED EMAIL NOTIFICATION TO TEACHER(S)
    try {
      if (isEdit && oldItem) {
        const savedItem = updatedSchedules.find(s => s.id === scheduleData.id);
        if (savedItem) {
          // Check if the assigned teacher was changed
          if (oldItem.teacherId !== savedItem.teacherId) {
            // 1. Notify previous teacher of unassignment
            const previousTeacher = teachers.find(t => t.id === oldItem!.teacherId);
            if (previousTeacher) {
              sendScheduleEmailNotification({
                type: 'REMOVED_LESSON',
                teacher: previousTeacher,
                schedule: oldItem,
                subjects,
                classes,
                rooms,
                periods,
                currentUser,
                additionalNote: 'A aula foi transferida para outro docente na distribuição letiva.',
              });
            }

            // 2. Notify new teacher of new lesson assignment
            const newTeacher = teachers.find(t => t.id === savedItem.teacherId);
            if (newTeacher) {
              sendScheduleEmailNotification({
                type: 'NEW_LESSON',
                teacher: newTeacher,
                schedule: savedItem,
                subjects,
                classes,
                rooms,
                periods,
                currentUser,
                additionalNote: 'Aula atribuída à sua grade horária na Universidade Licungo.',
              });
            }
          } else {
            // Same teacher: notify about updated time/day/room/type
            const assignedTeacher = teachers.find(t => t.id === savedItem.teacherId);
            if (assignedTeacher) {
              sendScheduleEmailNotification({
                type: 'UPDATED_LESSON',
                teacher: assignedTeacher,
                schedule: savedItem,
                oldSchedule: oldItem,
                subjects,
                classes,
                rooms,
                periods,
                currentUser,
                additionalNote: (scheduleData as any).notes,
              });
            }
          }
        }
      } else {
        // New lesson created and assigned
        const createdItem = updatedSchedules[updatedSchedules.length - 1];
        const assignedTeacher = teachers.find(t => t.id === scheduleData.teacherId);
        if (assignedTeacher && createdItem) {
          sendScheduleEmailNotification({
            type: 'NEW_LESSON',
            teacher: assignedTeacher,
            schedule: createdItem,
            subjects,
            classes,
            rooms,
            periods,
            currentUser,
            additionalNote: (scheduleData as any).notes,
          });
        }
      }
    } catch (emailErr) {
      console.error('Erro ao enviar notificação de e-mail simulada:', emailErr);
    }
  };

  const handleDeleteSchedule = (id: string) => {
    const item = schedules.find(s => s.id === id);
    setSchedules(prev => prev.filter(s => s.id !== id));
    logAudit('DELETE', 'Horário', id, `Aula removida da grade oficial`, item, undefined);

    // Notify teacher by simulated email about removed/canceled class
    if (item) {
      const teacher = teachers.find(t => t.id === item.teacherId);
      if (teacher) {
        try {
          sendScheduleEmailNotification({
            type: 'REMOVED_LESSON',
            teacher,
            schedule: item,
            subjects,
            classes,
            rooms,
            periods,
            currentUser,
            additionalNote: 'A aula foi removida da grade horária oficial pelo coordenador/administrador.',
          });
        } catch (emailErr) {
          console.error('Erro ao enviar notificação de remoção de aula:', emailErr);
        }
      }
    }
  };

  const belongsToUserDepartment = (s: ScheduleItem) => {
    if (isGlobalManager || !userDepartmentId) return true;
    return (
      deptSubjectIdsSet.has(s.subjectId) ||
      deptClassIdsSet.has(s.classId) ||
      deptTeacherIdsSet.has(s.teacherId)
    );
  };

  const handleBulkUpdateStatus = (targetStatus: ScheduleStatus, ids?: string[]) => {
    const nowIso = new Date().toISOString();
    let changedCount = 0;
    const updatedList = schedules.map(s => {
      if (!belongsToUserDepartment(s)) return s;
      if (ids && !ids.includes(s.id)) return s;
      changedCount += 1;
      return { ...s, status: targetStatus, updatedAt: nowIso };
    });
    if (changedCount === 0) return;
    setSchedules(updatedList);
    logAudit('PUBLISH', 'Horário', 'bulk', `Horário oficial atualizado para o estado: ${targetStatus} (${changedCount} aula(s))`);

    const notif: NotificationItem = {
      id: `notif-${Date.now()}`,
      userId: currentUser.id,
      title: targetStatus === 'Publicado' ? 'Horário Oficial Publicado' : 'Estado do Horário Atualizado',
      message:
        targetStatus === 'Publicado'
          ? `A grade horária (${changedCount} aulas) foi publicada oficialmente para consulta de docentes e estudantes.`
          : `Foram atualizadas ${changedCount} aula(s) para o estado "${targetStatus}".`,
      type: 'success',
      read: false,
      createdAt: new Date().toISOString(),
    };
    pushNotification(notif);
  };

  const handleBulkDeleteSchedules = (ids: string[], reason?: string) => {
    if (!ids.length) return;
    const targetIds = new Set(ids);
    const removableIds = new Set(
      schedules
        .filter(s => targetIds.has(s.id) && belongsToUserDepartment(s))
        .map(s => s.id)
    );
    if (removableIds.size === 0) return;
    setSchedules(prev => prev.filter(s => !removableIds.has(s.id)));
    logAudit('DELETE', 'Horário', 'bulk-delete', reason || `Eliminação em lote de ${removableIds.size} aula(s)`);
  };

  const handleApplyGeneratedSchedules = (newItems: ScheduleItem[]) => {
    setSchedules(prev => {
      const existingIds = new Set(prev.map(item => item.id));
      const uniqueNew = newItems.filter(item => !existingIds.has(item.id));
      return [...prev, ...uniqueNew];
    });
    logAudit('AUTO_GENERATE', 'Horário', 'auto-batch', `Grade de horários gerada com ${newItems.length} aulas pelo otimizador`);

    const notif: NotificationItem = {
      id: `notif-${Date.now()}`,
      userId: currentUser.id,
      title: 'Horário Automático Gerado',
      message: `O otimizador completou a alocação de ${newItems.length} aulas com respeito integral às disponibilidades.`,
      type: 'success',
      read: false,
      createdAt: new Date().toISOString(),
    };
    pushNotification(notif);
  };

  // Teacher CRUD with Automatic Password Provisioning (DOB/RegDate DDMMAAAA)
  const handleSaveTeacher = (teacherData: Partial<Teacher> & { username?: string; passwordSource?: 'birthDate' | 'registeredAt' }) => {
    const normalizedEmail = (teacherData.email || '').trim().toLowerCase();
    const todayIso = getTodayIsoDate();
    const birthDate = (teacherData.birthDate || '').trim();
    const registeredAt = (teacherData.entryDate || todayIso).trim();
    const enforcedDeptId = (!isGlobalManager && userDepartmentId)
      ? userDepartmentId
      : (teacherData.departmentId || departments[0]?.id || '');

    const flushDocenteUsersToServer = (allUsers: User[]) => {
      if (!sqlStatus.connected || !hasSqlAuthToken()) return;
      const payload = isGlobalManager
        ? allUsers
        : (userDepartmentId
            ? allUsers.filter(u => u.role === 'docente' && u.departmentId === userDepartmentId)
            : []);
      if (payload.length > 0) {
        void syncSqlResource('users', payload);
      }
    };

    if (teacherData.id) {
      const existingTeacher = teachers.find(t => t.id === teacherData.id);
      const effectiveBirthDate = birthDate || existingTeacher?.birthDate || '';
      const effectiveEntryDate = teacherData.entryDate || existingTeacher?.entryDate || todayIso;

      const updatedTeacher = {
        ...existingTeacher,
        ...teacherData,
        departmentId: enforcedDeptId || existingTeacher?.departmentId || '',
        birthDate: effectiveBirthDate,
        entryDate: effectiveEntryDate,
        email: normalizedEmail || existingTeacher?.email || '',
      } as Teacher;

      const linkedUser = users.find(
        u =>
          u.teacherId === teacherData.id ||
          (updatedTeacher.userId && u.id === updatedTeacher.userId) ||
          (normalizedEmail && u.email.toLowerCase() === normalizedEmail)
      );

      let provisionedUser: User | undefined;
      if (!linkedUser) {
        const newUserId = updatedTeacher.userId || `usr-doc-${teacherData.id}`;
        updatedTeacher.userId = newUserId;
        const pwdInfo = generatePasswordFromDates(effectiveBirthDate, effectiveEntryDate, teacherData.passwordSource);

        provisionedUser = {
          id: newUserId,
          username: teacherData.username?.trim() || undefined,
          name: updatedTeacher.name || 'Docente',
          email: normalizedEmail || `${teacherData.id}@instituicao.edu`,
          role: 'docente',
          roleTitle: updatedTeacher.category || 'Professor Auxiliar',
          status: updatedTeacher.status === 'Inativo' ? 'Inativo' : 'Ativo',
          birthDate: effectiveBirthDate || undefined,
          registeredAt: effectiveEntryDate,
          password: pwdInfo.password,
          departmentId: updatedTeacher.departmentId,
          teacherId: teacherData.id,
        };
      }

      const nextTeachers = teachers.map(t => (t.id === teacherData.id ? updatedTeacher : t));
      setTeachers(nextTeachers);
      StorageService.saveTeachers(nextTeachers);

      const nextUsers = users.map(u => {
        if (
          u.teacherId === teacherData.id ||
          (updatedTeacher.userId && u.id === updatedTeacher.userId)
        ) {
          const nextRegAt = u.registeredAt || effectiveEntryDate;
          const nextBirthDate = effectiveBirthDate || u.birthDate || '';
          const nextPwd = u.password || undefined;

          const updatedU: User = {
            ...u,
            username: teacherData.username?.trim() || u.username,
            name: updatedTeacher.name || u.name,
            email: normalizedEmail || u.email,
            departmentId: updatedTeacher.departmentId || u.departmentId,
            status: updatedTeacher.status === 'Inativo' ? 'Inativo' : (u.status || 'Ativo'),
            roleTitle: updatedTeacher.category || u.roleTitle,
            birthDate: nextBirthDate || undefined,
            registeredAt: nextRegAt,
            ...(nextPwd ? { password: nextPwd } : {}),
            teacherId: teacherData.id,
          };
          return updatedU;
        }
        return u;
      });
      if (provisionedUser) {
        nextUsers.push(provisionedUser);
      }
      setUsers(nextUsers);
      StorageService.saveUsers(nextUsers);
      flushDocenteUsersToServer(nextUsers);

      logAudit('UPDATE', 'Docente', teacherData.id, `Docente ${updatedTeacher.name} atualizado`);
      return { teacher: updatedTeacher, user: provisionedUser };
    } else {
      const newTeacherId = `tch-${Date.now()}`;
      const newUserId = `usr-doc-${Date.now()}`;

      const pwdInfo = generatePasswordFromDates(birthDate, registeredAt, teacherData.passwordSource);
      const generatedPassword = pwdInfo.password;

      const finalEmail = normalizedEmail || `docente.${Date.now()}@instituicao.edu`;

      const newUser: User = {
        id: newUserId,
        username: teacherData.username?.trim() || undefined,
        name: teacherData.name || 'Novo Docente',
        email: finalEmail,
        role: 'docente',
        roleTitle: teacherData.category || 'Professor Auxiliar',
        status: teacherData.status === 'Inativo' ? 'Inativo' : 'Ativo',
        birthDate: birthDate || undefined,
        registeredAt,
        password: generatedPassword,
        departmentId: enforcedDeptId,
        teacherId: newTeacherId,
      };

      const newT: Teacher = {
        ...teacherData,
        departmentId: enforcedDeptId,
        birthDate: birthDate || '',
        entryDate: registeredAt,
        email: finalEmail,
        id: newTeacherId,
        userId: newUserId,
      } as Teacher;

      const updatedUsers = [...users, newUser];
      setUsers(updatedUsers);
      StorageService.saveUsers(updatedUsers);

      const updatedTeachers = [...teachers, newT];
      setTeachers(updatedTeachers);
      StorageService.saveTeachers(updatedTeachers);
      flushDocenteUsersToServer(updatedUsers);

      logAudit(
        'CREATE', 
        'Docente', 
        newTeacherId, 
        `Novo docente (${newT.name}) cadastrado com e-mail ${finalEmail} e senha gerada automaticamente pela ${pwdInfo.source === 'birthDate' ? 'data de nascimento' : 'data de inscrição'}.`
      );

      return { teacher: newT, user: newUser, generatedPassword };
    }
  };

  // Administrator Authority: Reset teacher login password (regenerates from DOB or system registration date)
  const handleResetTeacherPassword = (teacherId: string): string | null => {
    if (currentUser.role !== 'admin') return null;

    const teacher = teachers.find(t => t.id === teacherId);
    const existingUser = users.find(u => u.teacherId === teacherId || (teacher?.userId && u.id === teacher.userId));
    const pwdInfo = generatePasswordFromDates(
      teacher?.birthDate || existingUser?.birthDate,
      existingUser?.registeredAt || teacher?.entryDate
    );
    const newPassword = pwdInfo.password;

    let matched = false;
    const updatedUsers = users.map(u => {
      if (u.teacherId === teacherId || (teacher?.userId && u.id === teacher.userId)) {
        matched = true;
        const prefix = getRoleUsernamePrefix(u.role);
        const nextUsername =
          u.username && (!prefix || u.username.startsWith(prefix))
            ? u.username
            : generateInstitutionalUsername(u.role, users, u.id);
        const updatedU: User = {
          ...u,
          username: nextUsername,
          birthDate: teacher?.birthDate || u.birthDate,
          registeredAt: u.registeredAt || teacher?.entryDate || getTodayIsoDate(),
          password: newPassword,
        };
        return updatedU;
      }
      return u;
    });

    if (!matched && teacher) {
      const createdUser: User = {
        id: teacher.userId || `usr-doc-${teacherId}`,
        username: generateInstitutionalUsername('docente', users),
        name: teacher.name,
        email: teacher.email,
        role: 'docente',
        roleTitle: teacher.category || 'Docente',
        status: 'Ativo',
        birthDate: teacher.birthDate || undefined,
        registeredAt: teacher.entryDate || getTodayIsoDate(),
        password: newPassword,
        departmentId: teacher.departmentId,
        teacherId: teacher.id,
      };
      updatedUsers.push(createdUser);
    }

    setUsers(updatedUsers);
    StorageService.saveUsers(updatedUsers);

    logAudit(
      'UPDATE', 
      'Credenciais', 
      teacherId, 
      `Palavra-passe de acesso do docente ${teacher?.name || teacherId} redefinida automaticamente (${pwdInfo.source === 'birthDate' ? 'Data de Nascimento' : 'Data de Inscrição'}).`
    );
    return newPassword;
  };

  const handleDeleteTeacher = (id: string, options?: { deleteSchedules?: boolean; deleteUserAccount?: boolean }) => {
    const t = teachers.find(item => item.id === id);

    setTeachers(prev => prev.filter(item => item.id !== id));
    setAvailabilities(prev => prev.filter(a => a.teacherId !== id));

    if (options?.deleteSchedules) {
      setSchedules(prev => prev.filter(s => s.teacherId !== id));
    }

    if (options?.deleteUserAccount) {
      setUsers(prev => {
        const filtered = prev.filter(u => u.teacherId !== id && u.id !== t?.userId);
        StorageService.saveUsers(filtered);
        return filtered;
      });
    }

    logAudit(
      'DELETE', 
      'Docente', 
      id, 
      `Docente ${t?.name || id} eliminado do sistema${options?.deleteSchedules ? ' com os respetivos horários' : ''}${options?.deleteUserAccount ? ' e conta de utilizador associada' : ''}.`
    );

    const notif: NotificationItem = {
      id: `notif-${Date.now()}`,
      userId: currentUser.id,
      title: 'Docente Eliminado',
      message: `O docente ${t?.name || ''} foi removido com sucesso.`,
      type: 'info',
      read: false,
      createdAt: new Date().toISOString(),
    };
    pushNotification(notif);
  };

  // Delete Change Request
  const handleDeleteChangeRequest = (requestId: string) => {
    const req = changeRequests.find(r => r.id === requestId);
    setChangeRequests(prev => prev.filter(r => r.id !== requestId));
    logAudit('DELETE', 'SolicitacaoAlteracao', requestId, `Solicitação de alteração #${requestId} (${req?.teacherName || 'Docente'} - ${req?.subjectName || ''}) eliminada por ${currentUser.name}`);
    const notif: NotificationItem = {
      id: `notif-${Date.now()}`,
      userId: currentUser.id,
      title: 'Solicitação Eliminada',
      message: 'A solicitação de alteração de horário foi removida do sistema.',
      type: 'info',
      read: false,
      createdAt: new Date().toISOString(),
    };
    pushNotification(notif);
  };

  // Admin-exclusive: Appoint Department Director (00.0000.0000... username & DOB/RegDate password)
  const handleAppointDirector = (
    departmentId: string,
    directorName: string,
    directorEmail?: string,
    teacherId?: string,
    customPassword?: string,
    teacherCategory?: string,
    birthDate?: string,
    customUsername?: string
  ): { user: User; teacher: Teacher; password: string } | null => {
    if (currentUser.role !== 'admin') {
      const notif: NotificationItem = {
        id: `notif-${Date.now()}`,
        userId: currentUser.id,
        title: 'Acesso Negado',
        message: 'Apenas o Administrador do Sistema pode nomear Diretores de Departamento.',
        type: 'alert',
        read: false,
        createdAt: new Date().toISOString(),
      };
      setNotifications(prev => [notif, ...prev]);
      return null;
    }

    const dept = departments.find(d => d.id === departmentId);
    if (!dept) return null;

    const result = applyDirectorAssignment({
      users,
      teachers,
      departments,
      courses,
      department: dept,
      directorName,
      directorEmail,
      teacherId,
      customPassword,
      teacherCategory,
      birthDate,
      customUsername,
      appointedByName: currentUser.name,
      appointedByLabel: `${currentUser.name} (Admin)`,
    });

    setTeachers(result.teachers);
    StorageService.saveTeachers(result.teachers);
    setDepartments(result.departments);
    setUsers(result.users);
    StorageService.saveUsers(result.users);

    const updatedSelf = result.users.find(u => u.id === currentUser.id);
    if (updatedSelf) {
      setCurrentUser(updatedSelf);
    }

    const assignedUsername = result.targetUser?.username || '';
    logAudit('UPDATE', 'Departamento', departmentId, `Admin ${currentUser.name} nomeou o docente ${directorName} (Usuário: ${assignedUsername}) como Diretor do ${dept.name}.`);

    const notif: NotificationItem = {
      id: `notif-${Date.now()}`,
      userId: currentUser.id,
      title: 'Diretor Nomeado com Sucesso',
      message: `${directorName} é agora Diretor do ${dept.name}. Usuário: ${assignedUsername} | Senha gerada automaticamente.`,
      type: 'success',
      read: false,
      createdAt: new Date().toISOString(),
    };
    pushNotification(notif);

    return {
      user: result.targetUser!,
      teacher: result.targetTeacher!,
      password: result.password || '',
    };
  };

  // Admin-exclusive: Revoke Department Director
  const handleRevokeDirector = (departmentId: string) => {
    if (currentUser.role !== 'admin') return;
    const dept = departments.find(d => d.id === departmentId);
    if (!dept) return;

    const updatedDept: Department = {
      ...dept,
      director: '',
      manager: '',
      directorEmail: '',
      directorId: undefined,
      appointedBy: undefined,
      appointedAt: undefined,
    };
    const nextDepartments = departments.map(d => (d.id === departmentId ? updatedDept : d));
    const nextUsers = demoteUnassignedLeaderInLists(users, teachers, nextDepartments, courses, {
      teacherId: dept.directorId,
      email: dept.directorEmail,
    });

    setDepartments(nextDepartments);
    setUsers(nextUsers);
    StorageService.saveUsers(nextUsers);

    const updatedSelf = nextUsers.find(u => u.id === currentUser.id);
    if (updatedSelf) {
      setCurrentUser(updatedSelf);
    }

    logAudit('UPDATE', 'Departamento', departmentId, `Admin ${currentUser.name} revogou a nomeação do Diretor do ${dept.name}.`);
    const notif: NotificationItem = {
      id: `notif-${Date.now()}`,
      userId: currentUser.id,
      title: 'Nomeação Revogada',
      message: `O cargo de Diretor do ${dept.name} ficou vago.`,
      type: 'info',
      read: false,
      createdAt: new Date().toISOString(),
    };
    pushNotification(notif);
  };

  // Admin-exclusive: Appoint Course Coordinator (10.1000.0000... username & DOB/RegDate password)
  const handleAppointCoordinator = (
    courseId: string,
    coordinatorName: string,
    coordinatorEmail?: string,
    teacherId?: string,
    customPassword?: string,
    teacherCategory?: string,
    birthDate?: string,
    customUsername?: string
  ): { user: User; teacher: Teacher; password: string } | null => {
    if (currentUser.role !== 'admin') {
      const notif: NotificationItem = {
        id: `notif-${Date.now()}`,
        userId: currentUser.id,
        title: 'Acesso Negado',
        message: 'Apenas o Administrador do Sistema pode nomear Coordenadores de Curso.',
        type: 'alert',
        read: false,
        createdAt: new Date().toISOString(),
      };
      pushNotification(notif);
      return null;
    }

    const course = courses.find(c => c.id === courseId);
    if (!course) return null;

    const result = applyCoordinatorAssignment({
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
      appointedByName: currentUser.name,
      appointedByLabel: `${currentUser.name} (Admin)`,
    });

    setTeachers(result.teachers);
    StorageService.saveTeachers(result.teachers);
    setCourses(result.courses);
    setUsers(result.users);
    StorageService.saveUsers(result.users);

    const updatedSelf = result.users.find(u => u.id === currentUser.id);
    if (updatedSelf) {
      setCurrentUser(updatedSelf);
    }

    const assignedUsername = result.targetUser?.username || '';
    logAudit('UPDATE', 'Curso', courseId, `Admin ${currentUser.name} nomeou o docente ${coordinatorName} (Usuário: ${assignedUsername}) como Coordenador do curso ${course.name}.`);

    const notif: NotificationItem = {
      id: `notif-${Date.now()}`,
      userId: currentUser.id,
      title: 'Coordenador Nomeado com Sucesso',
      message: `${coordinatorName} é agora Coordenador(a) do curso ${course.name}. Usuário: ${assignedUsername} | Senha gerada automaticamente.`,
      type: 'success',
      read: false,
      createdAt: new Date().toISOString(),
    };
    pushNotification(notif);

    return {
      user: result.targetUser!,
      teacher: result.targetTeacher!,
      password: result.password || '',
    };
  };

  // Admin-exclusive: Revoke Course Coordinator
  const handleRevokeCoordinator = (courseId: string) => {
    if (currentUser.role !== 'admin') return;
    const course = courses.find(c => c.id === courseId);
    if (!course) return;

    const updatedCourse: Course = {
      ...course,
      coordinator: '',
      coordinatorEmail: '',
      coordinatorId: undefined,
      appointedBy: undefined,
      appointedAt: undefined,
    };
    const nextCourses = courses.map(c => (c.id === courseId ? updatedCourse : c));
    const nextUsers = demoteUnassignedLeaderInLists(users, teachers, departments, nextCourses, {
      teacherId: course.coordinatorId,
      email: course.coordinatorEmail,
    });

    setCourses(nextCourses);
    setUsers(nextUsers);
    StorageService.saveUsers(nextUsers);

    const updatedSelf = nextUsers.find(u => u.id === currentUser.id);
    if (updatedSelf) {
      setCurrentUser(updatedSelf);
    }

    logAudit('UPDATE', 'Curso', courseId, `Admin ${currentUser.name} revogou a nomeação do Coordenador de ${course.name}.`);
    const notif: NotificationItem = {
      id: `notif-${Date.now()}`,
      userId: currentUser.id,
      title: 'Nomeação Revogada',
      message: `O cargo de Coordenador de ${course.name} ficou vago.`,
      type: 'info',
      read: false,
      createdAt: new Date().toISOString(),
    };
    pushNotification(notif);
  };

  // Profile & Credentials Authority: Save & Validate User Account (with role-prefixed usernames & DOB/reg-date passwords)
  const handleSaveUser = (userData: Partial<User>): { success: boolean; user: User; message: string } => {
    const rawName = (userData.name || '').trim();
    const rawEmail = (userData.email || '').trim().toLowerCase();
    const role = (userData.role || 'docente') as UserRole;
    const birthDate = (userData.birthDate || '').trim();
    const registeredAt = (userData.registeredAt || getTodayIsoDate()).trim();
    const prefix = getRoleUsernamePrefix(role);

    let resolvedUsername = (userData.username || '').trim();
    if (prefix) {
      if (!resolvedUsername) {
        resolvedUsername = generateInstitutionalUsername(role, users, userData.id);
      } else {
        const usernameError = validateRoleUsername(role, resolvedUsername);
        if (usernameError) {
          throw new Error(usernameError);
        }
      }
      const duplicateUsername = users.find(
        u => u.username && u.username.toLowerCase() === resolvedUsername.toLowerCase() && u.id !== userData.id
      );
      if (duplicateUsername) {
        throw new Error(`O usuário "${resolvedUsername}" já se encontra atribuído a outro perfil (${duplicateUsername.name}).`);
      }
    }

    const rawPassword =
      (userData.password || '').trim() ||
      (prefix ? generatePasswordFromDates(birthDate, registeredAt).password : '');

    if (!rawName) {
      throw new Error('O nome do utilizador é obrigatório.');
    }
    if (!rawEmail || !rawEmail.includes('@')) {
      throw new Error('E-mail institucional inválido. Deve conter o símbolo @.');
    }
    if (!rawPassword || rawPassword.length < 4) {
      throw new Error('A palavra-passe deve conter pelo menos 4 caracteres.');
    }

    // Check duplicate email
    const duplicate = users.find(u => u.email.toLowerCase() === rawEmail && u.id !== userData.id);
    if (duplicate) {
      throw new Error(`O e-mail "${rawEmail}" já se encontra atribuído a outro perfil (${duplicate.name}).`);
    }

    const existingUserRecord = userData.id ? users.find(u => u.id === userData.id) : undefined;
    const savedUserId = userData.id || `usr-${role}-${Date.now()}`;
    let savedUser: User;
    let targetTeacherId = userData.teacherId || existingUserRecord?.teacherId;
    let nextTeachers = teachers;

    const resolvedDeptId =
      userData.departmentId ||
      (role === 'coordenador' && userData.courseId
        ? courses.find(c => c.id === userData.courseId)?.departmentId
        : undefined) ||
      existingUserRecord?.departmentId;

    // Academic roles linking: docente, diretor, coordenador
    if (['docente', 'diretor', 'coordenador'].includes(role)) {
      const linkedTeacher = targetTeacherId
        ? teachers.find(t => t.id === targetTeacherId || t.userId === savedUserId)
        : teachers.find(t => t.email.toLowerCase() === rawEmail || t.userId === savedUserId);
      if (!linkedTeacher) {
        const newTeacherId = `tch-${Date.now()}`;
        const newTeacher: Teacher = {
          id: newTeacherId,
          userId: savedUserId,
          code: `DOC-${Math.floor(100 + Math.random() * 900)}`,
          name: rawName,
          gender: 'Masculino',
          birthDate,
          email: rawEmail,
          phone: '+258 84 000 0000',
          departmentId: resolvedDeptId || departments[0]?.id || 'dep-inf',
          category: userData.roleTitle || (role === 'diretor' ? 'Professor Catedrático' : role === 'coordenador' ? 'Professor Associado' : 'Professor Auxiliar'),
          specialization: `Serviço Docente - ${role.toUpperCase()}`,
          contractType: 'Tempo Integral',
          workloadLimit: 16,
          currentWorkload: 0,
          status: 'Ativo',
          entryDate: registeredAt,
        };
        nextTeachers = [newTeacher, ...teachers];
        targetTeacherId = newTeacherId;
      } else {
        targetTeacherId = linkedTeacher.id;
        const updatedLinkedTeacher: Teacher = {
          ...linkedTeacher,
          userId: linkedTeacher.userId || savedUserId,
          name: rawName,
          email: rawEmail,
          departmentId: resolvedDeptId || linkedTeacher.departmentId,
          birthDate: birthDate || linkedTeacher.birthDate,
          entryDate: registeredAt || linkedTeacher.entryDate,
        };
        nextTeachers = teachers.map(t =>
          t.id === linkedTeacher.id ? updatedLinkedTeacher : t
        );
      }
      setTeachers(nextTeachers);
      StorageService.saveTeachers(nextTeachers);
    }

    const appointedByLabel = `${currentUser.name} (Admin)`;
    const nowIso = new Date().toISOString();

    if (userData.id) {
      savedUser = {
        ...(existingUserRecord || {}),
        ...userData,
        id: savedUserId,
        username: resolvedUsername || undefined,
        name: rawName,
        email: rawEmail,
        birthDate: birthDate || undefined,
        registeredAt,
        password: rawPassword,
        role,
        departmentId: resolvedDeptId,
        courseId: role === 'coordenador' ? userData.courseId : undefined,
        teacherId: targetTeacherId,
        status: userData.status || 'Ativo',
      } as User;
      const updatedList = users.map(u => u.id === userData.id ? savedUser : u);
      setUsers(updatedList);
      StorageService.saveUsers(updatedList);
      logAudit('UPDATE', 'Perfil', savedUser.id, `Perfil de ${savedUser.name} (${savedUser.role}) atualizado com credenciais validadas.`);
    } else {
      savedUser = {
        id: savedUserId,
        username: resolvedUsername || undefined,
        name: rawName,
        email: rawEmail,
        role,
        roleTitle: userData.roleTitle || (role === 'admin' ? 'Administrador do Sistema' : role === 'gestor' ? 'Gestor de Horários' : role === 'diretor' ? 'Diretor de Departamento' : role === 'coordenador' ? 'Coordenador de Curso' : role === 'docente' ? 'Docente' : 'Estudante'),
        status: userData.status || 'Ativo',
        birthDate: birthDate || undefined,
        registeredAt,
        password: rawPassword,
        departmentId: resolvedDeptId,
        courseId: role === 'coordenador' ? userData.courseId : undefined,
        teacherId: targetTeacherId,
        appointedBy: appointedByLabel,
        appointedAt: nowIso,
      };
      const updatedList = [...users, savedUser];
      setUsers(updatedList);
      StorageService.saveUsers(updatedList);
      logAudit('CREATE', 'Perfil', savedUser.id, `Novo perfil criado para ${savedUser.name} (${savedUser.role}${resolvedUsername ? ` • ${resolvedUsername}` : ''}) com credenciais ativas e validadas.`);
    }

    // Two-way leadership synchronization for Department & Course assignments
    const matchIds = new Set([savedUser.id, targetTeacherId, existingUserRecord?.teacherId].filter(Boolean) as string[]);
    const prevEmailLower = existingUserRecord?.email?.trim().toLowerCase();

    let nextDepartments = departments.map(d => {
      const wasThisDirector =
        (d.directorId && matchIds.has(d.directorId)) ||
        (d.directorEmail && (d.directorEmail.toLowerCase() === rawEmail || (prevEmailLower && d.directorEmail.toLowerCase() === prevEmailLower)));

      if (role === 'diretor' && resolvedDeptId && d.id === resolvedDeptId) {
        return {
          ...d,
          manager: rawName,
          director: rawName,
          directorEmail: rawEmail,
          directorId: targetTeacherId || savedUser.id,
          appointedBy: appointedByLabel,
          appointedAt: nowIso,
        };
      }
      if (wasThisDirector && (role !== 'diretor' || (resolvedDeptId && d.id !== resolvedDeptId))) {
        return {
          ...d,
          manager: '',
          director: '',
          directorEmail: '',
          directorId: undefined,
          appointedBy: undefined,
          appointedAt: undefined,
        };
      }
      return d;
    });
    if (nextDepartments.some((d, i) => d !== departments[i])) {
      setDepartments(nextDepartments);
    }

    let nextCourses = courses.map(c => {
      const wasThisCoord =
        (c.coordinatorId && matchIds.has(c.coordinatorId)) ||
        (c.coordinatorEmail && (c.coordinatorEmail.toLowerCase() === rawEmail || (prevEmailLower && c.coordinatorEmail.toLowerCase() === prevEmailLower)));

      if (role === 'coordenador' && savedUser.courseId && c.id === savedUser.courseId) {
        return {
          ...c,
          coordinator: rawName,
          coordinatorEmail: rawEmail,
          coordinatorId: targetTeacherId || savedUser.id,
          appointedBy: appointedByLabel,
          appointedAt: nowIso,
        };
      }
      if (wasThisCoord && (role !== 'coordenador' || (savedUser.courseId && c.id !== savedUser.courseId))) {
        return {
          ...c,
          coordinator: '',
          coordinatorEmail: '',
          coordinatorId: undefined,
          appointedBy: undefined,
          appointedAt: undefined,
        };
      }
      return c;
    });
    if (nextCourses.some((c, i) => c !== courses[i])) {
      setCourses(nextCourses);
    }

    if (savedUser.id === currentUser.id) {
      setCurrentUser(savedUser);
    }

    return {
      success: true,
      user: savedUser,
      message: `Perfil de ${savedUser.name} salvo e credenciais validadas com sucesso!`,
    };
  };

  // Profile Deletion Authority
  const handleDeleteUser = (userId: string): { success: boolean; message: string } => {
    if (currentUser.id === userId) {
      throw new Error('Não é permitido eliminar o próprio perfil com sessão iniciada.');
    }
    const target = users.find(u => u.id === userId);
    if (!target) {
      throw new Error('Perfil não encontrado no sistema.');
    }
    if (target.role === 'admin' && users.filter(u => u.role === 'admin').length <= 1) {
      throw new Error('Não é possível eliminar o único Administrador do sistema.');
    }

    const updatedList = users.filter(u => u.id !== userId);
    setUsers(updatedList);
    StorageService.saveUsers(updatedList);
    logAudit('DELETE', 'Perfil', userId, `Perfil de ${target.name} (${target.email}) eliminado pelo Administrador.`);

    return {
      success: true,
      message: `Perfil de ${target.name} eliminado com sucesso.`,
    };
  };

  // Save Department with Global Admin/Gestor Director Appointment & Full User/Teacher Role Sync
  const handleSaveDepartment = (d: Partial<Department>) => {
    const canAppointDirector = isGlobalManager;
    const canEditDeptDetails = isGlobalManager || (currentUser.role === 'diretor' && d.id === userDepartmentId);
    const roleLabel = currentUser.role === 'admin' ? 'Admin' : 'Gestor';
    const appointedByLabel = `${currentUser.name} (${roleLabel})`;

    if (d.id) {
      if (!canEditDeptDetails) return;
      const existingItem = departments.find(item => item.id === d.id);
      if (!existingItem) return;

      const baseUpdated = { ...existingItem, ...d } as Department;
      const nextDirectorName = canAppointDirector
        ? (d.director !== undefined ? d.director : d.manager !== undefined ? d.manager : existingItem.director || existingItem.manager || '').trim()
        : (existingItem.director || existingItem.manager || '');
      const directorFieldChanged = canAppointDirector && (
        nextDirectorName !== (existingItem.director || existingItem.manager || '').trim() ||
        (d.directorId || '') !== (existingItem.directorId || '') ||
        (d.directorEmail || '').toLowerCase() !== (existingItem.directorEmail || '').toLowerCase()
      );

      if (canAppointDirector && nextDirectorName && (directorFieldChanged || !existingItem.directorId)) {
        const result = applyDirectorAssignment({
          users,
          teachers,
          departments: departments.map(item => (item.id === d.id ? baseUpdated : item)),
          courses,
          department: baseUpdated,
          directorName: nextDirectorName,
          directorEmail: d.directorEmail,
          teacherId: d.directorId,
          appointedByName: currentUser.name,
          appointedByLabel,
        });
        setDepartments(result.departments);
        setTeachers(result.teachers);
        StorageService.saveTeachers(result.teachers);
        setUsers(result.users);
        StorageService.saveUsers(result.users);
        const updatedSelf = result.users.find(u => u.id === currentUser.id);
        if (updatedSelf) setCurrentUser(updatedSelf);
      } else if (canAppointDirector && !nextDirectorName) {
        const clearedDept: Department = {
          ...baseUpdated,
          director: '',
          manager: '',
          directorEmail: undefined,
          directorId: undefined,
          appointedBy: undefined,
          appointedAt: undefined,
        };
        const nextDepartments = departments.map(item => (item.id === d.id ? clearedDept : item));
        const nextUsers = demoteUnassignedLeaderInLists(users, teachers, nextDepartments, courses, {
          teacherId: existingItem.directorId,
          email: existingItem.directorEmail,
        });
        setDepartments(nextDepartments);
        setUsers(nextUsers);
        StorageService.saveUsers(nextUsers);
        const updatedSelf = nextUsers.find(u => u.id === currentUser.id);
        if (updatedSelf) setCurrentUser(updatedSelf);
      } else {
        if (!canAppointDirector) {
          baseUpdated.director = existingItem.director;
          baseUpdated.manager = existingItem.manager;
          baseUpdated.directorEmail = existingItem.directorEmail;
          baseUpdated.directorId = existingItem.directorId;
          baseUpdated.appointedBy = existingItem.appointedBy;
          baseUpdated.appointedAt = existingItem.appointedAt;
        }
        setDepartments(prev => prev.map(item => (item.id === d.id ? baseUpdated : item)));
      }
      logAudit('UPDATE', 'Departamento', d.id, `Departamento ${d.name || d.id} atualizado`);
    } else {
      if (!isGlobalManager) return;
      const newId = `dep-${Date.now()}`;
      const requestedDirector = (d.director || d.manager || '').trim();
      const newDept: Department = {
        id: newId,
        code: d.code || `DEP-${departments.length + 1}`,
        name: d.name || 'Novo Departamento',
        description: d.description || '',
        manager: canAppointDirector ? requestedDirector : '',
        director: canAppointDirector ? requestedDirector : '',
        directorEmail: canAppointDirector ? d.directorEmail : undefined,
        directorId: canAppointDirector ? d.directorId : undefined,
        status: d.status || 'Ativo',
      };

      if (canAppointDirector && requestedDirector) {
        const result = applyDirectorAssignment({
          users,
          teachers,
          departments: [...departments, newDept],
          courses,
          department: newDept,
          directorName: requestedDirector,
          directorEmail: d.directorEmail,
          teacherId: d.directorId,
          appointedByName: currentUser.name,
          appointedByLabel,
        });
        setDepartments(result.departments);
        setTeachers(result.teachers);
        StorageService.saveTeachers(result.teachers);
        setUsers(result.users);
        StorageService.saveUsers(result.users);
        const updatedSelf = result.users.find(u => u.id === currentUser.id);
        if (updatedSelf) setCurrentUser(updatedSelf);
      } else {
        setDepartments(prev => [...prev, newDept]);
      }
      logAudit('CREATE', 'Departamento', newId, `Novo departamento ${newDept.name} cadastrado`);
    }
  };

  // Save Course with Global / Department Director Coordinator Attribution & Full User/Teacher Role Sync
  const handleSaveCourse = (c: Partial<Course>) => {
    const canAppointCoordinator = isGlobalManager || currentUser.role === 'diretor';
    const roleLabel =
      currentUser.role === 'diretor'
        ? 'Diretor de Departamento'
        : currentUser.role === 'admin'
          ? 'Admin'
          : 'Gestor';
    const appointedByLabel = `${currentUser.name} (${roleLabel})`;

    if (c.id) {
      const existingItem = courses.find(item => item.id === c.id);
      if (!existingItem) return;
      if (!isGlobalManager && userDepartmentId && existingItem.departmentId !== userDepartmentId) {
        return;
      }

      const safeDepartmentId =
        !isGlobalManager && userDepartmentId ? userDepartmentId : (c.departmentId || existingItem.departmentId);
      const baseUpdated = { ...existingItem, ...c, departmentId: safeDepartmentId } as Course;
      const nextCoordName = canAppointCoordinator
        ? (c.coordinator !== undefined ? c.coordinator : existingItem.coordinator || '').trim()
        : (existingItem.coordinator || '');
      const coordFieldChanged = canAppointCoordinator && (
        nextCoordName !== (existingItem.coordinator || '').trim() ||
        (c.coordinatorId || '') !== (existingItem.coordinatorId || '') ||
        (c.coordinatorEmail || '').toLowerCase() !== (existingItem.coordinatorEmail || '').toLowerCase()
      );

      if (canAppointCoordinator && nextCoordName && (coordFieldChanged || !existingItem.coordinatorId)) {
        const result = applyCoordinatorAssignment({
          users,
          teachers,
          departments,
          courses: courses.map(item => (item.id === c.id ? baseUpdated : item)),
          course: baseUpdated,
          coordinatorName: nextCoordName,
          coordinatorEmail: c.coordinatorEmail,
          teacherId: c.coordinatorId,
          appointedByName: currentUser.name,
          appointedByLabel,
        });
        setCourses(result.courses);
        setTeachers(result.teachers);
        StorageService.saveTeachers(result.teachers);
        setUsers(result.users);
        StorageService.saveUsers(result.users);
        const updatedSelf = result.users.find(u => u.id === currentUser.id);
        if (updatedSelf) setCurrentUser(updatedSelf);
      } else if (canAppointCoordinator && !nextCoordName) {
        const clearedCourse: Course = {
          ...baseUpdated,
          coordinator: undefined,
          coordinatorEmail: undefined,
          coordinatorId: undefined,
          appointedBy: undefined,
          appointedAt: undefined,
        };
        const nextCourses = courses.map(item => (item.id === c.id ? clearedCourse : item));
        const nextUsers = demoteUnassignedLeaderInLists(users, teachers, departments, nextCourses, {
          teacherId: existingItem.coordinatorId,
          email: existingItem.coordinatorEmail,
        });
        setCourses(nextCourses);
        setUsers(nextUsers);
        StorageService.saveUsers(nextUsers);
        const updatedSelf = nextUsers.find(u => u.id === currentUser.id);
        if (updatedSelf) setCurrentUser(updatedSelf);
      } else {
        if (!canAppointCoordinator) {
          baseUpdated.coordinator = existingItem.coordinator;
          baseUpdated.coordinatorEmail = existingItem.coordinatorEmail;
          baseUpdated.coordinatorId = existingItem.coordinatorId;
          baseUpdated.appointedBy = existingItem.appointedBy;
          baseUpdated.appointedAt = existingItem.appointedAt;
        }
        setCourses(prev => prev.map(item => (item.id === c.id ? baseUpdated : item)));
      }
      logAudit('UPDATE', 'Curso', c.id, `Curso ${c.name || c.id} atualizado`);
    } else {
      if (!isGlobalManager && !isDeptManagerRole) return;
      const newId = `crs-${Date.now()}`;
      const scopedDeptId =
        !isGlobalManager && userDepartmentId
          ? userDepartmentId
          : (c.departmentId || departments[0]?.id || '');
      const requestedCoord = (c.coordinator || '').trim();
      const newCourse: Course = {
        id: newId,
        code: c.code || `CRS-${courses.length + 1}`,
        name: c.name || 'Novo Curso',
        departmentId: scopedDeptId,
        degree: c.degree || 'Licenciatura',
        duration: c.duration || '3 Anos',
        semesterCount: c.semesterCount || 6,
        coordinator: canAppointCoordinator ? requestedCoord : undefined,
        coordinatorEmail: canAppointCoordinator ? c.coordinatorEmail : undefined,
        coordinatorId: canAppointCoordinator ? c.coordinatorId : undefined,
        status: c.status || 'Ativo',
      };

      if (canAppointCoordinator && requestedCoord) {
        const result = applyCoordinatorAssignment({
          users,
          teachers,
          departments,
          courses: [...courses, newCourse],
          course: newCourse,
          coordinatorName: requestedCoord,
          coordinatorEmail: c.coordinatorEmail,
          teacherId: c.coordinatorId,
          appointedByName: currentUser.name,
          appointedByLabel,
        });
        setCourses(result.courses);
        setTeachers(result.teachers);
        StorageService.saveTeachers(result.teachers);
        setUsers(result.users);
        StorageService.saveUsers(result.users);
        const updatedSelf = result.users.find(u => u.id === currentUser.id);
        if (updatedSelf) setCurrentUser(updatedSelf);
      } else {
        setCourses(prev => [...prev, newCourse]);
      }
      logAudit('CREATE', 'Curso', newId, `Novo curso ${newCourse.name} cadastrado`);
    }
  };

  // Teacher Availability
  const handleSaveAvailabilities = (teacherId: string, updated: TeacherAvailability[]) => {
    const remaining = availabilities.filter(a => a.teacherId !== teacherId);
    setAvailabilities([...remaining, ...updated]);
    const teacher = teachers.find(t => t.id === teacherId);
    logAudit('UPDATE', 'Disponibilidade', teacherId, `Disponibilidade semanal de ${teacher?.name} atualizada`);
  };

  // Change Requests
  const handleCreateChangeRequest = (reqData: Omit<ChangeRequest, 'id' | 'createdAt' | 'status'>) => {
    const newReq: ChangeRequest = {
      ...reqData,
      id: `req-${Date.now()}`,
      status: 'Pendente',
      createdAt: new Date().toISOString(),
    };
    setChangeRequests(prev => [newReq, ...prev]);
    logAudit('CREATE', 'Solicitação', newReq.id, `Nova solicitação de alteração enviada por ${newReq.requestedByName}`);

    const notif: NotificationItem = {
      id: `notif-${Date.now()}`,
      userId: currentUser.id,
      title: 'Nova Solicitação de Ajuste',
      message: `${newReq.requestedByName} solicitou alteração na aula de ${newReq.currentScheduleInfo.subjectName}.`,
      type: 'warning',
      read: false,
      createdAt: new Date().toISOString(),
    };
    pushNotification(notif);
  };

  const handleApproveChangeRequest = (requestId: string, comment?: string) => {
    const req = changeRequests.find(r => r.id === requestId);
    if (!req) return;

    const targetSchedule = schedules.find(s => s.id === req.scheduleId);
    if (targetSchedule) {
      const updatedSchedule: ScheduleItem = {
        ...targetSchedule,
        dayOfWeek: req.newDayOfWeek,
        startTime: req.newStartTime,
        endTime: req.newEndTime,
        updatedAt: new Date().toISOString(),
      };
      setSchedules(prev => prev.map(s => (s.id === req.scheduleId ? updatedSchedule : s)));
    }

    const updatedRequest: ChangeRequest = {
      ...req,
      status: 'Aprovada',
      reviewedBy: currentUser.name,
      reviewedAt: new Date().toISOString(),
      reviewComment: comment,
    };
    setChangeRequests(prev => prev.map(r => (r.id === requestId ? updatedRequest : r)));

    logAudit('UPDATE', 'Solicitação', requestId, `Solicitação aprovada por ${currentUser.name}: ${req.currentScheduleInfo.subjectName} movida para ${req.newDayOfWeek} ${req.newStartTime}`);

    const notif: NotificationItem = {
      id: `notif-${Date.now()}`,
      userId: req.requestedByUserId,
      title: 'Solicitação de Horário Aprovada',
      message: `O seu pedido de alteração de horário foi aprovado e inserido na grade oficial.`,
      type: 'success',
      read: false,
      createdAt: new Date().toISOString(),
    };
    pushNotification(notif);

    // Send official simulated approval email to teacher
    try {
      const teacher = teachers.find(t => t.id === req.teacherId);
      if (teacher && targetSchedule) {
        const updatedScheduleItem: ScheduleItem = {
          ...targetSchedule,
          dayOfWeek: req.newDayOfWeek,
          startTime: req.newStartTime,
          endTime: req.newEndTime,
          updatedAt: new Date().toISOString(),
        };
        sendScheduleEmailNotification({
          type: 'REQUEST_APPROVED',
          teacher,
          schedule: updatedScheduleItem,
          oldSchedule: targetSchedule,
          subjects,
          classes,
          rooms,
          periods,
          currentUser,
          customReason: req.reason,
          additionalNote: comment ? `Parecer da Coordenação: ${comment}` : undefined,
        });
      }
    } catch (err) {
      console.error('Erro ao enviar e-mail de aprovação de solicitação:', err);
    }
  };

  const handleRejectChangeRequest = (requestId: string, comment?: string) => {
    const req = changeRequests.find(r => r.id === requestId);
    if (req) {
      const updatedRequest: ChangeRequest = {
        ...req,
        status: 'Rejeitada',
        reviewedBy: currentUser.name,
        reviewedAt: new Date().toISOString(),
        reviewComment: comment,
      };
      setChangeRequests(prev => prev.map(r => (r.id === requestId ? updatedRequest : r)));
    }
    logAudit('UPDATE', 'Solicitação', requestId, `Solicitação rejeitada por ${currentUser.name}`);
  };

  // Simulate test conflict for demonstration of RN01-RN07 detection
  const handleInjectTestConflict = () => {
    // Duplicate teacher into two simultaneous slots: João Manuel on Segunda 08:00
    const conflictItem: ScheduleItem = {
      id: `sch-conflict-${Date.now()}`,
      subjectId: subjects[2]?.id || 'sub-003',
      teacherId: teachers[0]?.id || 'tch-001',
      classId: classes[1]?.id || classes[0]?.id || 'cls-002',
      roomId: rooms[0]?.id || 'rm-003',
      academicPeriodId: activePeriod.id,
      periodId: activePeriod.id,
      dayOfWeek: 'Segunda',
      startTime: '07:00',
      endTime: '07:45',
      lessonType: 'Prática',
      status: 'Em validação',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setSchedules(prev => [...prev, conflictItem]);
    setCurrentTab('conflicts');
  };

  // Reset database back to factory demo seed
  const handleResetData = () => {
    if (confirm('Tem certeza de que deseja restaurar os dados de demonstração iniciais? Todas as edições manuais serão redefinidas.')) {
      StorageService.resetToDefaults();
      setUsers(INITIAL_USERS);
      setSchedules(INITIAL_SCHEDULES);
      setTeachers(INITIAL_TEACHERS);
      setDepartments(INITIAL_DEPARTMENTS);
      setCourses(INITIAL_COURSES);
      setSubjects(INITIAL_SUBJECTS);
      setClasses(INITIAL_CLASSES);
      setRooms(INITIAL_ROOMS);
      setPeriods(synchronizeAcademicPeriodsWithDate(INITIAL_PERIODS));
      setAvailabilities(INITIAL_AVAILABILITIES);
      setChangeRequests(INITIAL_CHANGE_REQUESTS);
      setAuditLogs(INITIAL_AUDIT_LOGS);
      setNotifications(INITIAL_NOTIFICATIONS);
    }
  };

  // Restore complete state from imported JSON backup
  const handleRestoreState = (restoredData: any) => {
    if (!restoredData) return;
    if (Array.isArray(restoredData.users)) setUsers(restoredData.users);
    if (Array.isArray(restoredData.teachers)) setTeachers(restoredData.teachers);
    if (Array.isArray(restoredData.departments)) setDepartments(restoredData.departments);
    if (Array.isArray(restoredData.courses)) setCourses(restoredData.courses);
    if (Array.isArray(restoredData.subjects)) setSubjects(restoredData.subjects);
    if (Array.isArray(restoredData.classes)) setClasses(restoredData.classes);
    if (Array.isArray(restoredData.rooms)) setRooms(restoredData.rooms);
    if (Array.isArray(restoredData.periods)) setPeriods(synchronizeAcademicPeriodsWithDate(restoredData.periods));
    if (Array.isArray(restoredData.availabilities)) setAvailabilities(restoredData.availabilities);
    if (Array.isArray(restoredData.schedules)) setSchedules(restoredData.schedules);
    if (Array.isArray(restoredData.changeRequests)) setChangeRequests(restoredData.changeRequests);
    if (Array.isArray(restoredData.auditLogs)) setAuditLogs(restoredData.auditLogs);
    if (Array.isArray(restoredData.notifications)) setNotifications(restoredData.notifications);
    if (restoredData.currentUser) setCurrentUser(restoredData.currentUser);
  };

  const handleExportLiveBackup = useCallback(
    (trigger: 'manual' | 'automatico' = 'manual', download = true) => {
      const result = BackupExportService.exportLiveBackupJson(
        {
          users,
          teachers,
          departments,
          courses,
          subjects,
          classes,
          rooms,
          periods,
          availabilities,
          schedules,
          changeRequests,
          notifications,
          auditLogs,
        },
        {
          currentUser,
          trigger,
          downloadFile: download,
          includeRawLocalStorage: !sqlStatus.connected,
        }
      );

      if (download) {
        setAutoBackupConfig(result.updatedConfig);
        logAudit(
          trigger === 'automatico' ? 'AUTO_BACKUP' : 'BACKUP',
          'Sistema',
          'json-backup',
          `${trigger === 'automatico' ? 'Exportação automática periódica' : 'Exportação manual'} de backup JSON (${result.filename}, ${result.totalRecords} registos).`
        );
        pushNotification({
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: currentUser.id,
          title: trigger === 'automatico' ? 'Backup Automático Exportado' : 'Backup JSON Exportado',
          message: `Ficheiro ${result.filename} descarregado (${result.totalRecords} registos • ${result.sizeKB} KB).`,
          type: 'success',
          read: false,
          createdAt: new Date().toISOString(),
        });
      }

      return result;
    },
    [
      users,
      teachers,
      departments,
      courses,
      subjects,
      classes,
      rooms,
      periods,
      availabilities,
      schedules,
      changeRequests,
      notifications,
      auditLogs,
      currentUser,
      sqlStatus.connected,
      pushNotification,
    ]
  );

  const handleUpdateAutoBackupConfig = useCallback((partial: Partial<AutoBackupConfig>) => {
    setAutoBackupConfig(prev => {
      const nextEnabled = partial.enabled !== undefined ? partial.enabled : prev.enabled;
      const nextInterval = partial.intervalMinutes !== undefined
        ? Math.max(1, Number(partial.intervalMinutes) || 60)
        : prev.intervalMinutes;
      const nextExportAt = nextEnabled
        ? (partial.nextExportAt ?? computeNextExportIso(Date.now(), nextInterval))
        : undefined;
      return BackupExportService.saveAutoBackupConfig({
        ...prev,
        ...partial,
        enabled: nextEnabled,
        intervalMinutes: nextInterval,
        nextExportAt,
      });
    });
  }, []);

  // Periodic automatic JSON export scheduler for the Administrator
  useEffect(() => {
    if (!isAuthenticated || !dataLoaded || currentUser.role !== 'admin' || !autoBackupConfig.enabled) {
      return;
    }

    const checkAndRunAutoBackup = () => {
      if (isAutoExportingRef.current) return;
      const nextAtMs = autoBackupConfig.nextExportAt ? new Date(autoBackupConfig.nextExportAt).getTime() : 0;
      if (!nextAtMs || Number.isNaN(nextAtMs)) {
        handleUpdateAutoBackupConfig({
          enabled: true,
          nextExportAt: computeNextExportIso(Date.now(), autoBackupConfig.intervalMinutes),
        });
        return;
      }

      if (Date.now() >= nextAtMs) {
        isAutoExportingRef.current = true;
        try {
          handleExportLiveBackup('automatico', true);
        } finally {
          window.setTimeout(() => {
            isAutoExportingRef.current = false;
          }, 2000);
        }
      }
    };

    checkAndRunAutoBackup();
    const timer = window.setInterval(checkAndRunAutoBackup, 15000);
    return () => window.clearInterval(timer);
  }, [
    isAuthenticated,
    dataLoaded,
    currentUser.role,
    autoBackupConfig.enabled,
    autoBackupConfig.intervalMinutes,
    autoBackupConfig.nextExportAt,
    handleExportLiveBackup,
    handleUpdateAutoBackupConfig,
  ]);

  // Notification read
  const handleMarkNotificationAsRead = (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const handleClearNotifications = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const departmentTeacherIds = useMemo(() => {
    if (isGlobalManager || !userDepartmentId) return undefined;
    return teachers.filter(t => t.departmentId === userDepartmentId).map(t => t.id);
  }, [isGlobalManager, userDepartmentId, teachers]);

  const scopedConflicts = useMemo(() => {
    if (currentUser.role === 'estudante') return [];
    if (currentUser.role === 'docente') {
      if (!effectiveTeacherId) return [];
      return conflicts.filter(c =>
        schedules.some(s => (c.scheduleItemIds || []).includes(s.id) && s.teacherId === effectiveTeacherId)
      );
    }
    if (!isGlobalManager && userDepartmentId) {
      return conflicts.filter(c =>
        schedules.some(s => {
          if (!(c.scheduleItemIds || []).includes(s.id)) return false;
          const t = teachers.find(tc => tc.id === s.teacherId);
          const sub = subjects.find(sb => sb.id === s.subjectId);
          return t?.departmentId === userDepartmentId || sub?.departmentId === userDepartmentId;
        })
      );
    }
    return conflicts;
  }, [conflicts, schedules, teachers, subjects, currentUser.role, effectiveTeacherId, isGlobalManager, userDepartmentId]);

  const pendingRequestsCount = useMemo(() => {
    if (currentUser.role === 'estudante') return 0;
    if (currentUser.role === 'docente') {
      if (!effectiveTeacherId) return 0;
      return changeRequests.filter(r => r.status === 'Pendente' && r.teacherId === effectiveTeacherId).length;
    }
    if (!isGlobalManager && userDepartmentId) {
      return changeRequests.filter(r => {
        if (r.status !== 'Pendente') return false;
        const t = teachers.find(tc => tc.id === r.teacherId);
        return t?.departmentId === userDepartmentId;
      }).length;
    }
    return changeRequests.filter(r => r.status === 'Pendente').length;
  }, [changeRequests, teachers, currentUser.role, effectiveTeacherId, isGlobalManager, userDepartmentId]);

  const scopedNotifications = useMemo(() => {
    if (isGlobalManager) return notifications;
    return notifications.filter(n => n.userId === currentUser.id);
  }, [notifications, isGlobalManager, currentUser.id]);

  const scopedSimulatedEmailsCount = useMemo(() => {
    if (currentUser.role === 'estudante') return 0;
    const all = getStoredSimulatedEmails();
    if (currentUser.role === 'docente') {
      if (!effectiveTeacherId) return 0;
      return all.filter(e => e.recipientTeacherId === effectiveTeacherId).length;
    }
    if (!isGlobalManager && departmentTeacherIds) {
      return all.filter(e => departmentTeacherIds.includes(e.recipientTeacherId)).length;
    }
    return simulatedEmailsCount;
  }, [currentUser.role, effectiveTeacherId, isGlobalManager, departmentTeacherIds, simulatedEmailsCount]);

  // Access Gate: Require authentication screen upon entering the system
  if (!isAuthenticated) {
    return (
      <LoginScreen
        users={users}
        teachers={teachers}
        departments={departments}
        courses={courses}
        classes={classes}
        defaultUser={currentUser}
        onLoginSuccess={handleLoginSuccess}
        sqlConnected={sqlStatus.connected}
        sqlNeedsBootstrap={sqlStatus.needsBootstrap}
        initialSeedForBootstrap={{
          departments,
          courses,
          subjects,
          periods,
        }}
        onSqlBootstrapComplete={(user, rememberMe) => {
          setSqlStatus(prev => ({ ...prev, needsBootstrap: false }));
          handleLoginSuccess(user, rememberMe);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#f2f4f7] dark:bg-[#0b151c] text-[#1f2937] dark:text-slate-100 flex flex-col antialiased transition-colors duration-200">
      
      {/* Top Navigation Bar with Role Switcher & Notifications */}
      <Navbar
        currentUser={currentUser}
        currentTab={currentTab}
        users={users}
        onSelectUser={u => setCurrentUser(u)}
        onSwitchRole={handleSwitchRole}
        conflicts={scopedConflicts}
        activeConflictsCount={scopedConflicts.length}
        pendingRequestsCount={pendingRequestsCount}
        notifications={scopedNotifications}
        onMarkNotificationRead={handleMarkNotificationAsRead}
        onMarkNotificationAsRead={handleMarkNotificationAsRead}
        onMarkAllNotificationsRead={handleClearNotifications}
        onClearNotifications={handleClearNotifications}
        onNavigateToConflicts={() => setCurrentTab('conflicts')}
        onNavigate={tab => setCurrentTab(tab as any)}
        onResetData={handleResetData}
        onLockSession={currentUser.role === 'estudante' ? undefined : handleLockSession}
        onLogout={handleLogout}
        onOpenSimulatedEmails={currentUser.role === 'estudante' ? undefined : () => {
          setPreviewSimulatedEmail(null);
          setSimulatedEmailsModalOpen(true);
        }}
        simulatedEmailsCount={scopedSimulatedEmailsCount}
        activePeriod={activePeriod}
        isMobileMenuOpen={isMobileMenuOpen}
        onToggleMobileMenu={() => setIsMobileMenuOpen(prev => !prev)}
      />

      {/* Main Workspace with Sidebar and Content View */}
      <div className="flex-1 flex max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 gap-6 pb-24 lg:pb-8 print-container">
        
        {/* Left Responsive Sidebar */}
        <Sidebar
          currentTab={currentTab}
          onSelectTab={tab => {
            setCurrentTab(tab);
            setIsMobileMenuOpen(false);
          }}
          userRole={currentUser.role}
          conflictCount={scopedConflicts.length}
          conflictsCount={scopedConflicts.length}
          pendingRequestsCount={pendingRequestsCount}
          activePeriod={activePeriod}
          onResetData={handleResetData}
          isOpenMobile={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        {/* Dynamic Main Views */}
        <main className="flex-1 min-w-0">
          {/* DASHBOARD VIEW */}
          {currentTab === 'dashboard' && (
            <Dashboard
              currentUser={currentUser}
              userRole={currentUser.role}
              currentTeacherId={effectiveTeacherId}
              currentClassId={currentUser.classId}
              currentDepartmentId={currentUser.departmentId}
              currentCourseId={currentUser.courseId}
              currentAcademicYear={currentUser.academicYearNumber}
              departments={departments}
              courses={courses}
              userDepartmentId={userDepartmentId}
              isGlobalManager={isGlobalManager}
              schedules={schedules}
              teachers={teachers}
              subjects={subjects}
              classes={classes}
              rooms={rooms}
              conflicts={conflicts}
              changeRequests={changeRequests}
              periods={periods}
              onNavigate={tab => setCurrentTab(tab as any)}
              onOpenAddSchedule={() => {
                setGlobalEditingSchedule(null);
                setGlobalScheduleModalOpen(true);
              }}
              onOpenAutoScheduler={() => setGlobalAutoModalOpen(true)}
              onPublishSchedule={() => handleBulkUpdateStatus('Publicado')}
              onOpenEmails={() => {
                setPreviewSimulatedEmail(null);
                setSimulatedEmailsModalOpen(true);
              }}
              onExportPdfSuccess={() => {
                logAudit('EXPORT', 'Relatório', 'dashboard-pdf', 'Relatório executivo do dashboard em PDF exportado pelo Gestor Académico');
                const notif: NotificationItem = {
                  id: `notif-${Date.now()}`,
                  userId: currentUser.id,
                  title: 'Relatório PDF Exportado',
                  message: 'O relatório consolidado do dashboard em formato PDF foi gerado e descarregado com sucesso.',
                  type: 'success',
                  read: false,
                  createdAt: new Date().toISOString(),
                };
                pushNotification(notif);
              }}
              onOpenTeacherPdfModal={handleOpenTeacherPdfModal}
            />
          )}

          {/* SCHEDULES VIEW (Interactive Weekly Timetable + List) */}
          {currentTab === 'schedules' && (
            <SchedulesView
              schedules={schedules}
              teachers={teachers}
              subjects={subjects}
              classes={classes}
              rooms={rooms}
              periods={periods}
              conflicts={conflicts}
              departments={departments}
              courses={courses}
              currentUser={currentUser}
              userDepartmentId={userDepartmentId}
              isGlobalManager={isGlobalManager}
              userRole={currentUser.role}
              currentUserId={currentUser.id}
              currentTeacherId={effectiveTeacherId}
              currentClassId={currentUser.classId}
              currentDepartmentId={currentUser.departmentId}
              currentCourseId={currentUser.courseId}
              currentAcademicYear={currentUser.academicYearNumber}
              onSaveSchedule={handleSaveSchedule}
              onDeleteSchedule={handleDeleteSchedule}
              onBulkDeleteSchedules={handleBulkDeleteSchedules}
              onBulkUpdateStatus={handleBulkUpdateStatus}
              onApplyGeneratedSchedules={handleApplyGeneratedSchedules}
              availabilities={availabilities}
              onRequestChange={item => {
                setCurrentTab('change_requests');
              }}
              onOpenTeacherPdfModal={handleOpenTeacherPdfModal}
            />
          )}

          {/* CONFLICTS DETECTION ENGINE VIEW (RN01 - RN07) */}
          {currentTab === 'conflicts' && (
            <ConflictsView
              conflicts={conflicts}
              schedules={schedules}
              teachers={teachers}
              rooms={rooms}
              classes={classes}
              subjects={subjects}
              userDepartmentId={userDepartmentId}
              isGlobalManager={isGlobalManager}
              onResolveByDeleting={handleDeleteSchedule}
              onSelectScheduleForEdit={item => {
                setGlobalEditingSchedule(item);
                setGlobalScheduleModalOpen(true);
              }}
              onInjectTestConflict={handleInjectTestConflict}
            />
          )}

          {/* TEACHER AVAILABILITY VIEW (PDF Section 13) */}
          {currentTab === 'availability' && (
            <AvailabilityView
              teachers={teachers}
              availabilities={availabilities}
              currentTeacherId={effectiveTeacherId}
              userRole={currentUser.role}
              userDepartmentId={userDepartmentId}
              isGlobalManager={isGlobalManager}
              onSaveAvailabilities={handleSaveAvailabilities}
            />
          )}

          {/* TEACHERS MANAGEMENT VIEW (PDF Section 5) */}
          {currentTab === 'teachers' && (
            <TeachersView
              teachers={teachers}
              departments={departments}
              schedules={schedules}
              userRole={currentUser.role}
              users={users}
              currentUserId={currentUser.id}
              currentTeacherId={effectiveTeacherId}
              currentUser={currentUser}
              userDepartmentId={userDepartmentId}
              isGlobalManager={isGlobalManager}
              onSaveTeacher={handleSaveTeacher}
              onDeleteTeacher={handleDeleteTeacher}
              onResetTeacherPassword={handleResetTeacherPassword}
              onOpenTeacherPdfModal={handleOpenTeacherPdfModal}
            />
          )}

          {/* ACADEMIC STRUCTURE VIEWS (Sections 6 to 11) */}
          {['departments', 'courses', 'subjects', 'classes', 'rooms', 'periods'].includes(currentTab) && (
            <AcademicDataView
              activeTab={currentTab as any}
              departments={departments}
              courses={courses}
              subjects={subjects}
              classes={classes}
              rooms={rooms}
              periods={periods}
              teachers={teachers}
              users={users}
              userRole={currentUser.role}
              currentUser={currentUser}
              userDepartmentId={userDepartmentId}
              isGlobalManager={isGlobalManager}
              onSaveDepartment={handleSaveDepartment}
              onDeleteDepartment={id => {
                if (!isGlobalManager) return;
                setDepartments(prev => prev.filter(d => d.id !== id));
                logAudit('DELETE', 'Departamento', id, `Departamento ${id} eliminado por ${currentUser.name}`);
              }}
              onSaveCourse={handleSaveCourse}
              onDeleteCourse={id => {
                if (!isGlobalManager && userDepartmentId) {
                  const target = courses.find(c => c.id === id);
                  if (target && target.departmentId !== userDepartmentId) return;
                }
                setCourses(prev => prev.filter(c => c.id !== id));
                logAudit('DELETE', 'Curso', id, `Curso ${id} eliminado por ${currentUser.name}`);
              }}
              onSaveSubject={s => {
                const scopedDeptId = !isGlobalManager && userDepartmentId ? userDepartmentId : s.departmentId;
                if (!isGlobalManager && userDepartmentId && s.courseId && !deptCourseIdsSet.has(s.courseId)) return;
                if (s.id) {
                  const existingSub = subjects.find(item => item.id === s.id);
                  if (!isGlobalManager && userDepartmentId && existingSub && existingSub.departmentId !== userDepartmentId) return;
                  const savedSub = { ...existingSub, ...s, departmentId: scopedDeptId || existingSub?.departmentId || '' } as Subject;
                  setSubjects(prev => prev.map(item => (item.id === s.id ? savedSub : item)));
                  logAudit('UPDATE', 'Disciplina', savedSub.id, `Disciplina ${savedSub.name} atualizada.`);
                } else {
                  const newSub = { ...s, id: `sub-${Date.now()}`, departmentId: scopedDeptId || '' } as Subject;
                  setSubjects(prev => [...prev, newSub]);
                  logAudit('CREATE', 'Disciplina', newSub.id, `Nova disciplina ${newSub.name} registada permanentemente.`);
                }
              }}
              onDeleteSubject={id => {
                if (!isGlobalManager && userDepartmentId && !deptSubjectIdsSet.has(id)) return;
                setSubjects(prev => prev.filter(s => s.id !== id));
                logAudit('DELETE', 'Disciplina', id, `Disciplina ${id} eliminada.`);
              }}
              onSaveClass={c => {
                if (!isGlobalManager && userDepartmentId && c.courseId && !deptCourseIdsSet.has(c.courseId)) return;
                if (c.id) {
                  const existingCls = classes.find(item => item.id === c.id);
                  if (!isGlobalManager && userDepartmentId && existingCls && !deptCourseIdsSet.has(existingCls.courseId)) return;
                  const savedCls = { ...existingCls, ...c } as ClassGroup;
                  setClasses(prev => prev.map(item => (item.id === c.id ? savedCls : item)));
                  logAudit('UPDATE', 'Turma', savedCls.id, `Turma ${savedCls.name} atualizada.`);
                } else {
                  const newCls = { ...c, id: `cls-${Date.now()}` } as ClassGroup;
                  setClasses(prev => [...prev, newCls]);
                  logAudit('CREATE', 'Turma', newCls.id, `Nova turma ${newCls.name} registada permanentemente.`);
                }
              }}
              onDeleteClass={id => {
                if (!isGlobalManager && userDepartmentId && !deptClassIdsSet.has(id)) return;
                setClasses(prev => prev.filter(c => c.id !== id));
                logAudit('DELETE', 'Turma', id, `Turma ${id} eliminada.`);
              }}
              onSaveRoom={r => {
                if (r.id) {
                  const existingRm = rooms.find(item => item.id === r.id);
                  const savedRm = { ...existingRm, ...r } as Room;
                  setRooms(prev => prev.map(item => (item.id === r.id ? savedRm : item)));
                  logAudit('UPDATE', 'Sala', savedRm.id, `Sala/Laboratório ${savedRm.name} atualizada.`);
                } else {
                  const newRm = { ...r, id: `rm-${Date.now()}` } as Room;
                  setRooms(prev => [...prev, newRm]);
                  logAudit('CREATE', 'Sala', newRm.id, `Nova sala/laboratório ${newRm.name} registada permanentemente.`);
                }
              }}
              onDeleteRoom={id => {
                setRooms(prev => prev.filter(r => r.id !== id));
                logAudit('DELETE', 'Sala', id, `Sala/Laboratório ${id} eliminada.`);
              }}
              onSavePeriod={p => {
                const canChangePeriodState = currentUser.role === 'admin' || currentUser.role === 'diretor';
                if (p.id) {
                  const existingPer = periods.find(item => item.id === p.id);
                  const nextStatus: AcademicPeriod['status'] = canChangePeriodState
                    ? (p.status || existingPer?.status || 'Planeamento')
                    : (existingPer?.status || 'Planeamento');
                  const nextIsCurrent = canChangePeriodState
                    ? Boolean(p.isCurrent ?? existingPer?.isCurrent)
                    : Boolean(existingPer?.isCurrent);
                  const savedPer = {
                    ...existingPer,
                    ...p,
                    status: nextStatus,
                    isCurrent: nextIsCurrent,
                  } as AcademicPeriod;
                  setPeriods(prev =>
                    prev.map(item => {
                      if (item.id === p.id) return savedPer;
                      return savedPer.isCurrent ? { ...item, isCurrent: false } : item;
                    })
                  );
                  const statusChanged = existingPer && existingPer.status !== savedPer.status;
                  const currentChanged = existingPer && existingPer.isCurrent !== savedPer.isCurrent;
                  const changeNotes: string[] = [];
                  if (statusChanged) changeNotes.push(`Estado: ${existingPer.status} → ${savedPer.status}`);
                  if (currentChanged) changeNotes.push(savedPer.isCurrent ? 'Definido como Período Vigente' : 'Removido de Período Vigente');
                  logAudit(
                    'UPDATE',
                    'PeriodoLectivo',
                    savedPer.id,
                    changeNotes.length > 0
                      ? `Período letivo ${savedPer.academicYear} ${savedPer.semester} atualizado (${changeNotes.join('; ')}).`
                      : `Período letivo ${savedPer.academicYear} ${savedPer.semester} atualizado.`
                  );
                  if (statusChanged || currentChanged) {
                    pushNotification({
                      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      userId: currentUser.id,
                      title: currentChanged && !statusChanged
                        ? 'Período Atual Alterado'
                        : 'Estado do Período Lectivo Alterado',
                      message: `Alteração guardada em ${savedPer.academicYear} · ${savedPer.semester}: ${changeNotes.join(' • ')}.`,
                      type: 'success',
                      read: false,
                      createdAt: new Date().toISOString(),
                    });
                  }
                } else {
                  const initialStatus: AcademicPeriod['status'] = canChangePeriodState
                    ? (p.status || 'Planeamento')
                    : 'Planeamento';
                  const initialIsCurrent = canChangePeriodState ? Boolean(p.isCurrent) : false;
                  const newPer = {
                    ...p,
                    status: initialStatus,
                    isCurrent: initialIsCurrent,
                    id: `per-${Date.now()}`,
                  } as AcademicPeriod;
                  setPeriods(prev => [
                    ...(newPer.isCurrent ? prev.map(item => ({ ...item, isCurrent: false })) : prev),
                    newPer,
                  ]);
                  logAudit('CREATE', 'PeriodoLectivo', newPer.id, `Novo período letivo ${newPer.academicYear} ${newPer.semester} criado (Estado: ${newPer.status}${newPer.isCurrent ? '; Vigente' : ''}).`);
                }
              }}
              onSwitchTab={tab => setCurrentTab(tab as any)}
            />
          )}

          {/* CHANGE REQUESTS VIEW (PDF Sections 20-22) */}
          {currentTab === 'change_requests' && (
            <ChangeRequestsView
              changeRequests={changeRequests}
              schedules={schedules}
              teachers={teachers}
              subjects={subjects}
              classes={classes}
              rooms={rooms}
              userRole={currentUser.role}
              currentUserId={currentUser.id}
              currentTeacherId={effectiveTeacherId}
              userDepartmentId={userDepartmentId}
              isGlobalManager={isGlobalManager}
              onApproveRequest={handleApproveChangeRequest}
              onRejectRequest={handleRejectChangeRequest}
              onCreateRequest={handleCreateChangeRequest}
              onDeleteRequest={handleDeleteChangeRequest}
            />
          )}

          {/* AUDIT LOGS VIEW (PDF Section 20 & 33) */}
          {(currentTab === 'audit_logs' || currentTab === 'audit') && (
            <AuditLogsView 
              logs={auditLogs}
              userRole={currentUser.role}
              onDeleteLog={id => {
                setAuditLogs(prev => prev.filter(l => l.id !== id));
                const notif: NotificationItem = {
                  id: `notif-${Date.now()}`,
                  userId: currentUser.id,
                  title: 'Registo de Atividade Removido',
                  message: 'O item selecionado da auditoria foi eliminado.',
                  type: 'info',
                  read: false,
                  createdAt: new Date().toISOString(),
                };
                pushNotification(notif);
              }}
              onClearLogs={() => {
                setAuditLogs([]);
                const notif: NotificationItem = {
                  id: `notif-${Date.now()}`,
                  userId: currentUser.id,
                  title: 'Histórico de Atividades Limpo',
                  message: 'Todos os registos de auditoria foram removidos.',
                  type: 'info',
                  read: false,
                  createdAt: new Date().toISOString(),
                };
                pushNotification(notif);
              }}
            />
          )}

          {/* REPORTS & OCCUPANCY VIEW (PDF Section 23-24) */}
          {currentTab === 'reports' && (
            <ReportsView
              teachers={teachers}
              rooms={rooms}
              schedules={schedules}
              subjects={subjects}
              classes={classes}
              departments={departments}
              currentUser={currentUser}
              userDepartmentId={userDepartmentId}
              isGlobalManager={isGlobalManager}
              conflicts={scopedConflicts}
              changeRequests={changeRequests}
              periods={periods}
              onExportSuccess={() => {
                logAudit('EXPORT', 'Relatório', 'dashboard-pdf', 'Relatório executivo do dashboard em PDF exportado via módulo de relatórios');
                const notif: NotificationItem = {
                  id: `notif-${Date.now()}`,
                  userId: currentUser.id,
                  title: 'Relatório PDF Exportado',
                  message: 'O relatório consolidado em PDF foi gerado e descarregado.',
                  type: 'success',
                  read: false,
                  createdAt: new Date().toISOString(),
                };
                pushNotification(notif);
              }}
              onOpenTeacherPdfModal={handleOpenTeacherPdfModal}
            />
          )}

          {/* ADMIN VIEW (LocalStorage Export & Restore) */}
          {currentTab === 'admin_panel' && (
            <AdminView
              currentUser={currentUser}
              users={users}
              teachers={teachers}
              departments={departments}
              courses={courses}
              subjects={subjects}
              classes={classes}
              rooms={rooms}
              periods={periods}
              availabilities={availabilities}
              schedules={schedules}
              changeRequests={changeRequests}
              auditLogs={auditLogs}
              notifications={notifications}
              onRestoreState={handleRestoreState}
              onResetToDefaults={handleResetData}
              autoBackupConfig={autoBackupConfig}
              onUpdateAutoBackupConfig={handleUpdateAutoBackupConfig}
              onExportLiveBackup={handleExportLiveBackup}
              onAppointDirector={handleAppointDirector}
              onAppointCoordinator={handleAppointCoordinator}
              onRevokeDirector={handleRevokeDirector}
              onRevokeCoordinator={handleRevokeCoordinator}
              onSwitchUser={handleSwitchUser}
              onSaveUser={handleSaveUser}
              onDeleteUser={handleDeleteUser}
              onLogAudit={(action, entity, entityId, details) => {
                logAudit(action as any, entity, entityId, details);
              }}
              onNotify={(title, message, type) => {
                const notif: NotificationItem = {
                  id: `notif-${Date.now()}`,
                  userId: currentUser.id,
                  title,
                  message,
                  type,
                  read: false,
                  createdAt: new Date().toISOString(),
                };
                pushNotification(notif);
              }}
            />
          )}

        </main>
      </div>

      {/* Global Modals */}
      <ScheduleModal
        isOpen={globalScheduleModalOpen}
        onClose={() => {
          setGlobalScheduleModalOpen(false);
          setGlobalEditingSchedule(null);
        }}
        onSave={handleSaveSchedule}
        editingSchedule={globalEditingSchedule}
        teachers={teachers}
        subjects={subjects}
        classes={classes}
        rooms={rooms}
        periods={periods}
        existingSchedules={schedules}
        availabilities={availabilities}
      />

      <AutoGenerateModal
        isOpen={globalAutoModalOpen}
        onClose={() => setGlobalAutoModalOpen(false)}
        onApplyGenerated={handleApplyGeneratedSchedules}
        subjects={subjects}
        teachers={teachers}
        classes={classes}
        rooms={rooms}
        availabilities={availabilities}
        existingSchedules={schedules}
        periodId={activePeriod.id}
      />

      {/* Teacher Schedule PDF Generation Modal (RN06 & Official Academic Print) */}
      <TeacherSchedulePdfModal
        isOpen={teacherPdfModalOpen}
        onClose={() => {
          setTeacherPdfModalOpen(false);
          setTeacherPdfModalTeacherId(undefined);
          setTeacherPdfModalPeriodId(undefined);
        }}
        currentUser={currentUser}
        teachers={teachers}
        periods={periods}
        schedules={schedules}
        subjects={subjects}
        classes={classes}
        rooms={rooms}
        departments={departments}
        defaultTeacherId={currentUser.role === 'docente' ? effectiveTeacherId : teacherPdfModalTeacherId}
        defaultPeriodId={teacherPdfModalPeriodId}
        effectiveTeacherId={effectiveTeacherId}
        userDepartmentId={userDepartmentId}
        isGlobalManager={isGlobalManager}
        onNotify={(title, message, type) => {
          const notif: NotificationItem = {
            id: `notif-${Date.now()}`,
            userId: currentUser.id,
            title,
            message,
            type,
            read: false,
            createdAt: new Date().toISOString(),
          };
          pushNotification(notif);
        }}
      />

      {/* 30-Minute Inactivity Session Lock Screen */}
      {isLocked && (
        <LockScreen
          currentUser={currentUser}
          users={users}
          onUnlock={handleUnlockSession}
          onSwitchUser={(u) => {
            setCurrentUser(u);
            handleSwitchRole(u.role);
          }}
          onLogout={handleLogout}
          idleDurationMinutes={IDLE_TIMEOUT_MINUTES}
        />
      )}

      {/* Simulated Email Toast and Modal System */}
      <SimulatedEmailToast
        onOpenEmailPreview={(email) => {
          setPreviewSimulatedEmail(email);
          setSimulatedEmailsModalOpen(true);
        }}
        currentUserRole={currentUser.role}
        currentTeacherId={effectiveTeacherId}
      />

      <SimulatedEmailsModal
        isOpen={simulatedEmailsModalOpen}
        onClose={() => {
          setSimulatedEmailsModalOpen(false);
          setPreviewSimulatedEmail(null);
        }}
        initialEmail={previewSimulatedEmail}
        teacherFilterId={currentUser.role === 'docente' ? (effectiveTeacherId || '__none__') : undefined}
        departmentTeacherIds={currentUser.role !== 'docente' && !isGlobalManager ? departmentTeacherIds : undefined}
        canManageHistory={isGlobalManager}
      />

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        currentTab={currentTab}
        onSelectTab={tab => {
          setCurrentTab(tab);
          setIsMobileMenuOpen(false);
        }}
        onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        userRole={currentUser.role}
        conflictsCount={scopedConflicts.length}
        pendingRequestsCount={pendingRequestsCount}
      />

      {/* Institutional Footer matching repositorio.unilicungo.ac.mz */}
      <footer className="mt-auto bg-[#253238] text-[#ecf3f6] text-[13px] leading-relaxed print:hidden mb-16 lg:mb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <div className="flex items-center gap-3">
              <img
                src="/ul-logo.png"
                alt="Universidade Licungo"
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full bg-white object-contain p-1 shrink-0"
              />
              <div>
                <strong className="block text-[15px] leading-snug text-white">Universidade Licungo</strong>
                <span className="block text-[12.5px] font-semibold text-[#cad6da]">Gestão de Horários (SGHD)</span>
              </div>
            </div>
            <p className="mt-3 text-[12.5px] text-[#cad6da] max-w-xs">
              Plataforma institucional de planeamento lectivo, validação de conflitos e consulta oficial de horários académicos.
            </p>
          </div>

          <div>
            <h2 className="text-[12.5px] text-white uppercase font-bold mb-3 pb-2 border-b-2 border-[#168dcb] w-max">
              Acesso Rápido
            </h2>
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setCurrentTab('dashboard')}
                className="block text-[#dce8eb] hover:text-white hover:underline text-[13px] cursor-pointer"
              >
                Página Inicial
              </button>
              <button
                type="button"
                onClick={() => setCurrentTab('schedules')}
                className="block text-[#dce8eb] hover:text-white hover:underline text-[13px] cursor-pointer"
              >
                Grade de Horários
              </button>
              <button
                type="button"
                onClick={() => setCurrentTab('rooms')}
                className="block text-[#dce8eb] hover:text-white hover:underline text-[13px] cursor-pointer"
              >
                Salas e Laboratórios
              </button>
            </div>
          </div>

          <div>
            <h2 className="text-[12.5px] text-white uppercase font-bold mb-3 pb-2 border-b-2 border-[#168dcb] w-max">
              Turnos Lectivos
            </h2>
            <div className="space-y-1 text-[12.5px] text-[#cad6da] tabular-nums">
              <p>Manhã: 07:00 às 11:45</p>
              <p>Tarde: 12:00 às 17:30</p>
              <p>Noite: 18:00 às 22:00</p>
            </div>
          </div>

          <div>
            <h2 className="text-[12.5px] text-white uppercase font-bold mb-3 pb-2 border-b-2 border-[#168dcb] w-max">
              Instituição
            </h2>
            <div className="space-y-1 text-[12.5px] text-[#cad6da]">
              <p>DTIC · Universidade Licungo</p>
              <p>Ano Lectivo {activePeriod.academicYear}</p>
              <p>Moçambique</p>
            </div>
          </div>
        </div>

        <div className="bg-[#146e9c] text-white text-center py-3 px-4 text-[12px]">
          © {new Date().getFullYear()} Universidade Licungo • DTIC — Sistema de Gestão de Horários e Alocação Docente
        </div>
      </footer>

    </div>
  );
}
