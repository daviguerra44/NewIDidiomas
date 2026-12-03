import { personRecordHandlers } from '../../../../../academy/person-record';

export const dynamic = 'force-dynamic';
const handlers = personRecordHandlers('student');
export const GET = handlers.GET;
export const PUT = handlers.PUT;
