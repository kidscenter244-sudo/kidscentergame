import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CardTradeRecord, FriendRequestRecord, PublicPlayerProfile, UserAccount } from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { createEmptySquad, normalizeSquad, useAuth } from './AuthContext';

interface SocialContextType {
  friendRequests: FriendRequestRecord[];
  cardTrades: CardTradeRecord[];
  incomingFriendRequests: FriendRequestRecord[];
  outgoingFriendRequests: FriendRequestRecord[];
  friends: Array<{ email: string; nickname: string; avatarId: string }>;
  incomingTrades: CardTradeRecord[];
  outgoingTrades: CardTradeRecord[];
  completedTrades: CardTradeRecord[];
  unreadInboxCount: number;
  isFriendWith: (email: string) => boolean;
  getFriendshipState: (email: string) => {
    status: 'self' | 'none' | 'friends' | 'outgoing' | 'incoming';
    requestId?: string;
  };
  refreshSocialInbox: () => Promise<void>;
  getPublicProfile: (identifier: string, fallbackName?: string) => Promise<PublicPlayerProfile | null>;
  sendFriendRequest: (
    targetIdentifier: string,
    targetNickname?: string,
    targetAvatarId?: string
  ) => Promise<{ ok: boolean; message: string }>;
  respondFriendRequest: (requestId: string, accept: boolean) => Promise<{ ok: boolean; message: string }>;
  proposeCardTrade: (
    receiverIdentifier: string,
    offeredCardId: string,
    requestedCardId: string,
    receiverNickname?: string,
    receiverAvatarId?: string
  ) => Promise<{ ok: boolean; message: string }>;
  respondCardTrade: (tradeId: string, accept: boolean) => Promise<{ ok: boolean; message: string }>;
  cancelCardTrade: (tradeId: string) => Promise<{ ok: boolean; message: string }>;
}

const LOCAL_ACCOUNTS_KEY = 'kids_center_local_accounts';
const FRIEND_REQUESTS_KEY = 'kids_center_friend_requests';
const CARD_TRADES_KEY = 'kids_center_card_trades';

interface LocalAccountEntry {
  password: string;
  profile: UserAccount;
  updatedAt: string;
}

const readLocalJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const writeLocalJson = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error(`Failed writing ${key}:`, e);
  }
};

const extractCounts = (profile?: Partial<UserAccount> | null): Record<string, number> => {
  const counts: Record<string, number> = {};
  const explicit = profile?.characterCounts || profile?.stats?.characterCounts || {};
  for (const [cid, val] of Object.entries(explicit)) {
    const n = Math.floor(Number(val) || 0);
    if (n > 0) counts[cid] = n;
  }
  for (const cid of profile?.unlockedCharacters || []) {
    if (!counts[cid] || counts[cid] < 1) counts[cid] = 1;
  }
  return counts;
};

const toPublicProfileFromLocal = (emailKey: string, profile: UserAccount): PublicPlayerProfile => {
  const counts = extractCounts(profile);
  const unlocked = Object.keys(counts);
  const totalSolved = Number(profile.stats?.totalSolved ?? 0);
  const totalCorrect = Number(profile.stats?.totalCorrect ?? 0);
  return {
    id: emailKey,
    email: (profile.email || emailKey).toLowerCase(),
    nickname: profile.nickname || emailKey.split('@')[0],
    coins: Number(profile.coins ?? 0),
    accuracy: totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 100) : 100,
    totalSolved,
    totalCorrect,
    bestStreak: Number(profile.stats?.bestStreak ?? 0),
    dailyStreak: Number(profile.stats?.dailyStreak ?? 0),
    duelWins: Number(profile.stats?.duelWins ?? 0),
    duelLosses: Number(profile.stats?.duelLosses ?? 0),
    equippedCharacterId: profile.equippedCharacterId || unlocked[0] || '',
    unlockedCharacters: unlocked,
    characterCounts: counts,
    squad: normalizeSquad(profile.squad, counts)
  };
};

const SocialContext = createContext<SocialContextType | undefined>(undefined);

