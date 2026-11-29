begin;

alter table public.audit_logs
  add column target_type text check (target_type in ('student', 'admin', 'public_access', 'book', 'copy', 'genre', 'transaction', 'attendance')),
  add column target_id text check (char_length(target_id) <= 100),
  add column metrics jsonb,
  drop constraint audit_logs_event_check,
  add constraint audit_logs_event_check check (event in (
    'LOGIN_SUCCESS', 'LOGIN_FAILURE', 'LOGOUT',
    'STUDENT_REGISTERED', 'STUDENT_CREATED', 'STUDENT_UPDATED', 'STUDENT_APPROVED', 'STUDENT_REJECTED', 'STUDENT_DEACTIVATED', 'STUDENT_DELETED', 'STUDENT_PASSWORD_CHANGED', 'STUDENT_PASSWORD_CLEARED', 'STUDENT_PASSWORD_RESET',
    'ADMIN_CREATED', 'ADMIN_UPDATED', 'ADMIN_DELETED', 'ADMIN_PASSWORD_CHANGED',
    'PUBLIC_PASSWORD_CHANGED',
    'BOOK_CREATED', 'BOOK_UPDATED', 'BOOK_DELETED', 'COPIES_ADDED', 'COPIES_REMOVED',
    'COPY_REMOVED_ON_RETURN',
    'GENRE_CREATED', 'GENRE_UPDATED', 'GENRE_DELETED',
    'BORROW_CREATED', 'RETURN_PROCESSED',
    'ATTENDANCE_RECORDED'
  ));

update public.audit_logs
set target_type = 'student', target_id = target_student_id::text
where event = 'STUDENT_APPROVED' and target_student_id is not null;

commit;
