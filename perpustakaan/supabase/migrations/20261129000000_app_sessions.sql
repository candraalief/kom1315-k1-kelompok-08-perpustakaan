begin;

create table public.app_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  user_data jsonb not null,
  expires_at timestamptz not null
);

create index app_sessions_expires_at_idx on public.app_sessions (expires_at);
alter table public.app_sessions enable row level security;
revoke all on public.app_sessions from public, anon, authenticated;
grant select, insert, delete on public.app_sessions to service_role;

-- Rotate the session and remove stale records in the same transaction.
create function public.rotate_app_session(
  previous_hash text, new_hash text, new_user jsonb, new_expiry timestamptz
) returns void
language sql security invoker set search_path = '' as $$
  delete from public.app_sessions where token_hash = previous_hash or expires_at <= now();
  insert into public.app_sessions (token_hash, user_data, expires_at)
  values (new_hash, new_user, new_expiry);
$$;

revoke all on function public.rotate_app_session(text, text, jsonb, timestamptz)
  from public, anon, authenticated;
grant execute on function public.rotate_app_session(text, text, jsonb, timestamptz)
  to service_role;

commit;
