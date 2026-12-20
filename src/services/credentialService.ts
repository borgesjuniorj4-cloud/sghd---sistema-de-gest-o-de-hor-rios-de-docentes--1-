import { User, UserRole } from '../types';

export const ROLE_USERNAME_PREFIXES: Partial<Record<UserRole, string>> = {
  diretor: '00.0000.0000',
  coordenador: '10.1000.0000',
  docente: '90.0000.0000',
};

export function getRoleUsernamePrefix(role: UserRole): string | null {
  return ROLE_USERNAME_PREFIXES[role] || null;
}

export function generateInstitutionalUsername(
  role: UserRole,
  existingUsers: User[] = [],
  excludeUserId?: string
): string {
  const prefix = getRoleUsernamePrefix(role);
  if (!prefix) return '';

  const usedUsernames = new Set(
    existingUsers
      .filter(u => u && u.id !== excludeUserId && u.username)
      .map(u => String(u.username).trim().toLowerCase())
  );

  let maxSeq = 0;
  for (const u of existingUsers) {
    if (!u || u.id === excludeUserId || !u.username) continue;
    const uname = String(u.username).trim();
    if (uname.startsWith(prefix)) {
      const tail = uname.slice(prefix.length).replace(/\D/g, '');
      const seq = tail ? parseInt(tail, 10) : 0;
      if (!Number.isNaN(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  let nextSeq = maxSeq + 1;
  let candidate = `${prefix}${nextSeq}`;
  while (usedUsernames.has(candidate.toLowerCase())) {
    nextSeq += 1;
    candidate = `${prefix}${nextSeq}`;
  }

  return candidate;
}

export function validateRoleUsername(role: UserRole, username?: string): string | null {
  const prefix = getRoleUsernamePrefix(role);
  if (!prefix) return null;

  const trimmed = (username || '').trim();
  if (!trimmed) {
    return `O nome de utilizador (usuário) é obrigatório e deve começar com "${prefix}".`;
  }
  if (!trimmed.startsWith(prefix)) {
    const roleLabel =
      role === 'diretor'
        ? 'Diretores de Departamento'
        : role === 'coordenador'
          ? 'Coordenadores de Curso'
          : 'Docentes';
    return `O usuário para ${roleLabel} deve começar com "${prefix}".`;
  }
  return null;
}

/**
 * Formats an ISO date (YYYY-MM-DD...) into DDMMYYYY password string (e.g. 1990-05-14 -> 14051990).
 */
export function formatDateAsPassword(dateIso?: string): string {
  if (!dateIso) return '';
  const match = String(dateIso).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '';
  const [, year, month, day] = match;
  return `${day}${month}${year}`;
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Generates an automatic password from the user's birth date when provided,
 * or falls back to their system registration date (YYYY-MM-DD -> DDMMYYYY).
 */
export function generatePasswordFromDates(
  birthDate?: string,
  registrationDate?: string,
  preferSource?: 'birthDate' | 'registeredAt'
): {
  password: string;
  source: 'birthDate' | 'registeredAt';
  usedDate: string;
} {
  const todayIso = getTodayIsoDate();
  const cleanBirth = (birthDate || '').trim();
  const cleanReg = (registrationDate || '').trim() || todayIso;

  const birthPwd = formatDateAsPassword(cleanBirth);
  const regPwd = formatDateAsPassword(cleanReg) || formatDateAsPassword(todayIso);

  if (preferSource === 'registeredAt') {
    return {
      password: regPwd,
      source: 'registeredAt',
      usedDate: cleanReg.slice(0, 10),
    };
  }

  if (birthPwd) {
    return {
      password: birthPwd,
      source: 'birthDate',
      usedDate: cleanBirth.slice(0, 10),
    };
  }

  return {
    password: regPwd,
    source: 'registeredAt',
    usedDate: cleanReg.slice(0, 10),
  };
}

/**
 * Fixed 45-minute lesson time helpers
 */
export const LESSON_DURATION_MINUTES = 45;

export function addMinutesToTime(timeStr: string, minutesToAdd: number): string {
  const [h, m] = timeStr.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
  const total = h * 60 + m + minutesToAdd;
  const hh = String(Math.floor(total / 60) % 24).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getLessonDurationMinutes(startTime: string, endTime: string): number {
  const [sh, sm] = (startTime || '00:00').split(':').map(Number);
  const [eh, em] = (endTime || '00:00').split(':').map(Number);
  if (Number.isNaN(sh) || Number.isNaN(sm) || Number.isNaN(eh) || Number.isNaN(em)) return 0;
  return (eh * 60 + em) - (sh * 60 + sm);
}
