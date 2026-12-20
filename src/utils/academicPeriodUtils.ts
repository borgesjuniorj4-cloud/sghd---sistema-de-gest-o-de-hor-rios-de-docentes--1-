import { AcademicPeriod } from '../types';

export function getLocalTodayIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildStandardYearPeriods(year: number): AcademicPeriod[] {
  const yStr = String(year);
  return [
    {
      id: `period-${year}-1`,
      academicYear: yStr,
      semester: '1.º Semestre',
      startDate: `${yStr}-03-02`,
      endDate: `${yStr}-08-07`,
      isCurrent: false,
      status: 'Planeamento',
      weeksCount: 16,
      description: `1.º Semestre Lectivo (02 de Março a 07 de Agosto de ${yStr} • Validade: 16 Semanas)`,
    },
    {
      id: `period-${year}-2`,
      academicYear: yStr,
      semester: '2.º Semestre',
      startDate: `${yStr}-09-08`,
      endDate: `${yStr}-12-18`,
      isCurrent: false,
      status: 'Planeamento',
      weeksCount: 15,
      description: `2.º Semestre Lectivo (08 de Setembro a 18 de Dezembro de ${yStr} • Validade: 15 Semanas)`,
    },
  ];
}

function sortPeriodsChronologically(list: AcademicPeriod[]): AcademicPeriod[] {
  return [...list].sort((a, b) => {
    const startCmp = (a.startDate || '').localeCompare(b.startDate || '');
    if (startCmp !== 0) return startCmp;
    const yearCmp = (a.academicYear || '').localeCompare(b.academicYear || '');
    if (yearCmp !== 0) return yearCmp;
    return (a.semester || '').localeCompare(b.semester || '');
  });
}

