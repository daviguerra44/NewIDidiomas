import {AcademyError} from './errors';

export async function enrollByEmail(db: D1Database, input: {
  courseId: string; email: string; name: string; now: string;
}) {
  const { courseId, email, name, now } = input;
  const enrollmentId = crypto.randomUUID();
  const availableCourse = "SELECT id FROM academy_courses WHERE id=? AND status<>'archived'";
  const [, enrolled] = await db.batch([
    db.prepare(`INSERT INTO academy_users(id,email,name,role,active,created_at)
      SELECT ?,?,?,'student',1,? WHERE EXISTS(${availableCourse}) ON CONFLICT(email) DO NOTHING`)
      .bind(crypto.randomUUID(), email, name, now, courseId),
    db.prepare(`INSERT INTO academy_enrollments(id,course_id,student_id,status,joined_at)
      SELECT ?,?,u.id,'active',? FROM academy_users u
      WHERE u.email=? AND u.role='student' AND u.active=1 AND EXISTS(${availableCourse})
      AND NOT EXISTS(SELECT 1 FROM academy_enrollments e WHERE e.course_id=? AND e.student_id=u.id)`)
      .bind(enrollmentId, courseId, now, email, courseId, courseId),
    db.prepare(`INSERT INTO academy_submissions(id,assignment_id,student_id,status,feedback)
      SELECT lower(hex(randomblob(16))),a.id,e.student_id,'pending',''
      FROM academy_enrollments e JOIN academy_assignments a ON a.course_id=e.course_id WHERE e.id=?`)
      .bind(enrollmentId),
  ]);
  if (!enrolled.meta.changes) throw new AcademyError('Este aluno já está na turma ou não está disponível para matrícula.', 409);
}

const activeHomework = `SELECT a.id FROM academy_assignments a
  JOIN academy_courses c ON c.id=a.course_id
  JOIN academy_enrollments e ON e.course_id=c.id
  WHERE a.id=? AND e.student_id=? AND e.status='active' AND c.status<>'archived'`;

export async function submitHomework(db: D1Database, assignmentId: string, studentId: string, now: string) {
  const saved = await db.prepare(`UPDATE academy_submissions SET status='submitted',
    submitted_at=CASE WHEN status='submitted' THEN COALESCE(submitted_at,?) ELSE ? END
    WHERE assignment_id=? AND student_id=? AND status<>'graded' AND EXISTS(${activeHomework})`)
    .bind(now, now, assignmentId, studentId, assignmentId, studentId).run();
  if (saved.meta.changes) return;
  const graded = await db.prepare(`SELECT id FROM academy_submissions WHERE assignment_id=? AND student_id=?
    AND status='graded' AND EXISTS(${activeHomework})`).bind(assignmentId, studentId, assignmentId, studentId).first();
  if (graded) throw new AcademyError('Esta atividade já foi corrigida pelo professor.', 409);
  throw new AcademyError('Atividade não encontrada.', 404);
}

export async function gradeHomework(db: D1Database, input: {
  assignmentId: string; studentId: string; courseId: string; title: string; teacherId: string | null;
  maxScore: number; score: number; feedback: string; now: string;
}) {
  const { assignmentId, studentId, courseId, title, teacherId, maxScore, score, feedback, now } = input;
  const scope = `${activeHomework} AND (? IS NULL OR c.teacher_id=?)`;
  const access = [assignmentId, studentId, assignmentId, studentId, teacherId, teacherId] as const;
  const [saved] = await db.batch([
    db.prepare(`UPDATE academy_submissions SET score=?,feedback=?,status='graded'
      WHERE assignment_id=? AND student_id=? AND EXISTS(${scope})`).bind(score, feedback, ...access),
    db.prepare(`INSERT INTO academy_grades(id,course_id,student_id,category,title,score,max_score,weight,note,graded_at)
      SELECT ?,?,?,'homework',?,?,?,1,?,? WHERE EXISTS (
        SELECT 1 FROM academy_submissions WHERE assignment_id=? AND student_id=? AND EXISTS(${scope})
      ) ON CONFLICT(id) DO UPDATE SET score=excluded.score,note=excluded.note,graded_at=excluded.graded_at`)
      .bind('hw-'+assignmentId+'-'+studentId, courseId, studentId, title, score, maxScore, feedback, now, ...access),
  ]);
  if (!saved.meta.changes) throw new AcademyError('Entrega não vinculada ao aluno.', 404);
}

export async function requireEnrollment(db:D1Database,courseId:string,studentId:string){
 const row=await db.prepare("SELECT id FROM academy_enrollments WHERE course_id=? AND student_id=? AND status='active'").bind(courseId,studentId).first();
 if(!row)throw new AcademyError('Aluno não matriculado nesta turma.',403);return row;
}
export async function requireLesson(db:D1Database,courseId:string,lessonId:string){
 const lesson=await db.prepare('SELECT id FROM academy_lessons WHERE id=? AND course_id=?').bind(lessonId,courseId).first();
 if(!lesson)throw new AcademyError('A aula selecionada não pertence à turma.',404);return lesson;
}
export async function publishHomework(db:D1Database,input:{id:string;courseId:string;lessonId:string|null;title:string;instructions:string;dueAt:string;maxScore:number;createdAt:string}){
 const a=input;
 await db.batch([
  db.prepare('INSERT INTO academy_assignments(id,course_id,lesson_id,title,instructions,due_at,max_score,created_at) VALUES(?,?,?,?,?,?,?,?)').bind(a.id,a.courseId,a.lessonId,a.title,a.instructions,a.dueAt,a.maxScore,a.createdAt),
  db.prepare("INSERT INTO academy_submissions(id,assignment_id,student_id,status,feedback) SELECT lower(hex(randomblob(16))),?,student_id,'pending','' FROM academy_enrollments WHERE course_id=? AND status='active'").bind(a.id,a.courseId)
 ]);
}
