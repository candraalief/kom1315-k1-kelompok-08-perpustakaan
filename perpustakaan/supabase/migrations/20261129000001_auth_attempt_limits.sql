begin;

create table public.auth_attempt_limits (
  bucket text primary key,
  attempts smallint not null check (attempts between 1 and 3),
  expires_at timestamptz not null
);

create index auth_attempt_limits_expires_at_idx
  on public.auth_attempt_limits (expires_at);

alter table public.auth_attempt_limits enable row level security;
revoke all on public.auth_attempt_limits from public, anon, authenticated, service_role;

create function public.take_auth_attempt(p_bucket text)
returns table (allowed boolean, remaining integer, retry_after_seconds integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_attempts integer;
  v_expiry timestamptz;
  v_allowed boolean;
begin
  insert into public.auth_attempt_limits as limits (bucket, attempts, expires_at)
  values (p_bucket, 1, v_now + interval '30 seconds')
  on conflict (bucket) do update
    set attempts = case when limits.expires_at <= v_now then 1 else limits.attempts + 1 end,
        expires_at = case
          when limits.expires_at <= v_now or limits.attempts = 2
            then v_now + interval '30 seconds'
          else limits.expires_at
        end
    where limits.expires_at <= v_now or limits.attempts < 3
  returning limits.attempts, limits.expires_at into v_attempts, v_expiry;
  v_allowed := found;

  if v_allowed then
    delete from public.auth_attempt_limits as limits
    where limits.bucket in (
      select stale.bucket
      from public.auth_attempt_limits as stale
      where stale.expires_at <= v_now
      order by stale.expires_at
      limit 20
      for update skip locked
    );
  else
    select limits.attempts, limits.expires_at into strict v_attempts, v_expiry
    from public.auth_attempt_limits as limits
    where limits.bucket = p_bucket;
  end if;

  return query select v_allowed, 3 - v_attempts,
    case when v_attempts = 3 then greatest(0, ceil(extract(epoch from v_expiry - v_now))::integer)
      else 0
    end;
end;
$$;

revoke all on function public.take_auth_attempt(text) from public, anon, authenticated;
grant execute on function public.take_auth_attempt(text) to service_role;

commit;