export const SocialProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, studentRoster, reloadProfile } = useAuth();
  const [friendRequests, setFriendRequests] = useState<FriendRequestRecord[]>([]);
  const [cardTrades, setCardTrades] = useState<CardTradeRecord[]>([]);
  const syncedAcceptedTradeIdsRef = useRef<Set<string>>(new Set());

  const myEmail = (user?.email || '').trim().toLowerCase();

  const refreshSocialInbox = useCallback(async () => {
    if (!myEmail || user?.role !== 'student') {
      setFriendRequests([]);
      setCardTrades([]);
      return;
    }

    if (!isSupabaseConfigured) {
      const allRequests = readLocalJson<FriendRequestRecord[]>(FRIEND_REQUESTS_KEY, []);
      const allTrades = readLocalJson<CardTradeRecord[]>(CARD_TRADES_KEY, []);
      const mineReq = allRequests.filter(
        (r) => r.senderEmail.toLowerCase() === myEmail || r.receiverEmail.toLowerCase() === myEmail
      );
      const mineTrades = allTrades.filter(
        (tr) => tr.senderEmail.toLowerCase() === myEmail || tr.receiverEmail.toLowerCase() === myEmail
      );
      setFriendRequests(mineReq);
      setCardTrades(mineTrades);

      // Sync profile if any accepted trade just completed for us as sender
      const newlyAccepted = mineTrades.find(
        (tr) =>
          tr.status === 'accepted' &&
          tr.senderEmail.toLowerCase() === myEmail &&
          !syncedAcceptedTradeIdsRef.current.has(tr.id)
      );
      if (newlyAccepted) {
        mineTrades.forEach((tr) => {
          if (tr.status === 'accepted') syncedAcceptedTradeIdsRef.current.add(tr.id);
        });
        await reloadProfile();
      } else {
        mineTrades.forEach((tr) => {
          if (tr.status === 'accepted') syncedAcceptedTradeIdsRef.current.add(tr.id);
        });
      }
      return;
    }

    const isMissingRpcErr = (err: any) => {
      const msg = String(err?.message || '').toLowerCase();
      const code = String(err?.code || '');
      return code === 'PGRST202' || msg.includes('schema cache') || msg.includes('could not find the function');
    };

    try {
      const { data, error } = await supabase.rpc('get_my_social_inbox');
      let rawReqs: any[] = [];
      let rawTrades: any[] = [];

      if (error || !data) {
        if (error && isMissingRpcErr(error)) {
          const { data: authData } = await supabase.auth.getUser();
          const uid = authData?.user?.id;
          if (!uid) return;
          const [reqsRes, tradesRes] = await Promise.all([
            supabase
              .from('friend_requests')
              .select('*')
              .or(`sender_id.eq.${uid},receiver_id.eq.${uid}`)
              .order('created_at', { ascending: false }),
            supabase
              .from('card_trades')
              .select('*')
              .or(`sender_id.eq.${uid},receiver_id.eq.${uid}`)
              .order('created_at', { ascending: false })
          ]);
          if (reqsRes.error && tradesRes.error) return;
          rawReqs = Array.isArray(reqsRes.data) ? reqsRes.data : [];
          rawTrades = Array.isArray(tradesRes.data) ? tradesRes.data : [];
        } else {
          if (error) console.warn('get_my_social_inbox warning:', error.message);
          return;
        }
      } else {
        const parsed = typeof data === 'string' ? JSON.parse(data) : data;
        rawReqs = Array.isArray(parsed?.friend_requests) ? parsed.friend_requests : [];
        rawTrades = Array.isArray(parsed?.card_trades) ? parsed.card_trades : [];
      }

      const mappedReqs: FriendRequestRecord[] = rawReqs.map((r) => ({
        id: String(r.id),
        senderEmail: String(r.sender_email || '').toLowerCase(),
        senderNickname: String(r.sender_nickname || r.sender_email || 'Player'),
        senderAvatarId: String(r.sender_avatar_id || ''),
        receiverEmail: String(r.receiver_email || '').toLowerCase(),
        receiverNickname: String(r.receiver_nickname || r.receiver_email || 'Player'),
        receiverAvatarId: String(r.receiver_avatar_id || ''),
        status: (r.status || 'pending') as FriendRequestRecord['status'],
        createdAt: String(r.created_at || new Date().toISOString())
      }));

      const mappedTrades: CardTradeRecord[] = rawTrades.map((tr) => ({
        id: String(tr.id),
        senderEmail: String(tr.sender_email || '').toLowerCase(),
        senderNickname: String(tr.sender_nickname || tr.sender_email || 'Player'),
        senderAvatarId: String(tr.sender_avatar_id || ''),
        receiverEmail: String(tr.receiver_email || '').toLowerCase(),
        receiverNickname: String(tr.receiver_nickname || tr.receiver_email || 'Player'),
        receiverAvatarId: String(tr.receiver_avatar_id || ''),
        offeredCardId: String(tr.offered_card_id || ''),
        requestedCardId: String(tr.requested_card_id || ''),
        status: (tr.status || 'pending') as CardTradeRecord['status'],
        createdAt: String(tr.created_at || new Date().toISOString()),
        updatedAt: tr.updated_at ? String(tr.updated_at) : undefined
      }));

      setFriendRequests(mappedReqs);
      setCardTrades(mappedTrades);

      const newlyAccepted = mappedTrades.find(
        (tr) =>
          tr.status === 'accepted' &&
          tr.senderEmail.toLowerCase() === myEmail &&
          !syncedAcceptedTradeIdsRef.current.has(tr.id)
      );
      mappedTrades.forEach((tr) => {
        if (tr.status === 'accepted') syncedAcceptedTradeIdsRef.current.add(tr.id);
      });
      if (newlyAccepted) {
        await reloadProfile();
      }
    } catch (e) {
      console.warn('Social inbox refresh warning:', e);
    }
  }, [myEmail, user?.role, reloadProfile]);

  useEffect(() => {
    if (!myEmail || user?.role !== 'student') {
      setFriendRequests([]);
      setCardTrades([]);
      return;
    }

    void refreshSocialInbox();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshSocialInbox();
      }
    }, 15000);

    const handleStorage = (ev: StorageEvent) => {
      if (
        !ev.key ||
        ev.key === FRIEND_REQUESTS_KEY ||
        ev.key === CARD_TRADES_KEY ||
        ev.key === LOCAL_ACCOUNTS_KEY
      ) {
        void refreshSocialInbox();
      }
    };
    window.addEventListener('storage', handleStorage);

    let channel: ReturnType<typeof supabase.channel> | null = null;
    if (isSupabaseConfigured) {
      channel = supabase
        .channel(`social-inbox-${myEmail}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests' }, () => {
          void refreshSocialInbox();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'card_trades' }, () => {
          void refreshSocialInbox();
        })
        .subscribe();
    }

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', handleStorage);
      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [myEmail, user?.role, refreshSocialInbox]);

  const incomingFriendRequests = useMemo(
    () =>
      friendRequests
        .filter((r) => r.status === 'pending' && r.receiverEmail.toLowerCase() === myEmail)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [friendRequests, myEmail]
  );

  const outgoingFriendRequests = useMemo(
    () =>
      friendRequests
        .filter((r) => r.status === 'pending' && r.senderEmail.toLowerCase() === myEmail)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [friendRequests, myEmail]
  );

  const friends = useMemo(() => {
    const map = new Map<string, { email: string; nickname: string; avatarId: string }>();
    for (const r of friendRequests) {
      if (r.status !== 'accepted') continue;
      const s = r.senderEmail.toLowerCase();
      const rec = r.receiverEmail.toLowerCase();
      if (s === myEmail && rec && rec !== myEmail) {
        map.set(rec, {
          email: rec,
          nickname: r.receiverNickname || rec.split('@')[0],
          avatarId: r.receiverAvatarId || ''
        });
      } else if (rec === myEmail && s && s !== myEmail) {
        map.set(s, {
          email: s,
          nickname: r.senderNickname || s.split('@')[0],
          avatarId: r.senderAvatarId || ''
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.nickname.localeCompare(b.nickname));
  }, [friendRequests, myEmail]);

  const incomingTrades = useMemo(
    () =>
      cardTrades
        .filter((tr) => tr.status === 'pending' && tr.receiverEmail.toLowerCase() === myEmail)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [cardTrades, myEmail]
  );

  const outgoingTrades = useMemo(
    () =>
      cardTrades
        .filter((tr) => tr.status === 'pending' && tr.senderEmail.toLowerCase() === myEmail)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [cardTrades, myEmail]
  );

  const completedTrades = useMemo(
    () =>
      cardTrades
        .filter((tr) => tr.status !== 'pending')
        .sort(
          (a, b) =>
            new Date(b.updatedAt || b.createdAt).getTime() -
            new Date(a.updatedAt || a.createdAt).getTime()
        )
        .slice(0, 20),
    [cardTrades]
  );

  const unreadInboxCount = incomingFriendRequests.length + incomingTrades.length;

  const isFriendWith = useCallback(
    (email: string) => {
      const clean = email.trim().toLowerCase();
      return friends.some((f) => f.email.toLowerCase() === clean);
    },
    [friends]
  );

  const getFriendshipState = useCallback(
    (email: string) => {
      const clean = email.trim().toLowerCase();
      if (!clean) return { status: 'none' as const };
      if (clean === myEmail) return { status: 'self' as const };
      if (friends.some((f) => f.email.toLowerCase() === clean)) {
        return { status: 'friends' as const };
      }
      const inc = incomingFriendRequests.find((r) => r.senderEmail.toLowerCase() === clean);
      if (inc) return { status: 'incoming' as const, requestId: inc.id };
      const out = outgoingFriendRequests.find((r) => r.receiverEmail.toLowerCase() === clean);
      if (out) return { status: 'outgoing' as const, requestId: out.id };
      return { status: 'none' as const };
    },
    [friends, incomingFriendRequests, outgoingFriendRequests, myEmail]
  );

  const getPublicProfile = useCallback(
    async (identifier: string, fallbackName?: string): Promise<PublicPlayerProfile | null> => {
      const clean = identifier.trim();
      if (!clean) return null;
      const lower = clean.toLowerCase();

      if (user && (user.email.toLowerCase() === lower)) {
        return toPublicProfileFromLocal(user.email.toLowerCase(), user);
      }

      if (!isSupabaseConfigured) {
        const accounts = readLocalJson<Record<string, LocalAccountEntry>>(LOCAL_ACCOUNTS_KEY, {});
        if (accounts[lower]?.profile) {
          return toPublicProfileFromLocal(lower, accounts[lower].profile);
        }
        const matchEntry = Object.entries(accounts).find(
          ([k, entry]) =>
            k.toLowerCase() === lower || entry?.profile?.email?.toLowerCase() === lower
        );
        if (matchEntry) {
          return toPublicProfileFromLocal(matchEntry[0], matchEntry[1].profile);
        }
        const cached = readLocalJson<UserAccount | null>(`kids_center_user_${lower}`, null);
        if (cached) {
          return toPublicProfileFromLocal(lower, cached);
        }
        const rosterMatch = studentRoster.find(
          (r) => r.email.toLowerCase() === lower || r.id.toLowerCase() === lower
        );
        if (rosterMatch) {
          const counts = extractCounts(rosterMatch);
          return {
            id: rosterMatch.id,
            email: rosterMatch.email || lower,
            nickname: rosterMatch.name || fallbackName || 'Player',
            coins: rosterMatch.coins,
            accuracy: rosterMatch.accuracy,
            totalSolved: rosterMatch.totalSolved,
            totalCorrect: rosterMatch.totalCorrect,
            bestStreak: rosterMatch.bestStreak,
            dailyStreak: rosterMatch.dailyStreak,
            duelWins: rosterMatch.duelWins || 0,
            duelLosses: rosterMatch.duelLosses || 0,
            equippedCharacterId: rosterMatch.equippedCharacterId || '',
            unlockedCharacters: rosterMatch.unlockedCharacters || Object.keys(counts),
            characterCounts: counts,
            squad: rosterMatch.squad || createEmptySquad()
          };
        }
        return null;
      }

      try {
        const { data, error } = await supabase.rpc('get_public_player_profile', {
          p_identifier: clean
        });
        if (!error && data) {
          const row = Array.isArray(data) ? data[0] : data;
          if (row) {
            const stats = row.stats && typeof row.stats === 'object' ? row.stats : {};
            const unlockedRaw = Array.isArray(row.unlocked_characters) ? row.unlocked_characters : [];
            const counts = extractCounts({
              unlockedCharacters: unlockedRaw,
              characterCounts: row.character_counts,
              stats
            });
            const unlocked = Object.keys(counts);
            const totalSolved = Number(row.total_solved ?? stats.totalSolved ?? 0);
            const totalCorrect = Number(row.total_correct ?? stats.totalCorrect ?? 0);
            return {
              id: String(row.id || clean),
              email: String(row.email || lower).toLowerCase(),
              nickname: String(row.nickname || fallbackName || 'Player'),
              coins: Number(row.coins ?? 0),
              accuracy: Number(
                row.accuracy ?? (totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 100) : 100)
              ),
              totalSolved,
              totalCorrect,
              bestStreak: Number(row.best_streak ?? stats.bestStreak ?? 0),
              dailyStreak: Number(row.daily_streak ?? stats.dailyStreak ?? 0),
              duelWins: Number(row.duel_wins ?? stats.duelWins ?? 0),
              duelLosses: Number(row.duel_losses ?? stats.duelLosses ?? 0),
              equippedCharacterId: String(row.equipped_character_id || unlocked[0] || ''),
              unlockedCharacters: unlocked,
              characterCounts: counts,
              squad: normalizeSquad(row.squad || stats.squad, counts)
            };
          }
        }
      } catch (e) {
        console.warn('get_public_player_profile RPC fallback:', e);
      }

      const rosterMatch = studentRoster.find(
        (r) => r.email.toLowerCase() === lower || r.id.toLowerCase() === lower
      );
      if (rosterMatch) {
        const counts = extractCounts(rosterMatch);
        return {
          id: rosterMatch.id,
          email: rosterMatch.email || rosterMatch.id,
          nickname: rosterMatch.name || fallbackName || 'Player',
          coins: rosterMatch.coins,
          accuracy: rosterMatch.accuracy,
          totalSolved: rosterMatch.totalSolved,
          totalCorrect: rosterMatch.totalCorrect,
          bestStreak: rosterMatch.bestStreak,
          dailyStreak: rosterMatch.dailyStreak,
          duelWins: rosterMatch.duelWins || 0,
          duelLosses: rosterMatch.duelLosses || 0,
          equippedCharacterId: rosterMatch.equippedCharacterId || '',
          unlockedCharacters: rosterMatch.unlockedCharacters || Object.keys(counts),
          characterCounts: counts,
          squad: rosterMatch.squad || createEmptySquad()
        };
      }
      return null;
    },
    [user, studentRoster]
  );

  const sendFriendRequest = useCallback(
    async (targetIdentifier: string, targetNickname?: string, targetAvatarId?: string) => {
      if (!user || !myEmail) return { ok: false, message: 'Sign in first.' };
      const cleanTarget = targetIdentifier.trim().toLowerCase();
      if (!cleanTarget || cleanTarget === myEmail) {
        return { ok: false, message: 'Cannot add yourself as a friend.' };
      }

      if (!isSupabaseConfigured) {
        const all = readLocalJson<FriendRequestRecord[]>(FRIEND_REQUESTS_KEY, []);
        const alreadyAccepted = all.some(
          (r) =>
            r.status === 'accepted' &&
            ((r.senderEmail.toLowerCase() === myEmail && r.receiverEmail.toLowerCase() === cleanTarget) ||
              (r.receiverEmail.toLowerCase() === myEmail && r.senderEmail.toLowerCase() === cleanTarget))
        );
        if (alreadyAccepted) {
          return { ok: false, message: 'You are already friends!' };
        }
        const alreadyPending = all.find(
          (r) =>
            r.status === 'pending' &&
            ((r.senderEmail.toLowerCase() === myEmail && r.receiverEmail.toLowerCase() === cleanTarget) ||
              (r.receiverEmail.toLowerCase() === myEmail && r.senderEmail.toLowerCase() === cleanTarget))
        );
        if (alreadyPending) {
          if (alreadyPending.receiverEmail.toLowerCase() === myEmail) {
            return { ok: false, message: 'This player already sent you a friend request! Check your Inbox.' };
          }
          return { ok: false, message: 'Friend request already sent.' };
        }

        const targetProfile = await getPublicProfile(cleanTarget, targetNickname);
        const newReq: FriendRequestRecord = {
          id: `fr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          senderEmail: myEmail,
          senderNickname: user.nickname,
          senderAvatarId: user.equippedCharacterId || '',
          receiverEmail: targetProfile?.email || cleanTarget,
          receiverNickname: targetProfile?.nickname || targetNickname || cleanTarget.split('@')[0],
          receiverAvatarId: targetProfile?.equippedCharacterId || targetAvatarId || '',
          status: 'pending',
          createdAt: new Date().toISOString()
        };
        writeLocalJson(FRIEND_REQUESTS_KEY, [newReq, ...all]);
        await refreshSocialInbox();
        return { ok: true, message: 'Friend request sent!' };
      }

      const { error } = await supabase.rpc('send_friend_request', {
        p_receiver_identifier: targetIdentifier.trim()
      });
      if (error) {
        const errMsg = String(error.message || '').toLowerCase();
        const isSchemaMissing =
          error.code === 'PGRST202' ||
          errMsg.includes('schema cache') ||
          errMsg.includes('could not find the function');
        if (isSchemaMissing) {
          const { data: authData } = await supabase.auth.getUser();
          const uid = authData?.user?.id;
          const clean = targetIdentifier.trim().toLowerCase();
          const rosterMatch = studentRoster.find(
            (r) => r.email.toLowerCase() === clean || r.id.toLowerCase() === clean
          );
          const receiverId =
            rosterMatch && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(rosterMatch.id) ? rosterMatch.id : null;
          if (uid && receiverId && receiverId !== uid) {
            const { error: insertErr } = await supabase.from('friend_requests').insert({
              sender_id: uid,
              sender_email: myEmail,
              sender_nickname: user.nickname,
              sender_avatar_id: user.equippedCharacterId || '',
              receiver_id: receiverId,
              receiver_email: (rosterMatch?.email || clean).toLowerCase(),
              receiver_nickname: rosterMatch?.name || targetNickname || clean.split('@')[0],
              receiver_avatar_id: rosterMatch?.equippedCharacterId || targetAvatarId || '',
              status: 'pending'
            });
            if (!insertErr) {
              await refreshSocialInbox();
              return { ok: true, message: 'Friend request sent!' };
            }
          }
          return {
            ok: false,
            message:
              'يرجى تشغيل كود SQL المحدّث في Supabase SQL Editor (شامل NOTIFY pgrst) ليتم تحديث الدوال / Please run the updated SQL migration in Supabase SQL Editor.'
          };
        }
        return { ok: false, message: error.message || 'Could not send friend request.' };
      }
      await refreshSocialInbox();
      return { ok: true, message: 'Friend request sent!' };
    },
    [user, myEmail, studentRoster, getPublicProfile, refreshSocialInbox]
  );

  const respondFriendRequest = useCallback(
    async (requestId: string, accept: boolean) => {
      if (!user || !myEmail) return { ok: false, message: 'Sign in first.' };

      if (!isSupabaseConfigured) {
        const all = readLocalJson<FriendRequestRecord[]>(FRIEND_REQUESTS_KEY, []);
        const updated = all.map((r) => {
          if (r.id === requestId && r.receiverEmail.toLowerCase() === myEmail && r.status === 'pending') {
            return {
              ...r,
              receiverNickname: user.nickname,
              receiverAvatarId: user.equippedCharacterId || r.receiverAvatarId,
              status: accept ? ('accepted' as const) : ('declined' as const)
            };
          }
          return r;
        });
        writeLocalJson(FRIEND_REQUESTS_KEY, updated);
        await refreshSocialInbox();
        return { ok: true, message: accept ? 'Friend request accepted!' : 'Friend request declined.' };
      }

      const { error } = await supabase.rpc('respond_friend_request', {
        p_request_id: requestId,
        p_accept: accept
      });
      if (error) {
        const errMsg = String(error.message || '').toLowerCase();
        if (error.code === 'PGRST202' || errMsg.includes('schema cache') || errMsg.includes('could not find the function')) {
          const { error: updErr } = await supabase
            .from('friend_requests')
            .update({ status: accept ? 'accepted' : 'declined', updated_at: new Date().toISOString() })
            .eq('id', requestId);
          if (!updErr) {
            await refreshSocialInbox();
            return { ok: true, message: accept ? 'Friend request accepted!' : 'Friend request declined.' };
          }
        }
        return { ok: false, message: error.message || 'Failed to respond to request.' };
      }
      await refreshSocialInbox();
      return { ok: true, message: accept ? 'Friend request accepted!' : 'Friend request declined.' };
    },
    [user, myEmail, refreshSocialInbox]
  );

  const proposeCardTrade = useCallback(
    async (
      receiverIdentifier: string,
      offeredCardId: string,
      requestedCardId: string,
      receiverNickname?: string,
      receiverAvatarId?: string
    ) => {
      if (!user || !myEmail) return { ok: false, message: 'Sign in first.' };
      if (!offeredCardId || !requestedCardId) {
        return { ok: false, message: 'Please pick both your player and your friend player.' };
      }
      if (offeredCardId === requestedCardId) {
        return { ok: false, message: 'Choose two different cards to trade.' };
      }

      const myCounts = extractCounts(user);
      if ((myCounts[offeredCardId] || 0) < 1) {
        return { ok: false, message: 'You do not own the offered player card.' };
      }

      if (!isSupabaseConfigured) {
        const cleanRec = receiverIdentifier.trim().toLowerCase();
        if (!isFriendWith(cleanRec)) {
          return { ok: false, message: 'You must be friends before proposing a player trade.' };
        }
        const targetProfile = await getPublicProfile(cleanRec, receiverNickname);
        if (!targetProfile || (targetProfile.characterCounts[requestedCardId] || 0) < 1) {
          return { ok: false, message: 'Your friend does not own the requested player.' };
        }

        const allTrades = readLocalJson<CardTradeRecord[]>(CARD_TRADES_KEY, []);
        const duplicatePending = allTrades.some(
          (tr) =>
            tr.status === 'pending' &&
            tr.senderEmail.toLowerCase() === myEmail &&
            tr.receiverEmail.toLowerCase() === cleanRec &&
            tr.offeredCardId === offeredCardId &&
            tr.requestedCardId === requestedCardId
        );
        if (duplicatePending) {
          return { ok: false, message: 'This exact trade offer is already pending.' };
        }

        const newTrade: CardTradeRecord = {
          id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          senderEmail: myEmail,
          senderNickname: user.nickname,
          senderAvatarId: user.equippedCharacterId || '',
          receiverEmail: targetProfile.email,
          receiverNickname: targetProfile.nickname || receiverNickname || cleanRec.split('@')[0],
          receiverAvatarId: targetProfile.equippedCharacterId || receiverAvatarId || '',
          offeredCardId,
          requestedCardId,
          status: 'pending',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        writeLocalJson(CARD_TRADES_KEY, [newTrade, ...allTrades]);
        await refreshSocialInbox();
        return { ok: true, message: 'Trade offer sent! Waiting for your friend to accept.' };
      }

      const { error } = await supabase.rpc('propose_card_trade', {
        p_receiver_identifier: receiverIdentifier.trim(),
        p_offered_card_id: offeredCardId,
        p_requested_card_id: requestedCardId
      });
      if (error) {
        return { ok: false, message: error.message || 'Could not propose trade.' };
      }
      await refreshSocialInbox();
      return { ok: true, message: 'Trade offer sent! Waiting for your friend to accept.' };
    },
    [user, myEmail, isFriendWith, getPublicProfile, refreshSocialInbox]
  );

  const respondCardTrade = useCallback(
    async (tradeId: string, accept: boolean) => {
      if (!user || !myEmail) return { ok: false, message: 'Sign in first.' };

      if (!isSupabaseConfigured) {
        const allTrades = readLocalJson<CardTradeRecord[]>(CARD_TRADES_KEY, []);
        const trade = allTrades.find((tr) => tr.id === tradeId);
        if (!trade || trade.receiverEmail.toLowerCase() !== myEmail || trade.status !== 'pending') {
          return { ok: false, message: 'Trade offer not found or already closed.' };
        }

        if (!accept) {
          const next = allTrades.map((tr) =>
            tr.id === tradeId ? { ...tr, status: 'declined' as const, updatedAt: new Date().toISOString() } : tr
          );
          writeLocalJson(CARD_TRADES_KEY, next);
          await refreshSocialInbox();
          return { ok: true, message: 'Trade offer declined.' };
        }

        const accounts = readLocalJson<Record<string, LocalAccountEntry>>(LOCAL_ACCOUNTS_KEY, {});
        const sEmail = trade.senderEmail.toLowerCase();
        const rEmail = trade.receiverEmail.toLowerCase();
        const senderProfile =
          accounts[sEmail]?.profile || readLocalJson<UserAccount | null>(`kids_center_user_${sEmail}`, null);
        const receiverProfile =
          accounts[rEmail]?.profile || readLocalJson<UserAccount | null>(`kids_center_user_${rEmail}`, null);

        if (!senderProfile || !receiverProfile) {
          return { ok: false, message: 'One of the player profiles could not be located.' };
        }

        const senderCounts = extractCounts(senderProfile);
        const receiverCounts = extractCounts(receiverProfile);

        if ((senderCounts[trade.offeredCardId] || 0) < 1) {
          return { ok: false, message: 'Sender no longer owns the offered card.' };
        }
        if ((receiverCounts[trade.requestedCardId] || 0) < 1) {
          return { ok: false, message: 'You no longer own the requested card.' };
        }

        // Perform atomic two-way swap
        if (senderCounts[trade.offeredCardId] - 1 <= 0) delete senderCounts[trade.offeredCardId];
        else senderCounts[trade.offeredCardId] -= 1;
        senderCounts[trade.requestedCardId] = (senderCounts[trade.requestedCardId] || 0) + 1;

        if (receiverCounts[trade.requestedCardId] - 1 <= 0) delete receiverCounts[trade.requestedCardId];
        else receiverCounts[trade.requestedCardId] -= 1;
        receiverCounts[trade.offeredCardId] = (receiverCounts[trade.offeredCardId] || 0) + 1;

        const senderUnlocked = Object.keys(senderCounts);
        const receiverUnlocked = Object.keys(receiverCounts);

        const nextSender: UserAccount = {
          ...senderProfile,
          unlockedCharacters: senderUnlocked,
          characterCounts: senderCounts,
          equippedCharacterId:
            senderProfile.equippedCharacterId && senderCounts[senderProfile.equippedCharacterId] > 0
              ? senderProfile.equippedCharacterId
              : senderUnlocked[0] || '',
          squad: normalizeSquad(senderProfile.squad, senderCounts),
          stats: { ...senderProfile.stats, characterCounts: senderCounts }
        };

        const nextReceiver: UserAccount = {
          ...receiverProfile,
          unlockedCharacters: receiverUnlocked,
          characterCounts: receiverCounts,
          equippedCharacterId:
            receiverProfile.equippedCharacterId && receiverCounts[receiverProfile.equippedCharacterId] > 0
              ? receiverProfile.equippedCharacterId
              : receiverUnlocked[0] || '',
          squad: normalizeSquad(receiverProfile.squad, receiverCounts),
          stats: { ...receiverProfile.stats, characterCounts: receiverCounts }
        };

        if (accounts[sEmail]) {
          accounts[sEmail] = { ...accounts[sEmail], profile: nextSender, updatedAt: new Date().toISOString() };
        }
        if (accounts[rEmail]) {
          accounts[rEmail] = { ...accounts[rEmail], profile: nextReceiver, updatedAt: new Date().toISOString() };
        }
        writeLocalJson(LOCAL_ACCOUNTS_KEY, accounts);
        writeLocalJson(`kids_center_user_${sEmail}`, nextSender);
        writeLocalJson(`kids_center_user_${rEmail}`, nextReceiver);

        const nextTrades = allTrades.map((tr) =>
          tr.id === tradeId ? { ...tr, status: 'accepted' as const, updatedAt: new Date().toISOString() } : tr
        );
        writeLocalJson(CARD_TRADES_KEY, nextTrades);
        syncedAcceptedTradeIdsRef.current.add(tradeId);
        await reloadProfile();
        await refreshSocialInbox();
        return { ok: true, message: 'Trade completed! Players swapped between both accounts.' };
      }

      const { error } = await supabase.rpc('respond_card_trade', {
        p_trade_id: tradeId,
        p_accept: accept
      });
      if (error) {
        return { ok: false, message: error.message || 'Trade could not be completed.' };
      }
      if (accept) {
        syncedAcceptedTradeIdsRef.current.add(tradeId);
        await reloadProfile();
      }
      await refreshSocialInbox();
      return {
        ok: true,
        message: accept ? 'Trade completed! Players swapped between both accounts.' : 'Trade declined.'
      };
    },
    [user, myEmail, reloadProfile, refreshSocialInbox]
  );

  const cancelCardTrade = useCallback(
    async (tradeId: string) => {
      if (!user || !myEmail) return { ok: false, message: 'Sign in first.' };

      if (!isSupabaseConfigured) {
        const allTrades = readLocalJson<CardTradeRecord[]>(CARD_TRADES_KEY, []);
        const next = allTrades.map((tr) =>
          tr.id === tradeId && tr.senderEmail.toLowerCase() === myEmail && tr.status === 'pending'
            ? { ...tr, status: 'cancelled' as const, updatedAt: new Date().toISOString() }
            : tr
        );
        writeLocalJson(CARD_TRADES_KEY, next);
        await refreshSocialInbox();
        return { ok: true, message: 'Trade offer cancelled.' };
      }

      const { error } = await supabase.rpc('cancel_card_trade', { p_trade_id: tradeId });
      if (error) {
        return { ok: false, message: error.message || 'Could not cancel trade.' };
      }
      await refreshSocialInbox();
      return { ok: true, message: 'Trade offer cancelled.' };
    },
    [user, myEmail, refreshSocialInbox]
  );

  const value = useMemo<SocialContextType>(
    () => ({
      friendRequests,
      cardTrades,
      incomingFriendRequests,
      outgoingFriendRequests,
      friends,
      incomingTrades,
      outgoingTrades,
      completedTrades,
      unreadInboxCount,
      isFriendWith,
      getFriendshipState,
      refreshSocialInbox,
      getPublicProfile,
      sendFriendRequest,
      respondFriendRequest,
      proposeCardTrade,
      respondCardTrade,
      cancelCardTrade
    }),
    [
      friendRequests,
      cardTrades,
      incomingFriendRequests,
      outgoingFriendRequests,
      friends,
      incomingTrades,
      outgoingTrades,
      completedTrades,
      unreadInboxCount,
      isFriendWith,
      getFriendshipState,
      refreshSocialInbox,
      getPublicProfile,
      sendFriendRequest,
      respondFriendRequest,
      proposeCardTrade,
      respondCardTrade,
      cancelCardTrade
    ]
  );

  return <SocialContext.Provider value={value}>{children}</SocialContext.Provider>;
};

export const useSocial = () => {
  const ctx = useContext(SocialContext);
  if (!ctx) throw new Error('useSocial must be used within a SocialProvider');
  return ctx;
};
