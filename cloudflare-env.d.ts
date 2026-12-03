declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    MYID_ORIGIN?: string;
    MYID_TRANSPORT_ORIGIN?: string;
    MYID_CONNECTION_VERIFIED?: string;
    MYID_ALLOW_INSECURE_HTTP?: string;
    MYID_SESSION_KEY?: string;
    ACADEMY_SESSION_KEY?: string;
    MYID_CODESPACES_ORIGIN?: string;
    ACADEMY_ADMIN_PASSWORD?: string;
    ACADEMY_ADMIN_EMAIL?: string;
    MYID_CODESPACES_AUTO_ORIGIN?: string;
    ACADEMY_TEACHER_PASSWORD?: string;
    ACADEMY_STUDENT_PASSWORD?: string;
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
    GOOGLE_REDIRECT_URI?: string;
    MYID_ADMIN_PROFILE_IDS?: string;
  }
}
