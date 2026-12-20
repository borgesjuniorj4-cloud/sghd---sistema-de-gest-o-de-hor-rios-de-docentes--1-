import React, { useState, useMemo } from 'react';
import { 
  Users, BookOpen, UserCheck, School, Calendar, AlertTriangle, 
  Clock, GitPullRequest, ArrowRight, CheckCircle2, AlertCircle,
  TrendingUp, CalendarCheck, ShieldAlert, Sparkles, ExternalLink,
  FileDown, Mail, Lock, ShieldCheck, GraduationCap, Printer
} from 'lucide-react';
import { 
  User, UserRole, Teacher, Department, Course, Subject, ClassGroup, 
  Room, AcademicPeriod, ScheduleItem, ScheduleConflict, ChangeRequest 
} from '../types';
import { NavTab } from './Sidebar';
import { DashboardExportModal } from './DashboardExportModal';

interface DashboardProps {
  currentUser: User;
  userRole?: UserRole;
  currentTeacherId?: string;
  currentClassId?: string;
  currentDepartmentId?: string;
  currentCourseId?: string;
  currentAcademicYear?: number;
  departments?: Department[];
  courses?: Course[];
  userDepartmentId?: string;
  isGlobalManager?: boolean;
  teachers?: Teacher[];
  subjects?: Subject[];
  classes?: ClassGroup[];
  rooms?: Room[];
  schedules?: ScheduleItem[];
  conflicts?: ScheduleConflict[];
  changeRequests?: ChangeRequest[];
  periods?: AcademicPeriod[];
  onNavigate: (tab: any) => void;
  onSelectScheduleFilter?: (type: 'teacher' | 'class' | 'room', id: string) => void;
  onOpenAddSchedule?: () => void;
  onOpenAutoScheduler?: () => void;
  onPublishSchedule?: () => void;
  onExportPdfSuccess?: () => void;
  onOpenEmails?: () => void;
  onOpenTeacherPdfModal?: (teacherId?: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  currentUser,
  userRole,
  currentTeacherId,
  currentClassId,
  currentDepartmentId,
  currentCourseId,
  currentAcademicYear,
  departments = [],
  courses = [],
  userDepartmentId,
  isGlobalManager,
  teachers = [],
  subjects = [],
  classes = [],
  rooms = [],
  schedules = [],
  conflicts = [],
  changeRequests = [],
  periods = [],
  onNavigate,
  onSelectScheduleFilter,
  onOpenAddSchedule,
  onOpenAutoScheduler,
  onPublishSchedule,
  onExportPdfSuccess,
  onOpenEmails,
  onOpenTeacherPdfModal,
}) => {
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const safeTeachers = Array.isArray(teachers) ? teachers : [];
  const safeSubjects = Array.isArray(subjects) ? subjects : [];
  const safeClasses = Array.isArray(classes) ? classes : [];
  const safeRooms = Array.isArray(rooms) ? rooms : [];
  const safeSchedules = Array.isArray(schedules) ? schedules : [];
  const safeConflicts = Array.isArray(conflicts) ? conflicts : [];
  const safeChangeRequests = Array.isArray(changeRequests) ? changeRequests : [];
  const safePeriods = Array.isArray(periods) ? periods : [];

  // Role detection
  const role = currentUser?.role || userRole || 'gestor';
  const isGlobal = isGlobalManager ?? (role === 'admin' || role === 'gestor');
  const activeDeptId = (!isGlobal && userDepartmentId) ? userDepartmentId : undefined;
  const activeDepartment = activeDeptId ? departments.find(d => d.id === activeDeptId) : undefined;

  // Scoped data when in department isolation mode
  const scopedCourses = useMemo(() => {
    return activeDeptId ? courses.filter(c => c.departmentId === activeDeptId) : courses;
  }, [courses, activeDeptId]);
  const scopedCourseIds = useMemo(() => new Set(scopedCourses.map(c => c.id)), [scopedCourses]);

  const scopedTeachers = useMemo(() => {
    return activeDeptId ? safeTeachers.filter(t => t.departmentId === activeDeptId) : safeTeachers;
  }, [safeTeachers, activeDeptId]);
  const scopedTeacherIds = useMemo(() => new Set(scopedTeachers.map(t => t.id)), [scopedTeachers]);

  const scopedSubjects = useMemo(() => {
    return activeDeptId ? safeSubjects.filter(s => s.departmentId === activeDeptId || scopedCourseIds.has(s.courseId)) : safeSubjects;
  }, [safeSubjects, scopedCourseIds, activeDeptId]);
  const scopedSubjectIds = useMemo(() => new Set(scopedSubjects.map(s => s.id)), [scopedSubjects]);

  const scopedClasses = useMemo(() => {
    return activeDeptId ? safeClasses.filter(c => scopedCourseIds.has(c.courseId)) : safeClasses;
  }, [safeClasses, scopedCourseIds, activeDeptId]);
  const scopedClassIds = useMemo(() => new Set(scopedClasses.map(c => c.id)), [scopedClasses]);

  const scopedSchedules = useMemo(() => {
    if (!activeDeptId) return safeSchedules;
    return safeSchedules.filter(s => 
      scopedTeacherIds.has(s.teacherId) || 
      scopedClassIds.has(s.classId) || 
      scopedSubjectIds.has(s.subjectId)
    );
  }, [safeSchedules, activeDeptId, scopedTeacherIds, scopedClassIds, scopedSubjectIds]);

  const scopedConflicts = useMemo(() => {
    if (!activeDeptId) return safeConflicts;
    const schIds = new Set(scopedSchedules.map(s => s.id));
    return safeConflicts.filter(c => c.scheduleItemIds.some(id => schIds.has(id)));
  }, [safeConflicts, activeDeptId, scopedSchedules]);

  const activeTeachers = scopedTeachers.filter(t => t.status === 'Ativo');
  const activeSubjects = scopedSubjects.filter(s => s.status === 'Ativo');
  const activeClasses = scopedClasses.filter(c => c.status === 'Ativo');
  const activeRooms = safeRooms.filter(r => r.status === 'Disponível');
  const scheduledLessons = scopedSchedules.filter(s => s.status !== 'Cancelado');
  const publishedSchedules = scopedSchedules.filter(s => s.status === 'Publicado');
  const pendingRequests = useMemo(() => {
    const base = safeChangeRequests.filter(r => r.status === 'Pendente');
    if (activeDeptId) {
      return base.filter(r => scopedTeacherIds.has(r.teacherId));
    }
    return base;
  }, [safeChangeRequests, activeDeptId, scopedTeacherIds]);
  const currentPeriod = safePeriods.find(p => p.isCurrent) || safePeriods[0];
  const effectiveConflicts = scopedConflicts;

  const isAcademicManager = ['gestor', 'admin', 'coordenador', 'diretor'].includes(role);
  const effectiveTeacherId = currentTeacherId || currentUser?.teacherId;

  // Specific Teacher Dashboard logic (Strict Confidentiality - only own data)
  const isTeacherView = role === 'docente';
  const isStudentView = role === 'estudante';
  const currentTeacher = isTeacherView ? (safeTeachers.find(t => 
    (effectiveTeacherId && t.id === effectiveTeacherId) || 
    (currentUser?.id && t.userId === currentUser.id) ||
    (currentUser?.email && t.email && t.email.toLowerCase() === currentUser.email.toLowerCase())
  ) || null) : null;
  const teacherSchedules = currentTeacher ? safeSchedules.filter(s => s.teacherId === currentTeacher.id && s.status !== 'Cancelado') : [];
  const teacherPendingRequests = currentTeacher ? safeChangeRequests.filter(r => r.teacherId === currentTeacher.id && r.status === 'Pendente') : [];
  const teacherTotalHours = useMemo(() => {
    let mins = 0;
    for (const sch of teacherSchedules) {
      const [sh, sm] = (sch.startTime || '07:00').split(':').map(Number);
      const [eh, em] = (sch.endTime || '07:45').split(':').map(Number);
      mins += Math.max(0, (eh * 60 + em) - (sh * 60 + sm));
    }
    return Number((mins / 60).toFixed(1));
  }, [teacherSchedules]);

  // Student confidential view (filtered by selected Course & Academic Year)
  const effectiveClassId = currentClassId || currentUser?.classId;
  const effectiveCourseId = currentCourseId || currentUser?.courseId;
  const effectiveAcademicYear = currentAcademicYear ?? currentUser?.academicYearNumber;
  const effectiveStudentDeptId = currentDepartmentId || currentUser?.departmentId;
  const studentCourse = effectiveCourseId ? courses.find(c => c.id === effectiveCourseId) || null : null;
  const studentDepartment = (effectiveStudentDeptId ? departments.find(d => d.id === effectiveStudentDeptId) : null)
    || (studentCourse ? departments.find(d => d.id === studentCourse.departmentId) || null : null);
  const currentClassGroup = isStudentView && effectiveClassId ? safeClasses.find(c => c.id === effectiveClassId) || null : null;
  const studentSchedules = useMemo(() => {
    if (!isStudentView) return [];
    return safeSchedules.filter(s => {
      if (s.status !== 'Publicado') return false;
      if (effectiveCourseId) {
        const cls = safeClasses.find(c => c.id === s.classId);
        const sub = safeSubjects.find(sb => sb.id === s.subjectId);
        const matchesCourse = cls?.courseId === effectiveCourseId || sub?.courseId === effectiveCourseId;
        if (!matchesCourse) return false;
        if (effectiveAcademicYear) {
          const matchesClassYear = cls ? cls.year === effectiveAcademicYear : false;
          const matchesSubYear = sub ? Math.ceil((sub.semester || 1) / 2) === effectiveAcademicYear : false;
          return matchesClassYear || matchesSubYear;
        }
        return true;
      }
      return effectiveClassId ? s.classId === effectiveClassId : false;
    });
  }, [isStudentView, safeSchedules, safeClasses, safeSubjects, effectiveCourseId, effectiveAcademicYear, effectiveClassId]);

  // Today lessons (Monday / current day)
  const todayDay = 'Segunda';
  const teacherTodayLessons = teacherSchedules.filter(s => s.dayOfWeek === todayDay).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const studentTodayLessons = studentSchedules.filter(s => s.dayOfWeek === todayDay).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const nextLesson = teacherTodayLessons[0];

  // Calculate room utilization
  const roomUsageMap = new Map<string, number>();
  for (const s of scheduledLessons) {
    roomUsageMap.set(s.roomId, (roomUsageMap.get(s.roomId) || 0) + 1);
  }
  const topRooms = [...safeRooms].map(r => ({
    room: r,
    count: roomUsageMap.get(r.id) || 0,
    percentage: Math.min(100, Math.round(((roomUsageMap.get(r.id) || 0) / 15) * 100)), // based on max theoretical slots
  })).sort((a, b) => b.count - a.count).slice(0, 4);

  // Calculate teacher workloads
  const teacherWorkloadList = scopedTeachers.map(t => {
    const tSchedules = scopedSchedules.filter(s => s.teacherId === t.id && s.status !== 'Cancelado');
    let totalMinutes = 0;
    for (const sch of tSchedules) {
      const [sh, sm] = sch.startTime.split(':').map(Number);
      const [eh, em] = sch.endTime.split(':').map(Number);
      totalMinutes += (eh * 60 + em) - (sh * 60 + sm);
    }
    const currentHours = Math.round(totalMinutes / 60);
    return {
      teacher: t,
      currentHours,
      maxHours: t.workloadLimit,
      percentage: Math.min(100, Math.round((currentHours / t.workloadLimit) * 100)),
      isOver: currentHours > t.workloadLimit,
    };
  }).sort((a, b) => b.currentHours - a.currentHours).slice(0, 4);

  return (
    <div className="space-y-6">
      
      {/* Welcome Header (.page-header style) */}
      <div className="bg-white rounded-[5px] border border-[#e5e7eb] p-6 shadow-[0_1px_6px_rgba(0,0,0,0.05)] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6b7280]">
            <span className="font-semibold text-[#086ea1] dark:text-[#7dd3fc]">
              {currentUser.roleTitle}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-medium tabular-nums">
              Período: {currentPeriod?.academicYear} · {currentPeriod?.semester}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#111827] dark:text-white mt-1.5">
            Olá, {currentUser.name}
          </h1>
          <p className="text-sm text-[#4b5563] dark:text-slate-300 mt-0.5">
            {isTeacherView
              ? 'Consulte as suas aulas de hoje, disciplinas atribuídas e solicitações de ajuste de horário na Universidade Licungo.'
              : 'Bem-vindo ao Sistema de Gestão de Horários Académicos da Universidade Licungo.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isStudentView && (
            <button
              id="btn-dash-print-teacher-pdf"
              onClick={() => onOpenTeacherPdfModal?.(isTeacherView ? (currentTeacherId || currentUser.teacherId) : undefined)}
              className="px-3.5 py-2 rounded-[4px] bg-[#eaf6fc] border border-[#d9e4ec] hover:bg-[#d5edf9] text-[#086ea1] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Gerar e imprimir grade horária individual de docente em PDF com conformidade RN06"
            >
              <Printer className="w-4 h-4 text-[#0d8fd1]" />
              <span>{isTeacherView ? 'Imprimir Meu Horário (PDF)' : 'Imprimir Grade Docente (PDF)'}</span>
            </button>
          )}

          {isAcademicManager && (
            <button
              id="btn-export-dashboard-pdf"
              onClick={() => setIsExportModalOpen(true)}
              className="px-3.5 py-2 rounded-[4px] bg-white border border-[#e5e7eb] hover:bg-[#eaf6fc] text-[#1f2937] font-semibold text-xs flex items-center gap-2 transition-colors hover:border-[#0d8fd1] hover:text-[#086ea1] cursor-pointer whitespace-nowrap"
              title="Exportar Relatório Consolidado do Dashboard em PDF"
            >
              <FileDown className="w-4 h-4 text-[#0d8fd1]" />
              <span>Exportar Relatório PDF</span>
            </button>
          )}

          <button
            id="btn-dash-open-schedules"
            onClick={() => onNavigate('schedules')}
            className="px-4 py-2 rounded-[4px] bg-[#0d8fd1] hover:bg-[#086ea1] text-white font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Calendar className="w-4 h-4" />
            <span>{isTeacherView ? 'Ver Meu Horário' : 'Consultar Grade Completa'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* EXECUTIVE BANNER FOR ACADEMIC MANAGERS (UniLicungo Institutional Blue + Gold CTA) */}
      {isAcademicManager && (
        <div className="bg-[#086ea1] dark:bg-[#064e73] text-white rounded-[5px] p-5 shadow-[0_1px_6px_rgba(0,0,0,0.08)] border border-[#065780] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="p-2.5 rounded-[4px] bg-[#f6c105] text-[#111827] shrink-0">
              <FileDown className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                Relatório Oficial de Gestão Académica (PDF)
              </h3>
              <p className="text-xs text-[#eaf6fc] mt-1 max-w-2xl">
                Exporte o documento oficial com consolidação de indicadores (KPIs), auditoria de regras RN01 a RN07, monitorização de carga horária docente (RN06) e taxa de ocupação de espaços físicos.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              id="btn-banner-export-pdf"
              onClick={() => setIsExportModalOpen(true)}
              className="px-4 py-2.5 rounded-[4px] bg-[#f6c105] hover:bg-[#e5b400] text-[#111827] font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-4 h-4" />
              <span>Configurar & Gerar PDF</span>
            </button>
          </div>
        </div>
      )}

      {/* TEACHER PERSONALIZED VIEW (PDF page 37) */}
      {isTeacherView && currentTeacher && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Today's Classes Card */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 shadow-2xs">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <CalendarCheck className="w-5 h-5 text-indigo-600" />
                <h2 className="font-bold text-slate-900 text-base">Aulas de Hoje ({todayDay}-feira)</h2>
              </div>
              <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                {teacherTodayLessons.length} aulas agendadas
              </span>
            </div>

            <div className="mt-4 divide-y divide-slate-100">
              {teacherTodayLessons.length === 0 ? (
                <div className="py-8 text-center text-slate-500 text-xs">
                  Sem aulas agendadas para hoje. Aproveite o período para preparação e atendimento!
                </div>
              ) : (
                teacherTodayLessons.map(lesson => {
                  const subject = subjects.find(s => s.id === lesson.subjectId);
                  const classGroup = classes.find(c => c.id === lesson.classId);
                  const room = rooms.find(r => r.id === lesson.roomId);

                  return (
                    <div key={lesson.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="px-2.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-700 font-mono text-xs font-bold shrink-0">
                          {lesson.startTime} - {lesson.endTime}
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900">{subject?.name}</h4>
                          <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                            <span>Turma: <strong className="text-slate-700">{classGroup?.name}</strong></span>
                            <span>•</span>
                            <span>Sala: <strong className="text-slate-700">{room?.name}</strong></span>
                            <span>•</span>
                            <span className="text-[11px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">{lesson.lessonType}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                          lesson.status === 'Publicado' 
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}>
                          {lesson.status}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {nextLesson && (
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">
                  Próxima aula: <strong className="text-indigo-600 font-semibold">{nextLesson.startTime}</strong> ({subjects.find(s => s.id === nextLesson.subjectId)?.name})
                </span>
                <span className="text-slate-500 text-[11px]">
                  Solicitações pendentes: <strong>{teacherPendingRequests.length}</strong>
                </span>
              </div>
            )}
          </div>

          {/* Quick Actions & Teacher Profile Card */}
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Minha Carga Horária</h3>
              <div className="flex items-baseline justify-between mb-2">
                <span className="text-2xl font-bold text-slate-900">
                  {teacherTotalHours}h <span className="text-xs font-normal text-slate-500">atribuídas</span>
                </span>
                <span className="text-xs text-slate-500">Limite: {currentTeacher.workloadLimit}h</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                <div 
                  className="bg-indigo-600 h-2.5 rounded-full transition-all"
                  style={{ width: `${Math.min(100, (teacherTotalHours / (currentTeacher.workloadLimit || 16)) * 100)}%` }}
                ></div>
              </div>
              <p className="text-[11px] text-slate-500 mt-2">
                {teacherSchedules.length} aulas ativas distribuídas na semana.
              </p>

              <div className="mt-5 space-y-2 pt-4 border-t border-slate-100">
                <button
                  id="btn-dash-teacher-availability"
                  onClick={() => onNavigate('availability')}
                  className="w-full text-left px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium flex items-center justify-between transition-colors"
                >
                  <span>Indicar Minha Disponibilidade</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
                <button
                  id="btn-dash-teacher-request"
                  onClick={() => onNavigate('change_requests')}
                  className="w-full text-left px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span>Solicitar Ajuste de Horário</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
                {onOpenEmails && (
                  <button
                    id="btn-dash-teacher-emails"
                    onClick={onOpenEmails}
                    className="w-full text-left px-3 py-2 rounded-lg bg-indigo-50/70 hover:bg-indigo-100/80 text-indigo-700 text-xs font-medium flex items-center justify-between transition-colors cursor-pointer border border-indigo-100"
                  >
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Notificações por E-mail</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-indigo-500" />
                  </button>
                )}
              </div>
            </div>
          </div>

        </div>
      )}

      {/* TEACHER FALLBACK IF NO LINKED TEACHER RECORD */}
      {isTeacherView && !currentTeacher && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-500">
          O seu perfil docente está autenticado ({currentUser.email}), mas não possui atividades letivas associadas no momento.
        </div>
      )}

      {/* STUDENT PERSONALIZED VIEW (Filtered by selected Department, Course & Academic Year) */}
      {isStudentView && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <CalendarCheck className="w-5 h-5 text-indigo-600 shrink-0" />
              <div>
                <h2 className="font-bold text-slate-900 text-base">
                  Aulas de Hoje ({todayDay}-feira) • {studentCourse ? studentCourse.name : `Turma ${currentClassGroup?.name || 'Associada'}`}
                  {effectiveAcademicYear ? ` (${effectiveAcademicYear}.º Ano)` : ''}
                </h2>
                <p className="text-xs text-slate-500">
                  {studentDepartment ? `${studentDepartment.name} • ` : ''}Visualização do horário oficial publicado para o curso selecionado.
                </p>
              </div>
            </div>
            <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 w-fit">
              {studentSchedules.length} aulas publicadas na semana
            </span>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {studentTodayLessons.length === 0 ? (
              <div className="py-8 text-center text-slate-500 text-xs">
                Sem aulas publicadas para hoje neste curso e ano de frequência.
              </div>
            ) : (
              studentTodayLessons.map(lesson => {
                const subject = subjects.find(s => s.id === lesson.subjectId);
                const teacher = safeTeachers.find(t => t.id === lesson.teacherId);
                const room = safeRooms.find(r => r.id === lesson.roomId);
                const cls = safeClasses.find(c => c.id === lesson.classId);
                return (
                  <div key={lesson.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="px-2.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-700 font-mono text-xs font-bold shrink-0">
                        {lesson.startTime} - {lesson.endTime}
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900">{subject?.name || 'Disciplina'}</h4>
                        <div className="text-xs text-slate-500 flex items-center flex-wrap gap-2 mt-0.5">
                          {cls && <span>Turma: <strong className="text-slate-700">{cls.name}</strong></span>}
                          {cls && <span>•</span>}
                          <span>Docente: <strong className="text-slate-700">{teacher?.name || 'A designar'}</strong></span>
                          <span>•</span>
                          <span>Sala: <strong className="text-slate-700">{room?.name || '---'}</strong></span>
                          <span>•</span>
                          <span className="text-[11px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">{lesson.lessonType}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* INSTITUTIONAL KPI STATS & MANAGEMENT ANALYTICS (Exclusively for Managers - Confidentiality enforced) */}
      {isAcademicManager && (
      <>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 sm:gap-4">
        
        {/* Docentes Ativos */}
        <div 
          onClick={() => onNavigate('teachers')}
          className="bg-white p-4 rounded-xl border border-slate-200 hover:border-indigo-200 hover:shadow-sm cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-slate-500 text-xs font-medium">Docentes</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{activeTeachers.length}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Ativos no semestre</div>
        </div>

        {/* Disciplinas */}
        <div 
          onClick={() => onNavigate('subjects')}
          className="bg-white p-4 rounded-xl border border-slate-200 hover:border-indigo-200 hover:shadow-sm cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-slate-500 text-xs font-medium">Disciplinas</span>
            <BookOpen className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{activeSubjects.length}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Cadastradas</div>
        </div>

        {/* Turmas */}
        <div 
          onClick={() => onNavigate('classes')}
          className="bg-white p-4 rounded-xl border border-slate-200 hover:border-indigo-200 hover:shadow-sm cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-slate-500 text-xs font-medium">Turmas</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{activeClasses.length}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Em atividade</div>
        </div>

        {/* Salas */}
        <div 
          onClick={() => onNavigate('rooms')}
          className="bg-white p-4 rounded-xl border border-slate-200 hover:border-indigo-200 hover:shadow-sm cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-slate-500 text-xs font-medium">Salas/Labs</span>
            <School className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{activeRooms.length}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Disponíveis</div>
        </div>

        {/* Aulas Programadas */}
        <div 
          onClick={() => onNavigate('schedules')}
          className="bg-white p-4 rounded-xl border border-slate-200 hover:border-indigo-200 hover:shadow-sm cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-slate-500 text-xs font-medium">Aulas</span>
            <Calendar className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{scheduledLessons.length}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">{publishedSchedules.length} publicadas</div>
        </div>

        {/* Conflitos */}
        <div 
          onClick={() => onNavigate('conflicts')}
          className={`p-4 rounded-xl border cursor-pointer transition-all ${
            effectiveConflicts.length > 0 
              ? 'bg-rose-50/70 border-rose-200 hover:bg-rose-50' 
              : 'bg-white border-slate-200 hover:border-emerald-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold ${effectiveConflicts.length > 0 ? 'text-rose-700' : 'text-slate-500'}`}>
              Conflitos
            </span>
            <AlertTriangle className={`w-4 h-4 ${effectiveConflicts.length > 0 ? 'text-rose-600' : 'text-emerald-500'}`} />
          </div>
          <div className={`mt-2 text-2xl font-bold ${effectiveConflicts.length > 0 ? 'text-rose-700' : 'text-slate-900'}`}>
            {effectiveConflicts.length}
          </div>
          <div className={`text-[11px] mt-0.5 ${effectiveConflicts.length > 0 ? 'text-rose-600 font-medium' : 'text-slate-500'}`}>
            {effectiveConflicts.length > 0 ? 'Ação requerida' : 'Nenhum conflito'}
          </div>
        </div>

        {/* Solicitações */}
        <div 
          onClick={() => onNavigate('change_requests')}
          className="bg-white p-4 rounded-xl border border-slate-200 hover:border-amber-200 hover:shadow-sm cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-slate-500 text-xs font-medium">Solicitações</span>
            <GitPullRequest className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{pendingRequests.length}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Pendentes de aprovação</div>
        </div>

      </div>

      {/* ACTIVE CONFLICTS CALLOUT (If any detected) */}
      {effectiveConflicts.length > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 sm:p-5 shadow-2xs">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-rose-100 text-rose-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-rose-900 text-sm">
                  {effectiveConflicts.length} Conflito(s) Detectado(s) pelo Algoritmo de Validação
                </h3>
                <p className="text-xs text-rose-700 mt-0.5">
                  Conflitos de docente, sala ou capacidade violam regras de negócio (RN01-RN07) e devem ser corrigidos antes da publicação definitiva.
                </p>
                <div className="mt-3 space-y-1.5">
                  {effectiveConflicts.slice(0, 2).map(c => (
                    <div key={c.id} className="text-xs bg-white/80 rounded-md p-2 border border-rose-200/60 text-rose-800 flex items-center justify-between">
                      <span className="font-medium">
                        <strong>{c.code}:</strong> {c.description}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <button
              onClick={() => onNavigate('conflicts')}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-medium shrink-0 shadow-2xs transition-colors"
            >
              Resolver no Validador
            </button>
          </div>
        </div>
      )}

      {/* TWO COLUMN SUMMARY: ROOM USAGE & TEACHER WORKLOAD */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Salas Mais Utilizadas (PDF p. 24) */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Salas Mais Utilizadas</h3>
              <p className="text-xs text-slate-500">Ocupação semanal por espaço físico</p>
            </div>
            <button
              onClick={() => onNavigate('rooms')}
              className="text-xs text-indigo-600 hover:text-indigo-800 font-medium flex items-center gap-1"
            >
              Ver todas as salas <ChevronRightIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {topRooms.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                Nenhuma sala ou laboratório cadastrado no sistema.
              </div>
            ) : (
              topRooms.map(item => (
                <div key={item.room.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="font-medium text-slate-800">
                      {item.room.name} <span className="text-slate-400">({item.room.building} • Cap. {item.room.capacity})</span>
                    </div>
                    <span className="font-bold text-slate-700">{item.count} aulas/sem</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2">
                    <div 
                      className="bg-indigo-600 h-2 rounded-full"
                      style={{ width: `${item.percentage}%` }}
                    ></div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Docentes com Maior Carga Horária (PDF p. 24) */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Carga Horária Semanal dos Docentes</h3>
              <p className="text-xs text-slate-500">Monitorização dos limites contratuais (RN06)</p>
            </div>
            <button
              onClick={() => onNavigate('teachers')}
              className="text-xs text-indigo-600 hover:text-indigo-800 font-medium flex items-center gap-1"
            >
              Ver docentes <ChevronRightIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {teacherWorkloadList.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                Nenhum docente cadastrado no sistema.
              </div>
            ) : (
              teacherWorkloadList.map(item => (
                <div key={item.teacher.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="font-medium text-slate-800">
                      {item.teacher.name} <span className="text-slate-400">({item.teacher.category})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`font-bold ${item.isOver ? 'text-rose-600' : 'text-slate-700'}`}>
                        {item.currentHours}h / {item.maxHours}h
                      </span>
                      {item.isOver && (
                        <span className="text-[10px] px-1.5 py-0.2 bg-rose-100 text-rose-700 rounded font-bold">
                          Excedeu
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2">
                    <div 
                      className={`h-2 rounded-full ${item.isOver ? 'bg-rose-500' : 'bg-emerald-500'}`}
                      style={{ width: `${item.percentage}%` }}
                    ></div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </div>

      {/* QUICK STATUS WORKFLOW HIGHLIGHT */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs">
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Ciclo de Aprovação e Publicação de Horários (PDF Seção 15)
          </h4>
          <span className="text-xs text-indigo-600 font-medium">Fluxo Institucional SGHD</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
            <span className="text-[10px] text-slate-400 font-mono">1. Passo</span>
            <div className="text-xs font-semibold text-slate-800 mt-1">Rascunho</div>
            <p className="text-[10px] text-slate-500 mt-0.5">Elaboração inicial pelo gestor</p>
          </div>
          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200">
            <span className="text-[10px] text-amber-600 font-mono">2. Passo</span>
            <div className="text-xs font-semibold text-amber-900 mt-1">Em Validação</div>
            <p className="text-[10px] text-amber-700 mt-0.5">Verificação de conflitos RN01-RN07</p>
          </div>
          <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200">
            <span className="text-[10px] text-blue-600 font-mono">3. Passo</span>
            <div className="text-xs font-semibold text-blue-900 mt-1">Aprovado</div>
            <p className="text-[10px] text-blue-700 mt-0.5">Homologado pelo coordenador</p>
          </div>
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
            <span className="text-[10px] text-emerald-600 font-mono">4. Passo</span>
            <div className="text-xs font-semibold text-emerald-900 mt-1">Publicado</div>
            <p className="text-[10px] text-emerald-700 mt-0.5">Oficial para docentes e alunos</p>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
            <span className="text-[10px] text-slate-400 font-mono">5. Passo</span>
            <div className="text-xs font-semibold text-slate-800 mt-1">Alteração / Histórico</div>
            <p className="text-[10px] text-slate-500 mt-0.5">Solicitações com auditoria</p>
          </div>
        </div>
      </div>
      </>
      )}

      {/* DASHBOARD EXPORT MODAL FOR ACADEMIC MANAGERS */}
      <DashboardExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        currentUser={currentUser}
        teachers={safeTeachers}
        subjects={safeSubjects}
        classes={safeClasses}
        rooms={safeRooms}
        schedules={safeSchedules}
        conflicts={safeConflicts}
        changeRequests={safeChangeRequests}
        periods={safePeriods}
        onExportSuccess={() => {
          if (onExportPdfSuccess) onExportPdfSuccess();
        }}
      />

    </div>
  );
};

function ChevronRightIcon(props: { className?: string }) {
  return <ArrowRight className={props.className} />;
}
