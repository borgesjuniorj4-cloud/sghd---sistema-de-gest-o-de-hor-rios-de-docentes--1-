import { 
  User, Teacher, Department, Course, Subject, ClassGroup, 
  Room, AcademicPeriod, TeacherAvailability, ScheduleItem, 
  ChangeRequest, NotificationItem, AuditLog 
} from '../types';
import { synchronizeAcademicPeriodsWithDate } from '../utils/academicPeriodUtils';

export const INITIAL_USERS: User[] = [
  {
    id: 'usr-admin',
    username: 'admin',
    name: 'Borges Junior',
    email: 'borgesjuniorj4@gmail.com',
    role: 'admin',
    roleTitle: 'Administrador do Sistema',
    status: 'Ativo',
    password: 'admin123',
    registeredAt: '2026-01-15',
  },
  {
    id: 'usr-gestor',
    username: 'gestor',
    name: 'Ana Martins',
    email: 'gestor.horarios@instituicao.edu',
    role: 'gestor',
    roleTitle: 'Gestor de Horários',
    status: 'Ativo',
    password: 'gestor123',
    registeredAt: '2026-01-15',
  },
];

export const INITIAL_DEPARTMENTS: Department[] = [
  {
    id: 'dep-inf',
    code: 'DINF',
    name: 'Departamento de Informática',
    description: 'Ciências da Computação, Engenharia de Software e Sistemas de Informação',
    manager: '',
    director: '',
    status: 'Ativo',
  },
  {
    id: 'dep-mat',
    code: 'DMAT',
    name: 'Departamento de Matemática',
    description: 'Matemática Aplicada, Estatística, Álgebra e Análise',
    manager: '',
    director: '',
    status: 'Ativo',
  },
  {
    id: 'dep-eco',
    code: 'DECO',
    name: 'Departamento de Economia',
    description: 'Ciências Económicas, Gestão e Finanças Institucionais',
    manager: '',
    director: '',
    status: 'Ativo',
  },
  {
    id: 'dep-eng',
    code: 'DENG',
    name: 'Departamento de Engenharia',
    description: 'Engenharia Eletrotécnica, Mecânica e Automação',
    manager: '',
    director: '',
    status: 'Ativo',
  },
];

export const INITIAL_TEACHERS: Teacher[] = [];

export const INITIAL_COURSES: Course[] = [
  {
    id: 'crs-lei',
    departmentId: 'dep-inf',
    code: 'LEI',
    name: 'Licenciatura em Engenharia Informática',
    degree: 'Licenciatura',
    duration: '3 Anos',
    semesterCount: 6,
    status: 'Ativo',
  },
  {
    id: 'crs-lcc',
    departmentId: 'dep-inf',
    code: 'LCC',
    name: 'Licenciatura em Ciência de Computadores',
    degree: 'Licenciatura',
    duration: '3 Anos',
    semesterCount: 6,
    status: 'Ativo',
  },
  {
    id: 'crs-mes',
    departmentId: 'dep-inf',
    code: 'MES',
    name: 'Mestrado em Engenharia de Software',
    degree: 'Mestrado',
    duration: '2 Anos',
    semesterCount: 4,
    status: 'Ativo',
  },
  {
    id: 'crs-eco',
    departmentId: 'dep-eco',
    code: 'LECO',
    name: 'Licenciatura em Economia',
    degree: 'Licenciatura',
    duration: '3 Anos',
    semesterCount: 6,
    status: 'Ativo',
  },
  {
    id: 'crs-gestao',
    departmentId: 'dep-eco',
    code: 'LGE',
    name: 'Licenciatura em Gestão de Empresas',
    degree: 'Licenciatura',
    duration: '3 Anos',
    semesterCount: 6,
    status: 'Ativo',
  },
  {
    id: 'crs-eletro',
    departmentId: 'dep-eng',
    code: 'LEET',
    name: 'Licenciatura em Engenharia Eletrotécnica',
    degree: 'Licenciatura',
    duration: '3 Anos',
    semesterCount: 6,
    status: 'Ativo',
  },
  {
    id: 'crs-mec',
    departmentId: 'dep-eng',
    code: 'LEMEC',
    name: 'Licenciatura em Engenharia Mecânica',
    degree: 'Licenciatura',
    duration: '3 Anos',
    semesterCount: 6,
    status: 'Ativo',
  },
  {
    id: 'crs-mat',
    departmentId: 'dep-mat',
    code: 'LMA',
    name: 'Licenciatura em Matemática Aplicada',
    degree: 'Licenciatura',
    duration: '3 Anos',
    semesterCount: 6,
    status: 'Ativo',
  },
];

