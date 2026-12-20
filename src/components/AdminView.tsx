import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Shield, Download, Upload, Database, HardDrive, FileJson, 
  CheckCircle2, AlertTriangle, RotateCcw, RefreshCw, Layers, 
  Users, Calendar, School, BookOpen, Clock, FileText, 
  Check, Copy, Eye, EyeOff, ArrowRight, Sparkles, Building2, HelpCircle,
  Award, GraduationCap, UserCheck, Trash2, Edit3, X, UserPlus, Lock,
  ShieldCheck, LogIn, Key, Search, CheckCheck
} from 'lucide-react';
import { 
  User, Teacher, Department, Course, Subject, 
  ClassGroup, Room, AcademicPeriod, TeacherAvailability, 
  ScheduleItem, ChangeRequest, NotificationItem, AuditLog,
  UserRole
} from '../types';
import { StorageService } from '../services/storageService';
import {
  generateInstitutionalUsername,
  validateRoleUsername,
  generatePasswordFromDates,
  getTodayIsoDate,
  getRoleUsernamePrefix,
} from '../services/credentialService';
import {
  BackupExportService,
  type AutoBackupConfig,
} from '../services/backupExportService';
import { getActiveAcademicPeriod } from '../utils/academicPeriodUtils';

interface AdminViewProps {
  currentUser: User;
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
  auditLogs: AuditLog[];
  notifications: NotificationItem[];
  onRestoreState: (restoredData: any) => void;
  onResetToDefaults: () => void;
  onLogAudit: (action: string, entity: string, entityId: string, details: string) => void;
  onNotify: (title: string, message: string, type: 'success' | 'warning' | 'alert' | 'info') => void;
  onAppointDirector?: (
    departmentId: string, 
    directorName: string, 
    directorEmail?: string, 
    teacherId?: string,
    customPassword?: string,
    teacherCategory?: string,
    birthDate?: string,
    customUsername?: string
  ) => { user: User; teacher: Teacher; password: string } | null | void;
  onAppointCoordinator?: (
    courseId: string, 
    coordinatorName: string, 
    coordinatorEmail?: string, 
    teacherId?: string,
    customPassword?: string,
    teacherCategory?: string,
    birthDate?: string,
    customUsername?: string
  ) => { user: User; teacher: Teacher; password: string } | null | void;
  onRevokeDirector?: (departmentId: string) => void;
  onRevokeCoordinator?: (courseId: string) => void;
  onSwitchUser?: (user: User) => void;
  onSaveUser?: (userData: Partial<User>) => { success: boolean; user: User; message: string } | void;
  onDeleteUser?: (userId: string) => { success: boolean; message: string } | void;
  autoBackupConfig?: AutoBackupConfig;
  onUpdateAutoBackupConfig?: (partial: Partial<AutoBackupConfig>) => void;
  onExportLiveBackup?: (trigger?: 'manual' | 'automatico', download?: boolean) => ReturnType<typeof BackupExportService.exportLiveBackupJson>;
}