function periodsEqual(a: AcademicPeriod[], b: AcademicPeriod[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const p1 = a[i];
    const p2 = b[i];
    if (
      p1.id !== p2.id ||
      p1.academicYear !== p2.academicYear ||
      p1.semester !== p2.semester ||
      p1.startDate !== p2.startDate ||
      p1.endDate !== p2.endDate ||
      p1.isCurrent !== p2.isCurrent ||
      p1.status !== p2.status ||
      p1.weeksCount !== p2.weeksCount ||
      (p1.description || '') !== (p2.description || '')
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Automatically ensures the calendar contains the relevant academic year semesters
 * and switches the active (isCurrent) period and period statuses according to today's date.
 * Returns the original array reference when already synchronized.
 */
export function synchronizeAcademicPeriodsWithDate(
  periods: AcademicPeriod[],
  referenceDateIso?: string,
  forceDateSync = false
): AcademicPeriod[] {
  const today = referenceDateIso || getLocalTodayIsoDate();
  const parsedYear = Number(today.slice(0, 4));
  const currentYear = Number.isFinite(parsedYear) && parsedYear >= 2020 ? parsedYear : new Date().getFullYear();

  const byId = new Map<string, AcademicPeriod>();
  for (const p of periods) {
    if (!p || !p.id) continue;
    // Normalize 2026 baseline calendar boundaries if legacy placeholder dates exist
    if (p.id === 'period-2026-1' && (p.startDate !== '2026-03-02' || p.endDate !== '2026-08-07')) {
      byId.set(p.id, {
        ...p,
        academicYear: '2026',
        semester: '1.º Semestre',
        startDate: '2026-03-02',
        endDate: '2026-08-07',
        weeksCount: p.weeksCount || 16,
        description: p.description || '1.º Semestre Lectivo (02 de Março a 07 de Agosto de 2026 • Validade: 16 Semanas)',
      });
    } else if (p.id === 'period-2026-2' && (p.startDate !== '2026-09-08' || p.endDate !== '2026-12-18')) {
      byId.set(p.id, {
        ...p,
        academicYear: '2026',
        semester: '2.º Semestre',
        startDate: '2026-09-08',
        endDate: '2026-12-18',
        weeksCount: p.weeksCount || 15,
        description: p.description || '2.º Semestre Lectivo (08 de Setembro a 18 de Dezembro de 2026 • Validade: 15 Semanas)',
      });
    } else {
      byId.set(p.id, p);
    }
  }

  const ensureYear = (yr: number) => {
    for (const template of buildStandardYearPeriods(yr)) {
      if (!byId.has(template.id)) {
        const sameYearSemesterExists = Array.from(byId.values()).some(
          p => p.academicYear === template.academicYear && p.semester === template.semester
        );
        if (!sameYearSemesterExists) {
          byId.set(template.id, template);
        }
      }
    }
  };

  // Always ensure the current calendar year exists
  ensureYear(currentYear);
  // If we are already past the end of the 2.º Semestre (Dec 18), pre-provision next academic year automatically
  if (today > `${currentYear}-12-18`) {
    ensureYear(currentYear + 1);
  }

  const sorted = sortPeriodsChronologically(Array.from(byId.values()));

  // Pick the active period by current date:
  // 1. Any period whose date interval includes today (preferring latest startDate if overlapping)
  const coveringToday = sorted.filter(
    p => p.startDate && p.endDate && p.startDate <= today && today <= p.endDate
  );
  let dateActivePeriod: AcademicPeriod | undefined =
    coveringToday.length > 0 ? coveringToday[coveringToday.length - 1] : undefined;

  // 2. If in inter-semester recess, choose the earliest upcoming period
  if (!dateActivePeriod) {
    dateActivePeriod = sorted.find(p => p.startDate && p.startDate > today);
  }

  // 3. Fallback to the most recent ended period
  if (!dateActivePeriod && sorted.length > 0) {
    dateActivePeriod = sorted[sorted.length - 1];
  }

  const existingPeriodIds = new Set(periods.map(p => p.id));
  const storedCurrentPeriods = sorted.filter(p => existingPeriodIds.has(p.id) && p.isCurrent);
  const preserveStoredCurrent = !forceDateSync && storedCurrentPeriods.length === 1;
  const activeId = preserveStoredCurrent ? storedCurrentPeriods[0].id : dateActivePeriod?.id;
  const validStatuses = new Set<AcademicPeriod['status']>(['Ativo', 'Planeamento', 'Encerrado']);

  const synchronized: AcademicPeriod[] = sorted.map(p => {
    const isCurrent = p.id === activeId;
    const isNewPeriod = !existingPeriodIds.has(p.id);
    const hasValidStatus = validStatuses.has(p.status);

    let status: AcademicPeriod['status'];
    if (hasValidStatus && !isNewPeriod && preserveStoredCurrent) {
      status = p.status;
    } else if (p.endDate && today > p.endDate) {
      status = isCurrent ? 'Ativo' : 'Encerrado';
    } else if (isCurrent || (p.startDate && p.endDate && p.startDate <= today && today <= p.endDate)) {
      status = 'Ativo';
    } else {
      status = 'Planeamento';
    }

    const weeksCount = p.weeksCount ?? (p.semester.includes('1') ? 16 : 15);
    return {
      ...p,
      weeksCount,
      isCurrent,
      status,
    };
  });

  if (periodsEqual(periods, synchronized)) {
    return periods;
  }
  return synchronized;
}

export function getActiveAcademicPeriod(
  periods: AcademicPeriod[],
  referenceDateIso?: string
): AcademicPeriod {
  if (periods.length === 0) {
    const synced = synchronizeAcademicPeriodsWithDate([], referenceDateIso);
    return synced.find(p => p.isCurrent) || synced[0];
  }
  const explicitCurrent = periods.find(p => p.isCurrent);
  if (explicitCurrent) return explicitCurrent;
  const today = referenceDateIso || getLocalTodayIsoDate();
  const byDate = periods.find(p => p.startDate && p.endDate && p.startDate <= today && today <= p.endDate);
  if (byDate) return byDate;
  return periods.find(p => p.status === 'Ativo') || periods[0];
}
