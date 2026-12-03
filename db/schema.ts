import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
export const academySessions = sqliteTable('academy_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: text('user_id').notNull(),
  expiresAt: integer('expires_at').notNull(),
}, table => [index('academy_sessions_user_idx').on(table.userId), index('academy_sessions_expiry_idx').on(table.expiresAt)]);

export const academyAuthLimits = sqliteTable('academy_auth_limits', {
  bucket: text('bucket').primaryKey(),
  attempts: integer('attempts').notNull(),
  expiresAt: integer('expires_at').notNull(),
}, table => [index('academy_auth_limits_expiry_idx').on(table.expiresAt)]);

export const academyAudit = sqliteTable('academy_audit', {
  id: text('id').primaryKey(),
  actorId: text('actor_id').notNull(),
  action: text('action').notNull(),
  occurredAt: text('occurred_at').notNull(),
}, table => [index('academy_audit_date_idx').on(table.occurredAt)]);
export const myediState = sqliteTable('myedi_state', {
  ownerId: text('owner_id').primaryKey(),
  document: text('document').notNull(),
  revision: integer('revision').notNull().default(0),
  updatedAt: text('updated_at').notNull(),
});
export const myidLegacySession = sqliteTable('myid_legacy_session', {
  ownerId: text('owner_id').primaryKey(),
  sealed: text('sealed').notNull(),
  expiresAt: integer('expires_at').notNull(),
  lockedUntil: integer('locked_until').notNull().default(0),
  failures: integer('failures').notNull().default(0),
  retryAt: integer('retry_at').notNull().default(0),
  updatedAt: text('updated_at').notNull(),
});

export const academyUsers = sqliteTable('academy_users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role', { enum: ['admin', 'teacher', 'student'] }).notNull(),
  passwordHash: text('password_hash'),
  avatarUrl: text('avatar_url'),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
});

export const academyStudentRecords = sqliteTable('academy_student_records', {
  studentId: text('student_id').primaryKey().references(() => academyUsers.id, { onDelete: 'cascade' }),
  details: text('details').notNull().default('{}'),
  revision: integer('revision').notNull().default(1),
  updatedAt: text('updated_at').notNull(),
});

export const academyTeacherRecords = sqliteTable('academy_teacher_records', {
  teacherId: text('teacher_id').primaryKey().references(() => academyUsers.id, { onDelete: 'cascade' }),
  details: text('details').notNull().default('{}'),
  revision: integer('revision').notNull().default(1),
  updatedAt: text('updated_at').notNull(),
});

