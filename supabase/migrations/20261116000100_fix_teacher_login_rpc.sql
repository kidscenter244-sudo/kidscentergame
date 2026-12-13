-- Harden teacher login & roster RPCs so they work reliably regardless of pgcrypto schema
create extension if not exists pgcrypto;

create table if not exists public.teacher_access_codes (
  passcode_hash text primary key,
  created_at timestamptz not null default now()
);

alter table public.teacher_access_codes enable row level security;
revoke all on public.teacher_access_codes from anon, authenticated;

-- Ensure daily_streak columns exist even if an earlier migration was skipped
alter table public.profiles
  add column if not exists daily_streak integer not null default 0,
  add column if not exists last_active_date date;

-- Seed the supported teacher passcodes safely if not already present
do $$
begin
  if not exists (
    select 1 from public.teacher_access_codes c
    where crypt('01068545095', c.passcode_hash) = c.passcode_hash
  ) then
    insert into public.teacher_access_codes (passcode_hash)
    values (crypt('01068545095', gen_salt('bf')))
    on conflict do nothing;
  end if;

  if not exists (
    select 1 from public.teacher_access_codes c
    where crypt('1234', c.passcode_hash) = c.passcode_hash
  ) then
    insert into public.teacher_access_codes (passcode_hash)
    values (crypt('1234', gen_salt('bf')))
    on conflict do nothing;
  end if;
end;
$$;

drop function if exists public.teacher_get_roster(text);
create or replace function public.teacher_get_roster(p_passcode text)
returns table (
  id uuid,
  email text,
  nickname text,
  coins integer,
  equipped_character_id text,
  unlocked_count integer,
  total_solved integer,
  total_correct integer,
  accuracy integer,
  best_streak integer,
  daily_streak integer,
  last_active_date date,
  stats jsonb,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_code text := trim(coalesce(p_passcode, ''));
begin
  if v_code = '' or not exists (
    select 1 from public.teacher_access_codes c
    where crypt(v_code, c.passcode_hash) = c.passcode_hash
  ) then
    raise exception 'Invalid teacher passcode';
  end if;

  return query
  select
    p.id,
    p.email,
    p.nickname,
    p.coins,
    p.equipped_character_id,
    coalesce(cardinality(p.unlocked_characters), 0)::integer,
    coalesce((p.stats->>'totalSolved')::integer, 0),
    coalesce((p.stats->>'totalCorrect')::integer, 0),
    case when coalesce((p.stats->>'totalSolved')::integer, 0) > 0
      then round(
        coalesce((p.stats->>'totalCorrect')::numeric, 0) * 100 /
        nullif((p.stats->>'totalSolved')::numeric, 0)
      )::integer
      else 100
    end,
    coalesce((p.stats->>'bestStreak')::integer, 0),
    case
      when p.last_active_date is not null and p.last_active_date >= (current_date - 1)
        then greatest(1, coalesce(p.daily_streak, 0))
      else 0
    end,
    p.last_active_date,
    p.stats,
    p.updated_at
  from public.profiles p
  where p.role = 'student'
  order by p.coins desc, p.nickname asc;
end;
$$;

create or replace function public.teacher_award_coins(
  p_passcode text,
  p_student_id uuid,
  p_amount integer default 100
)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := trim(coalesce(p_passcode, ''));
  new_balance integer;
begin
  if v_code = '' or not exists (
    select 1 from public.teacher_access_codes c
    where crypt(v_code, c.passcode_hash) = c.passcode_hash
  ) then
    raise exception 'Invalid teacher passcode';
  end if;

  if p_amount is null or p_amount < 1 or p_amount > 10000 then
    raise exception 'Reward amount must be between 1 and 10000';
  end if;

  update public.profiles
  set coins = coins + p_amount,
      stats = jsonb_set(
        coalesce(stats, '{}'::jsonb),
        '{totalCoinsEarned}',
        to_jsonb(coalesce((stats->>'totalCoinsEarned')::integer, 0) + p_amount),
        true
      ),
      updated_at = now()
  where id = p_student_id and role = 'student'
  returning coins into new_balance;

  if new_balance is null then
    raise exception 'Student profile not found';
  end if;

  return new_balance;
end;
$$;

revoke all on function public.teacher_get_roster(text) from public;
revoke all on function public.teacher_award_coins(text, uuid, integer) from public;
grant execute on function public.teacher_get_roster(text) to anon, authenticated;
grant execute on function public.teacher_award_coins(text, uuid, integer) to anon, authenticated;
