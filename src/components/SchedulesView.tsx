import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Calendar, Plus, Filter, Search, Sparkles, Printer, 
  AlertTriangle, CheckCircle2, ChevronRight, Edit3, Trash2, 
  Clock, School, User as UserIcon, Users, BookOpen, Layers, Check, 
  RotateCcw, Download, X, Shield, ShieldCheck, Send, Award, FileCheck, FileText
} from 'lucide-react';
import { 
  ScheduleItem, Teacher, Subject, ClassGroup, 
  Room, AcademicPeriod, DayOfWeek, UserRole, 
  ScheduleConflict, ScheduleStatus, Department, Course, User 
} from '../types';
import { DAYS_OF_WEEK, TIME_SLOTS } from '../data/initialData';
import { ScheduleModal } from './ScheduleModal';
import { AutoGenerateModal } from './AutoGenerateModal';
import { downloadSchedulePrintPdf } from '../services/schedulePrintPdfService';
import { preloadUniversityLogo } from '../services/pdfLogoService';
import { getActiveAcademicPeriod } from '../utils/academicPeriodUtils';

interface SchedulesViewProps {
  schedules: ScheduleItem[];
  teachers: Teacher[];
  subjects: Subject[];
  classes: ClassGroup[];
  rooms: Room[];
  periods: AcademicPeriod[];
  conflicts: ScheduleConflict[];
  userRole: UserRole;
  currentUserId: string;
  currentTeacherId?: string;
  currentClassId?: string;
  currentDepartmentId?: string;
  currentCourseId?: string;
  currentAcademicYear?: number;
  departments?: Department[];
  courses?: Course[];
  currentUser?: User;
  userDepartmentId?: string;
  isGlobalManager?: boolean;
  onSaveSchedule: (schedule: Partial<ScheduleItem>) => void;
  onDeleteSchedule: (id: string) => void;
  onBulkDeleteSchedules?: (ids: string[], reason?: string) => void;
  onBulkUpdateStatus: (targetStatus: ScheduleStatus, ids?: string[]) => void;
  onApplyGeneratedSchedules: (newItems: ScheduleItem[]) => void;
  availabilities: any[];
  onRequestChange?: (schedule: ScheduleItem) => void;
  onOpenTeacherPdfModal?: (teacherId?: string) => void;
}

type ViewMode = 'all' | 'teacher' | 'class' | 'room' | 'subject';
type ShiftPeriod = 'morning' | 'afternoon' | 'night';

const SHIFT_PERIOD_CONFIG: Record<ShiftPeriod, {
  id: ShiftPeriod;
  label: string;
  shortLabel: string;
  hours: string;
  upperLabel: string;
  breakNote: string;
  defaultSlot: string;
}> = {
  morning: {
    id: 'morning',
    label: 'Período da Manhã',
    shortLabel: 'Manhã',
    hours: '07:00 – 11:45',
    upperLabel: 'PERÍODO DA MANHÃ (07:00 - 11:45)',
    breakNote: 'Intervalo da Manhã: 09:15 – 09:30 (15 min após o 3.º tempo).',
    defaultSlot: '07:00-07:45',
  },
  afternoon: {
    id: 'afternoon',
    label: 'Período da Tarde',
    shortLabel: 'Tarde',
    hours: '12:00 – 17:30',
    upperLabel: 'PERÍODO DA TARDE (12:00 - 17:30)',
    breakNote: 'Intervalo da Tarde: 14:15 – 14:30 (15 min após o 3.º tempo).',
    defaultSlot: '12:00-12:45',
  },
  night: {
    id: 'night',
    label: 'Período Noturno',
    shortLabel: 'Noturno',
    hours: '18:00 – 22:00',
    upperLabel: 'PERÍODO NOTURNO (18:00 - 22:00)',
    breakNote: 'Intervalo da Noite: 20:15 – 20:30 (15 min após o 3.º tempo).',
    defaultSlot: '18:00-18:45',
  },
};

const getShiftFromStartTime = (startTime?: string): ShiftPeriod => {
  const t = (startTime || '07:00').trim();
  if (t >= '18:00') return 'night';
  if (t >= '12:00') return 'afternoon';
  return 'morning';
};

