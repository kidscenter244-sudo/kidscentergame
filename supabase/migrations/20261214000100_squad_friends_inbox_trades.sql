-- Kids Center Pro Games: 11-Player Squad Formation, Friends System, Inbox Notifications & Two-Party Card Trading

-- 0. Ensure base columns & overflow-safe helper exist on public.profiles (safe for older schemas)
alter table public.profiles
  add column if not exists email text,
  add column if not exists nickname text not null default 'Math Champion',
  add column if not exists role text not null default 'student',
  add column if not exists coins integer not null default 450,
  add column if not exists unlocked_characters text[] not null default array[]::text[],
  add column if not exists equipped_character_id text not null default '',
  add column if not exists character_counts jsonb not null default '{}'::jsonb,
  add column if not exists duel_wins integer not null default 0,
  add column if not exists duel_losses integer not null default 0,
  add column if not exists daily_streak integer not null default 0,
  add column if not exists last_active_date date,
  add column if not exists stats jsonb not null default '{"totalSolved":0,"totalCorrect":0,"totalCoinsEarned":450,"bestStreak":0}'::jsonb,
  add column if not exists history jsonb not null default '[]'::jsonb,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists squad jsonb not null default '{"formation":"4-3-3","slots":[null,null,null,null,null,null,null,null,null,null,null],"managerId":null}'::jsonb;

-- Backfill email from auth.users for any existing profiles missing an email
update public.profiles p
set email = lower(u.email)
from auth.users u
where p.id = u.id
  and (p.email is null or trim(p.email) = '');

-- Keep future signups populated with email
create or replace function public.handle_new_kids_center_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, nickname, role, unlocked_characters, equipped_character_id, daily_streak, last_active_date)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data->>'nickname', split_part(new.email, '@', 1)),
    'student',
    array[]::text[],
    '',
    1,
    current_date
  )
  on conflict (id) do update set email = coalesce(excluded.email, public.profiles.email);
  return new;
end;
$$;

-- Safe bigint stat parser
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

-- 1. Update public leaderboard RPC to include email & squad for profile inspection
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
    p.squad,
    p.stats
  from public.profiles p
  where p.role = 'student'
  order by p.coins desc, p.nickname asc;
$$;

