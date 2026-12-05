-- Lunar month (5 December 2026). Additive: run once in the Supabase SQL Editor. Also appended to schema.sql.

-- Every night you visit is kept, with tonight's line, when the Moon was caught and the errand of that night.
alter table public.nights add column if not exists line text check (char_length(line) between 1 and 200);
alter table public.nights add column if not exists caught_at timestamptz;
alter table public.nights add column if not exists errand text check (char_length(errand) between 1 and 40);
alter table public.nights add column if not exists month_start date;
create index if not exists nights_user_month on public.nights (user_id, month_start);

-- People may change their own nights, but only these columns: date, phase and owner stay as saved.
grant update (line, caught_at, errand, month_start) on public.nights to authenticated;
drop policy if exists "change own nights" on public.nights;
create policy "change own nights" on public.nights
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- One row per person per lunar month: the intention, the full-moon read-back (written by speak) and when the page was printed.
create table if not exists public.months (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month_start date not null,
  intention text check (char_length(intention) between 1 and 200),
  readback text check (char_length(readback) between 1 and 1500),
  printed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, month_start)
);
alter table public.months enable row level security;

revoke all on public.months from anon, authenticated;
grant select, delete on public.months to authenticated;
grant insert (month_start, intention, printed_at) on public.months to authenticated;
grant update (month_start, intention, printed_at) on public.months to authenticated;
grant select, insert, update, delete on public.months to service_role;

drop policy if exists "read own months" on public.months;
create policy "read own months" on public.months
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "start own months" on public.months;
create policy "start own months" on public.months
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "change own months" on public.months;
create policy "change own months" on public.months
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "delete own months" on public.months;
create policy "delete own months" on public.months
  for delete to authenticated using ((select auth.uid()) = user_id);
