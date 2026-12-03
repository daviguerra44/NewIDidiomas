import { classDefaults } from './policy';

// New schedules store UTC. A legacy timestamp without an offset is a Brasília wall time.
export const lessonEndsAtSql = `strftime('%Y-%m-%dT%H:%M:%fZ', CASE
  WHEN upper(substr(l.scheduled_at,-1))='Z' OR substr(l.scheduled_at,-6,1) IN ('+','-') THEN l.scheduled_at
  ELSE l.scheduled_at||'-03:00'
  END, printf('+%d minutes',COALESCE(NULLIF(l.duration_minutes,0),${classDefaults.durationMinutes})))`;