export const INITIAL_SUBJECTS: Subject[] = [
  {
    id: 'sub-inf101',
    courseId: 'crs-lei',
    departmentId: 'dep-inf',
    code: 'INF101',
    name: 'Programação I',
    description: 'Introdução à programação estruturada, algoritmos e boas práticas de codificação.',
    credits: 6,
    weeklyHours: 4,
    semester: 1,
    type: 'Obrigatória',
    status: 'Ativo',
  },
  {
    id: 'sub-inf102',
    courseId: 'crs-lei',
    departmentId: 'dep-inf',
    code: 'INF102',
    name: 'Base de Dados',
    description: 'Modelação relacional, álgebra relacional, linguagem SQL e integridade de dados.',
    credits: 6,
    weeklyHours: 4,
    semester: 1,
    type: 'Obrigatória',
    status: 'Ativo',
  },
  {
    id: 'sub-mat101',
    courseId: 'crs-lei',
    departmentId: 'dep-mat',
    code: 'MAT101',
    name: 'Matemática I',
    description: 'Cálculo diferencial e integral, limites, séries e sucessões reais.',
    credits: 6,
    weeklyHours: 5,
    semester: 1,
    type: 'Obrigatória',
    status: 'Ativo',
  },
  {
    id: 'sub-inf201',
    courseId: 'crs-lei',
    departmentId: 'dep-inf',
    code: 'INF201',
    name: 'Programação II',
    description: 'Programação orientada a objetos, padrões de projeto e estruturas de dados avançadas.',
    credits: 6,
    weeklyHours: 4,
    semester: 2,
    type: 'Obrigatória',
    status: 'Ativo',
  },
  {
    id: 'sub-inf204',
    courseId: 'crs-lei',
    departmentId: 'dep-inf',
    code: 'INF204',
    name: 'Redes de Computadores',
    description: 'Modelo OSI, protocolo TCP/IP, encaminhamento e protocolos de aplicação.',
    credits: 6,
    weeklyHours: 4,
    semester: 2,
    type: 'Obrigatória',
    status: 'Ativo',
  },
  {
    id: 'sub-mat202',
    courseId: 'crs-lei',
    departmentId: 'dep-mat',
    code: 'MAT202',
    name: 'Álgebra Linear',
    description: 'Matrizes, determinantes, espaços vetoriais e transformações lineares.',
    credits: 5,
    weeklyHours: 4,
    semester: 2,
    type: 'Obrigatória',
    status: 'Ativo',
  },
  {
    id: 'sub-eco101',
    courseId: 'crs-eco',
    departmentId: 'dep-eco',
    code: 'ECO101',
    name: 'Microeconomia I',
    description: 'Comportamento do consumidor, teorias da firma e equilíbrio de mercado.',
    credits: 6,
    weeklyHours: 4,
    semester: 1,
    type: 'Obrigatória',
    status: 'Ativo',
  },
  {
    id: 'sub-eco102',
    courseId: 'crs-eco',
    departmentId: 'dep-eco',
    code: 'ECO102',
    name: 'Macroeconomia I',
    description: 'Contabilidade nacional, agregados macroeconómicos e políticas monetárias.',
    credits: 6,
    weeklyHours: 4,
    semester: 1,
    type: 'Obrigatória',
    status: 'Ativo',
  },
  {
    id: 'sub-eng101',
    courseId: 'crs-eletro',
    departmentId: 'dep-eng',
    code: 'ENG101',
    name: 'Circuitos Elétricos I',
    description: 'Análise de circuitos em corrente contínua e alternada, teoremas de rede.',
    credits: 6,
    weeklyHours: 4,
    semester: 1,
    type: 'Obrigatória',
    status: 'Ativo',
  },
  {
    id: 'sub-eng102',
    courseId: 'crs-eletro',
    departmentId: 'dep-eng',
    code: 'ENG102',
    name: 'Sistemas Digitais',
    description: 'Álgebra de Boole, portas lógicas e circuitos combinatórios e sequenciais.',
    credits: 6,
    weeklyHours: 4,
    semester: 1,
    type: 'Obrigatória',
    status: 'Ativo',
  },
];

