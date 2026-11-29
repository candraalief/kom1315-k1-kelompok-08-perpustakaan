begin;

alter table public.siswa add column recovery_email text;
revoke update on public.siswa from public, anon, authenticated;
revoke update (recovery_email) on public.siswa from public, anon, authenticated;

create function public.clear_changed_recovery_email()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.email is distinct from old.email then
    new.recovery_email := null;
  end if;
  return new;
end;
$$;

create trigger siswa_clear_changed_recovery_email
before update of email on public.siswa
for each row execute function public.clear_changed_recovery_email();

create table public.student_password_resets (
  student_id integer primary key references public.siswa(id_siswa) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  recovery_email text not null,
  issued_at timestamptz not null,
  expires_at timestamptz not null
);

alter table public.student_password_resets enable row level security;
revoke all on public.student_password_resets from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.student_password_resets to service_role;

create function public.issue_student_password_reset(
  p_student_id integer, p_email text, p_token_hash text
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  perform 1 from public.siswa
  where id_siswa = p_student_id
    and status_keanggotaan = 'aktif'
    and email = p_email and recovery_email = lower(p_email)
  for update;
  if not found then return false; end if;

  insert into public.student_password_resets as resets
    (student_id, token_hash, recovery_email, issued_at, expires_at)
  values (p_student_id, p_token_hash, p_email, v_now, v_now + interval '15 minutes')
  on conflict (student_id) do update set
    token_hash = excluded.token_hash,
    recovery_email = excluded.recovery_email,
    issued_at = excluded.issued_at,
    expires_at = excluded.expires_at
  where resets.issued_at <= v_now - interval '1 minute';

  return found;
end;
$$;

create function public.consume_student_password_reset(
  p_token_hash text, p_password_hash text
) returns integer language plpgsql security invoker set search_path = '' as $$
declare
  v_student_id integer;
  v_email text;
begin
  select student_id into v_student_id
  from public.student_password_resets where token_hash = p_token_hash;
  if not found then return null; end if;

  select email into v_email from public.siswa
  where id_siswa = v_student_id
    and status_keanggotaan = 'aktif'
    and lower(email) = recovery_email
  for update;
  if not found then return null; end if;

  delete from public.student_password_resets
  where student_id = v_student_id and token_hash = p_token_hash
    and recovery_email = v_email and expires_at > clock_timestamp();
  if not found then return null; end if;

  update public.siswa set password = p_password_hash where id_siswa = v_student_id;
  delete from public.app_sessions
  where user_data->>'role' = 'siswa' and user_data->>'id' = v_student_id::text;

  return v_student_id;
end;
$$;

revoke all on function public.issue_student_password_reset(integer, text, text),
  public.consume_student_password_reset(text, text) from public, anon, authenticated;
grant execute on function public.issue_student_password_reset(integer, text, text),
  public.consume_student_password_reset(text, text) to service_role;

notify pgrst, 'reload schema';
commit;
