import type { Enrollment, Report, parseReadOnlyDocument } from './legacy/protocol';

type Score = {label: string; value: number};
type Document = {blocks: ReturnType<typeof parseReadOnlyDocument>['blocks']; materialIds: string[]; syncedAt?: string};
export type MyIDState = {
  schemaVersion: number;
  profile: {name: string; email: string; phone: string; avatar: string; fields?: {label: string; value: string}[]};
  teachers: {id: string; name: string; email?: string; specialty?: string; archived?: boolean}[];
  courses: {
    id: string; title: string; language: string; level: string; status: string; enrollment: string;
    time: string; days: number[]; schedule: string; description: string; color: string; comment: string;
    scores: Score[]; officialGrade: number|null; teacherId?: string; legacyEnrollmentId?: string;
    source?: string; archived?: boolean; syncedAt?: string; courseSyncedAt?: string; startDate?: string;
    endDate?: string|null; scheduleDetails?: Enrollment['schedule']|null; availableResources?: string[];
    reportCards?: Report[]; documents?: Record<string,Document>;
  }[];
  materials: {id: string; type: string; courseId: string; lessonId: string|null; url: string; title: string; category: string; section: string; archived?: boolean; pendingDownload?: boolean; description?: string; source?: string; syncedAt?: string}[];
  lessons: {id: string; courseId: string; title: string; date: string; sequence: number; materialIds: string[]; unit?: string; archived?: boolean; description?: string; scheduledAt?: string; lessonNumber?: number; sourceLabel?: string; sourceUnit?: string; source?: string; syncedAt?: string}[];
  attendance: {id: string; courseId: string; lessonId?: string; date: string; status: string; note: string; source?: string}[];
  tasks: {id: string; title: string; courseId?: string; done?: boolean}[];
  completed: string[];
  favorites: string[];
  notebooks: Record<string,string>;
  settings: {weeklyGoal: number; showPerformance: boolean; showTasks: boolean; defaultCourse: string; theme: string};
  connection: {status?: string; lastFullSyncAt?: string; lastPhotoAttempt?: {at?:string;verifiedAt?:string;sha256?:string;saved?:boolean;stage?:string;code?:string;trace?:{method:string;path:string;status:number;location?:string}[]}; syncedAt?: string|null; source?: string; profileParserVersion?: number; catalogVersion?: number};
  academy?: boolean;
  assignments?: Record<string,unknown>[];
};

export function emptyMyIDState(): MyIDState {
 return {schemaVersion:2,profile:{name:'',email:'',phone:'',avatar:''},teachers:[],courses:[],materials:[],lessons:[],attendance:[],tasks:[],completed:[],favorites:[],notebooks:{},settings:{weeklyGoal:3,showPerformance:true,showTasks:true,defaultCourse:'',theme:'system'},connection:{status:'disconnected',syncedAt:null}};
}
