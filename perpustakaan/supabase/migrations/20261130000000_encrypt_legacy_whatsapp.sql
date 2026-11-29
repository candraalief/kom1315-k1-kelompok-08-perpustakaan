begin;

create function public.encrypt_legacy_whatsapp(
  p_student_id integer, p_expected text, p_ciphertext text
) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if p_ciphertext is null or p_ciphertext !~ '^wa:v1:[A-Za-z0-9_-]{38,}$'
    or p_expected like 'wa:v1:%' then
    return false;
  end if;

  update public.siswa set nomor_whatsapp = p_ciphertext
  where id_siswa = p_student_id and nomor_whatsapp = p_expected;
  return found;
end;
$$;

revoke all on function public.encrypt_legacy_whatsapp(integer, text, text)
  from public, anon, authenticated;
grant execute on function public.encrypt_legacy_whatsapp(integer, text, text)
  to service_role;

notify pgrst, 'reload schema';
commit;