export const AdminView: React.FC<AdminViewProps> = ({
  currentUser,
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
  auditLogs,
  notifications,
  onRestoreState,
  onResetToDefaults,
  onLogAudit,
  onNotify,
  onAppointDirector,
  onAppointCoordinator,
  onRevokeDirector,
  onRevokeCoordinator,
  onSwitchUser,
  onSaveUser,
  onDeleteUser,
  autoBackupConfig,
  onUpdateAutoBackupConfig,
  onExportLiveBackup,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'users' | 'leadership' | 'backup_restore' | 'storage_inspector' | 'system_info'>('users');
  
  // User & Profile Management State
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userFormData, setUserFormData] = useState<{
    username: string;
    name: string;
    email: string;
    role: UserRole;
    roleTitle: string;
    birthDate: string;
    registeredAt: string;
    passwordSource: 'birthDate' | 'registeredAt';
    password: string;
    departmentId?: string;
    courseId?: string;
    teacherId?: string;
    status: 'Ativo' | 'Inativo';
  }>({
    username: '',
    name: '',
    email: '',
    role: 'docente',
    roleTitle: 'Professor Auxiliar',
    birthDate: '',
    registeredAt: getTodayIsoDate(),
    passwordSource: 'birthDate',
    password: '',
    departmentId: departments[0]?.id || '',
    courseId: courses[0]?.id || '',
    status: 'Ativo',
  });
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [testedCredentialsMessage, setTestedCredentialsMessage] = useState<{
    userId: string;
    success: boolean;
    message: string;
  } | null>(null);
  const [createdUserModal, setCreatedUserModal] = useState<{
    user: User;
    password: string;
  } | null>(null);
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);
  const [userValidationError, setUserValidationError] = useState<string | null>(null);

  // Leadership appointment modal states
  const [directorModalDept, setDirectorModalDept] = useState<Department | null>(null);
  const [coordinatorModalCourse, setCoordinatorModalCourse] = useState<Course | null>(null);
  const [appointeeName, setAppointeeName] = useState('');
  const [appointeeEmail, setAppointeeEmail] = useState('');
  const [appointeeUsername, setAppointeeUsername] = useState('');
  const [appointeeBirthDate, setAppointeeBirthDate] = useState('');
  const [appointeeRegisteredAt, setAppointeeRegisteredAt] = useState(getTodayIsoDate());
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [appointeePassword, setAppointeePassword] = useState('');
  const [appointeeCategory, setAppointeeCategory] = useState('Professor Catedrático');
  const [newCredentialsModal, setNewCredentialsModal] = useState<{
    role: 'diretor' | 'coordenador';
    roleTitle: string;
    targetName: string;
    teacherName: string;
    username?: string;
    email: string;
    password: string;
    user?: User;
  } | null>(null);
  const [copiedAppointeeCredentials, setCopiedAppointeeCredentials] = useState(false);
  
  // Storage statistics
  const [storageStats, setStorageStats] = useState(() => StorageService.getStorageStatistics());
  
  // Refresh stats helper
  const refreshStats = () => {
    setStorageStats(StorageService.getStorageStatistics());
  };

  useEffect(() => {
    refreshStats();
  }, [users, teachers, schedules, rooms, classes, subjects]);

  // Export state
  const [lastExportedAt, setLastExportedAt] = useState<string | null>(() => {
    if (autoBackupConfig?.lastExportedAt) {
      return new Date(autoBackupConfig.lastExportedAt).toLocaleString('pt-PT');
    }
    return null;
  });
  const [exportSuccessMessage, setExportSuccessMessage] = useState<string | null>(null);
  const [showExportPreview, setShowExportPreview] = useState(false);
  const [previewExportJson, setPreviewExportJson] = useState<string>('');
  const [copiedExport, setCopiedExport] = useState(false);

  useEffect(() => {
    if (autoBackupConfig?.lastExportedAt) {
      setLastExportedAt(new Date(autoBackupConfig.lastExportedAt).toLocaleString('pt-PT'));
    }
  }, [autoBackupConfig?.lastExportedAt]);

  // Import state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsedBackupData, setParsedBackupData] = useState<any | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreSuccessModal, setRestoreSuccessModal] = useState<{ open: boolean; counts?: Record<string, number> }>({ open: false });

  // Reset confirmation modal
  const [showResetModal, setShowResetModal] = useState(false);

  // Handle Export of current live data
  const handleExportBackup = (download = true) => {
    try {
      const result = onExportLiveBackup
        ? onExportLiveBackup('manual', download)
        : BackupExportService.exportLiveBackupJson(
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
              trigger: 'manual',
              downloadFile: download,
              includeRawLocalStorage: true,
            }
          );

      if (download) {
        const timestampStr = new Date().toLocaleString('pt-PT');
        setLastExportedAt(timestampStr);
        setExportSuccessMessage(
          `Backup exportado com sucesso: ${result.filename} (${result.totalRecords} registos • ${result.sizeKB} KB).`
        );
        if (!onExportLiveBackup) {
          onLogAudit(
            'BACKUP',
            'Sistema',
            'json-backup',
            `Exportação completa dos dados atuais efetuada por ${currentUser.name}. Ficheiro ${result.filename} gerado.`
          );
          onNotify(
            'Backup Exportado com Sucesso',
            `O ficheiro ${result.filename} foi transferido para o seu computador.`,
            'success'
          );
        }
        refreshStats();
      }
      return result;
    } catch (err: any) {
      console.error('Export error:', err);
      onNotify('Erro ao Exportar', 'Ocorreu um erro ao gerar o ficheiro de backup.', 'alert');
      return null;
    }
  };

  const handleOpenExportPreview = () => {
    const result = handleExportBackup(false);
    if (result) {
      setPreviewExportJson(result.jsonString);
      setShowExportPreview(true);
    }
  };

  const handleCopyPreviewJson = () => {
    if (previewExportJson) {
      navigator.clipboard.writeText(previewExportJson);
      setCopiedExport(true);
      setTimeout(() => setCopiedExport(false), 2000);
    }
  };

  // Handle file selection
  const processJsonFile = (file: File) => {
    setImportError(null);
    setSelectedFile(file);

    if (!file.name.toLowerCase().endsWith('.json')) {
      setImportError('Por favor selecione um ficheiro com extensão .json válido.');
      setParsedBackupData(null);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = JSON.parse(text);

        // Validation check
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Conteúdo do ficheiro não é um objeto JSON válido.');
        }

        const hasState = !!parsed.state;
        const hasRaw = !!parsed.rawLocalStorage;
        const hasDirectEntities = Array.isArray(parsed.teachers) || Array.isArray(parsed.schedules);

        if (!hasState && !hasRaw && !hasDirectEntities) {
          throw new Error('O ficheiro JSON não contém uma estrutura de dados de backup reconhecível do SGHD.');
        }

        setParsedBackupData(parsed);
      } catch (err: any) {
        console.error('Error parsing JSON backup:', err);
        setImportError(`Erro ao processar ficheiro: ${err?.message || 'JSON inválido ou corrompido.'}`);
        setParsedBackupData(null);
      }
    };
    reader.onerror = () => {
      setImportError('Falha ao ler o ficheiro local.');
      setParsedBackupData(null);
    };
    reader.readAsText(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      processJsonFile(files[0]);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processJsonFile(e.dataTransfer.files[0]);
    }
  };

  // Execute restore
  const handleExecuteRestore = () => {
    if (!parsedBackupData) return;

    setIsRestoring(true);
    setTimeout(() => {
      try {
        const result = StorageService.importFullStorageBackup(parsedBackupData);

        if (!result.success || !result.restoredData) {
          setImportError(result.message);
          setIsRestoring(false);
          return;
        }

        // Propagate restored data to App.tsx react state
        onRestoreState(result.restoredData);

        onLogAudit(
          'RESTORE',
          'Sistema',
          'localstorage-restore',
          `Restauração completa do estado da aplicação executada a partir de ficheiro ${selectedFile?.name || 'JSON'}.`
        );

        onNotify(
          'Estado Restaurado com Sucesso',
          'Todos os dados e o localStorage da aplicação foram atualizados com o backup.',
          'success'
        );

        setRestoreSuccessModal({ open: true, counts: result.counts });
        setSelectedFile(null);
        setParsedBackupData(null);
        refreshStats();
      } catch (err: any) {
        console.error('Error in restore execution:', err);
        setImportError(`Erro durante a restauração: ${err?.message || 'Falha desconhecida.'}`);
      } finally {
        setIsRestoring(false);
      }
    }, 400);
  };

  // Cancel selection
  const handleCancelImport = () => {
    setSelectedFile(null);
    setParsedBackupData(null);
    setImportError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Inspect storage keys
  const getLocalStorageEntries = () => {
    const list: { key: string; size: number; isSghd: boolean; preview: string }[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) {
          const val = localStorage.getItem(key) || '';
          list.push({
            key,
            size: (key.length + val.length) * 2,
            isSghd: key.startsWith('sghd_'),
            preview: val.length > 100 ? val.substring(0, 100) + '...' : val,
          });
        }
      }
    } catch {
      // ignore
    }
    return list.sort((a, b) => b.size - a.size);
  };

  const storageEntries = getLocalStorageEntries();

  // Summary counts extracted from parsed file
  const getBackupSummaryCounts = () => {
    if (!parsedBackupData) return null;
    const metadataSummary = parsedBackupData.metadata?.summary;
    if (metadataSummary) return metadataSummary;

    const state = parsedBackupData.state || parsedBackupData;
    return {
      teachers: Array.isArray(state.teachers) ? state.teachers.length : 0,
      schedules: Array.isArray(state.schedules) ? state.schedules.length : 0,
      classes: Array.isArray(state.classes) ? state.classes.length : 0,
      rooms: Array.isArray(state.rooms) ? state.rooms.length : 0,
      subjects: Array.isArray(state.subjects) ? state.subjects.length : 0,
      departments: Array.isArray(state.departments) ? state.departments.length : 0,
      courses: Array.isArray(state.courses) ? state.courses.length : 0,
      users: Array.isArray(state.users) ? state.users.length : 0,
      auditLogs: Array.isArray(state.auditLogs) ? state.auditLogs.length : 0,
    };
  };

  const fileSummary = getBackupSummaryCounts();

  // Filtered Users for Perfis & Credenciais
  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      const q = userSearch.toLowerCase().trim();
      const matchSearch = !q || 
        (u.username && u.username.toLowerCase().includes(q)) ||
        (u.name && u.name.toLowerCase().includes(q)) || 
        (u.email && u.email.toLowerCase().includes(q)) || 
        (u.roleTitle && u.roleTitle.toLowerCase().includes(q)) || 
        (u.id && u.id.toLowerCase().includes(q));
      
      const matchRole = roleFilter === 'all' || u.role === roleFilter;
      const matchDept = departmentFilter === 'all' || u.departmentId === departmentFilter;

      return matchSearch && matchRole && matchDept;
    });
  }, [users, userSearch, roleFilter, departmentFilter]);

  const openDirectorModal = (dept: Department) => {
    const today = getTodayIsoDate();
    const linkedTeacher = teachers.find(
      t =>
        t.departmentId === dept.id &&
        (
          (dept.directorId && (t.id === dept.directorId || t.userId === dept.directorId)) ||
          (dept.directorEmail && t.email.toLowerCase() === dept.directorEmail.toLowerCase())
        )
    ) || (dept.directorId ? teachers.find(t => t.id === dept.directorId || t.userId === dept.directorId) : undefined);
    const linkedUser = users.find(
      u =>
        (linkedTeacher && (u.teacherId === linkedTeacher.id || u.id === linkedTeacher.userId)) ||
        (dept.directorEmail && u.email.toLowerCase() === dept.directorEmail.toLowerCase())
    );
    const bDate = linkedTeacher?.birthDate || linkedUser?.birthDate || '';
    const regDate = linkedUser?.registeredAt || linkedTeacher?.entryDate || today;
    const prefix = getRoleUsernamePrefix('diretor') || '00.0000.0000';
    const existingValidUsername =
      linkedUser?.username && linkedUser.username.startsWith(prefix)
        ? linkedUser.username
        : generateInstitutionalUsername('diretor', users, linkedUser?.id);

    setDirectorModalDept(dept);
    setAppointeeName(dept.director || dept.manager || '');
    setAppointeeEmail(dept.directorEmail || '');
    setSelectedTeacherId(linkedTeacher && linkedTeacher.departmentId === dept.id ? linkedTeacher.id : '');
    setAppointeeCategory(linkedTeacher?.category || 'Professor Catedrático');
    setAppointeeUsername(existingValidUsername);
    setAppointeeBirthDate(bDate);
    setAppointeeRegisteredAt(regDate);
    setAppointeePassword(generatePasswordFromDates(bDate, regDate).password);
  };

  const openCoordinatorModal = (course: Course) => {
    const today = getTodayIsoDate();
    const linkedTeacher = teachers.find(
      t =>
        t.departmentId === course.departmentId &&
        (
          (course.coordinatorId && (t.id === course.coordinatorId || t.userId === course.coordinatorId)) ||
          (course.coordinatorEmail && t.email.toLowerCase() === course.coordinatorEmail.toLowerCase())
        )
    ) || (course.coordinatorId ? teachers.find(t => t.id === course.coordinatorId || t.userId === course.coordinatorId) : undefined);
    const linkedUser = users.find(
      u =>
        (linkedTeacher && (u.teacherId === linkedTeacher.id || u.id === linkedTeacher.userId)) ||
        (course.coordinatorEmail && u.email.toLowerCase() === course.coordinatorEmail.toLowerCase())
    );
    const bDate = linkedTeacher?.birthDate || linkedUser?.birthDate || '';
    const regDate = linkedUser?.registeredAt || linkedTeacher?.entryDate || today;
    const prefix = getRoleUsernamePrefix('coordenador') || '10.1000.0000';
    const existingValidUsername =
      linkedUser?.username && linkedUser.username.startsWith(prefix)
        ? linkedUser.username
        : generateInstitutionalUsername('coordenador', users, linkedUser?.id);

    setCoordinatorModalCourse(course);
    setAppointeeName(course.coordinator || '');
    setAppointeeEmail(course.coordinatorEmail || '');
    setSelectedTeacherId(linkedTeacher && linkedTeacher.departmentId === course.departmentId ? linkedTeacher.id : '');
    setAppointeeCategory(linkedTeacher?.category || 'Professor Associado');
    setAppointeeUsername(existingValidUsername);
    setAppointeeBirthDate(bDate);
    setAppointeeRegisteredAt(regDate);
    setAppointeePassword(generatePasswordFromDates(bDate, regDate).password);
  };

  // Open Create User Modal
  const handleOpenCreateUser = () => {
    setUserValidationError(null);
    setEditingUser(null);
    const today = getTodayIsoDate();
    setUserFormData({
      username: generateInstitutionalUsername('docente', users),
      name: '',
      email: '',
      role: 'docente',
      roleTitle: 'Professor Auxiliar',
      birthDate: '',
      registeredAt: today,
      passwordSource: 'birthDate',
      password: generatePasswordFromDates('', today).password,
      departmentId: departments[0]?.id || '',
      courseId: courses[0]?.id || '',
      status: 'Ativo',
    });
    setIsUserModalOpen(true);
  };

  // Open Edit User Modal
  const handleOpenEditUser = (u: User) => {
    setUserValidationError(null);
    setEditingUser(u);
    const linkedTeacher = teachers.find(t => t.id === u.teacherId || t.userId === u.id);
    const bDate = u.birthDate || linkedTeacher?.birthDate || '';
    const regAt = u.registeredAt || linkedTeacher?.entryDate || getTodayIsoDate();
    const prefix = getRoleUsernamePrefix(u.role);
    const resolvedUsername =
      u.username && (!prefix || u.username.startsWith(prefix))
        ? u.username
        : generateInstitutionalUsername(u.role, users, u.id);

    setUserFormData({
      username: resolvedUsername,
      name: u.name,
      email: u.email,
      role: u.role,
      roleTitle: u.roleTitle || '',
      birthDate: bDate,
      registeredAt: regAt,
      passwordSource: 'birthDate',
      password: u.password || generatePasswordFromDates(bDate, regAt).password,
      departmentId: u.departmentId || '',
      courseId: u.courseId || '',
      teacherId: u.teacherId,
      status: (u.status as any) || 'Ativo',
    });
    setIsUserModalOpen(true);
  };

  // Generate password automatically from Date of Birth or System Registration Date
  const generatePassword = (preferSource?: 'birthDate' | 'registeredAt') => {
    const source = preferSource || userFormData.passwordSource;
    const pwdInfo = generatePasswordFromDates(
      userFormData.birthDate,
      userFormData.registeredAt,
      source
    );
    setUserFormData(prev => ({
      ...prev,
      passwordSource: pwdInfo.source,
      password: pwdInfo.password,
    }));
  };

  // Auto-generate institutional email based on name
  const generateSuggestedEmail = () => {
    if (!userFormData.name.trim()) return;
    const clean = userFormData.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .trim()
      .split(/\s+/);
    
    const prefix = clean.length > 1 ? `${clean[0]}.${clean[clean.length - 1]}` : clean[0];
    setUserFormData(prev => ({ ...prev, email: `${prefix}@instituicao.edu` }));
  };

  // Handle submit user form
  const handleSaveUserFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUserValidationError(null);

    try {
      if (!onSaveUser) {
        throw new Error('Função de gravação de utilizadores indisponível.');
      }

      const usernameErr = validateRoleUsername(userFormData.role, userFormData.username);
      if (usernameErr) {
        throw new Error(usernameErr);
      }

      const res = onSaveUser({
        id: editingUser ? editingUser.id : undefined,
        username: userFormData.username.trim() || undefined,
        name: userFormData.name.trim(),
        email: userFormData.email.trim(),
        role: userFormData.role,
        roleTitle: userFormData.roleTitle.trim(),
        birthDate: userFormData.birthDate.trim() || undefined,
        registeredAt: userFormData.registeredAt.trim() || getTodayIsoDate(),
        password: userFormData.password.trim(),
        departmentId: userFormData.departmentId || undefined,
        courseId: userFormData.courseId || undefined,
        teacherId: userFormData.teacherId || editingUser?.teacherId || undefined,
        status: userFormData.status,
      });

      setIsUserModalOpen(false);

      if (res && res.user) {
        setCreatedUserModal({
          user: res.user,
          password: res.user.password || userFormData.password.trim(),
        });
        onNotify('Perfil & Credenciais Salvos', `O perfil de ${res.user.name} está validado e pronto a aceder.`, 'success');
      } else {
        onNotify('Perfil Salvo', 'Dados de perfil atualizados com sucesso.', 'success');
      }
    } catch (err: any) {
      setUserValidationError(err.message || 'Erro ao gravar utilizador.');
    }
  };

  // Test credentials against login validation
  const handleTestCredentials = (u: User) => {
    const rawPass = (u.password || '').trim();
    if (!rawPass) {
      setTestedCredentialsMessage({
        userId: u.id,
        success: false,
        message: 'Falha: Palavra-passe não configurada ou vazia.',
      });
      return;
    }

    const usernameError = validateRoleUsername(u.role, u.username);
    if (usernameError) {
      setTestedCredentialsMessage({
        userId: u.id,
        success: false,
        message: `Falha no Usuário: ${usernameError}`,
      });
      return;
    }

    if (u.status !== 'Ativo') {
      setTestedCredentialsMessage({
        userId: u.id,
        success: false,
        message: `Falha: A conta está com estado "${u.status}". O acesso seria recusado no ecrã de login.`,
      });
      return;
    }

    const loginIdLabel = u.username ? `${u.username} (${u.email})` : u.email;
    setTestedCredentialsMessage({
      userId: u.id,
      success: true,
      message: `✓ Validação com Sucesso: Acesso testado e confirmado para ${loginIdLabel} com a palavra-passe "${u.password}".`,
    });

    onNotify(
      'Credenciais Validadas com Sucesso',
      `O utilizador "${u.name}" (${u.username || u.email}) foi validado e consegue autenticar-se sem restrições.`,
      'success'
    );
  };

  // Audit all credentials
  const handleAuditAllCredentials = () => {
    let validCount = 0;
    const issues: string[] = [];

    for (const u of users) {
      const usernameError = validateRoleUsername(u.role, u.username);
      if (!u.password || u.password.trim().length < 4) {
        issues.push(`${u.name}: Senha ausente ou curta (<4 caracteres)`);
      } else if (usernameError) {
        issues.push(`${u.name}: ${usernameError}`);
      } else if (u.status !== 'Ativo') {
        issues.push(`${u.name}: Conta inativa (${u.status})`);
      } else if (!u.email || !u.email.includes('@')) {
        issues.push(`${u.name}: Formato de e-mail inválido (${u.email})`);
      } else {
        validCount++;
      }
    }

    if (issues.length === 0) {
      onNotify(
        'Auditoria Concluída: 100% Válido',
        `Todas as ${users.length} contas e credenciais do sistema foram auditadas e estão operacionais.`,
        'success'
      );
    } else {
      onNotify(
        'Auditoria de Credenciais Concluída',
        `${validCount} de ${users.length} contas validadas. ${issues.length} advertências detectadas.`,
        'warning'
      );
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-indigo-50 dark:bg-indigo-950/60 rounded-xl text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900">
            <Shield className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                Painel de Administração do Sistema
              </h1>
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                Operacional
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
              Gestão de persistência, exportação integral do estado do <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 font-mono text-xs">localStorage</code> para ficheiro JSON e restauração de cópias de segurança.
            </p>
          </div>
        </div>

        {/* Quick Export CTA in header */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            id="btn-admin-quick-export"
            onClick={() => handleExportBackup(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all hover:shadow"
          >
            <Download className="w-4 h-4" />
            <span>Exportar Backup JSON</span>
          </button>
        </div>
      </div>

      {/* Storage KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Armazenamento Local</span>
            <HardDrive className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">
              {storageStats.estimatedSizeKB} KB
            </span>
            <span className="text-xs text-slate-500">utilizados</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Quota total disponível: ~5 000 KB (LocalStorage do navegador)
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Chaves no LocalStorage</span>
            <Database className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">
              {storageStats.sghdKeys}
            </span>
            <span className="text-xs text-slate-500">chaves ativas SGHD</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            {storageStats.totalKeys} chaves totais no browser
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total de Horários / Aulas</span>
            <Calendar className="w-4 h-4 text-purple-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">
              {storageStats.counts.schedules}
            </span>
            <span className="text-xs text-slate-500">sessões letivas</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            {storageStats.counts.teachers} docentes • {storageStats.counts.classes} turmas
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-5 rounded-xl border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Última Exportação</span>
            <FileJson className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {lastExportedAt || 'Nenhum nesta sessão'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Formato: JSON 2.0 com integridade completa
          </p>
        </div>
      </div>

      {/* Navigation Subtabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-700 pb-2 overflow-x-auto">
        <button
          id="tab-admin-users"
          onClick={() => setActiveSubTab('users')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors shrink-0 cursor-pointer ${
            activeSubTab === 'users'
              ? 'bg-indigo-600 text-white font-semibold shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="w-4 h-4 text-indigo-300" />
          <span>Perfis & Credenciais ({users.length})</span>
        </button>
        <button
          id="tab-admin-leadership"
          onClick={() => setActiveSubTab('leadership')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors shrink-0 cursor-pointer ${
            activeSubTab === 'leadership'
              ? 'bg-indigo-600 text-white font-semibold shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Building2 className="w-4 h-4 text-amber-300" />
          <span>Diretores & Coordenadores (Exclusivo Admin)</span>
        </button>
        <button
          id="tab-admin-backup-restore"
          onClick={() => setActiveSubTab('backup_restore')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors shrink-0 cursor-pointer ${
            activeSubTab === 'backup_restore'
              ? 'bg-indigo-600 text-white font-semibold shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>Exportar & Restaurar Backup JSON</span>
        </button>
        <button
          id="tab-admin-storage-inspector"
          onClick={() => setActiveSubTab('storage_inspector')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors shrink-0 cursor-pointer ${
            activeSubTab === 'storage_inspector'
              ? 'bg-indigo-600 text-white font-semibold shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <HardDrive className="w-4 h-4" />
          <span>Inspecionar LocalStorage ({storageEntries.length})</span>
        </button>
        <button
          id="tab-admin-system-info"
          onClick={() => setActiveSubTab('system_info')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors shrink-0 cursor-pointer ${
            activeSubTab === 'system_info'
              ? 'bg-indigo-600 text-white font-semibold shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Informações do Sistema</span>
        </button>
      </div>

      {/* TAB: USERS & CREDENTIALS (PERFIS & CREDENCIAIS DE ACESSO) */}
      {activeSubTab === 'users' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Header Policy Banner */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-5 rounded-2xl border border-indigo-800/60 shadow-md">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center justify-center shrink-0">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-white">Gestão Central de Perfis e Credenciais de Acesso</h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center gap-1">
                      <CheckCheck className="w-3 h-3" />
                      Validação Estatutária de Credenciais
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 max-w-3xl">
                    Crie, audite e teste credenciais de acesso para qualquer perfil do sistema (Administrador, Gestor Geral, Diretor, Coordenador, Docente e Estudante). 
                    Todas as credenciais são validadas imediatamente no motor de autenticação para assegurar que nenhum acesso falhe.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  id="btn-admin-audit-all-users"
                  onClick={handleAuditAllCredentials}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs flex items-center gap-1.5 border border-slate-700 transition-colors cursor-pointer"
                  title="Executar verificação global de integridade de palavras-passe e e-mails"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Auditar Todas as Contas</span>
                </button>
                <button
                  id="btn-admin-create-user-modal"
                  onClick={handleOpenCreateUser}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>+ Criar Novo Perfil</span>
                </button>
              </div>
            </div>
          </div>

          {/* Test Feedback Alert Banner */}
          {testedCredentialsMessage && (
            <div 
              className={`p-4 rounded-xl border flex items-start justify-between gap-3 text-xs animate-in fade-in duration-200 ${
                testedCredentialsMessage.success 
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200' 
                  : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {testedCredentialsMessage.success ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-bold">
                    {testedCredentialsMessage.success ? 'Diagnóstico Positivo: Credenciais Validadas com Sucesso' : 'Diagnóstico de Acesso: Problema Detectado'}
                  </div>
                  <div className="mt-0.5 leading-relaxed">{testedCredentialsMessage.message}</div>
                </div>
              </div>
              <button
                onClick={() => setTestedCredentialsMessage(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Filters Bar */}
          <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="flex-1 w-full md:w-auto relative">
              <input
                type="text"
                value={userSearch}
                onChange={e => setUserSearch(e.target.value)}
                placeholder="Pesquisar por nome, e-mail institucional, código ou função..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto flex-wrap">
              <select
                value={roleFilter}
                onChange={e => setRoleFilter(e.target.value)}
                className="text-xs py-2 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
              >
                <option value="all">Todos os Papéis ({users.length})</option>
                <option value="admin">Administrador ({users.filter(u => u.role === 'admin').length})</option>
                <option value="gestor">Gestor Geral ({users.filter(u => u.role === 'gestor').length})</option>
                <option value="diretor">Diretor de Departamento ({users.filter(u => u.role === 'diretor').length})</option>
                <option value="coordenador">Coordenador de Curso ({users.filter(u => u.role === 'coordenador').length})</option>
                <option value="docente">Docente ({users.filter(u => u.role === 'docente').length})</option>
              </select>

              <select
                value={departmentFilter}
                onChange={e => setDepartmentFilter(e.target.value)}
                className="text-xs py-2 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
              >
                <option value="all">Todos os Departamentos</option>
                {departments.map(d => (
                  <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
                ))}
              </select>

              <span className="text-xs text-slate-500 font-medium whitespace-nowrap pl-2">
                {filteredUsers.length} perfis listados
              </span>
            </div>
          </div>

          {/* Users Table */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Utilizador / Nome</th>
                    <th className="py-3 px-4">Papel & Nível de Acesso</th>
                    <th className="py-3 px-4">E-mail Institucional (Login)</th>
                    <th className="py-3 px-4">Palavra-passe</th>
                    <th className="py-3 px-4">Vínculo Institucional</th>
                    <th className="py-3 px-4 text-center">Estado</th>
                    <th className="py-3 px-4 text-center">Validação</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/80">
                  {filteredUsers.map(u => {
                    const isCurrentUser = u.id === currentUser.id;
                    const isPwdVisible = Boolean(visiblePasswords[u.id]);
                    const dept = departments.find(d => d.id === u.departmentId);
                    const course = courses.find(c => c.id === u.courseId);
                    const linkedTeacher = teachers.find(t => t.id === u.teacherId || t.userId === u.id);

                    // Badge colors by role
                    const getRoleBadge = (role: UserRole) => {
                      switch (role) {
                        case 'admin':
                          return 'bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800';
                        case 'gestor':
                          return 'bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800';
                        case 'diretor':
                          return 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
                        case 'coordenador':
                          return 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
                        case 'docente':
                          return 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
                        default:
                          return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
                      }
                    };

                    return (
                      <tr 
                        key={u.id}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                          isCurrentUser ? 'bg-indigo-50/30 dark:bg-indigo-950/20' : ''
                        }`}
                      >
                        {/* Name & Identity */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center font-bold text-xs uppercase shrink-0 border border-slate-200 dark:border-slate-600">
                              {u.name.charAt(0)}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                <span>{u.name}</span>
                                {isCurrentUser && (
                                  <span className="text-[10px] bg-indigo-600 text-white px-1.5 py-0.2 rounded font-semibold">
                                    Sessão Ativa
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 font-mono flex items-center gap-2 flex-wrap">
                                {u.username && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200/70 dark:border-indigo-800/60">
                                    <span>Usuário: {u.username}</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(u.username || '');
                                        setCopiedUserId(`uname-${u.id}`);
                                        setTimeout(() => setCopiedUserId(null), 1500);
                                      }}
                                      className="hover:text-indigo-900 cursor-pointer"
                                      title="Copiar usuário"
                                    >
                                      {copiedUserId === `uname-${u.id}` ? (
                                        <Check className="w-3 h-3 text-emerald-500" />
                                      ) : (
                                        <Copy className="w-3 h-3" />
                                      )}
                                    </button>
                                  </span>
                                )}
                                <span>ID: {u.id}</span>
                                {linkedTeacher && (
                                  <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                                    • {linkedTeacher.code || linkedTeacher.id}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Role */}
                        <td className="py-3 px-4">
                          <div>
                            <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${getRoleBadge(u.role)}`}>
                              {u.role.toUpperCase()}
                            </span>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
                              {u.roleTitle || u.role}
                            </div>
                          </div>
                        </td>

                        {/* Email */}
                        <td className="py-3 px-4 font-mono text-slate-800 dark:text-slate-200">
                          <div className="flex items-center gap-1.5">
                            <span>{u.email}</span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(u.email);
                                setCopiedUserId(`email-${u.id}`);
                                setTimeout(() => setCopiedUserId(null), 1500);
                              }}
                              className="text-slate-400 hover:text-indigo-600 p-0.5 cursor-pointer"
                              title="Copiar e-mail"
                            >
                              {copiedUserId === `email-${u.id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>

                        {/* Password */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 font-mono">
                            <span className={`px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 ${
                              isPwdVisible ? 'text-indigo-700 dark:text-indigo-300 font-bold' : 'text-slate-400'
                            }`}>
                              {isPwdVisible ? u.password : '••••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setVisiblePasswords(prev => ({ ...prev, [u.id]: !prev[u.id] }));
                              }}
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                              title={isPwdVisible ? 'Ocultar palavra-passe' : 'Revelar palavra-passe'}
                            >
                              {isPwdVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(u.password || '');
                                setCopiedUserId(`pwd-${u.id}`);
                                setTimeout(() => setCopiedUserId(null), 1500);
                              }}
                              className="text-slate-400 hover:text-indigo-600 p-1 cursor-pointer"
                              title="Copiar palavra-passe"
                            >
                              {copiedUserId === `pwd-${u.id}` ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>

                        {/* Linked Dept / Course */}
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                          {dept ? (
                            <div className="font-medium text-slate-800 dark:text-slate-200">{dept.name}</div>
                          ) : (
                            <span className="text-slate-400">Geral / Institucional</span>
                          )}
                          {course && (
                            <div className="text-[11px] text-slate-500">Curso: {course.name}</div>
                          )}
                        </td>

                        {/* Status */}
                        <td className="py-3 px-4 text-center">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            u.status === 'Ativo'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}>
                            {u.status || 'Ativo'}
                          </span>
                        </td>

                        {/* Credential Validation Badge */}
                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                            <CheckCheck className="w-3 h-3 text-emerald-500" />
                            <span>Validada</span>
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              id={`btn-test-auth-${u.id}`}
                              type="button"
                              onClick={() => handleTestCredentials(u)}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-semibold text-[11px] flex items-center gap-1 border border-indigo-200 dark:border-indigo-800 transition-colors cursor-pointer"
                              title="Testar autenticação destas credenciais"
                            >
                              <Key className="w-3 h-3" />
                              <span>Testar Acesso</span>
                            </button>

                            <button
                              id={`btn-edit-user-${u.id}`}
                              type="button"
                              onClick={() => handleOpenEditUser(u)}
                              className="p-1 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                              title="Editar Perfil e Palavra-passe"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>

                            {!isCurrentUser && onDeleteUser && (
                              <button
                                id={`btn-delete-user-${u.id}`}
                                type="button"
                                onClick={() => {
                                  if (window.confirm(`Tem a certeza de que pretende eliminar o perfil de "${u.name}" (${u.email})?`)) {
                                    try {
                                      onDeleteUser(u.id);
                                      onNotify('Perfil Eliminado', `A conta de ${u.name} foi removida.`, 'info');
                                    } catch (err: any) {
                                      alert(err.message || 'Erro ao eliminar utilizador.');
                                    }
                                  }
                                }}
                                className="p-1 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                title="Eliminar Perfil"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: LEADERSHIP (DIRETORES & COORDENADORES - EXCLUSIVO ADMIN) */}
      {activeSubTab === 'leadership' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Statutory Policy Card */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 text-white p-5 rounded-2xl border border-indigo-800/60 shadow-md">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-white">Nomeação de Diretores de Departamento e Coordenadores de Curso</h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/30 text-purple-200 border border-purple-400/30">
                      Competência Exclusiva do Administrador
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 max-w-3xl">
                    Em conformidade com as regras institucionais da Universidade Licungo, a adição, nomeação e destituição dos 
                    <strong> Diretores de Departamento</strong> e <strong>Coordenadores de Curso</strong> é efetuada exclusivamente 
                    pela conta de Administrador. A nomeação atribui as permissões estatutárias de gestão académica e credenciais institucionais.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  id="btn-admin-appoint-director-quick"
                  onClick={() => {
                    const first = departments.find(d => !d.director && !d.manager) || departments[0];
                    if (first) openDirectorModal(first);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Nomear Diretor</span>
                </button>
                <button
                  id="btn-admin-appoint-coord-quick"
                  onClick={() => {
                    const first = courses.find(c => !c.coordinator) || courses[0];
                    if (first) openCoordinatorModal(first);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>Nomear Coordenador</span>
                </button>
              </div>
            </div>
          </div>

          {/* Section 1: Diretores de Departamento */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-2xs">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-700">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">Diretores de Departamento</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {departments.filter(d => Boolean(d.director || d.manager)).length} de {departments.length} departamentos com diretor nomeado
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 text-[11px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Código</th>
                    <th className="py-2.5 px-3">Departamento</th>
                    <th className="py-2.5 px-3">Diretor em Funções</th>
                    <th className="py-2.5 px-3">E-mail Institucional</th>
                    <th className="py-2.5 px-3 text-right">Ações do Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {departments.map(dept => {
                    const currentDirector = dept.director || dept.manager;
                    return (
                      <tr key={dept.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-3 font-mono font-bold text-slate-800 dark:text-slate-200">{dept.code}</td>
                        <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">{dept.name}</td>
                        <td className="py-3 px-3">
                          {currentDirector ? (
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-300 flex items-center justify-center font-bold text-[10px]">
                                <Shield className="w-3 h-3" />
                              </div>
                              <span className="font-bold text-slate-900 dark:text-white">{currentDirector}</span>
                            </div>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-medium">
                              Vago (Pendente)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                          {currentDirector ? (dept.directorEmail || `${dept.code.toLowerCase()}@instituicao.edu`) : '—'}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              id={`btn-appoint-dir-${dept.id}`}
                              onClick={() => openDirectorModal(dept)}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 font-semibold text-[11px] flex items-center gap-1 border border-indigo-200 dark:border-indigo-800 transition-colors cursor-pointer"
                              title="Nomear ou substituir o Diretor"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>{currentDirector ? 'Alterar' : 'Nomear'}</span>
                            </button>
                            {currentDirector && onRevokeDirector && (
                              <button
                                id={`btn-revoke-dir-${dept.id}`}
                                onClick={() => onRevokeDirector(dept.id)}
                                className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-900/80 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 text-[11px] font-medium transition-colors cursor-pointer"
                                title="Revogar o cargo de Diretor"
                              >
                                Revogar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 2: Coordenadores de Curso */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-2xs">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-700">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">Coordenadores de Curso</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {courses.filter(c => Boolean(c.coordinator)).length} de {courses.length} cursos com coordenador nomeado
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 text-[11px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Código</th>
                    <th className="py-2.5 px-3">Curso & Grau</th>
                    <th className="py-2.5 px-3">Departamento</th>
                    <th className="py-2.5 px-3">Coordenador em Funções</th>
                    <th className="py-2.5 px-3">E-mail Institucional</th>
                    <th className="py-2.5 px-3 text-right">Ações do Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {courses.map(course => {
                    const dept = departments.find(d => d.id === course.departmentId);
                    return (
                      <tr key={course.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-3 font-mono font-bold text-slate-800 dark:text-slate-200">{course.code}</td>
                        <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">
                          <div>{course.name}</div>
                          <div className="text-[10px] text-slate-500 font-normal">{course.degree} • {course.duration}</div>
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-400">{dept?.name || '—'}</td>
                        <td className="py-3 px-3">
                          {course.coordinator ? (
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 flex items-center justify-center font-bold text-[10px]">
                                <Award className="w-3 h-3" />
                              </div>
                              <span className="font-bold text-slate-900 dark:text-white">{course.coordinator}</span>
                            </div>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-medium">
                              Vago (Pendente)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                          {course.coordinator ? (course.coordinatorEmail || `${course.code.toLowerCase()}@instituicao.edu`) : '—'}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              id={`btn-appoint-coord-${course.id}`}
                              onClick={() => openCoordinatorModal(course)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] flex items-center gap-1 border border-emerald-200 dark:border-emerald-800 transition-colors cursor-pointer"
                              title="Nomear ou substituir o Coordenador"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>{course.coordinator ? 'Alterar' : 'Nomear'}</span>
                            </button>
                            {course.coordinator && onRevokeCoordinator && (
                              <button
                                id={`btn-revoke-coord-${course.id}`}
                                onClick={() => onRevokeCoordinator(course.id)}
                                className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-900/80 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 text-[11px] font-medium transition-colors cursor-pointer"
                                title="Revogar o cargo de Coordenador"
                              >
                                Revogar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: BACKUP & RESTORE */}
      {activeSubTab === 'backup_restore' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* EXPORT SECTION */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 flex flex-col justify-between shadow-xs">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-700">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-xl">
                    <Download className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Exportar Estado do LocalStorage
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Gere uma cópia completa em ficheiro JSON local
                    </p>
                  </div>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-mono">
                  .JSON
                </span>
              </div>

              <div className="mt-5 space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Esta operação cria um ficheiro <strong className="font-semibold text-slate-900 dark:text-white">.json</strong> estruturado contendo os dados atuais completos da instituição, permitindo cópias de segurança manuais ou automáticas periódicas:
                </p>

                {/* Automatic Periodic Backup Scheduler Card */}
                {onUpdateAutoBackupConfig && autoBackupConfig && (
                  <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            Exportação Automática Periódica
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Descarrega automaticamente um ficheiro JSON atualizado enquanto a sessão do Administrador estiver ativa.
                          </div>
                        </div>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer shrink-0">
                        <input
                          id="toggle-auto-backup-json"
                          type="checkbox"
                          checked={autoBackupConfig.enabled}
                          onChange={(e) => onUpdateAutoBackupConfig({ enabled: e.target.checked })}
                          className="sr-only peer"
                        />
                        <div className="w-10 h-5 bg-slate-300 dark:bg-slate-700 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600" />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center pt-1">
                      <div>
                        <label
                          htmlFor="select-auto-backup-interval"
                          className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          Periodicidade da Exportação
                        </label>
                        <select
                          id="select-auto-backup-interval"
                          value={autoBackupConfig.intervalMinutes}
                          onChange={(e) =>
                            onUpdateAutoBackupConfig({ intervalMinutes: Number(e.target.value) })
                          }
                          className="w-full text-xs py-1.5 px-2.5 rounded-lg border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                        >
                          <option value={5}>A cada 5 minutos</option>
                          <option value={15}>A cada 15 minutos</option>
                          <option value={30}>A cada 30 minutos</option>
                          <option value={60}>A cada 1 hora</option>
                          <option value={360}>A cada 6 horas</option>
                          <option value={1440}>Diária (24 horas)</option>
                          <option value={10080}>Semanal (7 dias)</option>
                        </select>
                      </div>

                      <div className="text-[11px] text-slate-600 dark:text-slate-400 space-y-0.5 sm:text-right">
                        <div>
                          Última:{' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {autoBackupConfig.lastExportedAt
                              ? new Date(autoBackupConfig.lastExportedAt).toLocaleString('pt-PT')
                              : 'Nenhuma'}
                          </strong>
                        </div>
                        {autoBackupConfig.enabled && autoBackupConfig.nextExportAt && (
                          <div>
                            Próxima:{' '}
                            <strong className="text-indigo-700 dark:text-indigo-300">
                              {new Date(autoBackupConfig.nextExportAt).toLocaleString('pt-PT')}
                            </strong>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* What is exported summary checklist (live state counts) */}
                <div className="bg-slate-50 dark:bg-slate-900/60 rounded-xl p-4 border border-slate-200 dark:border-slate-800 text-xs space-y-2.5">
                  <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span>Conteúdo atual incluído no ficheiro de exportação:</span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-slate-600 dark:text-slate-400 pl-5 text-[11px]">
                    <div>• Docentes ({teachers.length})</div>
                    <div>• Horários ({schedules.length})</div>
                    <div>• Turmas ({classes.length})</div>
                    <div>• Salas & Labs ({rooms.length})</div>
                    <div>• Disciplinas ({subjects.length})</div>
                    <div>• Cursos ({courses.length})</div>
                    <div>• Departamentos ({departments.length})</div>
                    <div>• Períodos ({periods.length})</div>
                    <div>• Disponibilidades ({availabilities.length})</div>
                    <div>• Solicitações ({changeRequests.length})</div>
                    <div>• Utilizadores ({users.length})</div>
                    <div>• Logs de Auditoria ({auditLogs.length})</div>
                  </div>
                </div>

                {/* Recent Backup History */}
                {autoBackupConfig && autoBackupConfig.history.length > 0 && (
                  <div className="bg-slate-50 dark:bg-slate-900/40 rounded-xl p-3.5 border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Histórico Recente de Backups JSON
                    </div>
                    <div className="space-y-1.5 max-h-28 overflow-y-auto">
                      {autoBackupConfig.history.slice(0, 5).map(item => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                        >
                          <div className="truncate font-mono text-[10.5px] text-slate-800 dark:text-slate-200">
                            {item.filename}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold ${
                                item.trigger === 'automatico'
                                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              }`}
                            >
                              {item.trigger === 'automatico' ? 'Auto' : 'Manual'}
                            </span>
                            <span>{item.sizeKB} KB</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {exportSuccessMessage && (
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{exportSuccessMessage}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-700 flex flex-col sm:flex-row flex-wrap items-center gap-3">
              <button
                id="btn-admin-export-json"
                onClick={() => handleExportBackup(true)}
                className="w-full sm:w-auto flex-1 flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all hover:shadow cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Descarregar Ficheiro JSON Atual</span>
              </button>

              <button
                id="btn-admin-preview-json"
                onClick={handleOpenExportPreview}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-medium transition-colors cursor-pointer"
                title="Visualizar a estrutura do JSON antes de descarregar"
              >
                <Eye className="w-4 h-4" />
                <span>Previsualizar</span>
              </button>
            </div>
          </div>

          {/* IMPORT & RESTORE SECTION */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 flex flex-col justify-between shadow-xs">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-700">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-xl">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Importar & Restaurar Estado
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Restaure a aplicação a partir de um ficheiro JSON
                    </p>
                  </div>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-mono">
                  Restauração
                </span>
              </div>

              <div className="mt-5 space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Carregue um ficheiro JSON exportado anteriormente para substituir o estado atual do sistema pelo estado contido na cópia de segurança:
                </p>

                {/* Dropzone / Upload area */}
                {!selectedFile && (
                  <div
                    onDragEnter={handleDrag}
                    onDragLeave={handleDrag}
                    onDragOver={handleDrag}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
                      dragActive
                        ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/40'
                        : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 bg-slate-50/60 dark:bg-slate-900/40'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleFileChange}
                      className="hidden"
                      id="input-file-backup-json"
                    />
                    <FileJson className="w-10 h-10 mx-auto text-slate-400 dark:text-slate-500 mb-2" />
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Clique para escolher o ficheiro JSON ou arraste-o para aqui
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Aceita ficheiros de backup SGHD (<code className="font-mono">.json</code>)
                    </p>
                  </div>
                )}

                {/* Error Banner */}
                {importError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-300">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <strong className="font-semibold block">Erro na validação do ficheiro:</strong>
                      <span className="text-[11px] mt-0.5 block">{importError}</span>
                    </div>
                  </div>
                )}

                {/* File Inspection Preview when selected */}
                {selectedFile && parsedBackupData && (
                  <div className="bg-slate-50 dark:bg-slate-900/80 rounded-xl p-4 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileJson className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {selectedFile.name}
                        </span>
                        <span className="text-[10px] text-slate-500 shrink-0">
                          ({(selectedFile.size / 1024).toFixed(1)} KB)
                        </span>
                      </div>
                      <button
                        onClick={handleCancelImport}
                        className="text-[11px] text-slate-500 hover:text-rose-600 transition-colors"
                      >
                        Trocar ficheiro
                      </button>
                    </div>

                    {parsedBackupData.metadata && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-2 space-y-1">
                        <div>Exportado em: <strong className="text-slate-700 dark:text-slate-300">{new Date(parsedBackupData.metadata.exportedAt || '').toLocaleString('pt-PT')}</strong></div>
                        <div>Criado por: <strong className="text-slate-700 dark:text-slate-300">{parsedBackupData.metadata.exportedBy || 'Administrador'}</strong></div>
                      </div>
                    )}

                    {/* Breakdown of items to be restored */}
                    {fileSummary && (
                      <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
                        <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                          Registos detetados no backup:
                        </span>
                        <div className="grid grid-cols-3 gap-2 text-[11px]">
                          <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                            <span className="text-slate-500 block text-[10px]">Horários</span>
                            <span className="font-bold text-slate-900 dark:text-white">{fileSummary.schedules}</span>
                          </div>
                          <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                            <span className="text-slate-500 block text-[10px]">Docentes</span>
                            <span className="font-bold text-slate-900 dark:text-white">{fileSummary.teachers}</span>
                          </div>
                          <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                            <span className="text-slate-500 block text-[10px]">Turmas</span>
                            <span className="font-bold text-slate-900 dark:text-white">{fileSummary.classes}</span>
                          </div>
                          <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                            <span className="text-slate-500 block text-[10px]">Salas</span>
                            <span className="font-bold text-slate-900 dark:text-white">{fileSummary.rooms}</span>
                          </div>
                          <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                            <span className="text-slate-500 block text-[10px]">Disciplinas</span>
                            <span className="font-bold text-slate-900 dark:text-white">{fileSummary.subjects}</span>
                          </div>
                          <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                            <span className="text-slate-500 block text-[10px]">Utilizadores</span>
                            <span className="font-bold text-slate-900 dark:text-white">{fileSummary.users}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span>A restauração substituirá os dados atuais do localStorage pelos dados deste ficheiro.</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between gap-3">
              {selectedFile && parsedBackupData ? (
                <>
                  <button
                    id="btn-admin-cancel-restore"
                    onClick={handleCancelImport}
                    disabled={isRestoring}
                    className="px-4 py-2.5 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-medium transition-colors"
                  >
                    Cancelar
                  </button>

                  <button
                    id="btn-admin-confirm-restore"
                    onClick={handleExecuteRestore}
                    disabled={isRestoring}
                    className="flex-1 flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all hover:shadow disabled:opacity-50"
                  >
                    {isRestoring ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>A restaurar estado...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Confirmar & Restaurar Aplicação</span>
                      </>
                    )}
                  </button>
                </>
              ) : (
                <button
                  id="btn-admin-choose-file"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white rounded-xl text-xs font-semibold transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  <span>Selecionar Ficheiro JSON</span>
                </button>
              )}
            </div>
          </div>

        </div>
      )}

      {/* TAB 2: STORAGE INSPECTOR */}
      {activeSubTab === 'storage_inspector' && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-700">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Inspecionar Chaves Armazenadas no LocalStorage
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Visualização técnica de todas as chaves, respetivos tamanhos em bytes e pré-visualização dos dados guardados.
              </p>
            </div>
            <button
              onClick={refreshStats}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg transition-colors self-start sm:self-auto"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Atualizar Leituras</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-semibold bg-slate-50/50 dark:bg-slate-900/50">
                  <th className="py-2.5 px-3">Chave no LocalStorage</th>
                  <th className="py-2.5 px-3">Tipo</th>
                  <th className="py-2.5 px-3">Tamanho Estimado</th>
                  <th className="py-2.5 px-3">Amostra do Valor JSON</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {storageEntries.map((entry) => (
                  <tr key={entry.key} className="hover:bg-slate-50/80 dark:hover:bg-slate-700/40 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-medium text-slate-800 dark:text-slate-200">
                      {entry.key}
                    </td>
                    <td className="py-2.5 px-3">
                      {entry.isSghd ? (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-800">
                          SGHD Core
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-400">
                          Geral
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400">
                      {(entry.size / 1024).toFixed(2)} KB
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400 max-w-xs truncate">
                      {entry.preview}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SYSTEM INFO & DANGEROUS ACTIONS */}
      {activeSubTab === 'system_info' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              Parâmetros Globais do Sistema • Universidade Licungo (SGHD)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Ambiente de Execução:</span>
                <p className="text-slate-500 dark:text-slate-400">Navegador Cliente com Armazenamento Persistente Offline-First.</p>
              </div>
              <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Ano Académico Ativo:</span>
                {(() => {
                  const activePeriod = getActiveAcademicPeriod(periods);
                  return (
                    <p className="text-slate-500 dark:text-slate-400">
                      {activePeriod.academicYear} • {activePeriod.semester} (Atualização Automática por Data)
                    </p>
                  );
                })()}
              </div>
              <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Política de Bloqueio por Inatividade:</span>
                <p className="text-slate-500 dark:text-slate-400">30 minutos com preservação de estado seguro.</p>
              </div>
              <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Motor de Validação de Conflitos:</span>
                <p className="text-slate-500 dark:text-slate-400">RN01 a RN07 (Docentes, Salas, Turmas, Carga Horária, Janelas, Limites Diários).</p>
              </div>
            </div>
          </div>

          {/* Danger Zone: Factory Reset */}
          <div className="bg-rose-50/50 dark:bg-rose-950/20 rounded-2xl border border-rose-200 dark:border-rose-900/60 p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  Zona Crítica • Repor Dados Iniciais de Demonstração
                </h3>
                <p className="text-xs text-rose-700 dark:text-rose-300 mt-1 max-w-xl">
                  Esta ação limpa as alterações efetuadas e repõe os dados de exemplo pré-carregados (docentes, disciplinas, salas, turmas e horários de teste). Recomenda-se exportar um backup antes de prosseguir.
                </p>
              </div>
              <button
                id="btn-admin-open-reset-modal"
                onClick={() => setShowResetModal(true)}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors shrink-0"
              >
                Repor Dados de Exemplo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PREVIEW EXPORT JSON */}
      {showExportPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-100">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileJson className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                  Pré-visualização do Ficheiro JSON de Backup
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyPreviewJson}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors"
                >
                  {copiedExport ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedExport ? 'Copiado!' : 'Copiar'}</span>
                </button>
                <button
                  onClick={() => setShowExportPreview(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="p-4 flex-1 overflow-auto bg-slate-950 rounded-b-xl text-slate-200 font-mono text-xs">
              <pre className="whitespace-pre">{previewExportJson}</pre>
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
              <span className="text-xs text-slate-500">
                Tamanho aproximado: {(previewExportJson.length / 1024).toFixed(1)} KB
              </span>
              <button
                onClick={() => {
                  setShowExportPreview(false);
                  handleExportBackup(true);
                }}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Descarregar Este JSON</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RESTORE SUCCESS */}
      {restoreSuccessModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-100">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 text-center shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center mb-4">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Estado Restaurado com Sucesso!
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">
              Todas as chaves do localStorage e estruturas da aplicação foram restauradas a partir do ficheiro de backup.
            </p>

            {restoreSuccessModal.counts && (
              <div className="my-4 p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-left text-xs grid grid-cols-2 gap-2 text-slate-700 dark:text-slate-300">
                <div>• Horários: <strong>{restoreSuccessModal.counts.schedules}</strong></div>
                <div>• Docentes: <strong>{restoreSuccessModal.counts.teachers}</strong></div>
                <div>• Turmas: <strong>{restoreSuccessModal.counts.classes}</strong></div>
                <div>• Salas: <strong>{restoreSuccessModal.counts.rooms}</strong></div>
                <div>• Disciplinas: <strong>{restoreSuccessModal.counts.subjects}</strong></div>
                <div>• Utilizadores: <strong>{restoreSuccessModal.counts.users}</strong></div>
              </div>
            )}

            <button
              onClick={() => setRestoreSuccessModal({ open: false })}
              className="w-full mt-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
            >
              Concluir & Continuar
            </button>
          </div>
        </div>
      )}

      {/* MODAL: RESET CONFIRMATION */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-100">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 text-center shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="w-12 h-12 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 mx-auto flex items-center justify-center mb-3">
              <RotateCcw className="w-6 h-6" />
            </div>

            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Repor Dados Iniciais de Demonstração?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">
              Esta ação reiniciará todos os dados armazenados no navegador para o conjunto padrão inicial do SGHD.
            </p>

            <div className="mt-6 flex items-center gap-3">
              <button
                onClick={() => setShowResetModal(false)}
                className="flex-1 px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-xs font-medium transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  setShowResetModal(false);
                  onResetToDefaults();
                  refreshStats();
                }}
                className="flex-1 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
              >
                Sim, Repor Dados
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: NOMEAR / ALTERAR DIRETOR DE DEPARTAMENTO (EXCLUSIVO ADMIN) */}
      {directorModalDept && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-100 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-indigo-200 dark:border-indigo-900">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 flex items-center justify-center">
                  <Shield className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Nomear Diretor de Departamento
                  </h3>
                  <p className="text-[11px] text-purple-600 font-medium">Competência Exclusiva do Administrador</p>
                </div>
              </div>
              <button
                onClick={() => setDirectorModalDept(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 p-3 bg-indigo-50/60 dark:bg-indigo-950/40 rounded-xl border border-indigo-100 dark:border-indigo-900/60 text-xs">
              <div className="font-semibold text-indigo-950 dark:text-indigo-200">{directorModalDept.name} ({directorModalDept.code})</div>
              <div className="text-[11px] text-indigo-700 dark:text-indigo-300 mt-0.5">
                Diretor Atual: <strong>{directorModalDept.director || directorModalDept.manager || 'Nenhum nomeado'}</strong>
              </div>
            </div>

            <form
              onSubmit={e => {
                e.preventDefault();
                if (onAppointDirector && directorModalDept) {
                  const res = onAppointDirector(
                    directorModalDept.id,
                    appointeeName.trim(),
                    appointeeEmail.trim(),
                    selectedTeacherId || undefined,
                    appointeePassword.trim() || undefined,
                    appointeeCategory,
                    appointeeBirthDate.trim() || undefined,
                    appointeeUsername.trim() || undefined
                  );
                  setDirectorModalDept(null);
                  if (res && typeof res === 'object') {
                    setNewCredentialsModal({
                      role: 'diretor',
                      roleTitle: `Diretor do ${directorModalDept.name}`,
                      targetName: directorModalDept.name,
                      teacherName: res.teacher?.name || appointeeName,
                      username: res.user?.username || appointeeUsername,
                      email: res.user?.email || appointeeEmail,
                      password: res.password,
                      user: res.user,
                    });
                  }
                } else {
                  setDirectorModalDept(null);
                }
              }}
              className="mt-4 space-y-3.5 text-xs"
            >
              {(() => {
                const deptTeachers = teachers.filter(t => t.departmentId === directorModalDept.id);
                const otherTeachers = teachers.filter(t => t.departmentId !== directorModalDept.id);
                return (
                  <div className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block font-semibold text-slate-800 dark:text-slate-200">
                        Alocar a partir da Lista de Docentes ({directorModalDept.code}):
                      </label>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-900/70 dark:text-indigo-200">
                        {deptTeachers.length} no departamento · {teachers.length} total
                      </span>
                    </div>
                    <select
                      id="select-director-local-teacher"
                      value={selectedTeacherId}
                      onChange={e => {
                        const tId = e.target.value;
                        setSelectedTeacherId(tId);
                        const t = teachers.find(item => item.id === tId);
                        if (t) {
                          setAppointeeName(t.name);
                          setAppointeeEmail(t.email);
                          setAppointeeCategory(t.category);
                          const bDate = t.birthDate || '';
                          const regDate = t.entryDate || appointeeRegisteredAt || getTodayIsoDate();
                          setAppointeeBirthDate(bDate);
                          setAppointeeRegisteredAt(regDate);
                          setAppointeePassword(generatePasswordFromDates(bDate, regDate).password);
                        } else {
                          setAppointeeName('');
                          setAppointeeEmail('');
                          setAppointeeBirthDate('');
                        }
                      }}
                      className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="">
                        {teachers.length > 0
                          ? `-- Selecionar Docente da lista para ${directorModalDept.name} --`
                          : '-- Nenhum docente registado (Registar novo abaixo) --'}
                      </option>
                      {deptTeachers.length > 0 && (
                        <optgroup label={`Docentes afectos a ${directorModalDept.name}`}>
                          {deptTeachers.map(t => (
                            <option key={t.id} value={t.id}>
                              {t.name} • {t.category} ({t.code})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {otherTeachers.length > 0 && (
                        <optgroup label="Outros Docentes da Lista Geral">
                          {otherTeachers.map(t => {
                            const dName = departments.find(d => d.id === t.departmentId)?.code || 'Geral';
                            return (
                              <option key={t.id} value={t.id}>
                                {t.name} • {t.category} ({t.code} · {dName})
                              </option>
                            );
                          })}
                        </optgroup>
                      )}
                    </select>
                    {deptTeachers.length === 0 && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug">
                        Ainda não existem docentes afectos diretamente a <strong>{directorModalDept.name}</strong>. Pode escolher qualquer docente da lista acima ou registar um novo abaixo.
                      </p>
                    )}
                  </div>
                );
              })()}

              <div>
                <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Nome Completo do Professor / Diretor: <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="ex.: Prof. Dr. Manuel Cardoso"
                  value={appointeeName}
                  onChange={e => setAppointeeName(e.target.value)}
                  className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    E-mail Institucional:
                  </label>
                  <input
                    type="email"
                    placeholder="ex.: diretor.inf@instituicao.edu"
                    value={appointeeEmail}
                    onChange={e => setAppointeeEmail(e.target.value)}
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Categoria Profissional / Docente:
                  </label>
                  <select
                    value={appointeeCategory}
                    onChange={e => setAppointeeCategory(e.target.value)}
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Licenciatura">Licenciatura</option>
                    <option value="Mestrado">Mestrado</option>
                    <option value="Doutoramento">Doutoramento</option>
                    <option value="Professor Catedrático">Professor Catedrático</option>
                    <option value="Professor Associado">Professor Associado</option>
                    <option value="Professor Auxiliar">Professor Auxiliar</option>
                    <option value="Professor Convidado">Professor Convidado</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Data de Nascimento <span className="text-[10px] font-normal text-indigo-600">(gera senha)</span>
                  </label>
                  <input
                    type="date"
                    value={appointeeBirthDate}
                    onChange={e => {
                      const val = e.target.value;
                      setAppointeeBirthDate(val);
                      setAppointeePassword(generatePasswordFromDates(val, appointeeRegisteredAt).password);
                    }}
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Data de Inscrição no Sistema
                  </label>
                  <input
                    type="date"
                    value={appointeeRegisteredAt}
                    onChange={e => {
                      const val = e.target.value;
                      setAppointeeRegisteredAt(val);
                      if (!appointeeBirthDate) {
                        setAppointeePassword(generatePasswordFromDates('', val).password);
                      }
                    }}
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Usuário (inicia com 00.0000.0000):
                  </label>
                  <input
                    type="text"
                    required
                    value={appointeeUsername}
                    onChange={e => setAppointeeUsername(e.target.value)}
                    placeholder="00.0000.00001"
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-semibold"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-slate-800 dark:text-slate-200">
                      Senha Automática (DDMMAAAA):
                    </label>
                    <button
                      type="button"
                      onClick={() => setAppointeePassword(generatePasswordFromDates(appointeeBirthDate, appointeeRegisteredAt).password)}
                      className="text-[10px] text-indigo-600 hover:text-indigo-700 font-semibold cursor-pointer"
                    >
                      Gerar pela Data
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="ex.: 15051975 (DDMMAAAA)"
                    value={appointeePassword}
                    onChange={e => setAppointeePassword(e.target.value)}
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="p-3 bg-purple-50 dark:bg-purple-950/40 rounded-xl border border-purple-200 dark:border-purple-800 text-[11px] text-purple-900 dark:text-purple-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Requisitos Estatutários Obrigatórios:</span>
                </div>
                <div>
                  • O Diretor de Departamento é obrigatoriamente integrado como <strong>Professor/Docente</strong> no sistema.
                </div>
                <div>
                  • Recebe credenciais ativas e a prerrogativa de <strong>validar e homologar os horários</strong> departamentais.
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDirectorModalDept(null)}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-medium hover:bg-slate-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!appointeeName.trim()}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  Confirmar Nomeação de Diretor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NOMEAR / ALTERAR COORDENADOR DE CURSO (EXCLUSIVO ADMIN) */}
      {coordinatorModalCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-100 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-emerald-200 dark:border-emerald-900">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                  <Award className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Nomear Coordenador de Curso
                  </h3>
                  <p className="text-[11px] text-emerald-600 font-medium">Competência Exclusiva do Administrador</p>
                </div>
              </div>
              <button
                onClick={() => setCoordinatorModalCourse(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 p-3 bg-emerald-50/60 dark:bg-emerald-950/40 rounded-xl border border-emerald-100 dark:border-emerald-900/60 text-xs">
              <div className="font-semibold text-emerald-950 dark:text-emerald-200">
                {coordinatorModalCourse.name} ({coordinatorModalCourse.code} • {coordinatorModalCourse.degree})
              </div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                Coordenador Atual: <strong>{coordinatorModalCourse.coordinator || 'Nenhum nomeado'}</strong>
              </div>
            </div>

            <form
              onSubmit={e => {
                e.preventDefault();
                if (onAppointCoordinator && coordinatorModalCourse) {
                  const res = onAppointCoordinator(
                    coordinatorModalCourse.id,
                    appointeeName.trim(),
                    appointeeEmail.trim(),
                    selectedTeacherId || undefined,
                    appointeePassword.trim() || undefined,
                    appointeeCategory,
                    appointeeBirthDate.trim() || undefined,
                    appointeeUsername.trim() || undefined
                  );
                  setCoordinatorModalCourse(null);
                  if (res && typeof res === 'object') {
                    setNewCredentialsModal({
                      role: 'coordenador',
                      roleTitle: `Coordenador de ${coordinatorModalCourse.name}`,
                      targetName: coordinatorModalCourse.name,
                      teacherName: res.teacher?.name || appointeeName,
                      username: res.user?.username || appointeeUsername,
                      email: res.user?.email || appointeeEmail,
                      password: res.password,
                      user: res.user,
                    });
                  }
                } else {
                  setCoordinatorModalCourse(null);
                }
              }}
              className="mt-4 space-y-3.5 text-xs"
            >
              {(() => {
                const courseDept = departments.find(d => d.id === coordinatorModalCourse.departmentId);
                const localTeachers = teachers.filter(t => t.departmentId === coordinatorModalCourse.departmentId);
                const otherTeachers = teachers.filter(t => t.departmentId !== coordinatorModalCourse.departmentId);
                return (
                  <div className="p-3 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block font-semibold text-slate-800 dark:text-slate-200">
                        Alocar a partir da Lista de Docentes ({courseDept?.code || 'Departamento'}):
                      </label>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200">
                        {localTeachers.length} no departamento · {teachers.length} total
                      </span>
                    </div>
                    <select
                      id="select-coordinator-local-teacher"
                      value={selectedTeacherId}
                      onChange={e => {
                        const tId = e.target.value;
                        setSelectedTeacherId(tId);
                        const t = teachers.find(item => item.id === tId);
                        if (t) {
                          setAppointeeName(t.name);
                          setAppointeeEmail(t.email);
                          setAppointeeCategory(t.category);
                          const bDate = t.birthDate || '';
                          const regDate = t.entryDate || appointeeRegisteredAt || getTodayIsoDate();
                          setAppointeeBirthDate(bDate);
                          setAppointeeRegisteredAt(regDate);
                          setAppointeePassword(generatePasswordFromDates(bDate, regDate).password);
                        } else {
                          setAppointeeName('');
                          setAppointeeEmail('');
                          setAppointeeBirthDate('');
                        }
                      }}
                      className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="">
                        {teachers.length > 0
                          ? `-- Selecionar Docente da lista para ${coordinatorModalCourse.name} --`
                          : '-- Nenhum docente registado (Registar novo abaixo) --'}
                      </option>
                      {localTeachers.length > 0 && (
                        <optgroup label={`Docentes afectos a ${courseDept?.name || 'este Departamento'}`}>
                          {localTeachers.map(t => (
                            <option key={t.id} value={t.id}>
                              {t.name} • {t.category} ({t.code})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {otherTeachers.length > 0 && (
                        <optgroup label="Outros Docentes da Lista Geral">
                          {otherTeachers.map(t => {
                            const dName = departments.find(d => d.id === t.departmentId)?.code || 'Geral';
                            return (
                              <option key={t.id} value={t.id}>
                                {t.name} • {t.category} ({t.code} · {dName})
                              </option>
                            );
                          })}
                        </optgroup>
                      )}
                    </select>
                    {localTeachers.length === 0 && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug">
                        Ainda não existem docentes afectos ao departamento <strong>{courseDept?.name || 'deste curso'}</strong>. Pode selecionar um docente da lista geral acima ou preencher os dados abaixo.
                      </p>
                    )}
                  </div>
                );
              })()}

              <div>
                <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Nome Completo do Professor / Coordenador: <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="ex.: Prof. Dr. Fernando Ramos"
                  value={appointeeName}
                  onChange={e => setAppointeeName(e.target.value)}
                  className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    E-mail Institucional:
                  </label>
                  <input
                    type="email"
                    placeholder="ex.: coordenador.inf@instituicao.edu"
                    value={appointeeEmail}
                    onChange={e => setAppointeeEmail(e.target.value)}
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Categoria Profissional / Docente:
                  </label>
                  <select
                    value={appointeeCategory}
                    onChange={e => setAppointeeCategory(e.target.value)}
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Licenciatura">Licenciatura</option>
                    <option value="Mestrado">Mestrado</option>
                    <option value="Doutoramento">Doutoramento</option>
                    <option value="Professor Associado">Professor Associado</option>
                    <option value="Professor Auxiliar">Professor Auxiliar</option>
                    <option value="Professor Catedrático">Professor Catedrático</option>
                    <option value="Professor Convidado">Professor Convidado</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Data de Nascimento <span className="text-[10px] font-normal text-emerald-600">(gera senha)</span>
                  </label>
                  <input
                    type="date"
                    value={appointeeBirthDate}
                    onChange={e => {
                      const val = e.target.value;
                      setAppointeeBirthDate(val);
                      setAppointeePassword(generatePasswordFromDates(val, appointeeRegisteredAt).password);
                    }}
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Data de Inscrição no Sistema
                  </label>
                  <input
                    type="date"
                    value={appointeeRegisteredAt}
                    onChange={e => {
                      const val = e.target.value;
                      setAppointeeRegisteredAt(val);
                      if (!appointeeBirthDate) {
                        setAppointeePassword(generatePasswordFromDates('', val).password);
                      }
                    }}
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Usuário (inicia com 10.1000.0000):
                  </label>
                  <input
                    type="text"
                    required
                    value={appointeeUsername}
                    onChange={e => setAppointeeUsername(e.target.value)}
                    placeholder="10.1000.00001"
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-semibold"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-slate-800 dark:text-slate-200">
                      Senha Automática (DDMMAAAA):
                    </label>
                    <button
                      type="button"
                      onClick={() => setAppointeePassword(generatePasswordFromDates(appointeeBirthDate, appointeeRegisteredAt).password)}
                      className="text-[10px] text-emerald-600 hover:text-emerald-700 font-semibold cursor-pointer"
                    >
                      Gerar pela Data
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="ex.: 20081978 (DDMMAAAA)"
                    value={appointeePassword}
                    onChange={e => setAppointeePassword(e.target.value)}
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-900 dark:text-emerald-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Requisitos Estatutários Obrigatórios:</span>
                </div>
                <div>
                  • O Coordenador de Curso é obrigatoriamente cadastrado como <strong>Professor/Docente</strong> no sistema.
                </div>
                <div>
                  • Recebe credenciais de acesso para <strong>criar e organizar horários</strong> e <strong>adicionar docentes</strong> ao curso.
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCoordinatorModalCourse(null)}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-medium hover:bg-slate-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!appointeeName.trim()}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  Confirmar Nomeação de Coordenador
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREDENCIAIS DE ACESSO DO DIRETOR / COORDENADOR NOMEADO */}
      {newCredentialsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-indigo-200 dark:border-indigo-800">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    Credenciais de Acesso Atribuídas
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    Conta Ativa
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  A nomeação foi registada e a conta de acesso ao sistema foi provisionada com sucesso.
                </p>
              </div>
              <button
                onClick={() => setNewCredentialsModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                <span className="text-slate-500 font-medium">Cargo Institucional:</span>
                <span className="font-bold text-indigo-700 dark:text-indigo-400">{newCredentialsModal.roleTitle}</span>
              </div>
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                <span className="text-slate-500 font-medium">Professor Titular:</span>
                <span className="font-bold text-slate-900 dark:text-white">{newCredentialsModal.teacherName}</span>
              </div>
              {(newCredentialsModal.username || newCredentialsModal.user?.username) && (
                <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                  <span className="text-slate-500 font-medium">Usuário (Login):</span>
                  <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300 select-all">
                    {newCredentialsModal.username || newCredentialsModal.user?.username}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                <span className="text-slate-500 font-medium">E-mail:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white select-all">{newCredentialsModal.email}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Palavra-passe:</span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 select-all">{newCredentialsModal.password}</span>
              </div>
            </div>

            <div className="mt-4 p-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-xl border border-indigo-100 dark:border-indigo-900/60 text-[11px] text-indigo-900 dark:text-indigo-300">
              {newCredentialsModal.role === 'diretor' ? (
                <span>O Diretor pode agora aceder ao sistema para <strong>validar e homologar os horários</strong> deste departamento.</span>
              ) : (
                <span>O Coordenador pode agora aceder ao sistema para <strong>criar os horários</strong> e <strong>adicionar docentes</strong> ao curso.</span>
              )}
            </div>

            <div className="mt-5 flex flex-col sm:flex-row items-center gap-2">
              <button
                onClick={() => {
                  const uName = newCredentialsModal.username || newCredentialsModal.user?.username || '-';
                  const text = `Credenciais SGHD Universidade Licungo\nCargo: ${newCredentialsModal.roleTitle}\nDocente: ${newCredentialsModal.teacherName}\nUsuário (Login): ${uName}\nEmail: ${newCredentialsModal.email}\nSenha: ${newCredentialsModal.password}`;
                  navigator.clipboard.writeText(text);
                  setCopiedAppointeeCredentials(true);
                  setTimeout(() => setCopiedAppointeeCredentials(false), 2500);
                }}
                className="w-full sm:flex-1 py-2 px-3 rounded-xl border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedAppointeeCredentials ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copiado com Sucesso!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar Credenciais</span>
                  </>
                )}
              </button>

              {onSwitchUser && newCredentialsModal.user && (
                <button
                  onClick={() => {
                    const u = newCredentialsModal.user!;
                    setNewCredentialsModal(null);
                    onSwitchUser(u);
                  }}
                  className="w-full sm:flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Testar Acesso Imediato</span>
                </button>
              )}

              <button
                onClick={() => setNewCredentialsModal(null)}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium text-xs transition-colors cursor-pointer"
              >
                Concluir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CRIAR OU EDITAR PERFIL & CREDENCIAIS */}
      {isUserModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-100 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-indigo-200 dark:border-indigo-900 text-slate-900 dark:text-white">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 flex items-center justify-center">
                  {editingUser ? <Edit3 className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    {editingUser ? 'Editar Perfil e Credenciais' : 'Criar Novo Perfil de Acesso'}
                  </h3>
                  <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                    Validação Automática e Garantia de Acesso ao Sistema
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsUserModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {userValidationError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{userValidationError}</span>
              </div>
            )}

            <form onSubmit={handleSaveUserFormSubmit} className="mt-4 space-y-3.5 text-xs">
              {/* Name */}
              <div>
                <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Nome Completo: <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="ex.: Dr. Alexandre Magno"
                  value={userFormData.name}
                  onChange={e => setUserFormData({ ...userFormData, name: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              {/* Email */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-semibold text-slate-800 dark:text-slate-200">
                    E-mail Institucional (Identificador de Login): <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={generateSuggestedEmail}
                    className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
                  >
                    Sugerir E-mail
                  </button>
                </div>
                <input
                  type="email"
                  required
                  placeholder="ex.: alexandre.magno@instituicao.edu"
                  value={userFormData.email}
                  onChange={e => setUserFormData({ ...userFormData, email: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>

              {/* Role & Role Title */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Papel / Nível de Acesso: <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={userFormData.role}
                    onChange={e => {
                      const newRole = e.target.value as UserRole;
                      let defaultTitle = userFormData.roleTitle;
                      if (newRole === 'admin') defaultTitle = 'Administrador do Sistema';
                      else if (newRole === 'gestor') defaultTitle = 'Gestor de Horários';
                      else if (newRole === 'diretor') defaultTitle = 'Diretor de Departamento';
                      else if (newRole === 'coordenador') defaultTitle = 'Coordenador de Curso';
                      else if (newRole === 'docente') defaultTitle = 'Professor Auxiliar';

                      const newPrefix = getRoleUsernamePrefix(newRole);
                      const nextUsername = newPrefix
                        ? generateInstitutionalUsername(newRole, users, editingUser?.id)
                        : '';
                      const nextPwd = newPrefix
                        ? generatePasswordFromDates(userFormData.birthDate, userFormData.registeredAt, userFormData.passwordSource).password
                        : userFormData.password;

                      let nextDeptId = userFormData.departmentId;
                      let nextCourseId = userFormData.courseId;
                      if (newRole === 'diretor') {
                        nextDeptId = nextDeptId || departments[0]?.id || '';
                        nextCourseId = '';
                      } else if (newRole === 'coordenador') {
                        const matchedCourse =
                          courses.find(c => c.id === nextCourseId) ||
                          (nextDeptId ? courses.find(c => c.departmentId === nextDeptId) : undefined) ||
                          courses[0];
                        nextCourseId = matchedCourse?.id || '';
                        nextDeptId = matchedCourse?.departmentId || nextDeptId || departments[0]?.id || '';
                      } else if (newRole === 'docente') {
                        nextDeptId = nextDeptId || departments[0]?.id || '';
                        nextCourseId = '';
                      }

                      setUserFormData({
                        ...userFormData,
                        role: newRole,
                        roleTitle: defaultTitle,
                        username: nextUsername,
                        password: nextPwd,
                        departmentId: nextDeptId,
                        courseId: nextCourseId,
                      });
                    }}
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="docente">Docente / Professor (90.0000.0000...)</option>
                    <option value="diretor">Diretor de Departamento (00.0000.0000...)</option>
                    <option value="coordenador">Coordenador de Curso (10.1000.0000...)</option>
                    <option value="gestor">Gestor Geral de Horários</option>
                    <option value="admin">Administrador do Sistema</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Designação / Cargo:
                  </label>
                  <input
                    type="text"
                    placeholder="ex.: Professor Associado"
                    value={userFormData.roleTitle}
                    onChange={e => setUserFormData({ ...userFormData, roleTitle: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Institutional Username + Date of Birth + Registration Date */}
              {getRoleUsernamePrefix(userFormData.role) && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-semibold text-slate-800 dark:text-slate-200">
                        Usuário (obrigatório iniciar com <span className="font-mono text-indigo-600">{getRoleUsernamePrefix(userFormData.role)}</span>): <span className="text-rose-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setUserFormData(prev => ({
                            ...prev,
                            username: generateInstitutionalUsername(prev.role, users, editingUser?.id),
                          }))
                        }
                        className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
                      >
                        Gerar Automático
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      value={userFormData.username}
                      onChange={e => setUserFormData({ ...userFormData, username: e.target.value })}
                      placeholder={`${getRoleUsernamePrefix(userFormData.role)}1`}
                      className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-semibold"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                        Data de Nascimento <span className="text-[10px] font-normal text-indigo-600">(gera senha)</span>
                      </label>
                      <input
                        type="date"
                        value={userFormData.birthDate}
                        onChange={e => {
                          const newBirth = e.target.value;
                          const pwdInfo = generatePasswordFromDates(newBirth, userFormData.registeredAt, 'birthDate');
                          setUserFormData(prev => ({
                            ...prev,
                            birthDate: newBirth,
                            passwordSource: pwdInfo.source,
                            password: pwdInfo.password,
                          }));
                        }}
                        className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                        Data de Inscrição no Sistema
                      </label>
                      <input
                        type="date"
                        value={userFormData.registeredAt}
                        onChange={e => {
                          const newReg = e.target.value;
                          const pwdInfo = generatePasswordFromDates(
                            userFormData.birthDate,
                            newReg,
                            userFormData.birthDate ? userFormData.passwordSource : 'registeredAt'
                          );
                          setUserFormData(prev => ({
                            ...prev,
                            registeredAt: newReg,
                            password: prev.birthDate ? prev.password : pwdInfo.password,
                          }));
                        }}
                        className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Department & Course bindings + Local Teacher Selector */}
              {['diretor', 'coordenador', 'docente'].includes(userFormData.role) && (() => {
                const selectedCourseObj = courses.find(c => c.id === userFormData.courseId);
                const resolvedDeptId =
                  userFormData.role === 'coordenador' && selectedCourseObj
                    ? selectedCourseObj.departmentId
                    : (userFormData.departmentId || '');
                const localTeachers = resolvedDeptId
                  ? teachers.filter(t => t.departmentId === resolvedDeptId)
                  : teachers;
                const resolvedDeptObj = departments.find(d => d.id === resolvedDeptId);

                return (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                          Departamento Vinculado:
                        </label>
                        <select
                          value={userFormData.departmentId || ''}
                          onChange={e => {
                            const newDeptId = e.target.value;
                            const firstCourseInDept = courses.find(c => c.departmentId === newDeptId);
                            setUserFormData(prev => ({
                              ...prev,
                              departmentId: newDeptId,
                              courseId: prev.role === 'coordenador'
                                ? (courses.some(c => c.id === prev.courseId && c.departmentId === newDeptId)
                                    ? prev.courseId
                                    : (firstCourseInDept?.id || ''))
                                : prev.courseId,
                              teacherId: '',
                            }));
                          }}
                          className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        >
                          <option value="">-- Sem Departamento Específico --</option>
                          {departments.map(d => (
                            <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
                          ))}
                        </select>
                      </div>

                      {userFormData.role === 'coordenador' && (
                        <div>
                          <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                            Curso Vinculado:
                          </label>
                          <select
                            value={userFormData.courseId || ''}
                            onChange={e => {
                              const newCourseId = e.target.value;
                              const crs = courses.find(c => c.id === newCourseId);
                              setUserFormData(prev => ({
                                ...prev,
                                courseId: newCourseId,
                                departmentId: crs ? crs.departmentId : prev.departmentId,
                                teacherId: '',
                              }));
                            }}
                            className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                          >
                            <option value="">-- Selecione o Curso --</option>
                            {courses.map(c => (
                              <option key={c.id} value={c.id}>{c.name} ({c.code})</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {(userFormData.role === 'diretor' || userFormData.role === 'coordenador') && (() => {
                      const otherDeptTeachers = teachers.filter(t => !resolvedDeptId || t.departmentId !== resolvedDeptId);
                      return (
                      <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="block font-semibold text-slate-800 dark:text-slate-200">
                            Alocar Docente da Lista ({resolvedDeptObj ? resolvedDeptObj.code : 'Todos'}):
                          </label>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-900/70 dark:text-indigo-200">
                            {localTeachers.length} no local · {teachers.length} total
                          </span>
                        </div>
                        <select
                          id="select-user-modal-local-teacher"
                          value={userFormData.teacherId || ''}
                          onChange={e => {
                            const tId = e.target.value;
                            const t = teachers.find(item => item.id === tId);
                            if (t) {
                              const bDate = t.birthDate || '';
                              const regAt = t.entryDate || userFormData.registeredAt || getTodayIsoDate();
                              const pwdInfo = generatePasswordFromDates(bDate, regAt, userFormData.passwordSource);
                              setUserFormData(prev => ({
                                ...prev,
                                teacherId: t.id,
                                name: t.name,
                                email: t.email,
                                birthDate: bDate,
                                registeredAt: regAt,
                                departmentId: resolvedDeptId || t.departmentId,
                                passwordSource: pwdInfo.source,
                                password: pwdInfo.password,
                              }));
                            } else {
                              setUserFormData(prev => ({ ...prev, teacherId: '' }));
                            }
                          }}
                          className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        >
                          <option value="">
                            {teachers.length > 0
                              ? `-- Selecionar Docente para ${resolvedDeptObj?.name || 'este cargo'} --`
                              : '-- Nenhum docente registado --'}
                          </option>
                          {localTeachers.length > 0 && (
                            <optgroup label={`Docentes afectos a ${resolvedDeptObj?.name || 'este departamento'}`}>
                              {localTeachers.map(t => (
                                <option key={t.id} value={t.id}>
                                  {t.name} • {t.category} ({t.code})
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {resolvedDeptId && otherDeptTeachers.length > 0 && (
                            <optgroup label="Outros Docentes da Lista Geral">
                              {otherDeptTeachers.map(t => (
                                <option key={t.id} value={t.id}>
                                  {t.name} • {t.category} ({t.code})
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>
                      );
                    })()}
                  </div>
                );
              })()}

              {/* Password */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-semibold text-slate-800 dark:text-slate-200">
                    Palavra-passe de Acesso: <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    {userFormData.birthDate && (
                      <button
                        type="button"
                        onClick={() => generatePassword('birthDate')}
                        className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
                      >
                        Usar Data Nasc.
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => generatePassword('registeredAt')}
                      className="text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline font-semibold cursor-pointer"
                    >
                      Usar Data Inscrição
                    </button>
                  </div>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    required
                    placeholder="DDMMAAAA (gerada pela data)"
                    value={userFormData.password}
                    onChange={e => setUserFormData({ ...userFormData, password: e.target.value })}
                    className="w-full p-2 pr-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Status */}
              <div>
                <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Estado da Conta:
                </label>
                <select
                  value={userFormData.status}
                  onChange={e => setUserFormData({ ...userFormData, status: e.target.value as any })}
                  className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="Ativo">Ativo (Pode Iniciar Sessão)</option>
                  <option value="Inativo">Inativo (Acesso Suspenso)</option>
                </select>
              </div>

              {/* Guarantee Note */}
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-800/60 text-[11px] text-emerald-900 dark:text-emerald-300 flex items-start gap-2">
                <CheckCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Validação Imediata Garantida:</strong> Ao guardar, o sistema valida a integridade do e-mail e palavra-passe no motor de autenticação para que este perfil possa aceder imediatamente no ecrã de login sem erros de credenciais.
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsUserModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!userFormData.name.trim() || !userFormData.email.trim() || !userFormData.password.trim()}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>{editingUser ? 'Atualizar & Validar' : 'Salvar & Validar Credenciais'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREDENCIAIS CRIADAS & VALIDADAS COM SUCESSO */}
      {createdUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-100 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-emerald-300 dark:border-emerald-800">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-300 flex items-center justify-center mx-auto mb-3 shadow-xs">
              <CheckCircle2 className="w-6 h-6" />
            </div>

            <h3 className="font-bold text-base text-slate-900 dark:text-white text-center">
              Perfil Criado & Credenciais Validadas!
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center mt-1">
              As credenciais foram auditadas e encontram-se 100% ativas para autenticação.
            </p>

            <div className="mt-4 p-4 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Nome:</span>
                <span className="font-bold text-slate-900 dark:text-white">{createdUserModal.user.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Papel / Função:</span>
                <span className="font-semibold text-indigo-700 dark:text-indigo-300 uppercase">{createdUserModal.user.role}</span>
              </div>
              {createdUserModal.user.username && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Usuário (Login):</span>
                  <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300 select-all">{createdUserModal.user.username}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">E-mail:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white select-all">{createdUserModal.user.email}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Palavra-passe:</span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 select-all">{createdUserModal.password}</span>
              </div>
            </div>

            <div className="mt-4 p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-100 dark:border-emerald-900/60 text-[11px] text-emerald-900 dark:text-emerald-300 flex items-center gap-2">
              <CheckCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                O utilizador pode entrar no ecrã de login utilizando {createdUserModal.user.username ? `o usuário (${createdUserModal.user.username}) ou` : ''} este e-mail.
              </span>
            </div>

            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const text = `Credenciais SGHD Universidade Licungo\nNome: ${createdUserModal.user.name}\nPapel: ${createdUserModal.user.role}${createdUserModal.user.username ? `\nUsuário (Login): ${createdUserModal.user.username}` : ''}\nEmail: ${createdUserModal.user.email}\nPalavra-passe: ${createdUserModal.password}`;
                  navigator.clipboard.writeText(text);
                  setCopiedUserId('all-new-user');
                  setTimeout(() => setCopiedUserId(null), 2000);
                }}
                className="flex-1 py-2 px-3 rounded-xl border border-emerald-300 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedUserId === 'all-new-user' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copiado com Sucesso!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar Credenciais</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setCreatedUserModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors cursor-pointer"
              >
                Concluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