export const INITIAL_CLASSES: ClassGroup[] = [];

export const INITIAL_ROOMS: Room[] = [];

export const INITIAL_ACADEMIC_PERIODS: AcademicPeriod[] = synchronizeAcademicPeriodsWithDate([
  {
    id: 'period-2026-1',
    academicYear: '2026',
    semester: '1.º Semestre',
    startDate: '2026-03-02',
    endDate: '2026-08-07',
    isCurrent: false,
    status: 'Planeamento',
    weeksCount: 16,
    description: '1.º Semestre Lectivo (02 de Março a 07 de Agosto de 2026 • Validade: 16 Semanas)',
  },
  {
    id: 'period-2026-2',
    academicYear: '2026',
    semester: '2.º Semestre',
    startDate: '2026-09-08',
    endDate: '2026-12-18',
    isCurrent: false,
    status: 'Planeamento',
    weeksCount: 15,
    description: '2.º Semestre Lectivo (08 de Setembro a 18 de Dezembro de 2026 • Validade: 15 Semanas)',
  },
]);

export const INITIAL_PERIODS = INITIAL_ACADEMIC_PERIODS;

/**
 * Matriz Oficial de Tempos Lectivos (Universidade Licungo):
 * - Duração por aula: exatamente 45 minutos por cada aula
 * - Turno da Manhã: 07:00 às 11:45 com Intervalo de 15 min após o 3.º tempo (09:15 às 09:30)
 * - Turno da Tarde: 12:00 às 17:30 com Intervalo de 15 min após o 3.º tempo (14:15 às 14:30)
 * - Período Noturno: 18:00 às 22:00 com Intervalo de 15 min após o 3.º tempo (20:15 às 20:30)
 */
export const TIME_SLOTS = [
  // Turno da Manhã (07:00 - 11:45)
  '07:00-07:45', // 1.º Tempo (Manhã)
  '07:45-08:30', // 2.º Tempo (Manhã)
  '08:30-09:15', // 3.º Tempo (Manhã)
  // Intervalo da Manhã: 09:15 - 09:30 (15 min)
  '09:30-10:15', // 4.º Tempo (Manhã)
  '10:15-11:00', // 5.º Tempo (Manhã)
  '11:00-11:45', // 6.º Tempo (Manhã)

  // Turno da Tarde (12:00 - 17:30)
  '12:00-12:45', // 1.º Tempo (Tarde)
  '12:45-13:30', // 2.º Tempo (Tarde)
  '13:30-14:15', // 3.º Tempo (Tarde)
  // Intervalo da Tarde: 14:15 - 14:30 (15 min)
  '14:30-15:15', // 4.º Tempo (Tarde)
  '15:15-16:00', // 5.º Tempo (Tarde)
  '16:00-16:45', // 6.º Tempo (Tarde)
  '16:45-17:30', // 7.º Tempo (Tarde)

  // Período Noturno (18:00 - 22:00)
  '18:00-18:45', // 1.º Tempo (Noite)
  '18:45-19:30', // 2.º Tempo (Noite)
  '19:30-20:15', // 3.º Tempo (Noite)
  // Intervalo da Noite: 20:15 - 20:30 (15 min)
  '20:30-21:15', // 4.º Tempo (Noite)
  '21:15-22:00', // 5.º Tempo (Noite)
];

export interface SlotDetail {
  slot: string;
  shift: 'Manhã' | 'Tarde' | 'Noite';
  tempo: string;
  label: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  afterBreak?: boolean;
}

