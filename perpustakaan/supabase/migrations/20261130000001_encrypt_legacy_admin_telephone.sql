begin;

create function public.encrypt_legacy_admin_telephone(
  p_admin_id integer, p_column text, p_expected text, p_ciphertext text
) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  affected integer;
begin
  if p_column is null or p_column not in ('nomor_telephone', 'nomor_telepon')
    or p_ciphertext is null or p_ciphertext !~ '^enc:v1:[A-Za-z0-9_-]{38,}$'
    or p_expected is null or p_expected = '' or p_expected like 'enc:v1:%' then
    return false;
  end if;

  execute format('update public.admin set %1$I = $1 where id_admin = $2 and %1$I = $3', p_column)
    using p_ciphertext, p_admin_id, p_expected;
  get diagnostics affected = row_count;
  return affected = 1;
end;
$$;

revoke all on function public.encrypt_legacy_admin_telephone(integer, text, text, text)
  from public, anon, authenticated;
grant execute on function public.encrypt_legacy_admin_telephone(integer, text, text, text)
  to service_role;

notify pgrst, 'reload schema';
commit;
