begin;

-- 1. SECURITY DEFINER admin helper
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select ui.is_admin from public.user_infos ui where ui.id = auth.uid()), false)
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- 2. Rewrite admin policies to use (select public.is_admin())

-- announcements
drop policy if exists "Enable delete access for administrative users only." on public.announcements;
create policy "Enable delete access for administrative users only."
  on public.announcements for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists "Enable insert access for administrative users only." on public.announcements;
create policy "Enable insert access for administrative users only."
  on public.announcements for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists "Enable update access for administrative users only." on public.announcements;
create policy "Enable update access for administrative users only."
  on public.announcements for update to authenticated
  using ((select public.is_admin()));

-- configuration
drop policy if exists "Enable delete access for administrative users only." on public.configuration;
create policy "Enable delete access for administrative users only."
  on public.configuration for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists "Enable insert access for administrative users only." on public.configuration;
create policy "Enable insert access for administrative users only."
  on public.configuration for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists "Enable update access for administrative users only." on public.configuration;
create policy "Enable update access for administrative users only."
  on public.configuration for update to authenticated
  using ((select public.is_admin()));

-- departments
drop policy if exists "Enable delete for administrative users only." on public.departments;
create policy "Enable delete for administrative users only."
  on public.departments for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists "Enable insert for administrative users only." on public.departments;
create policy "Enable insert for administrative users only."
  on public.departments for insert to authenticated
  with check ((select public.is_admin()));

-- gallery
drop policy if exists "Enable delete for administrative users only." on public.gallery;
create policy "Enable delete for administrative users only."
  on public.gallery for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists "Only admins can upload image to the gallery." on public.gallery;
create policy "Only admins can upload image to the gallery."
  on public.gallery for insert to authenticated
  with check ((select public.is_admin()));

-- surveys
drop policy if exists "Enable delete access for administrative users only." on public.surveys;
create policy "Enable delete access for administrative users only."
  on public.surveys for delete to public
  using ((select public.is_admin()));

drop policy if exists "Enable insert access for administrative users only." on public.surveys;
create policy "Enable insert access for administrative users only."
  on public.surveys for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists "Enable select access for administrative users or active surveys" on public.surveys;
create policy "Enable select access for administrative users or active surveys"
  on public.surveys for select to public
  using (is_active = true or (select public.is_admin()));

drop policy if exists "Enable update for administrative users only." on public.surveys;
create policy "Enable update for administrative users only."
  on public.surveys for update to authenticated
  using ((select public.is_admin()));

-- survey_answers (select)
drop policy if exists "Enable select for administrative users only." on public.survey_answers;
create policy "Enable select for administrative users only."
  on public.survey_answers for select to public
  using ((select public.is_admin()));

-- contacts
drop policy if exists "Enable delete access for administrative users only." on public.contacts;
create policy "Enable delete access for administrative users only."
  on public.contacts for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists "Enable select access for administrative users only." on public.contacts;
create policy "Enable select access for administrative users only."
  on public.contacts for select to authenticated
  using ((select public.is_admin()));

-- newsletter_users
drop policy if exists "Enable select access for administrative users only." on public.newsletter_users;
create policy "Enable select access for administrative users only."
  on public.newsletter_users for select to authenticated
  using ((select public.is_admin()));

-- events (admin write policies)
drop policy if exists "Enable delete access for administrative users only." on public.events;
create policy "Enable delete access for administrative users only."
  on public.events for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists "Enable insert access for administrative users only." on public.events;
create policy "Enable insert access for administrative users only."
  on public.events for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists "Enable update access for administrative users only." on public.events;
create policy "Enable update access for administrative users only."
  on public.events for update to authenticated
  using ((select public.is_admin()));

-- event_registers (select)
drop policy if exists "Enable read access for administrative users only." on public.event_registers;
create policy "Enable read access for administrative users only."
  on public.event_registers for select to authenticated
  using ((select public.is_admin()));

-- 3. Revoke anon SELECT on user_infos
revoke select on public.user_infos from anon;

-- 4. blogs: drop all existing policies, tighten grants, add new policies & author_name trigger
do $$
declare p record;
begin
  for p in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'blogs'
  loop
    execute format('drop policy %I on public.blogs', p.policyname);
  end loop;
end $$;

revoke all on public.blogs from anon, authenticated;
grant select on public.blogs to anon, authenticated;
grant insert, delete on public.blogs to authenticated;

create policy blogs_select_visible
  on public.blogs for select to anon, authenticated
  using (is_published = true or author_id = (select auth.uid()) or (select public.is_admin()));

create policy blogs_insert_own_draft
  on public.blogs for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and coalesce(is_published, false) = false
    and published_at is null
  );

create policy blogs_delete_own
  on public.blogs for delete to authenticated
  using (author_id = (select auth.uid()));

create or replace function public.blogs_set_author_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.author_name := (select full_name from public.user_infos where id = new.author_id);
  end if;
  return new;
end;
$$;

drop trigger if exists blogs_set_author_name on public.blogs;
create trigger blogs_set_author_name
  before insert on public.blogs
  for each row execute function public.blogs_set_author_name();

-- 5. events: restrict SELECT to published or admin
drop policy if exists "Enable read access for all users." on public.events;
drop policy if exists events_select_published on public.events;
create policy events_select_published
  on public.events for select to anon, authenticated
  using (is_published = true or (select public.is_admin()));

-- 6. survey_answers: tighten INSERT policy
drop policy if exists "Enable insert for anonym surveys or authenticated users only." on public.survey_answers;
drop policy if exists survey_answers_insert on public.survey_answers;
create policy survey_answers_insert
  on public.survey_answers for insert to anon, authenticated
  with check (
    ((auth.uid() is null and user_id is null) or user_id = (select auth.uid()))
    and exists (
      select 1 from public.surveys s
      where s.id = survey_id
        and s.is_active = true
        and ((select auth.uid()) is not null or s.is_anonym = true)
    )
  );

-- 7. event_registers: tighten INSERT policy
drop policy if exists "Enable insert access for authenticated users only." on public.event_registers;
drop policy if exists event_registers_insert_own on public.event_registers;
create policy event_registers_insert_own
  on public.event_registers for insert to authenticated
  with check (user_id = (select auth.uid()));

-- 8. Rewrite public.handle_survey_answer()
create or replace function public.handle_survey_answer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is not null then
    if exists (
      select 1 from public.survey_answers
      where survey_id = new.survey_id and user_id = new.user_id
    ) then
      raise exception 'User has already answered.';
    end if;
    new.user_name := (
      select full_name from public.user_infos where id = new.user_id
    );
  elsif new.cookie_id is not null then
    if exists (
      select 1 from public.survey_answers
      where survey_id = new.survey_id and cookie_id = new.cookie_id
    ) then
      raise exception 'User has already answered.';
    end if;
  else
    raise exception 'User id or cookie id must be filled.';
  end if;
  return new;
end;
$$;

commit;
