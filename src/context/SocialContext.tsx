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

const safeFetchJson = async <T = any>(
  url: string,
  options?: RequestInit
): Promise<{ ok: boolean; status: number; data: T | null }> => {
  try {
    const res = await fetch(url, options);
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const text = await res.text();
    const trimmed = text.trim();
    if (!ct.includes('application/json') && !trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      return { ok: false, status: res.status, data: null };
    }
    const parsed = JSON.parse(trimmed) as T;
    return { ok: res.ok, status: res.status, data: parsed };
  } catch {
    return { ok: false, status: 0, data: null };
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

const isMissingSupabaseSocialError = (err: unknown): boolean => {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string; details?: string; hint?: string };
  const code = String(e.code || '').toUpperCase();
  const msg = `${e.message || ''} ${e.details || ''} ${e.hint || ''}`.toLowerCase();
  return (
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    code === '42P01' ||
    code === '42883' ||
    msg.includes('schema cache') ||
    msg.includes('could not find') ||
    msg.includes('does not exist')
  );
};

const isUuidLike = (val: string): boolean => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(val.trim());

const mapRawFriendRequest = (r: any): FriendRequestRecord => ({
  id: String(r.id),
  senderId: r.sender_id || r.senderUid ? String(r.sender_id || r.senderUid).toLowerCase() : undefined,
  senderEmail: String(r.sender_email || r.senderEmail || '').toLowerCase(),
  senderNickname: String(r.sender_nickname || r.senderNickname || r.sender_email || r.senderEmail || 'Player'),
  senderAvatarId: String(r.sender_avatar_id || r.senderAvatarId || ''),
  receiverId: r.receiver_id || r.receiverUid ? String(r.receiver_id || r.receiverUid).toLowerCase() : undefined,
  receiverEmail: String(r.receiver_email || r.receiverEmail || '').toLowerCase(),
  receiverNickname: String(r.receiver_nickname || r.receiverNickname || r.receiver_email || r.receiverEmail || 'Player'),
  receiverAvatarId: String(r.receiver_avatar_id || r.receiverAvatarId || ''),
  status: (r.status || 'pending') as FriendRequestRecord['status'],
  createdAt: String(r.created_at || r.createdAt || new Date().toISOString())
});

const mapRawCardTrade = (tr: any): CardTradeRecord => ({
  id: String(tr.id),
  senderId: tr.sender_id || tr.senderUid ? String(tr.sender_id || tr.senderUid).toLowerCase() : undefined,
  senderEmail: String(tr.sender_email || tr.senderEmail || '').toLowerCase(),
  senderNickname: String(tr.sender_nickname || tr.senderNickname || tr.sender_email || tr.senderEmail || 'Player'),
  senderAvatarId: String(tr.sender_avatar_id || tr.senderAvatarId || ''),
  receiverId: tr.receiver_id || tr.receiverUid ? String(tr.receiver_id || tr.receiverUid).toLowerCase() : undefined,
  receiverEmail: String(tr.receiver_email || tr.receiverEmail || '').toLowerCase(),
  receiverNickname: String(tr.receiver_nickname || tr.receiverNickname || tr.receiver_email || tr.receiverEmail || 'Player'),
  receiverAvatarId: String(tr.receiver_avatar_id || tr.receiverAvatarId || ''),
  offeredCardId: String(tr.offered_card_id || tr.offeredCardId || ''),
  requestedCardId: String(tr.requested_card_id || tr.requestedCardId || ''),
  status: (tr.status || 'pending') as CardTradeRecord['status'],
  createdAt: String(tr.created_at || tr.createdAt || new Date().toISOString()),
  updatedAt: tr.updated_at || tr.updatedAt ? String(tr.updated_at || tr.updatedAt) : undefined
});

const SQL_SETUP_NOTICE =
  'يرجى تشغيل كود SQL المحدّث في Supabase SQL Editor (20261214000100_squad_friends_inbox_trades.sql) لتفعيل الصداقات والتبديل / Please run the SQL migration in Supabase SQL Editor.';

const SocialContext = createContext<SocialContextType | undefined>(undefined);

export const SocialProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, authUserId, studentRoster, reloadProfile, applyCardTradeSettlement } = useAuth();
  const [friendRequests, setFriendRequests] = useState<FriendRequestRecord[]>([]);
  const [cardTrades, setCardTrades] = useState<CardTradeRecord[]>([]);
  const syncedAcceptedTradeIdsRef = useRef<Set<string>>(new Set());
  const useFallbackTransportRef = useRef<boolean>(false);
  const serverSocialAvailableRef = useRef<boolean | null>(null);

  const myEmail = (user?.email || '').trim().toLowerCase();
  const myUid = (authUserId || '').trim().toLowerCase();

  const isMe = useCallback(
    (emailVal?: string, idVal?: string) => {
      const e = (emailVal || '').trim().toLowerCase();
      const id = (idVal || '').trim().toLowerCase();
      if (myEmail && (e === myEmail || id === myEmail)) return true;
      if (myUid && (id === myUid || e === myUid)) return true;
      return false;
    },
    [myEmail, myUid]
  );

  const resolveTargetDetails = useCallback(
    (identifier: string, fallbackNickname?: string, fallbackAvatarId?: string) => {
      const clean = identifier.trim();
      const lower = clean.toLowerCase();
      const rosterMatch = studentRoster.find(
        (r) => r.email.toLowerCase() === lower || r.id.toLowerCase() === lower
      );
      const email =
        rosterMatch?.email?.trim().toLowerCase() || (lower.includes('@') ? lower : '');
      const uid =
        rosterMatch && isUuidLike(rosterMatch.id)
          ? rosterMatch.id.toLowerCase()
          : isUuidLike(lower)
          ? lower
          : '';
      const nickname =
        rosterMatch?.name || fallbackNickname || (email ? email.split('@')[0] : 'Player');
      const avatarId = rosterMatch?.equippedCharacterId || fallbackAvatarId || '';
      return { email, uid, nickname, avatarId };
    },
    [studentRoster]
  );

  const matchesIdentifier = useCallback(
    (emailVal: string | undefined, idVal: string | undefined, targetIdentifier: string) => {
      const lower = targetIdentifier.trim().toLowerCase();
      if (!lower) return false;
      const e = (emailVal || '').trim().toLowerCase();
      const id = (idVal || '').trim().toLowerCase();
      if (e === lower || id === lower) return true;
      const resolved = resolveTargetDetails(lower);
      if (resolved.email && (e === resolved.email || id === resolved.email)) return true;
      if (resolved.uid && (id === resolved.uid || e === resolved.uid)) return true;
      return false;
    },
    [resolveTargetDetails]
  );

  const settleServerPendingTrades = useCallback(
    (settlements: Array<{ tradeId: string; removeCardId: string; addCardId: string }>) => {
      if (!myEmail || !Array.isArray(settlements) || settlements.length === 0) return;
      const settledKey = `kids_center_settled_trades_${myEmail}`;
      const existingList = readLocalJson<string[]>(settledKey, []);
      const settledSet = new Set(existingList);
      let updated = false;

      for (const s of settlements) {
        if (!s?.tradeId) continue;
        if (!settledSet.has(s.tradeId)) {
          applyCardTradeSettlement(s.removeCardId, s.addCardId);
          settledSet.add(s.tradeId);
          updated = true;
        }
        void safeFetchJson('/api/social/settlement-ack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tradeId: s.tradeId, email: myEmail, uid: myUid })
        });
      }

      if (updated) {
        writeLocalJson(settledKey, Array.from(settledSet).slice(-100));
      }
    },
    [myEmail, myUid, applyCardTradeSettlement]
  );

  const settleAcceptedTableTradesForSender = useCallback(
    (trades: CardTradeRecord[]) => {
      if (!myEmail || trades.length === 0) return;
      const settledKey = `kids_center_settled_trades_${myEmail}`;
      const existingList = readLocalJson<string[]>(settledKey, []);
      const settledSet = new Set(existingList);
      let updated = false;

      for (const tr of trades) {
        if (tr.status !== 'accepted') continue;
        if (!isMe(tr.senderEmail, tr.senderId)) continue;
        if (syncedAcceptedTradeIdsRef.current.has(tr.id) || settledSet.has(tr.id)) {
          syncedAcceptedTradeIdsRef.current.add(tr.id);
          continue;
        }
        applyCardTradeSettlement(tr.offeredCardId, tr.requestedCardId);
        syncedAcceptedTradeIdsRef.current.add(tr.id);
        settledSet.add(tr.id);
        updated = true;
      }

      if (updated) {
        writeLocalJson(settledKey, Array.from(settledSet).slice(-100));
      }
    },
    [myEmail, isMe, applyCardTradeSettlement]
  );

  const loadInboxFromServer = useCallback(async () => {
    if ((!myEmail && !myUid) || serverSocialAvailableRef.current === false) return false;
    const params = new URLSearchParams();
    if (myEmail) params.set('email', myEmail);
    if (myUid) params.set('uid', myUid);
    if (user?.nickname) params.set('nickname', user.nickname);
    if (user?.equippedCharacterId) params.set('avatarId', user.equippedCharacterId);

    const res = await safeFetchJson<any>(`/api/social/inbox?${params.toString()}`);
    if (!res.ok || !res.data || typeof res.data !== 'object') {
      if (res.data === null) {
        serverSocialAvailableRef.current = false;
      }
      return false;
    }

    serverSocialAvailableRef.current = true;
    const rawReqs = Array.isArray(res.data.friend_requests) ? res.data.friend_requests : [];
    const rawTrades = Array.isArray(res.data.card_trades) ? res.data.card_trades : [];
    const settlements = Array.isArray(res.data.pending_settlements) ? res.data.pending_settlements : [];

    settleServerPendingTrades(settlements);
    setFriendRequests(rawReqs.map(mapRawFriendRequest));
    setCardTrades(rawTrades.map(mapRawCardTrade));
    return true;
  }, [myEmail, myUid, user?.nickname, user?.equippedCharacterId, settleServerPendingTrades]);

  const loadInboxFromSupabaseTables = useCallback(async () => {
    let uid = myUid;
    if (!uid) {
      const { data: authData } = await supabase.auth.getUser();
      uid = (authData?.user?.id || '').toLowerCase();
    }
    if (!uid) return false;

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

    if (reqsRes.error && tradesRes.error) {
      return false;
    }

    const mappedReqs = (Array.isArray(reqsRes.data) ? reqsRes.data : []).map(mapRawFriendRequest);
    const mappedTrades = (Array.isArray(tradesRes.data) ? tradesRes.data : []).map(mapRawCardTrade);
    settleAcceptedTableTradesForSender(mappedTrades);
    setFriendRequests(mappedReqs);
    setCardTrades(mappedTrades);
    return true;
  }, [myUid, settleAcceptedTableTradesForSender]);

  const refreshSocialInbox = useCallback(async () => {
    if ((!myEmail && !myUid) || user?.role !== 'student') {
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

      const newlyAccepted = mineTrades.find(
        (tr) =>
          tr.status === 'accepted' &&
          tr.senderEmail.toLowerCase() === myEmail &&
          !syncedAcceptedTradeIdsRef.current.has(tr.id)
      );
      mineTrades.forEach((tr) => {
        if (tr.status === 'accepted') syncedAcceptedTradeIdsRef.current.add(tr.id);
      });
      if (newlyAccepted) {
        await reloadProfile();
      }
      return;
    }

    try {
      if (!useFallbackTransportRef.current) {
        const { data, error } = await supabase.rpc('get_my_social_inbox');
        if (!error && data) {
          const parsed = typeof data === 'string' ? JSON.parse(data) : data;
          const rawReqs: any[] = Array.isArray(parsed?.friend_requests) ? parsed.friend_requests : [];
          const rawTrades: any[] = Array.isArray(parsed?.card_trades) ? parsed.card_trades : [];

          const mappedReqs = rawReqs.map(mapRawFriendRequest);
          const mappedTrades = rawTrades.map(mapRawCardTrade);

          setFriendRequests(mappedReqs);
          setCardTrades(mappedTrades);

          const newlyAccepted = mappedTrades.find(
            (tr) =>
              tr.status === 'accepted' &&
              isMe(tr.senderEmail, tr.senderId) &&
              !syncedAcceptedTradeIdsRef.current.has(tr.id)
          );
          mappedTrades.forEach((tr) => {
            if (tr.status === 'accepted') syncedAcceptedTradeIdsRef.current.add(tr.id);
          });
          if (newlyAccepted) {
            await reloadProfile();
          }
          return;
        }
        if (error && !isMissingSupabaseSocialError(error)) {
          console.warn('get_my_social_inbox warning:', error.message);
          return;
        }
        useFallbackTransportRef.current = true;
      }

      if (await loadInboxFromServer()) return;
      await loadInboxFromSupabaseTables();
    } catch (e) {
      console.warn('Social inbox refresh warning:', e);
    }
  }, [
    myEmail,
    myUid,
    user?.role,
    reloadProfile,
    isMe,
    loadInboxFromServer,
    loadInboxFromSupabaseTables
  ]);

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
    }, 10000);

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
        .filter((r) => r.status === 'pending' && isMe(r.receiverEmail, r.receiverId))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [friendRequests, isMe]
  );

  const outgoingFriendRequests = useMemo(
    () =>
      friendRequests
        .filter((r) => r.status === 'pending' && isMe(r.senderEmail, r.senderId))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [friendRequests, isMe]
  );

  const friends = useMemo(() => {
    const map = new Map<string, { email: string; nickname: string; avatarId: string }>();
    for (const r of friendRequests) {
      if (r.status !== 'accepted') continue;
      const senderIsMe = isMe(r.senderEmail, r.senderId);
      const receiverIsMe = isMe(r.receiverEmail, r.receiverId);
      if (senderIsMe && !receiverIsMe) {
        const key = (r.receiverEmail || r.receiverId || '').toLowerCase();
        if (key) {
          map.set(key, {
            email: key,
            nickname: r.receiverNickname || (key.includes('@') ? key.split('@')[0] : 'Friend'),
            avatarId: r.receiverAvatarId || ''
          });
        }
      } else if (receiverIsMe && !senderIsMe) {
        const key = (r.senderEmail || r.senderId || '').toLowerCase();
        if (key) {
          map.set(key, {
            email: key,
            nickname: r.senderNickname || (key.includes('@') ? key.split('@')[0] : 'Friend'),
            avatarId: r.senderAvatarId || ''
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.nickname.localeCompare(b.nickname));
  }, [friendRequests, isMe]);

  const incomingTrades = useMemo(
    () =>
      cardTrades
        .filter((tr) => tr.status === 'pending' && isMe(tr.receiverEmail, tr.receiverId))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [cardTrades, isMe]
  );

  const outgoingTrades = useMemo(
    () =>
      cardTrades
        .filter((tr) => tr.status === 'pending' && isMe(tr.senderEmail, tr.senderId))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [cardTrades, isMe]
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
    (identifier: string) => {
      const clean = identifier.trim().toLowerCase();
      if (!clean) return false;
      return friendRequests.some(
        (r) =>
          r.status === 'accepted' &&
          ((isMe(r.senderEmail, r.senderId) && matchesIdentifier(r.receiverEmail, r.receiverId, clean)) ||
            (isMe(r.receiverEmail, r.receiverId) && matchesIdentifier(r.senderEmail, r.senderId, clean)))
      );
    },
    [friendRequests, isMe, matchesIdentifier]
  );

  const getFriendshipState = useCallback(
    (identifier: string) => {
      const clean = identifier.trim().toLowerCase();
      if (!clean) return { status: 'none' as const };
      if (isMe(clean, clean)) return { status: 'self' as const };
      if (isFriendWith(clean)) return { status: 'friends' as const };

      const inc = incomingFriendRequests.find((r) => matchesIdentifier(r.senderEmail, r.senderId, clean));
      if (inc) return { status: 'incoming' as const, requestId: inc.id };
      const out = outgoingFriendRequests.find((r) => matchesIdentifier(r.receiverEmail, r.receiverId, clean));
      if (out) return { status: 'outgoing' as const, requestId: out.id };
      return { status: 'none' as const };
    },
    [isMe, isFriendWith, incomingFriendRequests, outgoingFriendRequests, matchesIdentifier]
  );

  const getPublicProfile = useCallback(
    async (identifier: string, fallbackName?: string): Promise<PublicPlayerProfile | null> => {
      const clean = identifier.trim();
      if (!clean) return null;
      const lower = clean.toLowerCase();

      if (user && (user.email.toLowerCase() === lower || (myUid && myUid === lower))) {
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
    [user, myUid, studentRoster]
  );

  const sendFriendRequest = useCallback(
    async (targetIdentifier: string, targetNickname?: string, targetAvatarId?: string) => {
      if (!user || !myEmail) return { ok: false, message: 'Sign in first.' };
      const cleanTarget = targetIdentifier.trim().toLowerCase();
      if (!cleanTarget || isMe(cleanTarget, cleanTarget)) {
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

      const sendViaFallback = async (): Promise<{ ok: boolean; message: string }> => {
        const resolved = resolveTargetDetails(cleanTarget, targetNickname, targetAvatarId);
        if (serverSocialAvailableRef.current !== false) {
          const res = await safeFetchJson<any>('/api/social/friend-request', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              senderEmail: myEmail,
              senderUid: myUid,
              senderNickname: user.nickname,
              senderAvatarId: user.equippedCharacterId || '',
              receiverEmail: resolved.email,
              receiverUid: resolved.uid || (resolved.email ? '' : cleanTarget),
              receiverNickname: resolved.nickname,
              receiverAvatarId: resolved.avatarId
            })
          });
          if (res.data && typeof res.data === 'object') {
            serverSocialAvailableRef.current = true;
            if (res.data.ok) {
              await loadInboxFromServer();
            }
            return {
              ok: Boolean(res.data.ok),
              message: String(res.data.message || (res.data.ok ? 'Friend request sent!' : 'Could not send friend request.'))
            };
          }
          serverSocialAvailableRef.current = false;
        }

        // Direct Supabase table fallback (works on Vercel/static hosts if tables exist)
        let uid = myUid;
        if (!uid) {
          const { data: authData } = await supabase.auth.getUser();
          uid = (authData?.user?.id || '').toLowerCase();
        }
        const receiverUid = resolved.uid || (isUuidLike(cleanTarget) ? cleanTarget : '');
        if (uid && receiverUid && receiverUid !== uid) {
          const { error: insertErr } = await supabase.from('friend_requests').insert({
            sender_id: uid,
            sender_email: myEmail,
            sender_nickname: user.nickname,
            sender_avatar_id: user.equippedCharacterId || '',
            receiver_id: receiverUid,
            receiver_email: resolved.email || receiverUid,
            receiver_nickname: resolved.nickname,
            receiver_avatar_id: resolved.avatarId,
            status: 'pending'
          });
          if (!insertErr) {
            await loadInboxFromSupabaseTables();
            return { ok: true, message: 'Friend request sent!' };
          }
          if (!isMissingSupabaseSocialError(insertErr)) {
            return { ok: false, message: insertErr.message || 'Could not send friend request.' };
          }
        }

        return { ok: false, message: SQL_SETUP_NOTICE };
      };

      try {
        if (useFallbackTransportRef.current) {
          return await sendViaFallback();
        }

        const { error } = await supabase.rpc('send_friend_request', {
          p_receiver_identifier: targetIdentifier.trim()
        });
        if (error) {
          if (isMissingSupabaseSocialError(error)) {
            useFallbackTransportRef.current = true;
            return await sendViaFallback();
          }
          return { ok: false, message: error.message || 'Could not send friend request.' };
        }
        await refreshSocialInbox();
        return { ok: true, message: 'Friend request sent!' };
      } catch (e: any) {
        return { ok: false, message: e?.message || 'Could not send friend request.' };
      }
    },
    [
      user,
      myEmail,
      myUid,
      isMe,
      resolveTargetDetails,
      getPublicProfile,
      refreshSocialInbox,
      loadInboxFromServer,
      loadInboxFromSupabaseTables
    ]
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

      const respondViaFallback = async (): Promise<{ ok: boolean; message: string }> => {
        if (serverSocialAvailableRef.current !== false) {
          const res = await safeFetchJson<any>('/api/social/friend-respond', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              requestId,
              accept,
              email: myEmail,
              uid: myUid,
              nickname: user.nickname,
              avatarId: user.equippedCharacterId || ''
            })
          });
          if (res.data && typeof res.data === 'object') {
            serverSocialAvailableRef.current = true;
            if (res.data.ok) await loadInboxFromServer();
            return {
              ok: Boolean(res.data.ok),
              message: String(res.data.message || (accept ? 'Friend request accepted!' : 'Friend request declined.'))
            };
          }
          serverSocialAvailableRef.current = false;
        }

        const { error: updErr } = await supabase
          .from('friend_requests')
          .update({ status: accept ? 'accepted' : 'declined', updated_at: new Date().toISOString() })
          .eq('id', requestId);
        if (!updErr) {
          await loadInboxFromSupabaseTables();
          return { ok: true, message: accept ? 'Friend request accepted!' : 'Friend request declined.' };
        }
        return { ok: false, message: isMissingSupabaseSocialError(updErr) ? SQL_SETUP_NOTICE : updErr.message };
      };

      try {
        if (useFallbackTransportRef.current || requestId.startsWith('fr-')) {
          return await respondViaFallback();
        }

        const { error } = await supabase.rpc('respond_friend_request', {
          p_request_id: requestId,
          p_accept: accept
        });
        if (error) {
          if (isMissingSupabaseSocialError(error)) {
            useFallbackTransportRef.current = true;
            return await respondViaFallback();
          }
          return { ok: false, message: error.message || 'Failed to respond to request.' };
        }
        await refreshSocialInbox();
        return { ok: true, message: accept ? 'Friend request accepted!' : 'Friend request declined.' };
      } catch (e: any) {
        return { ok: false, message: e?.message || 'Failed to respond to request.' };
      }
    },
    [user, myEmail, myUid, refreshSocialInbox, loadInboxFromServer, loadInboxFromSupabaseTables]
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

      const cleanRec = receiverIdentifier.trim().toLowerCase();

      if (!isSupabaseConfigured) {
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

      const proposeViaFallback = async (): Promise<{ ok: boolean; message: string }> => {
        const resolved = resolveTargetDetails(cleanRec, receiverNickname, receiverAvatarId);
        const targetProfile = await getPublicProfile(cleanRec, receiverNickname);
        if (targetProfile && (targetProfile.characterCounts[requestedCardId] || 0) < 1) {
          return { ok: false, message: 'Your friend does not own the requested player.' };
        }

        if (serverSocialAvailableRef.current !== false) {
          const res = await safeFetchJson<any>('/api/social/trade-propose', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              senderEmail: myEmail,
              senderUid: myUid,
              senderNickname: user.nickname,
              senderAvatarId: user.equippedCharacterId || '',
              receiverEmail: resolved.email || targetProfile?.email || '',
              receiverUid: resolved.uid || (isUuidLike(cleanRec) ? cleanRec : ''),
              receiverNickname: targetProfile?.nickname || resolved.nickname,
              receiverAvatarId: targetProfile?.equippedCharacterId || resolved.avatarId,
              offeredCardId,
              requestedCardId
            })
          });
          if (res.data && typeof res.data === 'object') {
            serverSocialAvailableRef.current = true;
            if (res.data.ok) await loadInboxFromServer();
            return {
              ok: Boolean(res.data.ok),
              message: String(res.data.message || (res.data.ok ? 'Trade offer sent!' : 'Could not propose trade.'))
            };
          }
          serverSocialAvailableRef.current = false;
        }

        let uid = myUid;
        if (!uid) {
          const { data: authData } = await supabase.auth.getUser();
          uid = (authData?.user?.id || '').toLowerCase();
        }
        const receiverUid = resolved.uid || (isUuidLike(cleanRec) ? cleanRec : '');
        if (uid && receiverUid && receiverUid !== uid) {
          const { error: insertErr } = await supabase.from('card_trades').insert({
            sender_id: uid,
            sender_email: myEmail,
            sender_nickname: user.nickname,
            sender_avatar_id: user.equippedCharacterId || '',
            receiver_id: receiverUid,
            receiver_email: resolved.email || targetProfile?.email || receiverUid,
            receiver_nickname: targetProfile?.nickname || resolved.nickname,
            receiver_avatar_id: targetProfile?.equippedCharacterId || resolved.avatarId,
            offered_card_id: offeredCardId,
            requested_card_id: requestedCardId,
            status: 'pending'
          });
          if (!insertErr) {
            await loadInboxFromSupabaseTables();
            return { ok: true, message: 'Trade offer sent! Waiting for your friend to accept.' };
          }
          if (!isMissingSupabaseSocialError(insertErr)) {
            return { ok: false, message: insertErr.message || 'Could not propose trade.' };
          }
        }
        return { ok: false, message: SQL_SETUP_NOTICE };
      };

      try {
        if (useFallbackTransportRef.current) {
          return await proposeViaFallback();
        }

        const { error } = await supabase.rpc('propose_card_trade', {
          p_receiver_identifier: receiverIdentifier.trim(),
          p_offered_card_id: offeredCardId,
          p_requested_card_id: requestedCardId
        });
        if (error) {
          if (isMissingSupabaseSocialError(error)) {
            useFallbackTransportRef.current = true;
            return await proposeViaFallback();
          }
          return { ok: false, message: error.message || 'Could not propose trade.' };
        }
        await refreshSocialInbox();
        return { ok: true, message: 'Trade offer sent! Waiting for your friend to accept.' };
      } catch (e: any) {
        return { ok: false, message: e?.message || 'Could not propose trade.' };
      }
    },
    [
      user,
      myEmail,
      myUid,
      isFriendWith,
      resolveTargetDetails,
      getPublicProfile,
      refreshSocialInbox,
      loadInboxFromServer,
      loadInboxFromSupabaseTables
    ]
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

      const respondTradeViaFallback = async (): Promise<{ ok: boolean; message: string }> => {
        const trade = cardTrades.find((tr) => tr.id === tradeId);
        if (!trade) {
          return { ok: false, message: 'Trade offer not found.' };
        }
        if (accept) {
          const myCounts = extractCounts(user);
          if ((myCounts[trade.requestedCardId] || 0) < 1) {
            return { ok: false, message: 'You no longer own the requested player card.' };
          }
        }

        if (serverSocialAvailableRef.current !== false) {
          const res = await safeFetchJson<any>('/api/social/trade-respond', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              tradeId,
              accept,
              email: myEmail,
              uid: myUid,
              nickname: user.nickname,
              avatarId: user.equippedCharacterId || ''
            })
          });
          if (res.data && typeof res.data === 'object') {
            serverSocialAvailableRef.current = true;
            if (res.data.ok && accept) {
              applyCardTradeSettlement(trade.requestedCardId, trade.offeredCardId);
              syncedAcceptedTradeIdsRef.current.add(tradeId);
            }
            if (res.data.ok) await loadInboxFromServer();
            return {
              ok: Boolean(res.data.ok),
              message: String(
                res.data.message ||
                  (accept ? 'Trade completed! Players swapped between both accounts.' : 'Trade declined.')
              )
            };
          }
          serverSocialAvailableRef.current = false;
        }

        const { error: updErr } = await supabase
          .from('card_trades')
          .update({ status: accept ? 'accepted' : 'declined', updated_at: new Date().toISOString() })
          .eq('id', tradeId);
        if (!updErr) {
          if (accept) {
            applyCardTradeSettlement(trade.requestedCardId, trade.offeredCardId);
            syncedAcceptedTradeIdsRef.current.add(tradeId);
          }
          await loadInboxFromSupabaseTables();
          return {
            ok: true,
            message: accept ? 'Trade completed! Players swapped between both accounts.' : 'Trade declined.'
          };
        }
        return { ok: false, message: isMissingSupabaseSocialError(updErr) ? SQL_SETUP_NOTICE : updErr.message };
      };

      try {
        if (useFallbackTransportRef.current || tradeId.startsWith('tr-')) {
          return await respondTradeViaFallback();
        }

        const { error } = await supabase.rpc('respond_card_trade', {
          p_trade_id: tradeId,
          p_accept: accept
        });
        if (error) {
          if (isMissingSupabaseSocialError(error)) {
            useFallbackTransportRef.current = true;
            return await respondTradeViaFallback();
          }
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
      } catch (e: any) {
        return { ok: false, message: e?.message || 'Trade could not be completed.' };
      }
    },
    [
      user,
      myEmail,
      myUid,
      cardTrades,
      applyCardTradeSettlement,
      reloadProfile,
      refreshSocialInbox,
      loadInboxFromServer,
      loadInboxFromSupabaseTables
    ]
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

      const cancelViaFallback = async (): Promise<{ ok: boolean; message: string }> => {
        if (serverSocialAvailableRef.current !== false) {
          const res = await safeFetchJson<any>('/api/social/trade-cancel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tradeId, email: myEmail, uid: myUid })
          });
          if (res.data && typeof res.data === 'object') {
            serverSocialAvailableRef.current = true;
            if (res.data.ok) await loadInboxFromServer();
            return {
              ok: Boolean(res.data.ok),
              message: String(res.data.message || 'Trade offer cancelled.')
            };
          }
          serverSocialAvailableRef.current = false;
        }

        const { error: updErr } = await supabase
          .from('card_trades')
          .update({ status: 'cancelled', updated_at: new Date().toISOString() })
          .eq('id', tradeId);
        if (!updErr) {
          await loadInboxFromSupabaseTables();
          return { ok: true, message: 'Trade offer cancelled.' };
        }
        return { ok: false, message: isMissingSupabaseSocialError(updErr) ? SQL_SETUP_NOTICE : updErr.message };
      };

      try {
        if (useFallbackTransportRef.current || tradeId.startsWith('tr-')) {
          return await cancelViaFallback();
        }

        const { error } = await supabase.rpc('cancel_card_trade', { p_trade_id: tradeId });
        if (error) {
          if (isMissingSupabaseSocialError(error)) {
            useFallbackTransportRef.current = true;
            return await cancelViaFallback();
          }
          return { ok: false, message: error.message || 'Could not cancel trade.' };
        }
        await refreshSocialInbox();
        return { ok: true, message: 'Trade offer cancelled.' };
      } catch (e: any) {
        return { ok: false, message: e?.message || 'Could not cancel trade.' };
      }
    },
    [user, myEmail, myUid, refreshSocialInbox, loadInboxFromServer, loadInboxFromSupabaseTables]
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
