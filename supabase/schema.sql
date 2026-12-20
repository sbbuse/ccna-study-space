-- Supabase SQL Editor'de çalıştırın.
-- Ortak müfredat: herkes OKUR, kimse (anon/authenticated) YAZAMAZ.
create table public.curriculum_topics (
  code text primary key, section int not null, title text not null,
  kind text not null default 'OFFICIAL' check (kind in ('OFFICIAL','SUPPORTING','PRACTICE','TROUBLESHOOTING')),
  content jsonb not null default '{}', version int not null default 1, sort int not null default 0
);
create table public.curriculum_meta (id int primary key default 1, version int not null default 1, updated_at timestamptz default now());
insert into public.curriculum_meta default values;

-- Kullanıcıya özel tablolar
create table public.topic_progress (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  topic_code text not null, status text not null default 'todo' check (status in ('todo','doing','done')),
  note text default '', favorite boolean default false, minutes int default 0, review_on date,
  updated_at timestamptz default now(), primary key (user_id, topic_code));
create table public.study_sessions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null, minutes int not null check (minutes between 0 and 1440), topic_code text);
create table public.quiz_results (
  id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  topic_code text, question_id text, correct boolean not null, taken_at timestamptz default now());
create table public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  exam_date date, daily_goal int default 60, dark boolean default false, seen_curriculum_version int default 1);

alter table public.curriculum_topics enable row level security;
alter table public.curriculum_meta enable row level security;
alter table public.topic_progress enable row level security;
alter table public.study_sessions enable row level security;
alter table public.quiz_results enable row level security;
alter table public.user_settings enable row level security;

create policy "curriculum read" on public.curriculum_topics for select to anon, authenticated using (true);
create policy "meta read" on public.curriculum_meta for select to anon, authenticated using (true);
revoke insert, update, delete on public.curriculum_topics, public.curriculum_meta from anon, authenticated;

-- Her kullanıcı yalnızca kendi satırlarını görür/yazar. Anon rolünün erişimi yok.
do $$ declare t text; begin
  foreach t in array array['topic_progress','study_sessions','quiz_results','user_settings'] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('create policy "own select" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "own insert" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "own update" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy "own delete" on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop; end $$;
-- Müfredat güncellemesi: Supabase panelinden/servis tarafında curriculum_topics güncelleyip curriculum_meta.version artırın.
