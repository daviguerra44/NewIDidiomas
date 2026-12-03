import { personRecordHandlers } from '../../../../academic/person-record';

export const dynamic = 'force-dynamic';
const handlers = personRecordHandlers('teacher');
export const GET = handlers.GET;
export const PUT = handlers.PUT;