-- 2. Public Player Profile RPC (inspect any student's squad, manager & owned cards)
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

-- 3. Friend Requests table
create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  sender_email text not null,
  sender_nickname text not null default '',
  sender_avatar_id text not null default '',
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  receiver_email text not null,
  receiver_nickname text not null default '',
  receiver_avatar_id text not null default '',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists friend_requests_sender_idx on public.friend_requests (sender_id, status);
create index if not exists friend_requests_receiver_idx on public.friend_requests (receiver_id, status);

alter table public.friend_requests enable row level security;

drop policy if exists "Users can view their own friend requests" on public.friend_requests;
create policy "Users can view their own friend requests"
  on public.friend_requests for select
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists "Users can insert friend requests as sender" on public.friend_requests;
create policy "Users can insert friend requests as sender"
  on public.friend_requests for insert
  to authenticated
  with check (auth.uid() = sender_id);

drop policy if exists "Receivers can update friend requests" on public.friend_requests;
create policy "Receivers can update friend requests"
  on public.friend_requests for update
  to authenticated
  using (auth.uid() = receiver_id);

grant select, insert, update on public.friend_requests to authenticated;

-- 4. Two-Party Player Card Trades table
create table if not exists public.card_trades (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  sender_email text not null,
  sender_nickname text not null default '',
  sender_avatar_id text not null default '',
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  receiver_email text not null,
  receiver_nickname text not null default '',
  receiver_avatar_id text not null default '',
  offered_card_id text not null,
  requested_card_id text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists card_trades_sender_idx on public.card_trades (sender_id, status);
create index if not exists card_trades_receiver_idx on public.card_trades (receiver_id, status);

alter table public.card_trades enable row level security;

drop policy if exists "Users can view their own card trades" on public.card_trades;
create policy "Users can view their own card trades"
  on public.card_trades for select
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists "Users can insert card trades as sender" on public.card_trades;
create policy "Users can insert card trades as sender"
  on public.card_trades for insert
  to authenticated
  with check (auth.uid() = sender_id);

drop policy if exists "Participants can update card trades" on public.card_trades;
create policy "Participants can update card trades"
  on public.card_trades for update
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = receiver_id);

grant select, insert, update on public.card_trades to authenticated;

-- 5. Helper function to normalize effective card counts jsonb for a profile
create or replace function public.effective_card_counts(
  p_counts jsonb,
  p_unlocked text[]
)
returns jsonb
language plpgsql
immutable
as $$
declare
  v_result jsonb := '{}'::jsonb;
  v_kv record;
  v_cid text;
begin
  if p_counts is not null and jsonb_typeof(p_counts) = 'object' then
    for v_kv in select key, value from jsonb_each_text(p_counts) loop
      if coalesce(nullif(v_kv.value, '')::integer, 0) > 0 then
        v_result := jsonb_set(v_result, array[v_kv.key], to_jsonb(v_kv.value::integer), true);
      end if;
    end loop;
  end if;

  if p_unlocked is not null then
    foreach v_cid in array p_unlocked loop
      if v_cid is not null and v_cid <> '' and not (v_result ? v_cid) then
        v_result := jsonb_set(v_result, array[v_cid], '1'::jsonb, true);
      end if;
    end loop;
  end if;

  return v_result;
end;
$$;

-- 6. Get authenticated player's Inbox (Friend Requests + Card Trades)
create or replace function public.get_my_social_inbox()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_reqs jsonb;
  v_trades jsonb;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select coalesce(jsonb_agg(row_to_json(r) order by r.created_at desc), '[]'::jsonb)
  into v_reqs
  from (
    select
      fr.id,
      fr.sender_id,
      fr.sender_email,
      coalesce(ps.nickname, fr.sender_nickname) as sender_nickname,
      coalesce(ps.equipped_character_id, fr.sender_avatar_id) as sender_avatar_id,
      fr.receiver_id,
      fr.receiver_email,
      coalesce(pr.nickname, fr.receiver_nickname) as receiver_nickname,
      coalesce(pr.equipped_character_id, fr.receiver_avatar_id) as receiver_avatar_id,
      fr.status,
      fr.created_at
    from public.friend_requests fr
    left join public.profiles ps on ps.id = fr.sender_id
    left join public.profiles pr on pr.id = fr.receiver_id
    where fr.sender_id = v_uid or fr.receiver_id = v_uid
  ) r;

  select coalesce(jsonb_agg(row_to_json(t) order by t.created_at desc), '[]'::jsonb)
  into v_trades
  from (
    select
      ct.id,
      ct.sender_id,
      ct.sender_email,
      coalesce(ps.nickname, ct.sender_nickname) as sender_nickname,
      coalesce(ps.equipped_character_id, ct.sender_avatar_id) as sender_avatar_id,
      ct.receiver_id,
      ct.receiver_email,
      coalesce(pr.nickname, ct.receiver_nickname) as receiver_nickname,
      coalesce(pr.equipped_character_id, ct.receiver_avatar_id) as receiver_avatar_id,
      ct.offered_card_id,
      ct.requested_card_id,
      ct.status,
      ct.created_at,
      ct.updated_at
    from public.card_trades ct
    left join public.profiles ps on ps.id = ct.sender_id
    left join public.profiles pr on pr.id = ct.receiver_id
    where ct.sender_id = v_uid or ct.receiver_id = v_uid
  ) t;

  return jsonb_build_object(
    'friend_requests', v_reqs,
    'card_trades', v_trades
  );
end;
$$;

-- 7. Send Friend Request RPC
create or replace function public.send_friend_request(p_receiver_identifier text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sender public.profiles%rowtype;
  v_receiver public.profiles%rowtype;
  v_new_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_sender from public.profiles where id = v_uid;
  if not found then
    raise exception 'Sender profile not found';
  end if;

  select * into v_receiver
  from public.profiles p
  where p.role = 'student'
    and (
      lower(coalesce(p.email, '')) = lower(trim(coalesce(p_receiver_identifier, '')))
      or p.id::text = trim(coalesce(p_receiver_identifier, ''))
    )
  limit 1;

  if not found then
    raise exception 'Target player not found';
  end if;

  if v_receiver.id = v_uid then
    raise exception 'You cannot add yourself as a friend';
  end if;

  if exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and ((fr.sender_id = v_uid and fr.receiver_id = v_receiver.id)
        or (fr.sender_id = v_receiver.id and fr.receiver_id = v_uid))
  ) then
    raise exception 'You are already friends';
  end if;

  if exists (
    select 1 from public.friend_requests fr
    where fr.status = 'pending'
      and ((fr.sender_id = v_uid and fr.receiver_id = v_receiver.id)
        or (fr.sender_id = v_receiver.id and fr.receiver_id = v_uid))
  ) then
    raise exception 'A friend request is already pending between you two';
  end if;

  insert into public.friend_requests (
    sender_id, sender_email, sender_nickname, sender_avatar_id,
    receiver_id, receiver_email, receiver_nickname, receiver_avatar_id,
    status
  ) values (
    v_sender.id, coalesce(lower(v_sender.email), v_sender.id::text), v_sender.nickname, coalesce(v_sender.equipped_character_id, ''),
    v_receiver.id, coalesce(lower(v_receiver.email), v_receiver.id::text), v_receiver.nickname, coalesce(v_receiver.equipped_character_id, ''),
    'pending'
  )
  returning id into v_new_id;

  return v_new_id;
end;
$$;

-- 8. Respond to Friend Request RPC (Accept or Decline)
create or replace function public.respond_friend_request(p_request_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_req public.friend_requests%rowtype;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_req from public.friend_requests where id = p_request_id for update;
  if not found or v_req.receiver_id <> v_uid or v_req.status <> 'pending' then
    raise exception 'Friend request not found or already handled';
  end if;

  update public.friend_requests
  set status = case when p_accept then 'accepted' else 'declined' end,
      updated_at = now()
  where id = p_request_id;
end;
$$;

-- 9. Propose Two-Party Card Trade RPC (Friends only)
create or replace function public.propose_card_trade(
  p_receiver_identifier text,
  p_offered_card_id text,
  p_requested_card_id text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sender public.profiles%rowtype;
  v_receiver public.profiles%rowtype;
  v_sender_counts jsonb;
  v_receiver_counts jsonb;
  v_new_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  if coalesce(p_offered_card_id, '') = '' or coalesce(p_requested_card_id, '') = '' then
    raise exception 'Both cards must be specified';
  end if;
  if p_offered_card_id = p_requested_card_id then
    raise exception 'Choose two different cards to trade';
  end if;

  select * into v_sender from public.profiles where id = v_uid;
  select * into v_receiver
  from public.profiles p
  where p.role = 'student'
    and (
      lower(coalesce(p.email, '')) = lower(trim(coalesce(p_receiver_identifier, '')))
      or p.id::text = trim(coalesce(p_receiver_identifier, ''))
    )
  limit 1;

  if not found or v_receiver.id = v_uid then
    raise exception 'Friend profile not found';
  end if;

  if not exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and ((fr.sender_id = v_uid and fr.receiver_id = v_receiver.id)
        or (fr.sender_id = v_receiver.id and fr.receiver_id = v_uid))
  ) then
    raise exception 'You must be friends to propose a trade';
  end if;

  v_sender_counts := public.effective_card_counts(v_sender.character_counts, v_sender.unlocked_characters);
  v_receiver_counts := public.effective_card_counts(v_receiver.character_counts, v_receiver.unlocked_characters);

  if coalesce((v_sender_counts->>p_offered_card_id)::integer, 0) < 1 then
    raise exception 'You do not own the offered card';
  end if;
  if coalesce((v_receiver_counts->>p_requested_card_id)::integer, 0) < 1 then
    raise exception 'Your friend does not own the requested card';
  end if;

  insert into public.card_trades (
    sender_id, sender_email, sender_nickname, sender_avatar_id,
    receiver_id, receiver_email, receiver_nickname, receiver_avatar_id,
    offered_card_id, requested_card_id, status
  ) values (
    v_sender.id, coalesce(lower(v_sender.email), v_sender.id::text), v_sender.nickname, coalesce(v_sender.equipped_character_id, ''),
    v_receiver.id, coalesce(lower(v_receiver.email), v_receiver.id::text), v_receiver.nickname, coalesce(v_receiver.equipped_character_id, ''),
    p_offered_card_id, p_requested_card_id, 'pending'
  )
  returning id into v_new_id;

  return v_new_id;
end;
$$;

-- 10. Respond to Card Trade RPC (Atomic two-party swap when accepted)
create or replace function public.respond_card_trade(p_trade_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_trade public.card_trades%rowtype;
  v_sender public.profiles%rowtype;
  v_receiver public.profiles%rowtype;
  v_sender_counts jsonb;
  v_receiver_counts jsonb;
  v_cnt integer;
  v_sender_unlocked text[];
  v_receiver_unlocked text[];
  v_sender_squad jsonb;
  v_receiver_squad jsonb;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_trade from public.card_trades where id = p_trade_id for update;
  if not found or v_trade.receiver_id <> v_uid or v_trade.status <> 'pending' then
    raise exception 'Trade offer not found or already closed';
  end if;

  if not p_accept then
    update public.card_trades
    set status = 'declined', updated_at = now()
    where id = p_trade_id;
    return;
  end if;

  -- Lock both player rows in deterministic UUID order to prevent deadlocks
  if v_trade.sender_id < v_trade.receiver_id then
    select * into v_sender from public.profiles where id = v_trade.sender_id for update;
    select * into v_receiver from public.profiles where id = v_trade.receiver_id for update;
  else
    select * into v_receiver from public.profiles where id = v_trade.receiver_id for update;
    select * into v_sender from public.profiles where id = v_trade.sender_id for update;
  end if;

  v_sender_counts := public.effective_card_counts(v_sender.character_counts, v_sender.unlocked_characters);
  v_receiver_counts := public.effective_card_counts(v_receiver.character_counts, v_receiver.unlocked_characters);

  if coalesce((v_sender_counts->>v_trade.offered_card_id)::integer, 0) < 1 then
    raise exception 'Sender no longer owns the offered card';
  end if;
  if coalesce((v_receiver_counts->>v_trade.requested_card_id)::integer, 0) < 1 then
    raise exception 'You no longer own the requested card';
  end if;

  -- Deduct offered card from sender, add requested card to sender
  v_cnt := (v_sender_counts->>v_trade.offered_card_id)::integer - 1;
  if v_cnt <= 0 then
    v_sender_counts := v_sender_counts - v_trade.offered_card_id;
  else
    v_sender_counts := jsonb_set(v_sender_counts, array[v_trade.offered_card_id], to_jsonb(v_cnt), true);
  end if;
  v_sender_counts := jsonb_set(
    v_sender_counts,
    array[v_trade.requested_card_id],
    to_jsonb(coalesce((v_sender_counts->>v_trade.requested_card_id)::integer, 0) + 1),
    true
  );

  -- Deduct requested card from receiver, add offered card to receiver
  v_cnt := (v_receiver_counts->>v_trade.requested_card_id)::integer - 1;
  if v_cnt <= 0 then
    v_receiver_counts := v_receiver_counts - v_trade.requested_card_id;
  else
    v_receiver_counts := jsonb_set(v_receiver_counts, array[v_trade.requested_card_id], to_jsonb(v_cnt), true);
  end if;
  v_receiver_counts := jsonb_set(
    v_receiver_counts,
    array[v_trade.offered_card_id],
    to_jsonb(coalesce((v_receiver_counts->>v_trade.offered_card_id)::integer, 0) + 1),
    true
  );

  select coalesce(array_agg(k), array[]::text[]) into v_sender_unlocked from jsonb_object_keys(v_sender_counts) as k;
  select coalesce(array_agg(k), array[]::text[]) into v_receiver_unlocked from jsonb_object_keys(v_receiver_counts) as k;

  -- Prune traded-away cards from squad if count reached 0
  v_sender_squad := coalesce(v_sender.squad, '{"formation":"4-3-3","slots":[null,null,null,null,null,null,null,null,null,null,null],"managerId":null}'::jsonb);
  if not (v_sender_counts ? v_trade.offered_card_id) then
    v_sender_squad := jsonb_set(
      v_sender_squad,
      '{slots}',
      coalesce(
        (select jsonb_agg(case when el = to_jsonb(v_trade.offered_card_id) then 'null'::jsonb else el end)
         from jsonb_array_elements(coalesce(v_sender_squad->'slots', '[null,null,null,null,null,null,null,null,null,null,null]'::jsonb)) as el),
        '[null,null,null,null,null,null,null,null,null,null,null]'::jsonb
      ),
      true
    );
    if v_sender_squad->>'managerId' = v_trade.offered_card_id then
      v_sender_squad := jsonb_set(v_sender_squad, '{managerId}', 'null'::jsonb, true);
    end if;
  end if;

  v_receiver_squad := coalesce(v_receiver.squad, '{"formation":"4-3-3","slots":[null,null,null,null,null,null,null,null,null,null,null],"managerId":null}'::jsonb);
  if not (v_receiver_counts ? v_trade.requested_card_id) then
    v_receiver_squad := jsonb_set(
      v_receiver_squad,
      '{slots}',
      coalesce(
        (select jsonb_agg(case when el = to_jsonb(v_trade.requested_card_id) then 'null'::jsonb else el end)
         from jsonb_array_elements(coalesce(v_receiver_squad->'slots', '[null,null,null,null,null,null,null,null,null,null,null]'::jsonb)) as el),
        '[null,null,null,null,null,null,null,null,null,null,null]'::jsonb
      ),
      true
    );
    if v_receiver_squad->>'managerId' = v_trade.requested_card_id then
      v_receiver_squad := jsonb_set(v_receiver_squad, '{managerId}', 'null'::jsonb, true);
    end if;
  end if;

  update public.profiles
  set
    character_counts = v_sender_counts,
    unlocked_characters = v_sender_unlocked,
    equipped_character_id = case
      when equipped_character_id = v_trade.offered_card_id and not (v_sender_counts ? v_trade.offered_card_id)
        then coalesce(v_sender_unlocked[1], '')
      else equipped_character_id
    end,
    squad = v_sender_squad,
    stats = jsonb_set(coalesce(stats, '{}'::jsonb), '{characterCounts}', v_sender_counts, true),
    updated_at = now()
  where id = v_sender.id;

  update public.profiles
  set
    character_counts = v_receiver_counts,
    unlocked_characters = v_receiver_unlocked,
    equipped_character_id = case
      when equipped_character_id = v_trade.requested_card_id and not (v_receiver_counts ? v_trade.requested_card_id)
        then coalesce(v_receiver_unlocked[1], '')
      else equipped_character_id
    end,
    squad = v_receiver_squad,
    stats = jsonb_set(coalesce(stats, '{}'::jsonb), '{characterCounts}', v_receiver_counts, true),
    updated_at = now()
  where id = v_receiver.id;

  update public.card_trades
  set status = 'accepted', updated_at = now()
  where id = p_trade_id;
end;
$$;

-- 11. Cancel pending Trade Offer RPC (Sender only)
create or replace function public.cancel_card_trade(p_trade_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  update public.card_trades
  set status = 'cancelled', updated_at = now()
  where id = p_trade_id and sender_id = v_uid and status = 'pending';
end;
$$;

-- Permissions
revoke all on function public.get_public_leaderboard() from public;
grant execute on function public.get_public_leaderboard() to anon, authenticated;

revoke all on function public.get_public_player_profile(text) from public;
grant execute on function public.get_public_player_profile(text) to anon, authenticated;

revoke all on function public.get_my_social_inbox() from public;
grant execute on function public.get_my_social_inbox() to authenticated;

revoke all on function public.send_friend_request(text) from public;
grant execute on function public.send_friend_request(text) to authenticated;

revoke all on function public.respond_friend_request(uuid, boolean) from public;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;

revoke all on function public.propose_card_trade(text, text, text) from public;
grant execute on function public.propose_card_trade(text, text, text) to authenticated;

revoke all on function public.respond_card_trade(uuid, boolean) from public;
grant execute on function public.respond_card_trade(uuid, boolean) to authenticated;

revoke all on function public.cancel_card_trade(uuid) from public;
grant execute on function public.cancel_card_trade(uuid) to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.friend_requests;
exception when others then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.card_trades;
exception when others then null;
end $$;

-- Reload PostgREST schema cache immediately so new RPC functions and tables are callable right away
notify pgrst, 'reload schema';