export const academyCourses = sqliteTable('academy_courses', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  programId: text('program_id'),
  courseTemplateId: text('course_template_id'),
  planningId: text('planning_id'),
  title: text('title').notNull(),
  language: text('language').notNull().default('Inglês'),
  level: text('level').notNull(),
  description: text('description').notNull().default(''),
  teacherId: text('teacher_id').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date'),
  weekdays: text('weekdays').notNull().default('[]'),
  startTime: text('start_time').notNull(),
  meetingUrl: text('meeting_url'),
  durationMinutes: integer('duration_minutes').notNull().default(60),
  room: text('room').notNull().default('On-line'),
  color: text('color').notNull().default('crimson'),
  status: text('status', { enum: ['draft', 'active', 'completed', 'archived'] }).notNull().default('active'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const academyPrograms = sqliteTable('academy_programs', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  language: text('language').notNull(),
  levels: text('levels').notNull(),
  createdAt: text('created_at').notNull(),
});

export const academyCourseTemplates = sqliteTable('academy_course_templates', {
  id: text('id').primaryKey(),
  title: text('title').notNull().unique(),
  language: text('language').notNull().default('Inglês'),
  sequence: integer('sequence').notNull(),
  description: text('description').notNull().default(''),
  lessonCount: integer('lesson_count').notNull().default(35),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  updatedAt: text('updated_at').notNull(),
});

export const academyLessonTemplates = sqliteTable('academy_lesson_templates', {
  id: text('id').primaryKey(),
  courseTemplateId: text('course_template_id').notNull(),
  sequence: integer('sequence').notNull(),
  title: text('title').notNull(),
  summary: text('summary').notNull().default(''),
  kind: text('kind', { enum: ['class', 'oral_exam', 'written_exam', 'star_event'] }).notNull().default('class'),
  updatedAt: text('updated_at').notNull(),
});

export const academyTemplateMaterials = sqliteTable('academy_template_materials', {
  id: text('id').primaryKey(),
  courseTemplateId: text('course_template_id').notNull(),
  lessonTemplateId: text('lesson_template_id'),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  kind: text('kind', { enum: ['pdf', 'video', 'link'] }).notNull(),
  objectKey: text('object_key'),
  externalUrl: text('external_url'),
  mimeType: text('mime_type'),
  sizeBytes: integer('size_bytes').notNull().default(0),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

export const academyEnrollments = sqliteTable('academy_enrollments', {
  id: text('id').primaryKey(),
  courseId: text('course_id').notNull(),
  studentId: text('student_id').notNull(),
  status: text('status', { enum: ['active', 'paused', 'completed', 'cancelled'] }).notNull().default('active'),
  joinedAt: text('joined_at').notNull(),
}, (table) => [
  index('academy_enrollments_course_status_student_idx').on(table.courseId, table.status, table.studentId),
  index('academy_enrollments_student_status_course_idx').on(table.studentId, table.status, table.courseId),
]);

export const academyLessons = sqliteTable('academy_lessons', {
  id: text('id').primaryKey(),
  courseId: text('course_id').notNull(),
  lessonTemplateId: text('lesson_template_id'),
  title: text('title').notNull(),
  summary: text('summary').notNull().default(''),
  scheduledAt: text('scheduled_at').notNull(),
  calendarOverride: integer('calendar_override', { mode: 'boolean' }).notNull().default(false),
  durationMinutes: integer('duration_minutes').notNull().default(60),
  sequence: integer('sequence').notNull().default(1),
  status: text('status', { enum: ['scheduled', 'completed', 'cancelled'] }).notNull().default('scheduled'),
  createdAt: text('created_at').notNull(),
}, (table) => [index('academy_lessons_course_sequence_idx').on(table.courseId, table.sequence)]);

export const academyMaterials = sqliteTable('academy_materials', {
  id: text('id').primaryKey(),
  courseId: text('course_id').notNull(),
  lessonId: text('lesson_id'),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  kind: text('kind', { enum: ['pdf', 'video', 'link'] }).notNull(),
  objectKey: text('object_key'),
  externalUrl: text('external_url'),
  mimeType: text('mime_type'),
  sizeBytes: integer('size_bytes').notNull().default(0),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => [index('academy_materials_course_idx').on(table.courseId)]);

export const academyAssignments = sqliteTable('academy_assignments', {
  id: text('id').primaryKey(),
  courseId: text('course_id').notNull(),
  lessonId: text('lesson_id'),
  title: text('title').notNull(),
  instructions: text('instructions').notNull().default(''),
  dueAt: text('due_at').notNull(),
  maxScore: integer('max_score').notNull().default(10),
  createdAt: text('created_at').notNull(),
}, (table) => [index('academy_assignments_course_idx').on(table.courseId)]);

export const academySubmissions = sqliteTable('academy_submissions', {
  id: text('id').primaryKey(),
  assignmentId: text('assignment_id').notNull(),
  studentId: text('student_id').notNull(),
  status: text('status', { enum: ['pending', 'submitted', 'late', 'graded'] }).notNull().default('pending'),
  submittedAt: text('submitted_at'),
  score: integer('score'),
  feedback: text('feedback').notNull().default(''),
}, (table) => [index('academy_submissions_assignment_student_idx').on(table.assignmentId, table.studentId)]);

export const academyAttendance = sqliteTable('academy_attendance', {
  id: text('id').primaryKey(),
  lessonId: text('lesson_id').notNull(),
  studentId: text('student_id').notNull(),
  status: text('status', { enum: ['present', 'absent', 'late', 'justified'] }).notNull(),
  note: text('note').notNull().default(''),
  markedBy: text('marked_by').notNull(),
  markedAt: text('marked_at').notNull(),
}, (table) => [index('academy_attendance_lesson_student_idx').on(table.lessonId, table.studentId)]);

export const academyGrades = sqliteTable('academy_grades', {
  id: text('id').primaryKey(),
  courseId: text('course_id').notNull(),
  studentId: text('student_id').notNull(),
  category: text('category', { enum: ['daily', 'oral', 'written', 'communication', 'homework', 'attendance', 'star_event'] }).notNull(),
  title: text('title').notNull(),
  score: integer('score').notNull(),
  maxScore: integer('max_score').notNull().default(10),
  weight: integer('weight').notNull().default(1),
  note: text('note').notNull().default(''),
  gradedAt: text('graded_at').notNull(),
  reportCardId: text('report_card_id'),
});

export const academyGradeSettings = sqliteTable('academy_grade_settings', {
  category: text('category').primaryKey(),
  label: text('label').notNull(),
  maxScore: integer('max_score').notNull().default(10),
  weight: integer('weight').notNull().default(1),
  position: integer('position').notNull().default(0),
  updatedAt: text('updated_at').notNull(),
});

export const academyReportCards = sqliteTable('academy_report_cards', {
  id: text('id').primaryKey(),
  courseId: text('course_id').notNull(),
  studentId: text('student_id').notNull(),
  comment: text('comment').notNull().default(''),
  period: integer('period').notNull().default(1),
  status: text('status', { enum: ['draft', 'ready', 'published'] }).notNull().default('draft'),
  updatedAt: text('updated_at').notNull(),
  publishedAt: text('published_at'),
}, table => [uniqueIndex('academy_report_cards_course_student_period').on(table.courseId, table.studentId, table.period)]);

export const academyCatalogRevisions = sqliteTable('academy_catalog_revisions', {
  id: text('id').primaryKey(),
  appliedAt: text('applied_at').notNull(),
});

export const academyStaffTasks = sqliteTable('academy_staff_tasks', {
  id: text('id').primaryKey(),
  teacherId: text('teacher_id').notNull(),
  courseId: text('course_id'),
  kind: text('kind', { enum: ['report_card', 'evaluation', 'attendance', 'material'] }).notNull(),
  title: text('title').notNull(),
  dueAt: text('due_at').notNull(),
  releaseAt: text('release_at'),
  status: text('status', { enum: ['pending', 'completed', 'cancelled'] }).notNull().default('pending'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  completedAt: text('completed_at'),
  reportPeriod: integer('report_period').notNull().default(1),
});

export const academyTerms = sqliteTable('academy_terms', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  excludedDates: text('excluded_dates').notNull().default('[]'),
  calendarMoves: text('calendar_moves').notNull().default('{}'),
  calendarGroups: text('calendar_groups'),
  courseTemplateIds: text('course_template_ids'),
  active: integer('active', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const academyEvaluations = sqliteTable('academy_evaluations', {
  id: text('id').primaryKey(),
  courseId: text('course_id').notNull(),
  studentId: text('student_id').notNull(),
  period: text('period').notNull(),
  fluency: integer('fluency').notNull(),
  pronunciation: integer('pronunciation').notNull(),
  vocabulary: integer('vocabulary').notNull(),
  grammar: integer('grammar').notNull(),
  participation: integer('participation').notNull(),
  homework: integer('homework').notNull(),
  comment: text('comment').notNull().default(''),
  publishedAt: text('published_at').notNull(),
});
