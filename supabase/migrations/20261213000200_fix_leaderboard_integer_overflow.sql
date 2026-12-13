-- Fix PostgreSQL 22003 "integer out of range" in get_public_leaderboard, teacher_get_roster, and teacher_award_coins

create or replace function public.safe_stat_bigint(raw_val text)
returns bigint
language plpgsql
immutable
as $$
declare
  cleaned text := trim(coalesce(raw_val, ''));
  num_val numeric;
begin
  if cleaned = '' then
    return 0;
  end if;
  if cleaned ~ '^-?[0-9]+(\.[0-9]+)?$' then
    num_val := trunc(cleaned::numeric);
    if num_val > 9000000000000000000::numeric then
      return 9000000000000000000;
    elsif num_val < -9000000000000000000::numeric then
      return -9000000000000000000;
    end if;
    return num_val::bigint;
  end if;
  return 0;
exception when others then
  return 0;
end;
$$;

drop function if exists public.get_public_leaderboard();
create or replace function public.get_public_leaderboard()
returns table (
  id uuid,
  nickname text,
  coins bigint,
  equipped_character_id text,
  unlocked_count integer,
  total_solved bigint,
  total_correct bigint,
  accuracy integer,
  best_streak bigint,
  daily_streak bigint,
  last_active_date date,
  stats jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.nickname,
    coalesce(p.coins, 0)::bigint,
    p.equipped_character_id,
    coalesce(cardinality(p.unlocked_characters), 0)::integer,
    public.safe_stat_bigint(p.stats->>'totalSolved'),
    public.safe_stat_bigint(p.stats->>'totalCorrect'),
    case when public.safe_stat_bigint(p.stats->>'totalSolved') > 0
      then greatest(0, least(100, round(
        public.safe_stat_bigint(p.stats->>'totalCorrect')::numeric * 100 /
        nullif(public.safe_stat_bigint(p.stats->>'totalSolved')::numeric, 0)
      )))::integer
      else 100
    end,
    public.safe_stat_bigint(p.stats->>'bestStreak'),
    case
      when p.last_active_date is not null and p.last_active_date >= (current_date - 1)
        then greatest(1, coalesce(p.daily_streak, 0))::bigint
      else 0::bigint
    end,
    p.last_active_date,
    p.stats
  from public.profiles p
  where p.role = 'student'
  order by p.coins desc, p.nickname asc;
$$;

drop function if exists public.teacher_get_roster(text);
create or replace function public.teacher_get_roster(p_passcode text)
returns table (
  id uuid,
  email text,
  nickname text,
  coins bigint,
  equipped_character_id text,
  unlocked_count integer,
  total_solved bigint,
  total_correct bigint,
  accuracy integer,
  best_streak bigint,
  daily_streak bigint,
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
    coalesce(p.coins, 0)::bigint,
    p.equipped_character_id,
    coalesce(cardinality(p.unlocked_characters), 0)::integer,
    public.safe_stat_bigint(p.stats->>'totalSolved'),
    public.safe_stat_bigint(p.stats->>'totalCorrect'),
    case when public.safe_stat_bigint(p.stats->>'totalSolved') > 0
      then greatest(0, least(100, round(
        public.safe_stat_bigint(p.stats->>'totalCorrect')::numeric * 100 /
        nullif(public.safe_stat_bigint(p.stats->>'totalSolved')::numeric, 0)
      )))::integer
      else 100
    end,
    public.safe_stat_bigint(p.stats->>'bestStreak'),
    case
      when p.last_active_date is not null and p.last_active_date >= (current_date - 1)
        then greatest(1, coalesce(p.daily_streak, 0))::bigint
      else 0::bigint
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
  set coins = least(2000000000, greatest(0, coalesce(coins, 0)) + p_amount),
      stats = jsonb_set(
        coalesce(stats, '{}'::jsonb),
        '{totalCoinsEarned}',
        to_jsonb(public.safe_stat_bigint(stats->>'totalCoinsEarned') + p_amount),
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

revoke all on function public.get_public_leaderboard() from public;
grant execute on function public.get_public_leaderboard() to anon, authenticated;

revoke all on function public.teacher_get_roster(text) from public;
grant execute on function public.teacher_get_roster(text) to anon, authenticated;

revoke all on function public.teacher_award_coins(text, uuid, integer) from public;
grant execute on function public.teacher_award_coins(text, uuid, integer) to anon, authenticated;
