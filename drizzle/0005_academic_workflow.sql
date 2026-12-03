UPDATE academy_course_templates SET lesson_count = 35;

CREATE TABLE IF NOT EXISTS academy_grade_settings (
  category text PRIMARY KEY NOT NULL,
  label text NOT NULL,
  max_score integer DEFAULT 10 NOT NULL,
  weight integer DEFAULT 1 NOT NULL,
  position integer DEFAULT 0 NOT NULL,
  updated_at text NOT NULL
);

INSERT OR IGNORE INTO academy_grade_settings(category,label,max_score,weight,position,updated_at) VALUES
('oral','Teste oral',10,2,1,datetime('now')),
('written','Teste escrito',10,2,2,datetime('now')),
('communication','Habilidade de comunicação',10,1,3,datetime('now')),
('homework','Dever de casa',10,1,4,datetime('now')),
('attendance','Presença',10,1,5,datetime('now')),
('daily','Avaliação diária',10,1,6,datetime('now'));

CREATE TABLE IF NOT EXISTS academy_report_cards (
  id text PRIMARY KEY NOT NULL,
  course_id text NOT NULL,
  student_id text NOT NULL,
  comment text DEFAULT '' NOT NULL,
  status text DEFAULT 'draft' NOT NULL,
  updated_at text NOT NULL,
  published_at text
);

CREATE UNIQUE INDEX IF NOT EXISTS academy_report_cards_course_student ON academy_report_cards(course_id,student_id);

CREATE TABLE IF NOT EXISTS academy_staff_tasks (
  id text PRIMARY KEY NOT NULL,
  teacher_id text NOT NULL,
  course_id text,
  kind text NOT NULL,
  title text NOT NULL,
  due_at text NOT NULL,
  status text DEFAULT 'pending' NOT NULL,
  created_by text NOT NULL,
  created_at text NOT NULL,
  completed_at text
);

CREATE TABLE IF NOT EXISTS academy_terms (
  id text PRIMARY KEY NOT NULL,
  name text NOT NULL,
  start_date text NOT NULL,
  end_date text NOT NULL,
  excluded_dates text DEFAULT '[]' NOT NULL,
  active integer DEFAULT 0 NOT NULL,
  created_at text NOT NULL,
  updated_at text NOT NULL
);
