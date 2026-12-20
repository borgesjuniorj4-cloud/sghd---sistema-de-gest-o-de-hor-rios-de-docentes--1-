import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    username: text('username'),
    name: text('name').notNull(),
    email: text('email').notNull(),
    role: text('role').notNull(),
    roleTitle: text('role_title').notNull().default(''),
    status: text('status').notNull().default('Ativo'),
    passwordHash: text('password_hash'),
    birthDate: text('birth_date'),
    registeredAt: text('registered_at'),
    avatarUrl: text('avatar_url'),
    teacherId: text('teacher_id'),
    classId: text('class_id'),
    departmentId: text('department_id'),
    courseId: text('course_id'),
    academicYearNumber: integer('academic_year_number'),
    appointedBy: text('appointed_by'),
    appointedAt: text('appointed_at'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_users_email').on(table.email),
    index('idx_users_username').on(table.username),
    index('idx_users_role').on(table.role),
  ]
);

export const departments = pgTable('departments', {
  id: text('id').primaryKey(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  description: text('description').default(''),
  manager: text('manager').notNull().default(''),
  director: text('director'),
  directorId: text('director_id'),
  directorEmail: text('director_email'),
  appointedBy: text('appointed_by'),
  appointedAt: text('appointed_at'),
  status: text('status').notNull().default('Ativo'),
});

export const teachers = pgTable(
  'teachers',
  {
    id: text('id').primaryKey(),
    userId: text('user_id'),
    code: text('code').notNull(),
    name: text('name').notNull(),
    gender: text('gender').notNull().default('Masculino'),
    birthDate: text('birth_date').notNull().default(''),
    email: text('email').notNull().default(''),
    phone: text('phone').notNull().default(''),
    departmentId: text('department_id').notNull(),
    category: text('category').notNull().default('Docente'),
    specialization: text('specialization').notNull().default(''),
    contractType: text('contract_type').notNull().default('Tempo Integral'),
    workloadLimit: integer('workload_limit').notNull().default(16),
    currentWorkload: doublePrecision('current_workload').notNull().default(0),
    status: text('status').notNull().default('Ativo'),
    entryDate: text('entry_date').notNull().default(''),
    notes: text('notes'),
  },
  (table) => [index('idx_teachers_dept').on(table.departmentId)]
);

export const courses = pgTable(
  'courses',
  {
    id: text('id').primaryKey(),
    departmentId: text('department_id').notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    degree: text('degree').notNull().default('Licenciatura'),
    duration: text('duration').notNull().default('4 Anos'),
    semesterCount: integer('semester_count').notNull().default(8),
    coordinator: text('coordinator'),
    coordinatorId: text('coordinator_id'),
    coordinatorEmail: text('coordinator_email'),
    appointedBy: text('appointed_by'),
    appointedAt: text('appointed_at'),
    status: text('status').notNull().default('Ativo'),
  },
  (table) => [index('idx_courses_dept').on(table.departmentId)]
);

export const subjects = pgTable(
  'subjects',
  {
    id: text('id').primaryKey(),
    courseId: text('course_id').notNull(),
    departmentId: text('department_id').notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description').default(''),
    credits: integer('credits').notNull().default(4),
    weeklyHours: integer('weekly_hours').notNull().default(4),
    semester: integer('semester').notNull().default(1),
    type: text('type').notNull().default('Obrigatória'),
    status: text('status').notNull().default('Ativo'),
  },
  (table) => [index('idx_subjects_course').on(table.courseId)]
);

export const classGroups = pgTable(
  'class_groups',
  {
    id: text('id').primaryKey(),
    courseId: text('course_id').notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    year: integer('year').notNull().default(1),
    semester: integer('semester').notNull().default(1),
    shift: text('shift').notNull().default('Manhã'),
    studentCount: integer('student_count').notNull().default(30),
    status: text('status').notNull().default('Ativo'),
  },
  (table) => [index('idx_classes_course').on(table.courseId)]
);

export const rooms = pgTable('rooms', {
  id: text('id').primaryKey(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  building: text('building').notNull().default(''),
  floor: text('floor').notNull().default(''),
  capacity: integer('capacity').notNull().default(40),
  type: text('type').notNull().default('Sala normal'),
  equipment: jsonb('equipment').$type<string[]>().notNull().default([]),
  status: text('status').notNull().default('Disponível'),
});

export const academicPeriods = pgTable('academic_periods', {
  id: text('id').primaryKey(),
  academicYear: text('academic_year').notNull(),
  semester: text('semester').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  isCurrent: boolean('is_current').notNull().default(false),
  status: text('status').notNull().default('Ativo'),
  weeksCount: integer('weeks_count'),
  description: text('description'),
});

export const teacherAvailabilities = pgTable(
  'teacher_availabilities',
  {
    id: text('id').primaryKey(),
    teacherId: text('teacher_id').notNull(),
    dayOfWeek: text('day_of_week').notNull(),
    timeSlot: text('time_slot').notNull(),
    status: text('status').notNull().default('Disponível'),
  },
  (table) => [index('idx_avail_teacher').on(table.teacherId)]
);

export const schedules = pgTable(
  'schedules',
  {
    id: text('id').primaryKey(),
    academicPeriodId: text('academic_period_id').notNull(),
    periodId: text('period_id'),
    teacherId: text('teacher_id').notNull(),
    subjectId: text('subject_id').notNull(),
    classId: text('class_id').notNull(),
    roomId: text('room_id').notNull(),
    dayOfWeek: text('day_of_week').notNull(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    lessonType: text('lesson_type').notNull().default('Teórica'),
    notes: text('notes'),
    status: text('status').notNull().default('Rascunho'),
    createdAt: text('created_at').notNull().default(''),
    updatedAt: text('updated_at').notNull().default(''),
  },
  (table) => [
    index('idx_sched_period').on(table.academicPeriodId),
    index('idx_sched_teacher').on(table.teacherId),
    index('idx_sched_class').on(table.classId),
    index('idx_sched_room').on(table.roomId),
  ]
);

export const changeRequests = pgTable('change_requests', {
  id: text('id').primaryKey(),
  scheduleId: text('schedule_id').notNull(),
  requestedByUserId: text('requested_by_user_id').notNull(),
  requestedByName: text('requested_by_name').notNull(),
  teacherId: text('teacher_id').notNull(),
  currentScheduleInfo: jsonb('current_schedule_info').notNull().default({}),
  newDayOfWeek: text('new_day_of_week').notNull(),
  newStartTime: text('new_start_time').notNull(),
  newEndTime: text('new_end_time').notNull(),
  newRoomId: text('new_room_id'),
  reason: text('reason').notNull().default(''),
  status: text('status').notNull().default('Pendente'),
  reviewedBy: text('reviewed_by'),
  reviewComment: text('review_comment'),
  createdAt: text('created_at').notNull().default(''),
  reviewedAt: text('reviewed_at'),
});

export const notifications = pgTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('info'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: text('created_at').notNull().default(''),
});

export const auditLogs = pgTable('audit_logs', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  userName: text('user_name').notNull(),
  userRole: text('user_role').notNull(),
  action: text('action').notNull(),
  entity: text('entity'),
  entityType: text('entity_type'),
  entityId: text('entity_id').notNull(),
  details: text('details'),
  oldData: text('old_data'),
  newData: text('new_data'),
  previousValues: jsonb('previous_values'),
  newValues: jsonb('new_values'),
  timestamp: text('timestamp').notNull().default(''),
});
