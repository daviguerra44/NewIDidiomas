import { AcademyError } from './errors';
import type { AcademicRole } from './policy';
import { clean, idOk } from './validation';

const statuses = ['present', 'absent', 'late', 'justified'];
const lessonScope = `FROM academy_lessons l JOIN academy_courses c ON c.id=l.course_id
  WHERE l.id=? AND l.status<>'cancelled' AND c.status<>'archived' AND (? OR c.teacher_id=?)`;
const roster = `SELECT DISTINCT e.student_id FROM academy_enrollments e
  WHERE e.status='active' AND e.course_id=(SELECT l.course_id ${lessonScope})`;
const allEnrolled = `NOT EXISTS(SELECT 1 FROM json_each(?) AS j
  WHERE json_extract(j.value,'$.studentId') NOT IN (${roster}))`;
type AttendanceAction = 'attendance' | 'attendance-bulk' | 'attendance-batch';

function assertAttendanceLesson(lesson: { id: string } | undefined, action: AttendanceAction) {
  if (lesson) return;
  if (action === 'attendance') throw new AcademyError('Registro de presença inválido.');
  throw new AcademyError('Aula não encontrada.', 404);
}

export async function recordAttendance(
  db: D1Database,
  user: { id: string; role: AcademicRole },
  action: AttendanceAction,
  payload: Record<string, unknown>,
  now: string,
) {
  if (user.role === 'student') throw new AcademyError('Acesso negado.', 403);
  const lessonId = clean(payload.lessonId, 120);
  const status = clean(payload.status, 20);
  const scope = [lessonId, user.role === 'admin' ? 1 : 0, user.id] as const;
  const readLesson = db.prepare(`SELECT l.id ${lessonScope}`).bind(...scope);
  const completeTask = (condition: string, values: (string|number)[]) =>
    db.prepare(`UPDATE academy_staff_tasks SET status='completed',completed_at=?
      WHERE id=? AND kind='attendance' AND status='pending' AND ${condition}
      AND NOT EXISTS(SELECT 1 FROM (${roster}) AS e
        WHERE NOT EXISTS(SELECT 1 FROM academy_attendance a WHERE a.lesson_id=? AND a.student_id=e.student_id))`)
      .bind(now, `attendance-${lessonId}`, ...values, ...scope, lessonId);
  if (action === 'attendance-bulk' && status !== 'present' && status !== 'absent') {
    throw new AcademyError('Status de presença inválido.');
  }
  if (action === 'attendance-bulk') {
    const [lesson, , saved] = await db.batch<{ id: string }>([
      readLesson,
      db.prepare(`DELETE FROM academy_attendance WHERE lesson_id=? AND student_id IN (${roster})`).bind(lessonId, ...scope),
      db.prepare(`INSERT INTO academy_attendance(id,lesson_id,student_id,status,note,marked_by,marked_at)
        SELECT lower(hex(randomblob(16))),?,student_id,?,'',?,? FROM (${roster})`).bind(lessonId, status, user.id, now, ...scope),
      completeTask(`EXISTS(${roster})`, [...scope]),
    ]);
    assertAttendanceLesson(lesson.results[0], action);
    return { ok: true, count: saved.meta.changes };
  }

  const entries = action === 'attendance' ? [payload] : Array.isArray(payload.entries) ? payload.entries : [];
  if (!entries.length || entries.length > 100) throw new AcademyError('Nenhuma presença foi alterada.');
  const marks = new Map<string, { studentId: string; status: string }>();
  for (const entry of entries) {
    const studentId = clean(entry?.studentId, 120);
    const value = clean(entry?.status, 20);
    if (!idOk(studentId) || !statuses.includes(value)) throw new AcademyError('Registro de presença inválido.');
    marks.set(studentId, { studentId, status: value });
  }
  const document = JSON.stringify([...marks.values()]);
  const writes = [
    readLesson,
    db.prepare(`DELETE FROM academy_attendance WHERE lesson_id=?
      AND student_id IN (SELECT json_extract(value,'$.studentId') FROM json_each(?)) AND ${allEnrolled}`)
      .bind(lessonId, document, document, ...scope),
    db.prepare(`INSERT INTO academy_attendance(id,lesson_id,student_id,status,note,marked_by,marked_at)
      SELECT lower(hex(randomblob(16))),?,json_extract(value,'$.studentId'),json_extract(value,'$.status'),?,?,?
      FROM json_each(?) WHERE ${allEnrolled}`)
      .bind(lessonId, action === 'attendance' ? clean(payload.note, 1000) : '', user.id, now, document, document, ...scope),
    completeTask(allEnrolled, [document, ...scope]),
  ];
  const [lesson, , saved, completed] = await db.batch<{ id: string }>(writes);
  assertAttendanceLesson(lesson.results[0], action);
  if (!saved.meta.changes) throw new AcademyError('Aluno não matriculado nesta turma.', 403);
  if (action === 'attendance') return { ok: true };
  return { ok: true, count: entries.length, taskCompleted: Boolean(completed.meta.changes) };
}
