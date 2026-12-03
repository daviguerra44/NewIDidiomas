import { AcademyError } from './errors';
import { lessonEndsAtSql } from './schedule';

// Both stages use the curriculum: Report Card 1 ends with lesson 20.
// Older rows may carry the curriculum only through their linked lessons.
const publicationWindow = `WITH classroom AS (
  SELECT c.id, COALESCE(NULLIF(c.course_template_id,''), (
    SELECT t.course_template_id FROM academy_lessons linked
    JOIN academy_lesson_templates t ON t.id=linked.lesson_template_id
    WHERE linked.course_id=c.id ORDER BY linked.sequence,linked.id LIMIT 1
  )) template_id FROM academy_courses c WHERE c.id=? AND c.status<>'archived' AND (? IS NULL OR c.teacher_id=?)
)
SELECT CASE
  WHEN c.template_id IS NULL THEN 'open'
  WHEN COUNT(DISTINCT t.kind)<>2 OR COUNT(CASE WHEN ${lessonEndsAtSql} IS NULL THEN 1 END)>0 THEN 'incomplete'
  WHEN MAX(${lessonEndsAtSql})>? THEN 'waiting'
  ELSE 'open'
END FROM classroom c
LEFT JOIN academy_lesson_templates t ON t.course_template_id=c.template_id AND t.kind IN ('oral_exam','written_exam')
  AND ((?=1 AND t.sequence<=20) OR (?=2 AND t.sequence>20))
LEFT JOIN academy_lessons l ON l.course_id=c.id AND l.lesson_template_id=t.id AND l.status<>'cancelled'
GROUP BY c.id,c.template_id`;

export async function publishClassReportCards(
  db: D1Database, courseId: string, period: 1 | 2, teacherId: string | null, now: string, actorId: string,
) {
  const windowBindings = [courseId,teacherId,teacherId,now,period,period] as const;
  const open = `(${publicationWindow})='open'`;
  const active = "e.course_id=? AND e.status='active'";
  const ready = `NOT EXISTS(SELECT 1 FROM academy_enrollments e WHERE ${active} AND NOT EXISTS(
    SELECT 1 FROM academy_report_cards r WHERE r.course_id=e.course_id AND r.student_id=e.student_id
    AND r.period=? AND r.status IN ('ready','published') AND trim(r.comment)<>''))`;
  const [window,published,completed] = await db.batch<{state: string | null}>([
    db.prepare(`SELECT (${publicationWindow}) state`).bind(...windowBindings),
    db.prepare(`UPDATE academy_report_cards SET status='published',published_at=?,updated_at=? WHERE course_id=? AND period=? AND status='ready'
      AND EXISTS(SELECT 1 FROM academy_enrollments e WHERE ${active} AND e.student_id=academy_report_cards.student_id)
      AND ${ready} AND ${open}`).bind(now,now,courseId,period,courseId,courseId,period,...windowBindings),
    db.prepare(`UPDATE academy_staff_tasks SET status='completed',completed_at=? WHERE course_id=? AND kind='report_card' AND report_period=? AND status='pending'
      AND EXISTS(SELECT 1 FROM academy_enrollments e WHERE ${active}) AND ${open}
      AND NOT EXISTS(SELECT 1 FROM academy_enrollments e WHERE ${active} AND NOT EXISTS(
        SELECT 1 FROM academy_report_cards r WHERE r.course_id=e.course_id AND r.student_id=e.student_id AND r.period=? AND r.status='published'))`)
      .bind(now,courseId,period,courseId,...windowBindings,courseId,period),
    db.prepare("INSERT INTO academy_audit(id,actor_id,action,occurred_at) SELECT ?,?,'report_card.published',? WHERE EXISTS(SELECT 1 FROM academy_report_cards WHERE course_id=? AND period=? AND published_at=?)")
      .bind(crypto.randomUUID(),actorId,now,courseId,period,now),
  ]);
  const state = window.results[0]?.state;
  if (!state) throw new AcademyError('Turma não encontrada para este professor.',404);
  if (state==='incomplete') throw new AcademyError('Confira no calendário as provas oral e escrita desta etapa. Todas precisam estar agendadas e válidas.',409);
  if (state==='waiting') throw new AcademyError('O envio abre após a sequência de provas deste Report Card.',409);
  if (!published.meta.changes) throw new AcademyError('Conclua o Report Card de todos os alunos antes de enviar a turma.',409);
  return {ok:true,count:published.meta.changes,taskCompleted:Boolean(completed.meta.changes)};
}
