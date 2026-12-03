import type { MyIDState } from './myid-empty';

export function normalizeMyIDState(input: MyIDState){
 const state=structuredClone(input);const before=JSON.stringify(state);
 state.lessons=Array.isArray(state.lessons)?state.lessons:[];
 state.attendance=Array.isArray(state.attendance)?state.attendance:[];
 state.settings ||= {weeklyGoal:3,showPerformance:true,showTasks:true,defaultCourse:'',theme:'system'};
 state.settings.theme ||= 'system';
 for(const material of state.materials||[]){
  if(material.id?.startsWith('practice-')||material.id?.startsWith('v-')){material.courseId='';material.lessonId='';material.category='community';}
 }
 state.schemaVersion=2;
 return {state,changed:before!==JSON.stringify(state)};
}