export const SchedulesView: React.FC<SchedulesViewProps> = ({
  schedules = [],
  teachers = [],
  subjects = [],
  classes = [],
  rooms = [],
  periods = [],
  conflicts = [],
  userRole,
  currentUserId,
  currentTeacherId,
  currentClassId,
  currentDepartmentId,
  currentCourseId,
  currentAcademicYear,
  departments = [],
  courses = [],
  currentUser,
  userDepartmentId,
  isGlobalManager,
  onSaveSchedule,
  onDeleteSchedule,
  onBulkDeleteSchedules,
  onBulkUpdateStatus,
  onApplyGeneratedSchedules,
  availabilities = [],
  onRequestChange,
  onOpenTeacherPdfModal,
}) => {
  const isDocente = userRole === 'docente';
  const isEstudante = userRole === 'estudante';
  const isDiretor = userRole === 'diretor';
  const isCoordenador = userRole === 'coordenador';
  const isAdmin = userRole === 'admin';

  const isGlobal = isGlobalManager ?? (userRole === 'admin' || userRole === 'gestor');
  const activeDeptId = (!isGlobal && userDepartmentId) ? userDepartmentId : undefined;
  const activeDepartment = activeDeptId ? departments.find(d => d.id === activeDeptId) : undefined;

  useEffect(() => {
    preloadUniversityLogo();
  }, []);

  // Scoped entities for the department
  const scopedCourses = useMemo(() => {
    return activeDeptId ? courses.filter(c => c.departmentId === activeDeptId) : courses;
  }, [courses, activeDeptId]);

  const scopedCourseIds = useMemo(() => new Set(scopedCourses.map(c => c.id)), [scopedCourses]);

  const scopedTeachers = useMemo(() => {
    return activeDeptId ? teachers.filter(t => t.departmentId === activeDeptId) : teachers;
  }, [teachers, activeDeptId]);

  const scopedTeacherIds = useMemo(() => new Set(scopedTeachers.map(t => t.id)), [scopedTeachers]);

  const scopedClasses = useMemo(() => {
    return activeDeptId ? classes.filter(c => scopedCourseIds.has(c.courseId)) : classes;
  }, [classes, scopedCourseIds, activeDeptId]);

  const scopedClassIds = useMemo(() => new Set(scopedClasses.map(c => c.id)), [scopedClasses]);

  const scopedSubjects = useMemo(() => {
    return activeDeptId ? subjects.filter(s => s.departmentId === activeDeptId || scopedCourseIds.has(s.courseId)) : subjects;
  }, [subjects, scopedCourseIds, activeDeptId]);

  const scopedSubjectIds = useMemo(() => new Set(scopedSubjects.map(s => s.id)), [scopedSubjects]);

  const scopedSchedules = useMemo(() => {
    if (!activeDeptId) return schedules;
    return schedules.filter(s => 
      scopedTeacherIds.has(s.teacherId) || 
      scopedClassIds.has(s.classId) || 
      scopedSubjectIds.has(s.subjectId)
    );
  }, [schedules, activeDeptId, scopedTeacherIds, scopedClassIds, scopedSubjectIds]);

  // Diretor de Departamento e Coordenador/Diretor de Curso gerem, validam e aprovam horários do seu âmbito
  const canEdit = ['admin', 'gestor', 'diretor', 'coordenador'].includes(userRole);
  const canValidate = ['admin', 'gestor', 'diretor', 'coordenador'].includes(userRole);
  const canApprove = ['admin', 'gestor', 'diretor', 'coordenador'].includes(userRole);

  // Determine initial view filter based on role
  const [viewMode, setViewMode] = useState<ViewMode>(
    isDocente ? 'teacher' : isEstudante ? 'class' : 'all'
  );

  const effectiveCourseId = currentCourseId || currentUser?.courseId;
  const effectiveAcademicYear = currentAcademicYear ?? currentUser?.academicYearNumber;
  const effectiveStudentDeptId = currentDepartmentId || currentUser?.departmentId;

  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    currentTeacherId || scopedTeachers[0]?.id || teachers[0]?.id || ''
  );
  const [selectedClassId, setSelectedClassId] = useState<string>(
    isEstudante ? 'all' : (currentClassId || scopedClasses[0]?.id || classes[0]?.id || '')
  );
  const [selectedRoomId, setSelectedRoomId] = useState<string>(rooms[0]?.id || '');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id || '');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const activePeriod = useMemo(() => getActiveAcademicPeriod(periods), [periods]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>(
    () => activePeriod?.id || ''
  );
  const prevActivePeriodIdRef = useRef<string>(activePeriod?.id || '');

  useEffect(() => {
    const nextActiveId = activePeriod?.id || '';
    if (!nextActiveId) return;
    if (
      selectedPeriodId === prevActivePeriodIdRef.current ||
      !periods.some(p => p.id === selectedPeriodId)
    ) {
      setSelectedPeriodId(nextActiveId);
    }
    prevActivePeriodIdRef.current = nextActiveId;
  }, [activePeriod?.id, periods, selectedPeriodId]);

  const [selectedShift, setSelectedShift] = useState<ShiftPeriod>(() => {
    const initialClass = classes.find(c => c.id === currentClassId);
    if (initialClass?.shift === 'Tarde') return 'afternoon';
    if (initialClass?.shift === 'Noite') return 'night';
    return 'morning';
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [displayType, setDisplayType] = useState<'grid' | 'table'>('grid');

  const visibleTimeSlots = useMemo(() => {
    if (selectedShift === 'morning') {
      return TIME_SLOTS.filter(s => s.split('-')[0] < '12:00');
    }
    if (selectedShift === 'afternoon') {
      return TIME_SLOTS.filter(s => s.split('-')[0] >= '12:00' && s.split('-')[0] < '18:00');
    }
    return TIME_SLOTS.filter(s => s.split('-')[0] >= '18:00');
  }, [selectedShift]);

  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ScheduleItem | null>(null);
  const [preselectedSlot, setPreselectedSlot] = useState<{ day: DayOfWeek; time: string } | null>(null);
  const [isAutoModalOpen, setIsAutoModalOpen] = useState(false);

  // Deletion confirmation and bulk clearing states
  const [activityToDelete, setActivityToDelete] = useState<ScheduleItem | null>(null);
  const [isClearActivitiesModalOpen, setIsClearActivitiesModalOpen] = useState(false);
  const [clearActivitiesTarget, setClearActivitiesTarget] = useState<'filtered' | 'draft' | 'all'>('filtered');

  // Fast maps
  const teacherMap = useMemo(() => new Map(teachers.map(t => [t.id, t])), [teachers]);
  const subjectMap = useMemo(() => new Map(subjects.map(s => [s.id, s])), [subjects]);
  const classMap = useMemo(() => new Map(classes.map(c => [c.id, c])), [classes]);
  const roomMap = useMemo(() => new Map(rooms.map(r => [r.id, r])), [rooms]);
  const courseMap = useMemo(() => new Map(courses.map(c => [c.id, c])), [courses]);
  const departmentMap = useMemo(() => new Map(departments.map(d => [d.id, d])), [departments]);

  const studentCourse = effectiveCourseId ? courseMap.get(effectiveCourseId) : undefined;
  const studentDepartment = (effectiveStudentDeptId ? departmentMap.get(effectiveStudentDeptId) : undefined)
    || (studentCourse ? departmentMap.get(studentCourse.departmentId) : undefined);

  const studentCourseClasses = useMemo(() => {
    if (!isEstudante || !effectiveCourseId) return scopedClasses;
    return classes.filter(c => {
      if (c.courseId !== effectiveCourseId) return false;
      if (effectiveAcademicYear && c.year !== effectiveAcademicYear) return false;
      return true;
    });
  }, [isEstudante, effectiveCourseId, effectiveAcademicYear, classes, scopedClasses]);

  // Set of schedule IDs with active conflicts
  const conflictedScheduleIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of conflicts) {
      for (const id of c.scheduleItemIds) {
        ids.add(id);
      }
    }
    return ids;
  }, [conflicts]);

  // Base filtered schedules (before shift separation, so we can count lessons per period)
  const baseFilteredSchedules = useMemo(() => {
    const defaultPeriodId = activePeriod?.id || '';
    const sourceSchedules = (!isGlobal && activeDeptId && !isDocente && !isEstudante) ? scopedSchedules : schedules;
    return sourceSchedules.filter(item => {
      if (item.status === 'Cancelado') return false;

      if (selectedPeriodId) {
        const itemPeriod = item.academicPeriodId || item.periodId || defaultPeriodId;
        if (itemPeriod && itemPeriod !== selectedPeriodId) return false;
      }

      // Role isolation: strict confidentiality - teacher only sees their own lessons, student sees published lessons for their selected course & year
      if (isDocente) {
        if (!currentTeacherId || item.teacherId !== currentTeacherId) return false;
      }
      if (isEstudante) {
        if (item.status !== 'Publicado') return false;
        if (effectiveCourseId) {
          const cls = classMap.get(item.classId);
          const sub = subjectMap.get(item.subjectId);
          const matchesCourse = cls?.courseId === effectiveCourseId || sub?.courseId === effectiveCourseId;
          if (!matchesCourse) return false;
          if (effectiveAcademicYear) {
            const matchesClassYear = cls ? cls.year === effectiveAcademicYear : false;
            const matchesSubjectYear = sub ? Math.ceil((sub.semester || 1) / 2) === effectiveAcademicYear : false;
            if (!matchesClassYear && !matchesSubjectYear) return false;
          }
        } else if (currentClassId) {
          if (item.classId !== currentClassId) return false;
        } else {
          return false;
        }
      }

      // View mode filters
      if (viewMode === 'teacher' && selectedTeacherId && item.teacherId !== selectedTeacherId) {
        return false;
      }
      if (viewMode === 'class' && selectedClassId && selectedClassId !== 'all' && item.classId !== selectedClassId) {
        return false;
      }
      if (viewMode === 'room' && selectedRoomId && item.roomId !== selectedRoomId) {
        return false;
      }
      if (viewMode === 'subject' && selectedSubjectId && item.subjectId !== selectedSubjectId) {
        return false;
      }

      // Status filter
      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }

      // Search keyword
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const teacher = teacherMap.get(item.teacherId);
        const subject = subjectMap.get(item.subjectId);
        const classGroup = classMap.get(item.classId);
        const room = roomMap.get(item.roomId);

        const match = 
          teacher?.name.toLowerCase().includes(query) ||
          teacher?.code.toLowerCase().includes(query) ||
          subject?.name.toLowerCase().includes(query) ||
          subject?.code.toLowerCase().includes(query) ||
          classGroup?.name.toLowerCase().includes(query) ||
          room?.name.toLowerCase().includes(query);

        if (!match) return false;
      }

      return true;
    });
  }, [
    schedules, scopedSchedules, isGlobal, activeDeptId, periods, selectedPeriodId, viewMode, selectedTeacherId, selectedClassId, 
    selectedRoomId, selectedSubjectId, statusFilter, searchQuery, 
    isDocente, isEstudante, currentTeacherId, currentClassId,
    effectiveCourseId, effectiveAcademicYear,
    teacherMap, subjectMap, classMap, roomMap
  ]);

  const shiftCounts = useMemo(() => {
    const counts: Record<ShiftPeriod, number> = { morning: 0, afternoon: 0, night: 0 };
    for (const item of baseFilteredSchedules) {
      counts[getShiftFromStartTime(item.startTime)] += 1;
    }
    return counts;
  }, [baseFilteredSchedules]);

  // Schedules strictly filtered by the selected period (Manhã / Tarde / Noturno)
  const filteredSchedules = useMemo(() => {
    return baseFilteredSchedules.filter(
      item => getShiftFromStartTime(item.startTime) === selectedShift
    );
  }, [baseFilteredSchedules, selectedShift]);

  const handleOpenAdd = (day?: DayOfWeek, time?: string) => {
    setEditingItem(null);
    if (day && time) {
      setPreselectedSlot({ day, time });
    } else {
      setPreselectedSlot({
        day: 'Segunda',
        time: SHIFT_PERIOD_CONFIG[selectedShift].defaultSlot,
      });
    }
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: ScheduleItem) => {
    setEditingItem(item);
    setPreselectedSlot(null);
    setIsModalOpen(true);
  };

  const getStatusBadge = (status: ScheduleStatus) => {
    switch (status) {
      case 'Publicado':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'Aprovado':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'Em validação':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'Rascunho':
        return 'bg-slate-100 text-slate-700 border-slate-200';
      default:
        return 'bg-rose-100 text-rose-800 border-rose-200';
    }
  };

  const pendingValidationCount = useMemo(() => {
    return scopedSchedules.filter(s => s.status === 'Em validação').length;
  }, [scopedSchedules]);

  const draftCount = useMemo(() => {
    return scopedSchedules.filter(s => s.status === 'Rascunho').length;
  }, [scopedSchedules]);

  const currentPeriod = useMemo(
    () => periods.find(p => p.id === selectedPeriodId) || activePeriod,
    [periods, selectedPeriodId, activePeriod]
  );

  const DAY_SHEET_LABELS: Record<DayOfWeek, string> = {
    Segunda: '2ª Feira',
    Terça: '3ª Feira',
    Quarta: '4ª Feira',
    Quinta: '5ª Feira',
    Sexta: '6ª Feira',
    Sábado: 'Sábado',
  };

  const dayColumnHeaders = useMemo(() => {
    const result: Record<DayOfWeek, string> = {
      Segunda: '2ª Feira',
      Terça: '3ª Feira',
      Quarta: '4ª Feira',
      Quinta: '5ª Feira',
      Sexta: '6ª Feira',
      Sábado: 'Sábado',
    };
    for (const day of DAYS_OF_WEEK) {
      const dayLessons = filteredSchedules.filter(s => s.dayOfWeek === day);
      const uniqueRoomIds = Array.from(new Set(dayLessons.map(s => s.roomId).filter(Boolean)));
      if (uniqueRoomIds.length === 1) {
        const rm = roomMap.get(uniqueRoomIds[0]);
        if (rm) {
          result[day] = `${DAY_SHEET_LABELS[day]} - ${rm.code || rm.name}`;
        }
      }
    }
    return result;
  }, [filteredSchedules, roomMap]);

  const sheetMetadata = useMemo(() => {
    const selectedClassObj = viewMode === 'class' && selectedClassId && selectedClassId !== 'all'
      ? classMap.get(selectedClassId)
      : undefined;
    const selectedCourseObj = studentCourse
      || (selectedClassObj ? courses.find(c => c.id === selectedClassObj.courseId) : undefined);
    const deptObj = studentDepartment
      || activeDepartment
      || (selectedCourseObj ? departments.find(d => d.id === selectedCourseObj.departmentId) : undefined);

    const departmentLine = deptObj
      ? deptObj.name
      : 'Todos os Departamentos Académicos';

    let courseLine = 'Grade Horária Geral da Instituição';
    if (isEstudante && studentCourse) {
      courseLine = `Curso de ${studentCourse.name}${effectiveAcademicYear ? ` • ${effectiveAcademicYear}.º Ano` : ''}`;
    } else if (isDocente) {
      const tch = teacherMap.get(currentTeacherId || '');
      courseLine = `Docente: ${tch?.name || currentUser?.name || 'Docente'}`;
    } else if (viewMode === 'teacher' && selectedTeacherId) {
      const tch = teacherMap.get(selectedTeacherId);
      courseLine = `Docente: ${tch?.name || 'Selecionado'}`;
    } else if (selectedCourseObj) {
      courseLine = `Curso de ${selectedCourseObj.name}${selectedClassObj ? ` • Turma ${selectedClassObj.name}` : ''}`;
    } else if (viewMode === 'room' && selectedRoomId) {
      const rm = roomMap.get(selectedRoomId);
      courseLine = `Ocupação de Sala: ${rm?.name || ''} (${rm?.code || ''})`;
    } else if (viewMode === 'subject' && selectedSubjectId) {
      const sub = subjectMap.get(selectedSubjectId);
      courseLine = `Disciplina: ${sub?.name || ''} (${sub?.code || ''})`;
    }

    const formatPtDate = (iso?: string, fallback?: string) => {
      if (!iso) return fallback || '';
      const parts = iso.split('-');
      if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
      return iso;
    };

    const startStr = formatPtDate(currentPeriod?.startDate || activePeriod.startDate);
    const endStr = formatPtDate(currentPeriod?.endDate || activePeriod.endDate);
    const roomCodes = Array.from(
      new Set(
        filteredSchedules
          .map(s => roomMap.get(s.roomId)?.code || roomMap.get(s.roomId)?.name)
          .filter(Boolean) as string[]
      )
    );
    const roomsSuffix = roomCodes.length > 0 && roomCodes.length <= 4
      ? `: ${roomCodes.join(', ')}`
      : '';

    const activeShiftMeta = SHIFT_PERIOD_CONFIG[selectedShift];
    const semesterTitle = `HORÁRIO DO ${(currentPeriod?.semester || activePeriod.semester).toUpperCase()}, ${currentPeriod?.academicYear || activePeriod.academicYear} · ${activeShiftMeta.upperLabel} - A partir de ${startStr} à ${endStr}${roomsSuffix}`;

    return {
      departmentLine,
      courseLine,
      semesterTitle,
      startStr,
      endStr,
      shiftLabel: activeShiftMeta.label,
      shiftBreakNote: activeShiftMeta.breakNote,
    };
  }, [
    viewMode, selectedClassId, selectedTeacherId, selectedRoomId, selectedSubjectId,
    studentCourse, studentDepartment, activeDepartment, effectiveAcademicYear,
    isEstudante, isDocente, currentTeacherId, currentUser, currentPeriod, selectedShift,
    courses, departments, classMap, teacherMap, roomMap, subjectMap, filteredSchedules,
  ]);

  const subjectLegendRows = useMemo(() => {
    const grouped = new Map<string, {
      key: string;
      subjectCode: string;
      subjectName: string;
      teacherName: string;
      lessonMinutes: number;
      subjectWeeklyHours?: number;
    }>();

    for (const item of filteredSchedules) {
      const sub = subjectMap.get(item.subjectId);
      const tch = teacherMap.get(item.teacherId);
      const key = `${item.subjectId}__${item.teacherId || 'none'}`;
      const [sh, sm] = (item.startTime || '07:00').split(':').map(Number);
      const [eh, em] = (item.endTime || '07:45').split(':').map(Number);
      const mins = Math.max(45, (eh * 60 + em) - (sh * 60 + sm));

      const existing = grouped.get(key);
      if (existing) {
        existing.lessonMinutes += mins;
      } else {
        grouped.set(key, {
          key,
          subjectCode: sub?.code || 'DISC',
          subjectName: sub?.name || 'Disciplina',
          teacherName: tch?.name || 'Docente a designar',
          lessonMinutes: mins,
          subjectWeeklyHours: sub?.weeklyHours,
        });
      }
    }

    return Array.from(grouped.values()).map(entry => {
      const tempos = Math.max(1, Math.round(entry.lessonMinutes / 45));
      const hoursStr = String(tempos).padStart(2, '0');
      return {
        ...entry,
        chsLabel: `${hoursStr} H/semana`,
      };
    });
  }, [filteredSchedules, subjectMap, teacherMap]);

  const handlePrintSchedule = () => {
    window.print();
  };

  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const handleDownloadSchedulePdf = async () => {
    try {
      setIsExportingPdf(true);
      await downloadSchedulePrintPdf({
        title: sheetMetadata.courseLine,
        subtitle: sheetMetadata.departmentLine,
        periodLabel: sheetMetadata.semesterTitle,
        breakNote: sheetMetadata.shiftBreakNote,
        semesterInfo: `${currentPeriod?.semester || '1.º Semestre'}: ${sheetMetadata.startStr} - ${sheetMetadata.endStr}${currentPeriod?.weeksCount ? ` (${currentPeriod.weeksCount} semanas)` : ''}`,
        schedules: filteredSchedules,
        teachers,
        subjects,
        classes,
        rooms,
        periods,
        visibleSlots: visibleTimeSlots,
        filename: isEstudante && studentCourse
          ? `horario_${studentCourse.code}_${effectiveAcademicYear || 1}ano_${selectedShift}`
          : `horario_universidade_licungo_${selectedShift}`,
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">

      {/* Top Header & Quick Actions */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs no-print">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                Módulo Principal (PDF Seções 12, 18, 19)
              </span>
              {isDiretor && (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Direção do Departamento • Gestão e Validação de Horários</span>
                </span>
              )}
              {isCoordenador && (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                  <Award className="w-3.5 h-3.5" />
                  <span>Direção de Curso • Gestão e Homologação de Horários</span>
                </span>
              )}
              <span className="text-xs text-slate-500 font-medium">
                {filteredSchedules.length} aulas exibidas
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
              {isDocente
                ? 'Meu Horário Semanal'
                : isEstudante
                ? `Horário do Curso${studentCourse ? ` • ${studentCourse.name}` : ''}${effectiveAcademicYear ? ` (${effectiveAcademicYear}.º Ano)` : ''}`
                : 'Gestão e Consulta de Horários'}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEstudante
                ? `${studentDepartment ? `${studentDepartment.name} • ` : ''}Grade oficial publicada para consulta dos estudantes.`
                : 'Grade horária interativa com validação instantânea de conflitos e fluxos de aprovação institucional.'}
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex items-center flex-wrap gap-2.5">
            
            {/* Active Print Schedule button */}
            <button
              id="btn-print-schedule"
              type="button"
              onClick={handlePrintSchedule}
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
              title="Imprimir horário diretamente"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir Horário</span>
            </button>

            {/* Export Schedule PDF button */}
            <button
              id="btn-export-schedule-pdf"
              type="button"
              disabled={isExportingPdf}
              onClick={() => void handleDownloadSchedulePdf()}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
              title="Descarregar horário em formato PDF"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              <span>{isExportingPdf ? 'A exportar...' : 'Exportar PDF'}</span>
            </button>

            {/* Teacher Schedule PDF Generation Modal (RN06 & Official Academic Print) */}
            {!isEstudante && (
              <button
                id="btn-print-teacher-schedule-pdf"
                onClick={() => {
                  const targetTeacherId = viewMode === 'teacher' ? selectedTeacherId : (currentTeacherId || teachers[0]?.id);
                  onOpenTeacherPdfModal?.(targetTeacherId);
                }}
                className="px-3 py-2 rounded-lg bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                title="Gerar e imprimir grade horária individual de docente em PDF com auditoria RN06"
              >
                <FileText className="w-3.5 h-3.5 text-indigo-600" />
                <span>Grade Individual (PDF)</span>
              </button>
            )}

            {/* Coordinator Submit Schedule to Director */}
            {isCoordenador && draftCount > 0 && (
              <button
                id="btn-coord-submit-for-validation"
                onClick={() => {
                  const draftIds = scopedSchedules.filter(s => s.status === 'Rascunho').map(s => s.id);
                  if (draftIds.length > 0) {
                    onBulkUpdateStatus('Em validação', draftIds);
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                title="Submeter propostas de horário elaboradas para validação do Diretor de Departamento"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submeter para Validação do Diretor ({draftCount})</span>
              </button>
            )}

            {/* Department Director / Course Director / Admin Validation & Publish Action */}
            {canValidate && (
              <button
                id="btn-publish-all-schedules"
                onClick={() => onBulkUpdateStatus('Publicado', isGlobal ? undefined : scopedSchedules.map(s => s.id))}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                title="Publicar todas as aulas aprovadas como horário oficial"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Publicar Horário Oficial</span>
              </button>
            )}

            {/* Smart Auto Generator Button (PDF Section 17) */}
            {canEdit && (
              <button
                id="btn-open-auto-scheduler"
                onClick={() => setIsAutoModalOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-semibold text-xs flex items-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-4 h-4 text-indigo-600" />
                <span>Otimizador Automático</span>
              </button>
            )}

            {/* Clear / Delete Activities button for Admin/Manager */}
            {canEdit && (
              <button
                id="btn-open-clear-activities"
                onClick={() => setIsClearActivitiesModalOpen(true)}
                className="px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Eliminar ou limpar actividades e aulas do horário"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                <span>Eliminar Actividades</span>
              </button>
            )}

            {/* Add Class Session Button (PDF Section 16) */}
            {canEdit && (
              <button
                id="btn-add-schedule-lesson"
                onClick={() => handleOpenAdd()}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Nova Aula</span>
              </button>
            )}

          </div>
        </div>

        {/* View Mode Tabs (PDF page 18-19) */}
        <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 md:pb-0 scrollbar-none">
            <span className="text-xs font-semibold text-slate-500 mr-1 shrink-0">Consultar:</span>
            
            {!isDocente && !isEstudante && (
              <button
                id="btn-schedule-view-all"
                onClick={() => setViewMode('all')}
                className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors shrink-0 flex items-center gap-1.5 min-h-[38px] cursor-pointer ${
                  viewMode === 'all' 
                    ? 'bg-indigo-600 text-white shadow-2xs' 
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Geral</span>
              </button>
            )}

            {!isEstudante && (
              <button
                id="btn-schedule-view-teacher"
                onClick={() => setViewMode('teacher')}
                className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors shrink-0 flex items-center gap-1.5 min-h-[38px] cursor-pointer ${
                  viewMode === 'teacher' 
                    ? 'bg-indigo-600 text-white shadow-2xs' 
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>Docente</span>
              </button>
            )}

            <button
              id="btn-schedule-view-class"
              onClick={() => setViewMode('class')}
              className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors shrink-0 flex items-center gap-1.5 min-h-[38px] cursor-pointer ${
                viewMode === 'class' 
                  ? 'bg-indigo-600 text-white shadow-2xs' 
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Turma</span>
            </button>

            {!isEstudante && (
              <>
                <button
                  id="btn-schedule-view-room"
                  onClick={() => setViewMode('room')}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors shrink-0 flex items-center gap-1.5 min-h-[38px] cursor-pointer ${
                    viewMode === 'room' 
                      ? 'bg-indigo-600 text-white shadow-2xs' 
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <School className="w-3.5 h-3.5" />
                  <span>Sala / Lab</span>
                </button>

                <button
                  id="btn-schedule-view-subject"
                  onClick={() => setViewMode('subject')}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors shrink-0 flex items-center gap-1.5 min-h-[38px] cursor-pointer ${
                    viewMode === 'subject' 
                      ? 'bg-indigo-600 text-white shadow-2xs' 
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Disciplina</span>
                </button>
              </>
            )}
          </div>

          {/* Toggle Grid / Table */}
          <div className="flex items-center gap-1 self-end md:self-auto shrink-0 bg-slate-100 p-0.5 rounded-lg">
            <button
              onClick={() => setDisplayType('grid')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                displayType === 'grid' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Grade Semanal
            </button>
            <button
              onClick={() => setDisplayType('table')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                displayType === 'table' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Lista Tabular
            </button>
          </div>

        </div>

        {/* Dynamic Filters depending on viewMode */}
        <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          
          {/* Context Selector */}
          {viewMode === 'teacher' && !isDocente && (
            <div className="bg-indigo-50/60 dark:bg-indigo-950/30 p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-900/50">
              <label className="block text-xs font-bold text-indigo-950 dark:text-indigo-200 mb-1 flex items-center gap-1.5">
                <UserIcon className="w-3.5 h-3.5 text-indigo-600" />
                <span>Docente Consultado:</span>
              </label>
              <select
                id="select-schedule-teacher"
                value={selectedTeacherId}
                onChange={e => setSelectedTeacherId(e.target.value)}
                className="w-full text-xs font-semibold rounded-lg border border-indigo-200 dark:border-indigo-800 px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 min-h-[42px]"
              >
                {scopedTeachers.map(t => (
                  <option key={t.id} value={t.id}>{t.name} ({t.code})</option>
                ))}
              </select>
            </div>
          )}

          {viewMode === 'class' && (
            <div className="bg-indigo-50/60 dark:bg-indigo-950/30 p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-900/50">
              <label className="block text-xs font-bold text-indigo-950 dark:text-indigo-200 mb-1 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-indigo-600" />
                <span>{isEstudante ? 'Turma do Curso/Ano:' : 'Turma Consultada:'}</span>
              </label>
              <select
                id="select-schedule-class"
                value={selectedClassId}
                onChange={e => {
                  const nextId = e.target.value;
                  setSelectedClassId(nextId);
                  const cls = classMap.get(nextId);
                  if (cls?.shift === 'Manhã') setSelectedShift('morning');
                  else if (cls?.shift === 'Tarde') setSelectedShift('afternoon');
                  else if (cls?.shift === 'Noite') setSelectedShift('night');
                }}
                className="w-full text-xs font-semibold rounded-lg border border-indigo-200 dark:border-indigo-800 px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 min-h-[42px]"
              >
                {isEstudante && <option value="all">Todas as turmas ({studentCourse?.code || 'Curso'} • {effectiveAcademicYear || 1}.º Ano)</option>}
                {(isEstudante ? studentCourseClasses : scopedClasses).map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          )}

          {viewMode === 'room' && (
            <div className="bg-indigo-50/60 dark:bg-indigo-950/30 p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-900/50">
              <label className="block text-xs font-bold text-indigo-950 dark:text-indigo-200 mb-1 flex items-center gap-1.5">
                <School className="w-3.5 h-3.5 text-indigo-600" />
                <span>Sala ou Laboratório:</span>
              </label>
              <select
                id="select-schedule-room"
                value={selectedRoomId}
                onChange={e => setSelectedRoomId(e.target.value)}
                className="w-full text-xs font-semibold rounded-lg border border-indigo-200 dark:border-indigo-800 px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 min-h-[42px]"
              >
                {rooms.map(r => (
                  <option key={r.id} value={r.id}>{r.name} ({r.building}, {r.capacity} lugares)</option>
                ))}
              </select>
            </div>
          )}

          {viewMode === 'subject' && (
            <div className="bg-indigo-50/60 dark:bg-indigo-950/30 p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-900/50">
              <label className="block text-xs font-bold text-indigo-950 dark:text-indigo-200 mb-1 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                <span>Disciplina Consultada:</span>
              </label>
              <select
                id="select-schedule-subject"
                value={selectedSubjectId}
                onChange={e => setSelectedSubjectId(e.target.value)}
                className="w-full text-xs font-semibold rounded-lg border border-indigo-200 dark:border-indigo-800 px-3 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 min-h-[42px]"
              >
                {scopedSubjects.map(s => (
                  <option key={s.id} value={s.id}>{s.code} - {s.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Estado do Horário */}
          {!isEstudante && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Estado:</label>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 min-h-[42px]"
              >
                <option value="all">Todos os Estados</option>
                <option value="Publicado">Publicado</option>
                <option value="Aprovado">Aprovado</option>
                <option value="Em validação">Em validação</option>
                <option value="Rascunho">Rascunho</option>
              </select>
            </div>
          )}

          {/* Período do Horário (Manhã / Tarde / Noturno separados) */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Período do Horário:</label>
            <select
              id="select-schedule-period-shift"
              value={selectedShift}
              onChange={e => setSelectedShift(e.target.value as ShiftPeriod)}
              className="w-full text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 min-h-[42px]"
            >
              <option value="morning">Período da Manhã (07:00 - 11:50)</option>
              <option value="afternoon">Período da Tarde (12:00 - 17:50)</option>
              <option value="night">Período Noturno (18:00 - 22:25)</option>
            </select>
          </div>

          {/* Semestre Lectivo */}
          {periods.length > 0 && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Semestre:</label>
              <select
                id="select-schedule-academic-period"
                value={selectedPeriodId}
                onChange={e => setSelectedPeriodId(e.target.value)}
                className="w-full text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 min-h-[42px]"
              >
                {periods.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.semester} ({p.academicYear})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Search bar */}
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Pesquisar:</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Pesquisar por docente, código, disciplina, turma ou sala..."
                className="w-full text-xs rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 bg-white text-slate-900 focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

        </div>

      </div>

      {/* Department Director & Admin Validation Control Banner */}
      {canValidate && (
        <div className="bg-[#086ea1] dark:bg-[#064e73] text-white p-5 rounded-[5px] border border-[#065780] shadow-xs no-print">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-[4px] bg-[#f6c105] text-[#111827] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-white tracking-tight">
                    Validação e Homologação Académica
                  </h3>
                  <span className="text-[11px] font-medium text-[#eaf6fc]">
                    · {isCoordenador ? 'Competência do Diretor de Curso' : 'Competência do Diretor de Departamento'}
                  </span>
                </div>
                <p className="text-xs text-[#eaf6fc] mt-1">
                  {pendingValidationCount > 0 ? (
                    <span>Existem <strong className="text-[#f6c105]">{pendingValidationCount} aula(s) submetidas</strong> aguardando validação institucional.</span>
                  ) : (
                    <span>Todas as grades horárias submetidas estão homologadas ou em planeamento preliminar.</span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-2 shrink-0">
              <button
                id="btn-validate-pending-schedules"
                onClick={() => onBulkUpdateStatus('Aprovado', isGlobal ? undefined : scopedSchedules.map(s => s.id))}
                className="px-3.5 py-2 rounded-[4px] bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                title="Validar e aprovar propostas de horário"
              >
                <Check className="w-4 h-4" />
                <span>Validar Horários ({pendingValidationCount})</span>
              </button>

              <button
                id="btn-publish-official-schedules"
                onClick={() => onBulkUpdateStatus('Publicado', isGlobal ? undefined : scopedSchedules.map(s => s.id))}
                className="px-3.5 py-2 rounded-[4px] bg-[#f6c105] hover:bg-[#e5b400] text-[#111827] font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                title="Homologar e Publicar como Horário Oficial Institucional"
              >
                <FileCheck className="w-4 h-4" />
                <span>Homologar e Publicar</span>
              </button>

              {pendingValidationCount > 0 && (
                <button
                  id="btn-request-changes-schedules"
                  onClick={() => onBulkUpdateStatus('Rascunho', isGlobal ? undefined : scopedSchedules.map(s => s.id))}
                  className="px-3 py-2 rounded-xl border border-purple-400/40 hover:bg-purple-900/40 text-purple-200 font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Devolver proposta com solicitação de revisão"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Solicitar Ajustes</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Period Selector Tabs — strictly separate schedules by Período (Manhã / Tarde / Noturno) */}
      <div className="bg-white dark:bg-slate-900 rounded-[5px] border border-[#e5e7eb] dark:border-slate-800 p-3 shadow-2xs no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-xs font-bold text-[#1f2937] dark:text-slate-200 flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0d8fd1]" />
            <span>Selecionar Período do Horário:</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 sm:max-w-2xl">
            {(['morning', 'afternoon', 'night'] as ShiftPeriod[]).map(shiftKey => {
              const cfg = SHIFT_PERIOD_CONFIG[shiftKey];
              const isActive = selectedShift === shiftKey;
              const count = shiftCounts[shiftKey];
              return (
                <button
                  key={shiftKey}
                  id={`btn-period-tab-${shiftKey}`}
                  type="button"
                  onClick={() => setSelectedShift(shiftKey)}
                  className={`px-3.5 py-2 rounded-[4px] border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    isActive
                      ? 'bg-[#0d8fd1] border-[#086ea1] text-white shadow-xs'
                      : 'bg-[#f8fafc] dark:bg-slate-800/70 border-[#d9e4ec] dark:border-slate-700 text-[#1f2937] dark:text-slate-200 hover:bg-[#eaf6fc] dark:hover:bg-slate-800 hover:border-[#0d8fd1]'
                  }`}
                >
                  <div>
                    <div className="text-[12px] font-bold leading-tight">{cfg.label}</div>
                    <div className={`text-[10.5px] tabular-nums mt-0.5 ${isActive ? 'text-[#eaf6fc]' : 'text-[#6b7280] dark:text-slate-400'}`}>
                      {cfg.hours}
                    </div>
                  </div>
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-[3px] tabular-nums shrink-0 ${
                    isActive
                      ? 'bg-[#086ea1] text-[#f6c105]'
                      : 'bg-white dark:bg-slate-900 text-[#086ea1] dark:text-[#7dd3fc] border border-[#d9e4ec] dark:border-slate-700'
                  }`}>
                    {count} {count === 1 ? 'aula' : 'aulas'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        {filteredSchedules.length === 0 && baseFilteredSchedules.length > 0 && (
          <div className="mt-2.5 pt-2 border-t border-[#e5e7eb] dark:border-slate-800 text-[11.5px] text-[#086ea1] dark:text-[#7dd3fc] flex items-center justify-between flex-wrap gap-2">
            <span>
              Não existem aulas alocadas no <strong>{SHIFT_PERIOD_CONFIG[selectedShift].label}</strong> para os filtros atuais.
            </span>
            <div className="flex items-center gap-2">
              {(['morning', 'afternoon', 'night'] as ShiftPeriod[])
                .filter(k => k !== selectedShift && shiftCounts[k] > 0)
                .map(k => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSelectedShift(k)}
                    className="px-2.5 py-1 rounded-[3px] bg-[#eaf6fc] dark:bg-slate-800 border border-[#addbf3] dark:border-slate-700 text-[#086ea1] dark:text-[#7dd3fc] font-bold text-[11px] hover:bg-[#d5edf9] cursor-pointer"
                  >
                    Ver {SHIFT_PERIOD_CONFIG[k].label} ({shiftCounts[k]})
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>

      {/* TIMETABLE WEEKLY SHEET (Official UniLicungo Format without Signatures) */}
      {displayType === 'grid' ? (
        <div className="bg-white dark:bg-slate-900 rounded-[5px] border border-[#e5e7eb] dark:border-slate-800 p-4 sm:p-6 md:p-8 shadow-[0_1px_6px_rgba(0,0,0,0.05)] print:border-0 print:shadow-none print:p-0 print-scroll-reset">
          {/* 1. Centered Institutional Header (Emblem + University + Department + Course + Period — NO signature box) */}
          <div className="text-center mb-5 space-y-1">
            <div className="flex justify-center mb-2">
              <img
                src="/ul-logo.png"
                alt="Universidade Licungo"
                referrerPolicy="no-referrer"
                className="w-16 h-16 object-contain"
              />
            </div>
            <div className="text-[13px] font-extrabold uppercase tracking-wide text-[#111827] dark:text-white">
              UNIVERSIDADE LICUNGO
            </div>
            <div className="text-[12.5px] font-bold text-[#1f2937] dark:text-slate-200">
              {sheetMetadata.departmentLine}
            </div>
            <div className="text-[12.5px] font-bold text-[#1f2937] dark:text-slate-200">
              {sheetMetadata.courseLine}
            </div>
            <div className="text-[12px] font-extrabold text-[#111827] dark:text-white pt-1 uppercase">
              {sheetMetadata.semesterTitle}
            </div>
          </div>

          {/* 2. Main Timetable Grid (Sage-green header & first time column, crisp borders) */}
          <div className="overflow-x-auto print-scroll-reset">
            <table className="w-full border-collapse border border-[#1f2937] dark:border-slate-600 min-w-[760px] print-table-fit">
              <thead>
                <tr className="bg-[#b7d49c] dark:bg-[#3f5730] text-[#111827] dark:text-[#eef8e6]">
                  <th className="py-2 px-2.5 text-center text-[12px] font-bold border border-[#1f2937] dark:border-slate-600 w-36 whitespace-nowrap">
                    Horas\dias da Semana
                  </th>
                  {DAYS_OF_WEEK.map(day => (
                    <th
                      key={day}
                      className="py-2 px-2.5 text-center text-[12px] font-bold border border-[#1f2937] dark:border-slate-600"
                    >
                      {dayColumnHeaders[day]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleTimeSlots.map(slot => {
                  const [slotStart] = slot.split('-');
                  const formattedSlot = slot.replace('-', ' – ');
                  const isMorningBreak = slot === '09:30-10:15';
                  const isAfternoonBreak = slot === '14:30-15:15';
                  const isNightBreak = slot === '20:30-21:15';

                  return (
                    <React.Fragment key={slot}>
                      {isMorningBreak && (
                        <tr className="bg-[#fdf7df] dark:bg-amber-950/40">
                          <td className="py-1 px-2 text-[11px] font-bold text-center border border-[#1f2937] dark:border-slate-600 bg-[#b7d49c]/70 dark:bg-[#3f5730]/70 text-[#111827] dark:text-[#eef8e6] tabular-nums">
                            09:15 – 09:30
                          </td>
                          <td colSpan={DAYS_OF_WEEK.length} className="py-1 px-3 text-[11px] font-bold text-[#664d03] dark:text-amber-200 text-center border border-[#1f2937] dark:border-slate-600">
                            INTERVALO DA MANHÃ (15 min após o 3.º tempo)
                          </td>
                        </tr>
                      )}

                      {isAfternoonBreak && (
                        <tr className="bg-[#fdf7df] dark:bg-amber-950/40">
                          <td className="py-1 px-2 text-[11px] font-bold text-center border border-[#1f2937] dark:border-slate-600 bg-[#b7d49c]/70 dark:bg-[#3f5730]/70 text-[#111827] dark:text-[#eef8e6] tabular-nums">
                            14:15 – 14:30
                          </td>
                          <td colSpan={DAYS_OF_WEEK.length} className="py-1 px-3 text-[11px] font-bold text-[#664d03] dark:text-amber-200 text-center border border-[#1f2937] dark:border-slate-600">
                            INTERVALO DA TARDE (15 min após o 3.º tempo)
                          </td>
                        </tr>
                      )}

                      {isNightBreak && (
                        <tr className="bg-[#fdf7df] dark:bg-amber-950/40">
                          <td className="py-1 px-2 text-[11px] font-bold text-center border border-[#1f2937] dark:border-slate-600 bg-[#b7d49c]/70 dark:bg-[#3f5730]/70 text-[#111827] dark:text-[#eef8e6] tabular-nums">
                            20:15 – 20:30
                          </td>
                          <td colSpan={DAYS_OF_WEEK.length} className="py-1 px-3 text-[11px] font-bold text-[#664d03] dark:text-amber-200 text-center border border-[#1f2937] dark:border-slate-600">
                            INTERVALO DA NOITE (15 min após o 3.º tempo)
                          </td>
                        </tr>
                      )}

                      <tr>
                        {/* Time column cell (Sage green matching image_56ef8b37.png) */}
                        <td className="py-2.5 px-2 text-[12px] font-bold text-[#111827] dark:text-[#eef8e6] bg-[#b7d49c] dark:bg-[#3f5730] border border-[#1f2937] dark:border-slate-600 text-center align-middle whitespace-nowrap tabular-nums">
                          {formattedSlot}
                        </td>

                        {/* Day cells */}
                        {DAYS_OF_WEEK.map(day => {
                          const cellLessons = filteredSchedules.filter(
                            s => s.dayOfWeek === day && (s.startTime === slotStart || (s.startTime <= slotStart && s.endTime > slotStart))
                          );

                          return (
                            <td
                              key={`${day}-${slot}`}
                              className="p-1.5 border border-[#1f2937] dark:border-slate-600 bg-white dark:bg-slate-900 text-center align-middle min-h-[46px] relative group"
                            >
                              {cellLessons.length > 0 ? (
                                <div className="space-y-1.5">
                                  {cellLessons.map(lesson => {
                                    const teacher = teacherMap.get(lesson.teacherId);
                                    const subject = subjectMap.get(lesson.subjectId);
                                    const classGroup = classMap.get(lesson.classId);
                                    const room = roomMap.get(lesson.roomId);
                                    const isConflicted = conflictedScheduleIds.has(lesson.id);

                                    return (
                                      <div
                                        key={lesson.id}
                                        className={`group/lesson relative px-1.5 py-1 rounded-[3px] transition-colors ${
                                          isConflicted
                                            ? 'bg-rose-50 text-rose-900 border border-rose-400'
                                            : lesson.status !== 'Publicado' && canEdit
                                            ? 'bg-[#fdf7df]/70 dark:bg-slate-800/70'
                                            : ''
                                        }`}
                                      >
                                        {/* Main Subject Name centered in the day cell */}
                                        <div
                                          className="text-[11.5px] font-bold text-[#111827] dark:text-white leading-snug break-words"
                                          title={`${subject?.name || 'Disciplina'}${subject?.code ? ` (${subject.code})` : ''} • ${teacher?.name || 'Docente'} • ${room?.name || ''}`}
                                        >
                                          {subject?.name || subject?.code || 'Disciplina'}
                                        </div>

                                        {/* Compact context when helpful (class/room/teacher) */}
                                        <div className="text-[10.5px] text-[#4b5563] dark:text-slate-400 leading-tight mt-0.5 truncate">
                                          {room?.code || room?.name || ''}
                                          {(viewMode === 'all' || viewMode === 'teacher' || viewMode === 'room') && classGroup
                                            ? ` · ${classGroup.code || classGroup.name}`
                                            : ''}
                                        </div>

                                        {isConflicted && (
                                          <div className="text-[9.5px] font-bold text-rose-700 mt-0.5 flex items-center justify-center gap-0.5">
                                            <AlertTriangle className="w-2.5 h-2.5" /> Conflito
                                          </div>
                                        )}

                                        {!isConflicted && lesson.status !== 'Publicado' && (
                                          <div className="text-[9.5px] font-semibold text-[#086ea1] dark:text-[#7dd3fc] no-print">
                                            {lesson.status}
                                          </div>
                                        )}

                                        {/* Interactive Actions Toolbar (hidden on print, visible on hover) */}
                                        {(canValidate || canEdit || (isDocente && onRequestChange)) && (
                                          <div className="no-print mt-1 pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-1 opacity-0 group-hover/lesson:opacity-100 focus-within:opacity-100 transition-opacity">
                                            {canValidate && lesson.status === 'Em validação' && (
                                              <>
                                                <button
                                                  onClick={() => onSaveSchedule({ id: lesson.id, status: 'Aprovado' })}
                                                  className="p-0.5 hover:bg-emerald-100 text-emerald-700 bg-emerald-50 rounded cursor-pointer"
                                                  title="Validar e Aprovar Horário"
                                                >
                                                  <Check className="w-3 h-3" />
                                                </button>
                                                <button
                                                  onClick={() => onSaveSchedule({ id: lesson.id, status: 'Rascunho' })}
                                                  className="p-0.5 hover:bg-amber-100 text-amber-700 bg-amber-50 rounded cursor-pointer"
                                                  title="Solicitar Ajustes"
                                                >
                                                  <RotateCcw className="w-3 h-3" />
                                                </button>
                                              </>
                                            )}

                                            {canEdit && (
                                              <>
                                                <button
                                                  onClick={() => handleOpenEdit(lesson)}
                                                  className="p-0.5 hover:bg-[#eaf6fc] text-[#4b5563] hover:text-[#086ea1] rounded cursor-pointer"
                                                  title="Editar aula"
                                                >
                                                  <Edit3 className="w-3 h-3" />
                                                </button>
                                                <button
                                                  id={`btn-delete-lesson-${lesson.id}`}
                                                  onClick={() => setActivityToDelete(lesson)}
                                                  className="p-0.5 hover:bg-rose-50 text-[#4b5563] hover:text-rose-600 rounded cursor-pointer"
                                                  title="Eliminar aula do horário"
                                                >
                                                  <Trash2 className="w-3 h-3" />
                                                </button>
                                              </>
                                            )}

                                            {isDocente && onRequestChange && (
                                              <button
                                                onClick={() => onRequestChange(lesson)}
                                                className="text-[10px] px-1.5 py-0.5 rounded bg-[#eaf6fc] text-[#086ea1] hover:bg-[#d5edf9] font-semibold cursor-pointer"
                                                title="Solicitar alteração de horário"
                                              >
                                                Ajuste
                                              </button>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : canEdit ? (
                                <button
                                  onClick={() => handleOpenAdd(day, slot)}
                                  className="no-print w-full h-full min-h-[38px] rounded-[3px] border border-dashed border-transparent hover:border-[#0d8fd1] hover:bg-[#eaf6fc]/50 flex items-center justify-center text-slate-300 hover:text-[#0d8fd1] transition-all opacity-0 group-hover:opacity-100 cursor-pointer"
                                  title={`Adicionar aula em ${day} às ${slot}`}
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              ) : (
                                <div className="min-h-[38px]" />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 3. Second Table: Disciplina por leccionar | Nome do Docente | CHS */}
          <div className="mt-5 overflow-x-auto print-scroll-reset">
            <table className="w-full border-collapse border border-[#1f2937] dark:border-slate-600 min-w-[640px] print-table-fit">
              <thead>
                <tr className="bg-[#b7d49c] dark:bg-[#3f5730] text-[#111827] dark:text-[#eef8e6]">
                  <th className="py-2 px-3 text-left text-[12px] font-bold border border-[#1f2937] dark:border-slate-600 w-5/12">
                    Disciplina por leccionar
                  </th>
                  <th className="py-2 px-3 text-left text-[12px] font-bold border border-[#1f2937] dark:border-slate-600 w-4/12">
                    Nome do Docente
                  </th>
                  <th className="py-2 px-3 text-center text-[12px] font-bold border border-[#1f2937] dark:border-slate-600 w-3/12">
                    CHS
                  </th>
                </tr>
              </thead>
              <tbody>
                {subjectLegendRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="py-4 px-3 text-center text-[12px] text-[#6b7280] dark:text-slate-400 border border-[#1f2937] dark:border-slate-600 bg-white dark:bg-slate-900"
                    >
                      Nenhuma disciplina alocada para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  subjectLegendRows.map(row => (
                    <tr key={row.key}>
                      <td className="py-1.5 px-3 text-[12px] text-[#111827] dark:text-slate-100 border border-[#1f2937] dark:border-slate-600 bg-white dark:bg-slate-900">
                        <span className="font-bold">{row.subjectCode}</span> – {row.subjectName}
                      </td>
                      <td className="py-1.5 px-3 text-[12px] text-[#111827] dark:text-slate-200 border border-[#1f2937] dark:border-slate-600 bg-white dark:bg-slate-900">
                        {row.teacherName}
                      </td>
                      <td className="py-1.5 px-3 text-[12px] font-semibold text-[#111827] dark:text-[#eef8e6] text-center border border-[#1f2937] dark:border-slate-600 bg-[#b7d49c] dark:bg-[#3f5730] tabular-nums">
                        {row.chsLabel}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* 4. Bottom Observation Box (NO signature blocks, as requested) */}
          <div className="mt-5 flex flex-col items-start gap-3">
            <div className="border border-[#1f2937] dark:border-slate-600 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-[11.5px] text-[#111827] dark:text-slate-200 max-w-lg leading-relaxed">
              <div className="font-bold">Observação:</div>
              <div>
                <strong>{currentPeriod?.semester || '1.º Semestre'}:</strong> {sheetMetadata.startStr} - {sheetMetadata.endStr}
                {currentPeriod?.weeksCount ? ` (Validade: ${currentPeriod.weeksCount} semanas)` : ''}
              </div>
              <div>
                <strong>Período:</strong> {sheetMetadata.shiftLabel} ({SHIFT_PERIOD_CONFIG[selectedShift].hours}) • Tempos de 45 min.
              </div>
              <div>
                <strong>{sheetMetadata.shiftBreakNote}</strong>
              </div>
            </div>
          </div>

          <div className="mt-4 text-center text-[11.5px] text-[#4b5563] dark:text-slate-400">
            Universidade Licungo • {new Date().toLocaleDateString('pt-PT', { day: '2-digit', month: 'long', year: 'numeric' })}
          </div>
        </div>
      ) : (
        // Tabular list representation
        <div className="bg-white rounded-[5px] border border-[#e5e7eb] overflow-hidden shadow-[0_1px_6px_rgba(0,0,0,0.05)]">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-[#086ea1] border-b border-[#065780] text-white font-bold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Dia / Horário</th>
                <th className="py-3 px-4">Disciplina</th>
                <th className="py-3 px-4">Docente</th>
                <th className="py-3 px-4">Turma</th>
                <th className="py-3 px-4">Sala</th>
                <th className="py-3 px-4">Tipo</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf1f5]">
              {filteredSchedules.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Nenhuma aula encontrada para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filteredSchedules.map(lesson => {
                  const teacher = teacherMap.get(lesson.teacherId);
                  const subject = subjectMap.get(lesson.subjectId);
                  const classGroup = classMap.get(lesson.classId);
                  const room = roomMap.get(lesson.roomId);
                  const isConflicted = conflictedScheduleIds.has(lesson.id);

                  return (
                    <tr key={lesson.id} className="hover:bg-[#eaf6fc]/60 dark:hover:bg-slate-800/80 transition-colors">
                      <td className="py-3 px-4 font-mono tabular-nums font-medium text-slate-800">
                        {lesson.dayOfWeek}-feira, {lesson.startTime} - {lesson.endTime}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {subject?.name} <span className="text-slate-400 font-normal">({subject?.code})</span>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {teacher?.name}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {classGroup?.name}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {room?.name} ({room?.type})
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px]">
                          {lesson.lessonType}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {isConflicted ? (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-rose-100 text-rose-800 border border-rose-200 flex items-center gap-1 w-fit">
                            <AlertTriangle className="w-3 h-3 text-rose-600" /> Conflito
                          </span>
                        ) : (
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium border ${getStatusBadge(lesson.status)}`}>
                            {lesson.status}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {/* Director Validation Actions in Table */}
                          {canValidate && lesson.status === 'Em validação' && (
                            <>
                              <button
                                onClick={() => onSaveSchedule({ id: lesson.id, status: 'Aprovado' })}
                                className="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-[11px] border border-emerald-200 flex items-center gap-1 transition-colors cursor-pointer"
                                title="Validar e Aprovar Horário"
                              >
                                <Check className="w-3 h-3" />
                                <span>Validar</span>
                              </button>
                              <button
                                onClick={() => onSaveSchedule({ id: lesson.id, status: 'Rascunho' })}
                                className="px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-700 font-medium text-[11px] border border-amber-200 flex items-center gap-1 transition-colors cursor-pointer"
                                title="Solicitar Ajustes"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Ajuste</span>
                              </button>
                            </>
                          )}

                          {canEdit && (
                            <>
                              <button
                                onClick={() => handleOpenEdit(lesson)}
                                className="p-1 hover:bg-slate-100 text-slate-500 hover:text-indigo-600 rounded transition-colors"
                                title="Editar"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                id={`btn-delete-table-lesson-${lesson.id}`}
                                onClick={() => setActivityToDelete(lesson)}
                                className="p-1 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                                title="Eliminar aula"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {isDocente && onRequestChange && (
                            <button
                              onClick={() => onRequestChange(lesson)}
                              className="text-[10px] px-2 py-1 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-medium"
                            >
                              Solicitar Ajuste
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modals */}
      <ScheduleModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={onSaveSchedule}
        onDelete={onDeleteSchedule}
        editingSchedule={editingItem}
        teachers={scopedTeachers}
        subjects={scopedSubjects}
        classes={scopedClasses}
        rooms={rooms}
        periods={periods}
        existingSchedules={schedules}
        availabilities={availabilities}
        preselectedSlot={preselectedSlot}
      />

      <AutoGenerateModal
        isOpen={isAutoModalOpen}
        onClose={() => setIsAutoModalOpen(false)}
        onApplyGenerated={onApplyGeneratedSchedules}
        subjects={scopedSubjects}
        teachers={scopedTeachers}
        classes={scopedClasses}
        rooms={rooms}
        availabilities={availabilities}
        existingSchedules={schedules}
        periodId={periods[0]?.id || ''}
      />

      {/* Single Activity Deletion Confirmation Modal */}
      {activityToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-rose-200 dark:border-rose-900/80 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 bg-gradient-to-r from-rose-900 via-rose-800 to-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                  <Trash2 className="w-4 h-4 text-rose-300" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">Eliminar Actividade da Grade</h3>
                  <p className="text-[11px] text-rose-200">Confirmação administrativa</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivityToDelete(null)}
                className="p-1 rounded-lg text-rose-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
                <div className="font-bold text-slate-900 dark:text-white text-sm">
                  {subjectMap.get(activityToDelete.subjectId)?.name || 'Disciplina'}
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  Turma: <strong className="text-slate-800 dark:text-slate-100">{classMap.get(activityToDelete.classId)?.name}</strong>
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  Docente: <strong className="text-slate-800 dark:text-slate-100">{teacherMap.get(activityToDelete.teacherId)?.name}</strong>
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  Espaço: <strong className="text-slate-800 dark:text-slate-100">{roomMap.get(activityToDelete.roomId)?.name}</strong>
                </div>
                <div className="text-indigo-600 dark:text-indigo-400 font-semibold pt-1">
                  {activityToDelete.dayOfWeek}-feira • {activityToDelete.startTime} às {activityToDelete.endTime} ({activityToDelete.lessonType})
                </div>
              </div>

              <div className="p-3 bg-rose-50/70 dark:bg-rose-950/30 rounded-xl border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-300">
                Tem a certeza de que deseja eliminar esta aula? O horário será liberado imediatamente para o docente, turma e sala.
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setActivityToDelete(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer min-h-[36px]"
                >
                  Cancelar
                </button>
                <button
                  id="btn-confirm-delete-activity-single"
                  type="button"
                  onClick={() => {
                    onDeleteSchedule(activityToDelete.id);
                    setActivityToDelete(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer shadow-xs min-h-[36px] flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Sim, Eliminar Aula</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Activities Modal */}
      {isClearActivitiesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-rose-200 dark:border-rose-900/80 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-5 bg-gradient-to-r from-rose-900 via-rose-800 to-slate-900 text-white flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
                  <Trash2 className="w-5 h-5 text-rose-300" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white">Eliminar Actividades da Grade</h3>
                  <p className="text-xs text-rose-200">Gestão de limpeza e exclusão em lote</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsClearActivitiesModalOpen(false)}
                className="p-1.5 rounded-lg text-rose-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Selecione o escopo das actividades/aulas que deseja eliminar da grade institucional:
              </p>

              <div className="space-y-2 text-xs">
                {/* Option 1: Filtered */}
                <label className={`flex items-start gap-3 p-3.5 rounded-xl border transition-all cursor-pointer ${
                  clearActivitiesTarget === 'filtered' 
                    ? 'border-rose-500 bg-rose-50/60 dark:bg-rose-950/40 text-slate-900 dark:text-white' 
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}>
                  <input
                    type="radio"
                    name="clearScope"
                    value="filtered"
                    checked={clearActivitiesTarget === 'filtered'}
                    onChange={() => setClearActivitiesTarget('filtered')}
                    className="mt-0.5 text-rose-600 focus:ring-rose-500"
                  />
                  <div>
                    <span className="font-bold">
                      Apenas as actividades visíveis no filtro atual ({filteredSchedules.length} aulas)
                    </span>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Elimina somente as aulas correspondentes ao filtro ativo ({viewMode === 'all' ? 'Todas' : viewMode}: {searchQuery ? `"${searchQuery}"` : 'filtro selecionado'}).
                    </p>
                  </div>
                </label>

                {/* Option 2: Drafts only */}
                {(() => {
                  const scopedDraftCount = scopedSchedules.filter(s => s.status === 'Rascunho').length;
                  return (
                    <label className={`flex items-start gap-3 p-3.5 rounded-xl border transition-all cursor-pointer ${
                      clearActivitiesTarget === 'draft' 
                        ? 'border-rose-500 bg-rose-50/60 dark:bg-rose-950/40 text-slate-900 dark:text-white' 
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}>
                      <input
                        type="radio"
                        name="clearScope"
                        value="draft"
                        checked={clearActivitiesTarget === 'draft'}
                        onChange={() => setClearActivitiesTarget('draft')}
                        className="mt-0.5 text-rose-600 focus:ring-rose-500"
                      />
                      <div>
                        <span className="font-bold">
                          Todas as actividades em Rascunho ({scopedDraftCount} aulas)
                        </span>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Remove todas as aulas ainda não aprovadas ou publicadas, mantendo o horário oficial intacto.
                        </p>
                      </div>
                    </label>
                  );
                })()}

                {/* Option 3: All in semester */}
                <label className={`flex items-start gap-3 p-3.5 rounded-xl border transition-all cursor-pointer ${
                  clearActivitiesTarget === 'all' 
                    ? 'border-rose-500 bg-rose-50/60 dark:bg-rose-950/40 text-slate-900 dark:text-white' 
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}>
                  <input
                    type="radio"
                    name="clearScope"
                    value="all"
                    checked={clearActivitiesTarget === 'all'}
                    onChange={() => setClearActivitiesTarget('all')}
                    className="mt-0.5 text-rose-600 focus:ring-rose-500"
                  />
                  <div>
                    <span className="font-bold text-rose-700 dark:text-rose-400">
                      Todas as actividades da grade ({scopedSchedules.length} aulas)
                    </span>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Limpeza completa da grade de horários para reconfiguração geral.
                    </p>
                  </div>
                </label>
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Esta operação requer privilégios de Gestão Académica e será registada na trilha de auditoria.
                </span>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsClearActivitiesModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer min-h-[38px]"
                >
                  Cancelar
                </button>
                <button
                  id="btn-confirm-bulk-clear-activities"
                  type="button"
                  onClick={() => {
                    let idsToRemove: string[] = [];
                    let reason = '';
                    if (clearActivitiesTarget === 'filtered') {
                      idsToRemove = filteredSchedules.map(s => s.id);
                      reason = `Eliminação das ${idsToRemove.length} actividades filtradas (${viewMode})`;
                    } else if (clearActivitiesTarget === 'draft') {
                      idsToRemove = scopedSchedules.filter(s => s.status === 'Rascunho').map(s => s.id);
                      reason = `Eliminação em lote de ${idsToRemove.length} actividades em Rascunho`;
                    } else {
                      idsToRemove = scopedSchedules.map(s => s.id);
                      reason = `Limpeza geral de todas as ${idsToRemove.length} actividades do horário`;
                    }

                    if (idsToRemove.length > 0) {
                      if (onBulkDeleteSchedules) {
                        onBulkDeleteSchedules(idsToRemove, reason);
                      } else {
                        idsToRemove.forEach(id => onDeleteSchedule(id));
                      }
                    }
                    setIsClearActivitiesModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer shadow-xs min-h-[38px] flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Confirmar Eliminação Selecionada</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