export const TIME_SLOTS_DETAILS: SlotDetail[] = [
  { slot: '07:00-07:45', shift: 'Manhã', tempo: '1.º Tempo', label: '1.º Tempo (07:00 - 07:45)', startTime: '07:00', endTime: '07:45', durationMinutes: 45 },
  { slot: '07:45-08:30', shift: 'Manhã', tempo: '2.º Tempo', label: '2.º Tempo (07:45 - 08:30)', startTime: '07:45', endTime: '08:30', durationMinutes: 45 },
  { slot: '08:30-09:15', shift: 'Manhã', tempo: '3.º Tempo', label: '3.º Tempo (08:30 - 09:15)', startTime: '08:30', endTime: '09:15', durationMinutes: 45 },
  { slot: '09:30-10:15', shift: 'Manhã', tempo: '4.º Tempo', label: '4.º Tempo (09:30 - 10:15)', startTime: '09:30', endTime: '10:15', durationMinutes: 45, afterBreak: true },
  { slot: '10:15-11:00', shift: 'Manhã', tempo: '5.º Tempo', label: '5.º Tempo (10:15 - 11:00)', startTime: '10:15', endTime: '11:00', durationMinutes: 45 },
  { slot: '11:00-11:45', shift: 'Manhã', tempo: '6.º Tempo', label: '6.º Tempo (11:00 - 11:45)', startTime: '11:00', endTime: '11:45', durationMinutes: 45 },

  { slot: '12:00-12:45', shift: 'Tarde', tempo: '1.º Tempo', label: '1.º Tempo (12:00 - 12:45)', startTime: '12:00', endTime: '12:45', durationMinutes: 45 },
  { slot: '12:45-13:30', shift: 'Tarde', tempo: '2.º Tempo', label: '2.º Tempo (12:45 - 13:30)', startTime: '12:45', endTime: '13:30', durationMinutes: 45 },
  { slot: '13:30-14:15', shift: 'Tarde', tempo: '3.º Tempo', label: '3.º Tempo (13:30 - 14:15)', startTime: '13:30', endTime: '14:15', durationMinutes: 45 },
  { slot: '14:30-15:15', shift: 'Tarde', tempo: '4.º Tempo', label: '4.º Tempo (14:30 - 15:15)', startTime: '14:30', endTime: '15:15', durationMinutes: 45, afterBreak: true },
  { slot: '15:15-16:00', shift: 'Tarde', tempo: '5.º Tempo', label: '5.º Tempo (15:15 - 16:00)', startTime: '15:15', endTime: '16:00', durationMinutes: 45 },
  { slot: '16:00-16:45', shift: 'Tarde', tempo: '6.º Tempo', label: '6.º Tempo (16:00 - 16:45)', startTime: '16:00', endTime: '16:45', durationMinutes: 45 },
  { slot: '16:45-17:30', shift: 'Tarde', tempo: '7.º Tempo', label: '7.º Tempo (16:45 - 17:30)', startTime: '16:45', endTime: '17:30', durationMinutes: 45 },

  { slot: '18:00-18:45', shift: 'Noite', tempo: '1.º Tempo', label: '1.º Tempo (18:00 - 18:45)', startTime: '18:00', endTime: '18:45', durationMinutes: 45 },
  { slot: '18:45-19:30', shift: 'Noite', tempo: '2.º Tempo', label: '2.º Tempo (18:45 - 19:30)', startTime: '18:45', endTime: '19:30', durationMinutes: 45 },
  { slot: '19:30-20:15', shift: 'Noite', tempo: '3.º Tempo', label: '3.º Tempo (19:30 - 20:15)', startTime: '19:30', endTime: '20:15', durationMinutes: 45 },
  { slot: '20:30-21:15', shift: 'Noite', tempo: '4.º Tempo', label: '4.º Tempo (20:30 - 21:15)', startTime: '20:30', endTime: '21:15', durationMinutes: 45, afterBreak: true },
  { slot: '21:15-22:00', shift: 'Noite', tempo: '5.º Tempo', label: '5.º Tempo (21:15 - 22:00)', startTime: '21:15', endTime: '22:00', durationMinutes: 45 },
];

export const MORNING_BREAK_INFO = {
  shift: 'Manhã',
  label: 'Intervalo da Manhã (15 min)',
  startTime: '09:15',
  endTime: '09:30',
  afterTempo: 3,
};

export const AFTERNOON_BREAK_INFO = {
  shift: 'Tarde',
  label: 'Intervalo da Tarde (15 min)',
  startTime: '14:15',
  endTime: '14:30',
  afterTempo: 3,
};

export const EVENING_BREAK_INFO = {
  shift: 'Noite',
  label: 'Intervalo da Noite (15 min)',
  startTime: '20:15',
  endTime: '20:30',
  afterTempo: 3,
};

export const DAYS_OF_WEEK: ('Segunda' | 'Terça' | 'Quarta' | 'Quinta' | 'Sexta')[] = [
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
];

export const INITIAL_AVAILABILITIES: TeacherAvailability[] = [];

export const INITIAL_SCHEDULES: ScheduleItem[] = [];

export const INITIAL_CHANGE_REQUESTS: ChangeRequest[] = [];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [];

export const INITIAL_AUDIT_LOGS: AuditLog[] = [];
