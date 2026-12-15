-- Kids Center Pro Games: Matchday Champions League (16-Team AI Cup) + Leaderboard/Profile Columns

-- 0. Ensure safe bigint parser exists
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

-- 1. Add Matchday Champions League counters on public.profiles
alter table public.profiles
  add column if not exists matchday_wins integer not null default 0,
  add column if not exists matchday_played integer not null default 0;

-- Backfill existing Matchday stats from JSONB stats
update public.profiles
set
  matchday_wins = greatest(
    coalesce(matchday_wins, 0),
    least(2000000000, greatest(0, public.safe_stat_bigint(stats->>'matchdayWins')))::integer
  ),
  matchday_played = greatest(
    coalesce(matchday_played, 0),
    least(2000000000, greatest(0, public.safe_stat_bigint(stats->>'matchdayPlayed')))::integer
  );

-- 2. Dedicated table for 16-Team Champions League Tournament History
create table if not exists public.matchday_tournaments (
  id text primary key,
  player_id uuid not null references public.profiles(id) on delete cascade,
  player_email text not null,
  player_nickname text not null default '',
  slot_id text not null default 'A',
  team_name text not null default '',
  team_ovr integer not null default 70,
  won_title boolean not null default false,
  reached_round integer not null default 0,
  champion_name text not null default '',
  coins_awarded integer not null default 0,
  goals_for integer not null default 0,
  goals_against integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists matchday_tournaments_player_idx
  on public.matchday_tournaments (player_id, created_at desc);

alter table public.matchday_tournaments enable row level security;

drop policy if exists "Players can view their own matchday tournaments" on public.matchday_tournaments;
create policy "Players can view their own matchday tournaments"
  on public.matchday_tournaments for select
  to authenticated
  using (auth.uid() = player_id);

drop policy if exists "Players can insert their own matchday tournaments" on public.matchday_tournaments;
create policy "Players can insert their own matchday tournaments"
  on public.matchday_tournaments for insert
  to authenticated
  with check (auth.uid() = player_id);

grant select, insert on public.matchday_tournaments to authenticated;

-- 3. RPC to persist a completed 16-team Champions League Cup result
create or replace function public.record_matchday_tournament(
  p_id text,
  p_slot_id text,
  p_team_name text,
  p_team_ovr integer,
  p_won_title boolean,
  p_reached_round integer,
  p_champion_name text,
  p_coins_awarded integer,
  p_goals_for integer default 0,
  p_goals_against integer default 0
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'Profile not found';
  end if;

  insert into public.matchday_tournaments (
    id,
    player_id,
    player_email,
    player_nickname,
    slot_id,
    team_name,
    team_ovr,
    won_title,
    reached_round,
    champion_name,
    coins_awarded,
    goals_for,
    goals_against
  )
  values (
    coalesce(nullif(trim(p_id), ''), gen_random_uuid()::text),
    v_uid,
    coalesce(lower(v_profile.email), v_uid::text),
    coalesce(v_profile.nickname, 'Player'),
    case when upper(coalesce(p_slot_id, 'A')) = 'B' then 'B' else 'A' end,
    coalesce(p_team_name, ''),
    greatest(0, least(99, coalesce(p_team_ovr, 70))),
    coalesce(p_won_title, false),
    greatest(0, least(4, coalesce(p_reached_round, 0))),
    coalesce(p_champion_name, ''),
    greatest(0, least(10000, coalesce(p_coins_awarded, 0))),
    greatest(0, coalesce(p_goals_for, 0)),
    greatest(0, coalesce(p_goals_against, 0))
  )
  on conflict (id) do nothing;
end;
$$;

-- 4. RPC to fetch recent Matchday tournaments for current user
create or replace function public.get_my_matchday_history(p_limit integer default 20)
returns setof public.matchday_tournaments
language sql
stable
security definer
set search_path = public
as $$
  select *
  from public.matchday_tournaments
  where player_id = auth.uid()
  order by created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;

-- 5. Refresh public leaderboard & public profile RPCs with matchday + duel stats
drop function if exists public.get_public_leaderboard();
create or replace function public.get_public_leaderboard()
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
  duel_wins integer,
  duel_losses integer,
  matchday_wins integer,
  matchday_played integer,
  squad jsonb,
  stats jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    coalesce(p.email, p.id::text),
    p.nickname,
    coalesce(p.coins, 0)::bigint,
    coalesce(p.equipped_character_id, ''),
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
    coalesce(p.duel_wins, 0),
    coalesce(p.duel_losses, 0),
    greatest(coalesce(p.matchday_wins, 0), public.safe_stat_bigint(p.stats->>'matchdayWins')::integer),
    greatest(coalesce(p.matchday_played, 0), public.safe_stat_bigint(p.stats->>'matchdayPlayed')::integer),
    p.squad,
    p.stats
  from public.profiles p
  where p.role = 'student'
  order by p.coins desc, p.nickname asc;
$$;

drop function if exists public.get_public_player_profile(text);
create or replace function public.get_public_player_profile(p_identifier text)
returns table (
  id uuid,
  email text,
  nickname text,
  coins bigint,
  equipped_character_id text,
  unlocked_characters text[],
  character_counts jsonb,
  squad jsonb,
  duel_wins integer,
  duel_losses integer,
  matchday_wins integer,
  matchday_played integer,
  total_solved bigint,
  total_correct bigint,
  accuracy integer,
  best_streak bigint,
  daily_streak bigint,
  stats jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    coalesce(p.email, p.id::text),
    p.nickname,
    coalesce(p.coins, 0)::bigint,
    coalesce(p.equipped_character_id, ''),
    coalesce(p.unlocked_characters, array[]::text[]),
    coalesce(p.character_counts, '{}'::jsonb),
    coalesce(p.squad, '{"formation":"4-3-3","slots":[null,null,null,null,null,null,null,null,null,null,null],"managerId":null}'::jsonb),
    coalesce(p.duel_wins, 0),
    coalesce(p.duel_losses, 0),
    greatest(coalesce(p.matchday_wins, 0), public.safe_stat_bigint(p.stats->>'matchdayWins')::integer),
    greatest(coalesce(p.matchday_played, 0), public.safe_stat_bigint(p.stats->>'matchdayPlayed')::integer),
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
    coalesce(p.stats, '{}'::jsonb)
  from public.profiles p
  where p.role = 'student'
    and (
      lower(coalesce(p.email, '')) = lower(trim(coalesce(p_identifier, '')))
      or p.id::text = trim(coalesce(p_identifier, ''))
    )
  limit 1;
$$;

-- Permissions
revoke all on function public.record_matchday_tournament(text, text, text, integer, boolean, integer, text, integer, integer, integer) from public;
grant execute on function public.record_matchday_tournament(text, text, text, integer, boolean, integer, text, integer, integer, integer) to authenticated;

revoke all on function public.get_my_matchday_history(integer) from public;
grant execute on function public.get_my_matchday_history(integer) to authenticated;

revoke all on function public.get_public_leaderboard() from public;
grant execute on function public.get_public_leaderboard() to anon, authenticated;

revoke all on function public.get_public_player_profile(text) from public;
grant execute on function public.get_public_player_profile(text) to anon, authenticated;

-- Reload PostgREST schema cache immediately
notify pgrst, 'reload schema';
