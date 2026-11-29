begin;

create table public.audit_logs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  event text not null check (event in (
    'LOGIN_SUCCESS', 'LOGIN_FAILURE', 'LOGOUT', 'STUDENT_APPROVED'
  )),
  channel text check (channel in ('account', 'public')),
  actor_id integer,
  actor_role text check (actor_role in ('admin', 'siswa', 'public')),
  target_student_id integer
);

create index audit_logs_created_at_idx on public.audit_logs (created_at desc);
alter table public.audit_logs enable row level security;
revoke all on table public.audit_logs from public, anon, authenticated, service_role;
grant insert on table public.audit_logs to service_role;

commit;
