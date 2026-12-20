begin;
do $$
declare p record;
begin
  for p in select tablename, policyname from pg_policies
           where schemaname = 'public' and tablename in ('user_infos','discounts')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

alter table public.user_infos enable row level security;
revoke all on public.user_infos from public, anon, authenticated;
grant select on public.user_infos to anon, authenticated;
grant update (full_name, place, phone, school_number, department) on public.user_infos to authenticated;
create policy user_infos_select_own on public.user_infos for select to authenticated
  using (id = (select auth.uid()));
create policy user_infos_update_own on public.user_infos for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

revoke all on public.full_users, public.full_gallery from public, anon, authenticated;

alter table public.discounts enable row level security;
revoke all on public.discounts from public, anon, authenticated;
grant select on public.discounts to anon, authenticated;
create policy discounts_select_published on public.discounts for select to anon, authenticated
  using (is_published = true);
commit;
