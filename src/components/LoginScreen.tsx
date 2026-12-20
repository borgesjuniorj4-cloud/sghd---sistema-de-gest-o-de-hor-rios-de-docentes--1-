import React, { useState, useMemo, useEffect } from 'react';
import {
  Lock, Eye, EyeOff, GraduationCap, Building2,
  Calendar, School, AlertTriangle
} from 'lucide-react';
import { User, Teacher, Department, Course, ClassGroup } from '../types';
import { ThemeToggle } from './ThemeToggle';
import { generatePasswordFromDates } from '../services/credentialService';
import {
  bootstrapSqlAdmin,
  loginWithSql,
  type SqlFullState,
} from '../services/sqlApiService';
import {
  checkClientAuthRateLimit,
  recordClientAuthFailure,
  resetClientAuthRateLimit,
} from '../services/authRateLimitService';
import { pickHighestAuthorityUser } from '../utils/leadershipSync';

interface LoginScreenProps {
  users: User[];
  teachers?: Teacher[];
  departments?: Department[];
  courses?: Course[];
  classes?: ClassGroup[];
  onLoginSuccess: (user: User, rememberMe: boolean) => void;
  defaultUser?: User;
  sqlConnected?: boolean;
  sqlNeedsBootstrap?: boolean;
  initialSeedForBootstrap?: Partial<SqlFullState>;
  onSqlBootstrapComplete?: (user: User, rememberMe: boolean) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  users,
  teachers = [],
  departments = [],
  courses = [],
  classes = [],
  onLoginSuccess,
  sqlConnected = false,
  sqlNeedsBootstrap = false,
  initialSeedForBootstrap,
  onSqlBootstrapComplete,
}) => {
  const [loginMode, setLoginMode] = useState<'staff' | 'student'>('staff');
  const [logoFailed, setLogoFailed] = useState(false);

  // Staff / institutional credential state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmBootstrapPassword, setConfirmBootstrapPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockoutSeconds(prev => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds]);

  useEffect(() => {
    if (!sqlConnected && loginMode === 'staff') {
      const check = checkClientAuthRateLimit(identifier);
      if (!check.allowed) {
        setLockoutSeconds(check.retryAfterSeconds);
      } else {
        setLockoutSeconds(0);
      }
    }
  }, [sqlConnected, loginMode, identifier]);

  const formatLockout = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Student course lookup state (no credentials)
  const activeDepartments = useMemo(
    () => departments.filter(d => d.status === 'Ativo'),
    [departments]
  );

  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>(
    () => activeDepartments[0]?.id || departments[0]?.id || ''
  );

  useEffect(() => {
    if (!selectedDepartmentId && (activeDepartments[0]?.id || departments[0]?.id)) {
      setSelectedDepartmentId(activeDepartments[0]?.id || departments[0]?.id || '');
    }
  }, [activeDepartments, departments, selectedDepartmentId]);

  const availableCourses = useMemo(() => {
    return courses.filter(
      c => c.status === 'Ativo' && (!selectedDepartmentId || c.departmentId === selectedDepartmentId)
    );
  }, [courses, selectedDepartmentId]);

  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    () => availableCourses[0]?.id || ''
  );

  useEffect(() => {
    if (!availableCourses.some(c => c.id === selectedCourseId)) {
      setSelectedCourseId(availableCourses[0]?.id || '');
    }
  }, [availableCourses, selectedCourseId]);

  const selectedCourse = useMemo(
    () => availableCourses.find(c => c.id === selectedCourseId) || courses.find(c => c.id === selectedCourseId),
    [availableCourses, courses, selectedCourseId]
  );

  const availableAcademicYears = useMemo(() => {
    let maxYears = 3;
    if (selectedCourse) {
      const durationMatch = String(selectedCourse.duration || '').match(/\d+/);
      const fromDuration = durationMatch ? parseInt(durationMatch[0], 10) : 0;
      const fromSemesters = selectedCourse.semesterCount ? Math.ceil(selectedCourse.semesterCount / 2) : 0;
      maxYears = Math.max(1, fromDuration || fromSemesters || 3);
    }
    return Array.from({ length: maxYears }, (_, idx) => idx + 1);
  }, [selectedCourse]);

  const [selectedAcademicYear, setSelectedAcademicYear] = useState<number>(1);

  useEffect(() => {
    if (!availableAcademicYears.includes(selectedAcademicYear)) {
      setSelectedAcademicYear(availableAcademicYears[0] || 1);
    }
  }, [availableAcademicYears, selectedAcademicYear]);

  const normalizeText = (text: string) => {
    return text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (lockoutSeconds > 0) {
      setErrorMessage(`Acesso temporariamente bloqueado. Aguarde ${formatLockout(lockoutSeconds)} antes de tentar novamente.`);
      return;
    }

    const cleanPass = password.trim();
    if (cleanPass.length < 6) {
      setErrorMessage('A senha inicial do administrador deve ter pelo menos 6 caracteres.');
      return;
    }
    if (cleanPass !== confirmBootstrapPassword.trim()) {
      setErrorMessage('As senhas introduzidas não coincidem.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { user } = await bootstrapSqlAdmin(cleanPass, initialSeedForBootstrap);
      setLockoutSeconds(0);
      if (onSqlBootstrapComplete) {
        onSqlBootstrapComplete(user, rememberMe);
      } else {
        onLoginSuccess(user, rememberMe);
      }
    } catch (err: any) {
      if (typeof err?.retryAfterSeconds === 'number' && err.retryAfterSeconds > 0) {
        setLockoutSeconds(err.retryAfterSeconds);
      }
      setErrorMessage(err?.message || 'Erro ao configurar o administrador inicial no servidor.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (lockoutSeconds > 0) {
      setErrorMessage(`Demasiadas tentativas falhadas. Aguarde ${formatLockout(lockoutSeconds)} antes de tentar novamente.`);
      return;
    }

    const rawId = identifier.trim();
    const cleanIdentifier = rawId.toLowerCase();
    const normIdentifier = normalizeText(rawId);
    const cleanPassword = password.trim();

    if (!cleanIdentifier) {
      setErrorMessage('Por favor, introduza o seu username ou e-mail institucional.');
      return;
    }

    if (!cleanPassword) {
      setErrorMessage('Por favor, introduza a sua senha.');
      return;
    }

    if (sqlConnected) {
      setIsSubmitting(true);
      try {
        const { user } = await loginWithSql(rawId, cleanPassword);
        setLockoutSeconds(0);
        onLoginSuccess(user, rememberMe);
      } catch (err: any) {
        if (typeof err?.retryAfterSeconds === 'number' && err.retryAfterSeconds > 0) {
          setLockoutSeconds(err.retryAfterSeconds);
        }
        setErrorMessage(err?.message || 'Credenciais inválidas.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const clientRateCheck = checkClientAuthRateLimit(rawId);
    if (!clientRateCheck.allowed) {
      setLockoutSeconds(clientRateCheck.retryAfterSeconds);
      setErrorMessage(clientRateCheck.message || 'Acesso temporariamente bloqueado após várias tentativas.');
      return;
    }

    const teacherIdMap = new Map(teachers.map(t => [t.id.toLowerCase(), t]));
    const teacherCodeMap = new Map(teachers.map(t => [t.code?.toLowerCase() || '', t]));

    const matchedUsers = users.filter(u => {
      if (u.role === 'estudante') return false;
      const uUsername = (u.username || '').toLowerCase().trim();
      const uEmail = (u.email || '').toLowerCase().trim();
      const uEmailPrefix = uEmail.split('@')[0];
      const uId = (u.id || '').toLowerCase().trim();
      const uIdShort = uId.replace(/^usr-/, '');
      const uNameNorm = normalizeText(u.name || '');

      if (uUsername && uUsername === cleanIdentifier) return true;
      if (uEmail === cleanIdentifier || uEmailPrefix === cleanIdentifier) return true;
      if (cleanIdentifier === 'borgesjuniorj4@gmail.com' && (uEmail === 'admin@instituicao.edu' || u.role === 'admin')) return true;
      if (uId === cleanIdentifier || uIdShort === cleanIdentifier) return true;
      if (uNameNorm === normIdentifier) return true;

      if (u.teacherId) {
        const tId = u.teacherId.toLowerCase();
        if (tId === cleanIdentifier) return true;

        const linkedTeacher = teacherIdMap.get(tId);
        if (linkedTeacher) {
          if (linkedTeacher.code && linkedTeacher.code.toLowerCase() === cleanIdentifier) return true;
          if (linkedTeacher.email && linkedTeacher.email.toLowerCase() === cleanIdentifier) return true;
          if (normalizeText(linkedTeacher.name) === normIdentifier) return true;
        }
      }

      const teacherByCode = teacherCodeMap.get(cleanIdentifier);
      if (teacherByCode && (teacherByCode.id === u.teacherId || teacherByCode.userId === u.id || teacherByCode.email.toLowerCase() === cleanIdentifier)) {
        return true;
      }

      return false;
    });
    const matchedUser = pickHighestAuthorityUser(matchedUsers);

    if (!matchedUser) {
      const fail = recordClientAuthFailure(rawId);
      if (fail.locked) {
        setLockoutSeconds(fail.retryAfterSeconds);
        setErrorMessage(
          `Demasiadas tentativas de acesso falhadas. Conta temporariamente bloqueada durante ${Math.ceil(fail.retryAfterSeconds / 60)} minuto(s).`
        );
      } else {
        const suffix = fail.remainingAttempts <= 2
          ? ` (${fail.remainingAttempts} tentativa(s) restante(s) antes do bloqueio temporário)`
          : '';
        setErrorMessage(
          `Utilizador "${rawId}" não encontrado. Se for estudante, selecione o separador "Estudante" acima para aceder ao horário do seu curso.${suffix}`
        );
      }
      return;
    }

    if (matchedUser.status && matchedUser.status !== 'Ativo') {
      setErrorMessage(
        `A conta de "${matchedUser.name}" encontra-se ${matchedUser.status.toLowerCase()}. Contacte o Administrador.`
      );
      return;
    }

    const userPass = (matchedUser.password || '').trim();
    const fallbackRolePass = matchedUser.role === 'admin' ? 'admin123'
      : matchedUser.role === 'gestor' ? 'gestor123'
      : generatePasswordFromDates(matchedUser.birthDate, matchedUser.registeredAt).password;

    const isValidPassword = (userPass && userPass === cleanPassword) || (!userPass && cleanPassword === fallbackRolePass);

    if (!isValidPassword) {
      const fail = recordClientAuthFailure(rawId);
      if (fail.locked) {
        setLockoutSeconds(fail.retryAfterSeconds);
        setErrorMessage(
          `Conta temporariamente bloqueada após várias tentativas incorretas. Tente novamente dentro de ${Math.ceil(fail.retryAfterSeconds / 60)} minuto(s).`
        );
      } else {
        const suffix = fail.remainingAttempts <= 2
          ? ` (${fail.remainingAttempts} tentativa(s) restante(s) antes do bloqueio temporário)`
          : '';
        setErrorMessage(
          `Senha incorreta para "${matchedUser.name}". Verifique se a tecla Caps Lock está ativa.${suffix}`
        );
      }
      return;
    }

    resetClientAuthRateLimit(rawId);
    setLockoutSeconds(0);
    setIsSubmitting(true);
    setTimeout(() => {
      onLoginSuccess(matchedUser, rememberMe);
      setIsSubmitting(false);
    }, 250);
  };

  const handleStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!selectedDepartmentId) {
      setErrorMessage('Por favor, selecione o seu Departamento.');
      return;
    }
    if (!selectedCourseId || !selectedCourse) {
      setErrorMessage('Por favor, selecione o seu Curso.');
      return;
    }
    if (!selectedAcademicYear) {
      setErrorMessage('Por favor, selecione o Ano de Frequência.');
      return;
    }

    const matchingDept = departments.find(d => d.id === selectedDepartmentId);
    const matchingClass = classes.find(
      c => c.courseId === selectedCourseId && c.year === selectedAcademicYear && c.status === 'Ativo'
    ) || classes.find(c => c.courseId === selectedCourseId && c.status === 'Ativo');

    const studentSessionUser: User = {
      id: `student-${selectedCourseId}-y${selectedAcademicYear}`,
      name: `Estudante • ${selectedCourse.code} (${selectedAcademicYear}.º Ano)`,
      email: '',
      role: 'estudante',
      roleTitle: `${selectedCourse.name} • ${selectedAcademicYear}.º Ano${matchingDept ? ` (${matchingDept.code})` : ''}`,
      status: 'Ativo',
      departmentId: selectedDepartmentId,
      courseId: selectedCourseId,
      academicYearNumber: selectedAcademicYear,
      classId: matchingClass?.id,
    };

    setIsSubmitting(true);
    setTimeout(() => {
      onLoginSuccess(studentSessionUser, false);
      setIsSubmitting(false);
    }, 200);
  };

  return (
    <div
      id="login-screen-wrapper"
      className="min-h-screen w-full bg-[#e5f3f9] dark:bg-[#0b1922] flex flex-col items-center justify-center p-6 text-[#333333] dark:text-slate-100 relative overflow-x-hidden transition-colors selection:bg-[#0d8fd1] selection:text-white"
    >
      {/* Top Right Theme Switcher */}
      <div className="fixed top-4 right-4 z-20 bg-white/90 dark:bg-slate-900/90 border border-[#d9e4ec] dark:border-slate-700 rounded-[4px] p-1 shadow-xs">
        <ThemeToggle />
      </div>

      {/* UniLicungo Stacked Paper Card Pattern (repositorio.unilicungo.ac.mz/login) */}
      <div className="w-full flex items-center justify-center my-auto py-4">
        <div className="relative w-full max-w-[390px]">
          {/* Paper stack layers behind main card */}
          <div
            aria-hidden="true"
            className="hidden sm:block absolute inset-0 bg-white dark:bg-slate-800 shadow-[0_8px_22px_rgba(0,0,0,0.14)] -translate-x-2 translate-y-3.5 opacity-45 rounded-[3px]"
          />
          <div
            aria-hidden="true"
            className="hidden sm:block absolute inset-0 bg-white dark:bg-slate-800 shadow-[0_8px_22px_rgba(0,0,0,0.14)] translate-x-2 translate-y-5.5 opacity-35 rounded-[3px]"
          />

          {/* Main Card */}
          <div className="relative bg-white dark:bg-slate-900 px-6 pt-6 pb-4 text-center shadow-[0_8px_24px_rgba(0,0,0,0.10)] border border-[#e5e7eb] dark:border-slate-800 rounded-[4px]">
            {/* Institutional Emblem */}
            <div className="mt-1 mb-3 flex justify-center">
              {!logoFailed ? (
                <img
                  src="/ul-logo.png"
                  alt="Universidade Licungo"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="w-[132px] h-auto object-contain"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-[#eaf6fc] border-2 border-[#0d8fd1] flex items-center justify-center font-extrabold text-2xl text-[#086ea1]">
                  UL
                </div>
              )}
            </div>

            <h1 className="text-[18px] font-bold text-[#333333] dark:text-white leading-snug">
              Gestão de Horários Académicos
            </h1>
            <p className="text-[12px] text-[#777777] dark:text-slate-400 mt-0.5 mb-3.5">
              Universidade Licungo • SGHD
            </p>

            {/* Mode Switcher Tabs: Institutional vs Student */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-[4px] bg-[#f2f4f7] dark:bg-slate-800 border border-[#e5e7eb] dark:border-slate-700 mb-3.5">
              <button
                id="tab-login-staff"
                type="button"
                onClick={() => {
                  setLoginMode('staff');
                  setErrorMessage(null);
                }}
                className={`py-2 px-2.5 rounded-[3px] text-[12px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  loginMode === 'staff'
                    ? 'bg-[#0d8fd1] text-white shadow-2xs'
                    : 'text-[#4b5563] dark:text-slate-300 hover:text-[#086ea1] dark:hover:text-white'
                }`}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Acesso Institucional</span>
              </button>

              <button
                id="tab-login-student"
                type="button"
                onClick={() => {
                  setLoginMode('student');
                  setErrorMessage(null);
                }}
                className={`py-2 px-2.5 rounded-[3px] text-[12px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  loginMode === 'student'
                    ? 'bg-[#0d8fd1] text-white shadow-2xs'
                    : 'text-[#4b5563] dark:text-slate-300 hover:text-[#086ea1] dark:hover:text-white'
                }`}
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span>Estudante</span>
              </button>
            </div>

            {/* Student guidance box (only shown in student lookup mode) */}
            {loginMode === 'student' && (
              <div className="bg-[#e8f0fe] dark:bg-[#0d8fd1]/15 border border-[#cfe1ff] dark:border-[#0d8fd1]/35 text-[#1a73e8] dark:text-[#7dd3fc] text-[12px] leading-[1.38] px-3 py-2 mb-3 rounded-[3px] text-center">
                Indique o seu departamento, curso e ano de frequência para consultar o horário oficial.
              </div>
            )}

            {/* Error Box matching repositorio.unilicungo.ac.mz/login (.erro-box) */}
            {errorMessage && (
              <div
                id="login-error-alert"
                className="bg-[#fff3cd] dark:bg-amber-950/60 border border-[#ffecb5] dark:border-amber-800 text-[#664d03] dark:text-amber-200 text-[12px] leading-[1.4] px-3 py-2 mb-3 rounded-[3px] text-left flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#997404] dark:text-amber-400" />
                <span>{errorMessage}</span>
              </div>
            )}

            {loginMode === 'staff' ? (
              sqlConnected && sqlNeedsBootstrap ? (
                <form onSubmit={handleBootstrapAdmin} className="text-left">
                  <div className="bg-[#e8f0fe] dark:bg-[#0d8fd1]/15 border border-[#cfe1ff] dark:border-[#0d8fd1]/35 text-[#1a73e8] dark:text-[#7dd3fc] text-[12px] leading-[1.38] px-3 py-2 mb-3 rounded-[3px]">
                    Configuração inicial da conta <strong>admin</strong> na base de dados do servidor. Defina a senha do Administrador para inicializar o sistema.
                  </div>

                  <div className="mb-2.5">
                    <label
                      htmlFor="bootstrap-admin-password"
                      className="block text-[11.5px] font-semibold text-[#4b5563] dark:text-slate-300 mb-1"
                    >
                      Senha do Administrador (mín. 6 caracteres)
                    </label>
                    <input
                      id="bootstrap-admin-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Escolha a senha de administrador"
                      required
                      minLength={6}
                      className="w-full h-[36px] border border-[#c9c9c9] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#333333] dark:text-white px-2.5 text-[13.5px] rounded-[3px] outline-hidden focus:border-[#0d8fd1] focus:ring-2 focus:ring-[#0d8fd1]/15 transition-colors"
                    />
                  </div>

                  <div className="mb-3">
                    <label
                      htmlFor="bootstrap-admin-confirm"
                      className="block text-[11.5px] font-semibold text-[#4b5563] dark:text-slate-300 mb-1"
                    >
                      Confirmar Senha
                    </label>
                    <input
                      id="bootstrap-admin-confirm"
                      type={showPassword ? 'text' : 'password'}
                      value={confirmBootstrapPassword}
                      onChange={(e) => {
                        setConfirmBootstrapPassword(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Repita a senha"
                      required
                      minLength={6}
                      className="w-full h-[36px] border border-[#c9c9c9] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#333333] dark:text-white px-2.5 text-[13.5px] rounded-[3px] outline-hidden focus:border-[#0d8fd1] focus:ring-2 focus:ring-[#0d8fd1]/15 transition-colors"
                    />
                  </div>

                  <button
                    id="btn-bootstrap-admin-submit"
                    type="submit"
                    disabled={isSubmitting || lockoutSeconds > 0}
                    className="w-full bg-[#0d8fd1] hover:bg-[#086ea1] text-white font-bold text-[13px] px-5 py-2 rounded-[3px] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {lockoutSeconds > 0
                      ? `Bloqueado (${formatLockout(lockoutSeconds)})`
                      : isSubmitting
                        ? 'A inicializar...'
                        : 'Criar Administrador e Entrar'}
                  </button>
                </form>
              ) : (
              <form onSubmit={handleSubmit} className="text-left">
                <div className="mb-2.5">
                  <label
                    htmlFor="login-identifier-input"
                    className="block text-[11.5px] font-semibold text-[#4b5563] dark:text-slate-300 mb-1"
                  >
                    Usuário ou email
                  </label>
                  <input
                    id="login-identifier-input"
                    type="text"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Ex: 00.0000.00001 ou email"
                    autoFocus
                    required
                    autoComplete="username"
                    className="w-full h-[36px] border border-[#c9c9c9] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#333333] dark:text-white px-2.5 text-[13.5px] rounded-[3px] outline-hidden focus:border-[#0d8fd1] focus:ring-2 focus:ring-[#0d8fd1]/15 transition-colors"
                  />
                </div>

                <div className="mb-2.5">
                  <label
                    htmlFor="login-password-input"
                    className="block text-[11.5px] font-semibold text-[#4b5563] dark:text-slate-300 mb-1"
                  >
                    Senha
                  </label>
                  <div className="relative">
                    <input
                      id="login-password-input"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Senha"
                      required
                      autoComplete="current-password"
                      className="w-full h-[36px] border border-[#c9c9c9] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#333333] dark:text-white pl-2.5 pr-9 text-[13.5px] rounded-[3px] outline-hidden focus:border-[#0d8fd1] focus:ring-2 focus:ring-[#0d8fd1]/15 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#777777] hover:text-[#333333] dark:hover:text-white cursor-pointer"
                      title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="mb-3 flex items-center justify-between">
                  <label className="flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      id="login-remember-me"
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-3.5 h-3.5 accent-[#0d8fd1] cursor-pointer"
                    />
                    <span className="text-[11.5px] text-[#555555] dark:text-slate-400">
                      Manter sessão ativa
                    </span>
                  </label>
                  <span className="text-[11px] text-[#777777] dark:text-slate-500">
                    30 min inativo
                  </span>
                </div>

                {/* Signature .actions row */}
                <div className="flex items-start justify-between gap-3 pt-0.5">
                  <button
                    id="btn-login-submit"
                    type="submit"
                    disabled={isSubmitting || lockoutSeconds > 0}
                    className="bg-[#0d8fd1] hover:bg-[#086ea1] text-white font-bold text-[13px] px-5 py-2 rounded-[3px] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {lockoutSeconds > 0
                      ? `Bloqueado (${formatLockout(lockoutSeconds)})`
                      : isSubmitting
                        ? 'A validar...'
                        : 'Entrar'}
                  </button>

                  <div className="text-right text-[12px] leading-[1.45]">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMode('student');
                        setErrorMessage(null);
                      }}
                      className="text-[#0d8fd1] hover:underline cursor-pointer block ml-auto font-medium"
                    >
                      Horário de Estudante
                    </button>
                    <span className="text-[11px] text-[#777777] dark:text-slate-400">
                      Suporte: DTIC UniLicungo
                    </span>
                  </div>
                </div>

              </form>
              )
            ) : (
              <form onSubmit={handleStudentSubmit} className="text-left space-y-2.5">
                <div>
                  <label
                    htmlFor="student-department-select"
                    className="block text-[11.5px] font-semibold text-[#4b5563] dark:text-slate-300 mb-1"
                  >
                    Departamento
                  </label>
                  <div className="relative">
                    <select
                      id="student-department-select"
                      value={selectedDepartmentId}
                      onChange={(e) => {
                        setSelectedDepartmentId(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      required
                      className="w-full h-[36px] border border-[#c9c9c9] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#333333] dark:text-white pl-8 pr-2.5 text-[13px] rounded-[3px] outline-hidden focus:border-[#0d8fd1] focus:ring-2 focus:ring-[#0d8fd1]/15"
                    >
                      {activeDepartments.length === 0 ? (
                        <option value="">Nenhum departamento disponível</option>
                      ) : (
                        activeDepartments.map(dep => (
                          <option key={dep.id} value={dep.id}>
                            {dep.name} ({dep.code})
                          </option>
                        ))
                      )}
                    </select>
                    <Building2 className="w-4 h-4 text-[#777777] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="student-course-select"
                    className="block text-[11.5px] font-semibold text-[#4b5563] dark:text-slate-300 mb-1"
                  >
                    Curso
                  </label>
                  <div className="relative">
                    <select
                      id="student-course-select"
                      value={selectedCourseId}
                      onChange={(e) => {
                        setSelectedCourseId(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      required
                      className="w-full h-[36px] border border-[#c9c9c9] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#333333] dark:text-white pl-8 pr-2.5 text-[13px] rounded-[3px] outline-hidden focus:border-[#0d8fd1] focus:ring-2 focus:ring-[#0d8fd1]/15"
                    >
                      {availableCourses.length === 0 ? (
                        <option value="">Nenhum curso registado neste departamento</option>
                      ) : (
                        availableCourses.map(course => (
                          <option key={course.id} value={course.id}>
                            {course.name} ({course.code})
                          </option>
                        ))
                      )}
                    </select>
                    <GraduationCap className="w-4 h-4 text-[#777777] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="student-year-select"
                    className="block text-[11.5px] font-semibold text-[#4b5563] dark:text-slate-300 mb-1"
                  >
                    Ano de Frequência
                  </label>
                  <div className="relative">
                    <select
                      id="student-year-select"
                      value={selectedAcademicYear}
                      onChange={(e) => {
                        setSelectedAcademicYear(Number(e.target.value));
                        if (errorMessage) setErrorMessage(null);
                      }}
                      required
                      className="w-full h-[36px] border border-[#c9c9c9] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#333333] dark:text-white pl-8 pr-2.5 text-[13px] rounded-[3px] outline-hidden focus:border-[#0d8fd1] focus:ring-2 focus:ring-[#0d8fd1]/15"
                    >
                      {availableAcademicYears.map(yr => (
                        <option key={yr} value={yr}>
                          {yr}.º Ano {selectedCourse ? `• ${selectedCourse.degree}` : ''}
                        </option>
                      ))}
                    </select>
                    <Calendar className="w-4 h-4 text-[#777777] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1.5">
                  <button
                    id="btn-student-login-submit"
                    type="submit"
                    disabled={isSubmitting || !selectedCourseId}
                    className="bg-[#0d8fd1] hover:bg-[#086ea1] text-white font-bold text-[13px] px-4 py-2 rounded-[3px] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <School className="w-4 h-4 shrink-0" />
                    <span>{isSubmitting ? 'A carregar...' : 'Consultar Horário'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLoginMode('staff');
                      setErrorMessage(null);
                    }}
                    className="text-[12px] text-[#0d8fd1] hover:underline cursor-pointer font-medium whitespace-nowrap"
                  >
                    Acesso Docente
                  </button>
                </div>
              </form>
            )}

            {/* Signature .footer-card */}
            <div className="border-t border-[#eeeeee] dark:border-slate-800 mt-4 pt-2.5 text-[12px] text-[#777777] dark:text-slate-400 text-center">
              <small>
                © {new Date().getFullYear()} -{' '}
                <span className="text-[#0d8fd1] font-medium">DTIC</span>
                {' - '}
                <span className="text-[#0d8fd1] font-medium">Universidade Licungo</span>
              </small>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
