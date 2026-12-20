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

export interface LiveSystemSnapshot {
  users: User[];
  teachers: Teacher[];
  departments: Department[];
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

export interface AutoBackupHistoryItem {
  id: string;
  exportedAt: string;
  filename: string;
  trigger: 'manual' | 'automatico';
  totalRecords: number;
  sizeKB: string;
  exportedBy: string;
}

export interface AutoBackupConfig {
  enabled: boolean;
  intervalMinutes: number;
  lastExportedAt?: string;
  nextExportAt?: string;
  history: AutoBackupHistoryItem[];
}

const AUTO_BACKUP_CONFIG_KEY = 'sghd_auto_backup_config_v1';

export const DEFAULT_AUTO_BACKUP_CONFIG: AutoBackupConfig = {
  enabled: false,
  intervalMinutes: 60,
  history: [],
};

export function computeNextExportIso(fromMs: number, intervalMinutes: number): string {
  const safeMinutes = Math.max(1, Number(intervalMinutes) || 60);
  return new Date(fromMs + safeMinutes * 60 * 1000).toISOString();
}

export const BackupExportService = {
  getAutoBackupConfig(): AutoBackupConfig {
    try {
      const raw = localStorage.getItem(AUTO_BACKUP_CONFIG_KEY);
      if (!raw) return { ...DEFAULT_AUTO_BACKUP_CONFIG };
      const parsed = JSON.parse(raw) as Partial<AutoBackupConfig>;
      return {
        enabled: Boolean(parsed.enabled),
        intervalMinutes: Math.max(1, Number(parsed.intervalMinutes) || 60),
        lastExportedAt: typeof parsed.lastExportedAt === 'string' ? parsed.lastExportedAt : undefined,
        nextExportAt: typeof parsed.nextExportAt === 'string' ? parsed.nextExportAt : undefined,
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 10) : [],
      };
    } catch {
      return { ...DEFAULT_AUTO_BACKUP_CONFIG };
    }
  },

  saveAutoBackupConfig(config: AutoBackupConfig): AutoBackupConfig {
    const normalized: AutoBackupConfig = {
      enabled: Boolean(config.enabled),
      intervalMinutes: Math.max(1, Number(config.intervalMinutes) || 60),
      lastExportedAt: config.lastExportedAt,
      nextExportAt: config.nextExportAt,
      history: Array.isArray(config.history) ? config.history.slice(0, 10) : [],
    };
    try {
      localStorage.setItem(AUTO_BACKUP_CONFIG_KEY, JSON.stringify(normalized));
    } catch (err) {
      console.warn('Não foi possível guardar configuração de backup automático:', err);
    }
    return normalized;
  },

  buildLiveBackupPayload(
    snapshot: LiveSystemSnapshot,
    currentUser?: User,
    trigger: 'manual' | 'automatico' = 'manual',
    includeRawLocalStorage = true
  ) {
    const rawLocalStorage: Record<string, string> = {};
    let totalStorageKeys = 0;

    if (includeRawLocalStorage && typeof window !== 'undefined') {
      try {
        totalStorageKeys = localStorage.length;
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
        console.warn('Could not read localStorage raw entries:', e);
      }
    }

    const summary = {
      users: snapshot.users.length,
      teachers: snapshot.teachers.length,
      departments: snapshot.departments.length,
      courses: snapshot.courses.length,
      subjects: snapshot.subjects.length,
      classes: snapshot.classes.length,
      rooms: snapshot.rooms.length,
      periods: snapshot.periods.length,
      availabilities: snapshot.availabilities.length,
      schedules: snapshot.schedules.length,
      changeRequests: snapshot.changeRequests.length,
      notifications: snapshot.notifications.length,
      auditLogs: snapshot.auditLogs.length,
    };

    const totalRecords = Object.values(summary).reduce((acc, n) => acc + n, 0);

    return {
      metadata: {
        appName: 'Universidade Licungo - SGHD (Sistema de Gestão de Horários de Docentes)',
        version: '2.1',
        exportedAt: new Date().toISOString(),
        exportedBy: currentUser ? `${currentUser.name} (${currentUser.role})` : 'Administrador',
        triggerType: trigger,
        totalStorageKeys,
        totalRecords,
        summary,
      },
      state: snapshot,
      ...(includeRawLocalStorage ? { rawLocalStorage } : {}),
    };
  },

  exportLiveBackupJson(
    snapshot: LiveSystemSnapshot,
    options?: {
      currentUser?: User;
      trigger?: 'manual' | 'automatico';
      downloadFile?: boolean;
      includeRawLocalStorage?: boolean;
    }
  ) {
    const trigger = options?.trigger ?? 'manual';
    const downloadFile = options?.downloadFile ?? true;
    const includeRawLocalStorage = options?.includeRawLocalStorage ?? true;

    const payload = this.buildLiveBackupPayload(
      snapshot,
      options?.currentUser,
      trigger,
      includeRawLocalStorage
    );

    const jsonString = JSON.stringify(payload, null, 2);
    const sizeKB = (new Blob([jsonString]).size / 1024).toFixed(1);

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const dateSlug = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    const filename = `sghd_unilicungo_backup_${trigger}_${dateSlug}.json`;

    if (downloadFile && typeof window !== 'undefined') {
      const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    let updatedConfig = this.getAutoBackupConfig();
    if (downloadFile) {
      const exportedIso = payload.metadata.exportedAt;
      const historyItem: AutoBackupHistoryItem = {
        id: `bkp-${now.getTime()}`,
        exportedAt: exportedIso,
        filename,
        trigger,
        totalRecords: payload.metadata.totalRecords,
        sizeKB,
        exportedBy: payload.metadata.exportedBy,
      };
      updatedConfig = this.saveAutoBackupConfig({
        ...updatedConfig,
        lastExportedAt: exportedIso,
        nextExportAt: updatedConfig.enabled
          ? computeNextExportIso(now.getTime(), updatedConfig.intervalMinutes)
          : updatedConfig.nextExportAt,
        history: [historyItem, ...updatedConfig.history].slice(0, 10),
      });
    }

    return {
      payload,
      jsonString,
      filename,
      sizeKB,
      totalRecords: payload.metadata.totalRecords,
      updatedConfig,
    };
  },
};
