import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { UserAccount, QuizSessionSummary, StudentRosterRecord, UserSquad, SavedSquadPreset, FormationId, SocialOutboxState } from '../types';
import { CHARACTERS } from '../data/characters';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  SavedDeviceAccount,
  getSavedPasswordForEmail,
  hasExplicitLogoutFlag,
  readSavedDeviceAccounts,
  removeSavedDeviceAccount as removeSavedAccountFromStorage,
  setExplicitLogoutFlag,
  upsertSavedDeviceAccount
} from '../utils/savedAccounts';

interface AuthContextType {
  user: UserAccount | null;
  authUserId: string | null;
  isAuthInitializing: boolean;
  isAuthenticated: boolean;
  isTeacher: boolean;
  login: (email: string, pass: string, rememberMe?: boolean) => Promise<{ success: boolean; message: string }>;
  teacherLogin: (passcode: string) => Promise<{ success: boolean; message: string }>;
  register: (email: string, pass: string, nickname: string, rememberMe?: boolean) => Promise<{ success: boolean; message: string }>;
  loginGuest: () => void;
  logout: () => void;
  savedDeviceAccounts: SavedDeviceAccount[];
  quickLoginSavedAccount: (email: string) => Promise<{ success: boolean; message: string }>;
  removeSavedDeviceAccount: (email: string) => void;
  getMySavedPassword: () => string;
  saveMyLocalPassword: (pass: string) => void;
  changeMyPassword: (newPass: string) => Promise<{ success: boolean; message: string }>;
  addCoins: (amount: number) => void;
  spendCoins: (amount: number) => boolean;
  unlockCharacter: (characterId: string, price: number) => boolean;
  sellCharacter: (characterId: string) => { sold: boolean; coinsReceived: number; remainingCount: number };
  grantCharacterCopy: (characterId: string) => void;
  consumeCharacterCopy: (characterId: string) => boolean;
  applyCardTradeSettlement: (
    removeCardId: string,
    addCardId: string,
    outboxUpdater?: (prev: SocialOutboxState) => SocialOutboxState
  ) => boolean;
  updateSocialOutbox: (updater: (prev: SocialOutboxState) => SocialOutboxState) => Promise<void>;
  recordDuelResult: (outcome: 'win' | 'loss' | 'draw') => void;
  claimMissionReward: (missionId: string, coinsReward: number) => boolean;
  recordWheelSpin: (coinsReward: number, bonusCardId?: string) => void;
  equipCharacter: (characterId: string) => void;
  updateSquad: (nextSquad: UserSquad) => void;
  saveSavedSquads: (presets: SavedSquadPreset[]) => void;
  reloadProfile: () => Promise<void>;
  saveSession: (session: QuizSessionSummary) => void;
  exportSyncCode: () => string;
  importSyncCode: (code: string) => { success: boolean; message: string };
  openAuthModal: () => void;
  closeAuthModal: () => void;
  isAuthModalOpen: boolean;
  studentRoster: StudentRosterRecord[];
  refreshStudentRoster: () => Promise<StudentRosterRecord[]>;
  awardStudentCoins: (studentId: string, amount: number) => Promise<void>;
  setStudentCoins: (studentId: string, newCoins: number) => Promise<number>;
  deleteStudentAccount: (studentId: string, studentEmail?: string) => Promise<void>;
}

const normalizePasscode = (raw: string): string => {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
  let out = '';
  for (const ch of raw.replace(/[\s\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')) {
    const arIdx = arabicDigits.indexOf(ch);
    if (arIdx !== -1) {
      out += String(arIdx);
      continue;
    }
    const faIdx = persianDigits.indexOf(ch);
    if (faIdx !== -1) {
      out += String(faIdx);
      continue;
    }
    out += ch;
  }
  return out.trim();
};

const compactHistory = (history: QuizSessionSummary[]): QuizSessionSummary[] =>
  history.slice(0, 60).map((item, idx) => (idx < 15 || !item.problems?.length ? item : { ...item, problems: [] }));

const getTodayDateKey = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getDayDiff = (fromDateStr: string, toDateStr: string): number => {
  const [fy, fm, fd] = fromDateStr.split('-').map(Number);
  const [ty, tm, td] = toDateStr.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 999;
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86400000);
};

const computeDailyStreakUpdate = (
  prevStreak?: number,
  prevDate?: string | null
): { dailyStreak: number; lastActiveDate: string; changed: boolean } => {
  const today = getTodayDateKey();
  if (!prevDate) {
    return { dailyStreak: 1, lastActiveDate: today, changed: true };
  }
  const cleanPrev = prevDate.slice(0, 10);
  if (cleanPrev === today) {
    const safe = Math.max(1, Number(prevStreak || 1));
    return { dailyStreak: safe, lastActiveDate: today, changed: safe !== prevStreak };
  }
  const diff = getDayDiff(cleanPrev, today);
  if (diff === 1) {
    return { dailyStreak: Math.max(1, Number(prevStreak || 0) + 1), lastActiveDate: today, changed: true };
  }
  if (diff > 1) {
    return { dailyStreak: 1, lastActiveDate: today, changed: true };
  }
  return { dailyStreak: Math.max(1, Number(prevStreak || 1)), lastActiveDate: cleanPrev, changed: false };
};

const getActiveDisplayDailyStreak = (streak?: number, lastActiveDate?: string | null): number => {
  if (!lastActiveDate) return 0;
  const diff = getDayDiff(lastActiveDate.slice(0, 10), getTodayDateKey());
  if (diff <= 1) return Math.max(1, Number(streak || 1));
  return 0;
};

const buildCharacterCounts = (
  unlockedCharacters: string[] = [],
  explicitCounts?: Record<string, number>,
  statsCounts?: Record<string, number>
): Record<string, number> => {
  const counts: Record<string, number> = {};
  const source = explicitCounts || statsCounts || {};
  for (const [id, rawCount] of Object.entries(source)) {
    const n = Math.floor(Number(rawCount) || 0);
    if (n > 0) counts[id] = n;
  }
  for (const id of unlockedCharacters) {
    if (!counts[id] || counts[id] < 1) counts[id] = 1;
  }
  return counts;
};

const VALID_FORMATIONS: FormationId[] = ['4-3-3', '4-4-2', '3-5-2', '4-2-3-1'];
const MANAGER_IDS = new Set(CHARACTERS.filter((c) => c.category === 'manager').map((c) => c.id));

export const createEmptySquad = (formation: FormationId = '4-3-3'): UserSquad => ({
  formation,
  slots: Array(11).fill(null),
  managerId: null
});

export const normalizeSquad = (
  rawSquad: UserSquad | any,
  counts: Record<string, number>
): UserSquad => {
  const formation: FormationId = VALID_FORMATIONS.includes(rawSquad?.formation)
    ? rawSquad.formation
    : '4-3-3';
  const rawSlots: (string | null)[] = Array.isArray(rawSquad?.slots) ? rawSquad.slots : [];
  const seenPlayers = new Set<string>();
  const slots: (string | null)[] = Array.from({ length: 11 }, (_, idx) => {
    const cid = typeof rawSlots[idx] === 'string' ? rawSlots[idx] : null;
    if (!cid || (counts[cid] || 0) < 1 || MANAGER_IDS.has(cid) || seenPlayers.has(cid)) {
      return null;
    }
    seenPlayers.add(cid);
    return cid;
  });
  const rawManagerId = typeof rawSquad?.managerId === 'string' ? rawSquad.managerId : null;
  const managerId =
    rawManagerId && (counts[rawManagerId] || 0) >= 1 && MANAGER_IDS.has(rawManagerId)
      ? rawManagerId
      : null;
  return { formation, slots, managerId };
};

const normalizeInventory = (profile: UserAccount): UserAccount => {
  const counts = buildCharacterCounts(
    profile.unlockedCharacters,
    profile.characterCounts,
    profile.stats?.characterCounts
  );
  const unlocked = Object.keys(counts).filter((id) => counts[id] > 0);
  const equipped =
    profile.equippedCharacterId && unlocked.includes(profile.equippedCharacterId)
      ? profile.equippedCharacterId
      : unlocked[0] || '';
  const squad = normalizeSquad(profile.squad, counts);
  return {
    ...profile,
    unlockedCharacters: unlocked,
    characterCounts: counts,
    equippedCharacterId: equipped,
    squad,
    stats: {
      ...profile.stats,
      characterCounts: counts
    }
  };
};

const sanitizeUnearnedYamal = (profile: UserAccount): UserAccount => {
  // Lamine Yamal costs 15,000+ coins; strip legacy free-starter Yamal if the account never earned enough coins to buy him.
  const normalized = normalizeInventory(profile);
  const maxEarned = Math.max(normalized.stats?.totalCoinsEarned || 0, normalized.coins || 0);
  if (
    normalized.role === 'student' &&
    maxEarned < 15000 &&
    (normalized.unlockedCharacters.includes('yamal-19') || normalized.equippedCharacterId === 'yamal-19')
  ) {
    const cleanedCounts = { ...(normalized.characterCounts || {}) };
    delete cleanedCounts['yamal-19'];
    const cleanedUnlocked = normalized.unlockedCharacters.filter((id) => id !== 'yamal-19');
    const cleanedEquipped =
      normalized.equippedCharacterId === 'yamal-19' ? cleanedUnlocked[0] || '' : normalized.equippedCharacterId;
    return {
      ...normalized,
      unlockedCharacters: cleanedUnlocked,
      characterCounts: cleanedCounts,
      equippedCharacterId: cleanedEquipped,
      stats: {
        ...normalized.stats,
        characterCounts: cleanedCounts
      }
    };
  }
  return normalized;
};

const DEFAULT_USER: UserAccount = {
  email: 'champion@kidscenter.com',
  nickname: 'Math Champion',
  role: 'student',
  coins: 450,
  unlockedCharacters: [],
  equippedCharacterId: '',
  stats: {
    totalSolved: 0,
    totalCorrect: 0,
    totalCoinsEarned: 450,
    bestStreak: 0,
    dailyStreak: 1,
    lastActiveDate: getTodayDateKey()
  },
  history: []
};

const LOCAL_ACCOUNTS_KEY = 'kids_center_local_accounts';
const TEACHER_PASSCODES = new Set(['01068545095', '1234']);

interface LocalAccountEntry {
  password: string;
  profile: UserAccount;
  updatedAt: string;
}

const readLocalAccounts = (): Record<string, LocalAccountEntry> => {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeLocalAccounts = (accounts: Record<string, LocalAccountEntry>) => {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch (e) {
    console.error('Local accounts write failed:', e);
  }
};

const buildLocalRoster = (): StudentRosterRecord[] => {
  const accounts = readLocalAccounts();
  return Object.entries(accounts)
    .filter(([, entry]) => entry?.profile?.role === 'student')
    .map(([emailKey, entry]) => {
      const p = sanitizeUnearnedYamal(entry.profile);
      const totalSolved = Number(p.stats?.totalSolved ?? 0);
      const totalCorrect = Number(p.stats?.totalCorrect ?? 0);
      const activeDaily = getActiveDisplayDailyStreak(p.stats?.dailyStreak, p.stats?.lastActiveDate);
      return {
        id: emailKey,
        name: p.nickname || emailKey.split('@')[0],
        email: p.email || emailKey,
        grade: 'Active Player',
        coins: Number(p.coins ?? 0),
        totalSolved,
        totalCorrect,
        accuracy: totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 100) : 100,
        bestStreak: Number(p.stats?.bestStreak ?? 0),
        dailyStreak: activeDaily,
        lastActiveDate: p.stats?.lastActiveDate,
        equippedCharacterId: p.equippedCharacterId || '',
        unlockedCount: Array.isArray(p.unlockedCharacters) ? p.unlockedCharacters.length : 0,
        lastActive: entry.updatedAt || 'Recently active'
      };
    })
    .sort((a, b) => b.coins - a.coins || a.name.localeCompare(b.name));
};

const mapProfile = (row: any, email: string): UserAccount => {
  const rawUnlocked = Array.isArray(row.unlocked_characters) ? row.unlocked_characters : [];
  const rowStats = row.stats && typeof row.stats === 'object' ? row.stats : {};
  const rowCharCounts =
    row.character_counts && typeof row.character_counts === 'object' ? row.character_counts : undefined;
  const counts = buildCharacterCounts(rawUnlocked, rowCharCounts, rowStats.characterCounts);
  const mapped: UserAccount = {
    email: row.email || email,
    nickname: row.nickname || email.split('@')[0],
    role: row.role === 'teacher' ? 'teacher' : 'student',
    coins: Number(row.coins ?? 450),
    unlockedCharacters: Object.keys(counts),
    characterCounts: counts,
    equippedCharacterId:
      row.equipped_character_id && counts[row.equipped_character_id] > 0
        ? row.equipped_character_id
        : Object.keys(counts)[0] || '',
    squad: normalizeSquad(row.squad || rowStats.squad, counts),
    stats: {
      totalSolved: 0,
      totalCorrect: 0,
      totalCoinsEarned: 450,
      bestStreak: 0,
      ...rowStats,
      characterCounts: counts,
      duelWins: Number(row.duel_wins ?? rowStats.duelWins ?? 0),
      duelLosses: Number(row.duel_losses ?? rowStats.duelLosses ?? 0),
      dailyStreak: Number(row.daily_streak ?? rowStats.dailyStreak ?? 0),
      lastActiveDate: row.last_active_date
        ? String(row.last_active_date).slice(0, 10)
        : rowStats.lastActiveDate
    },
    history: Array.isArray(row.history) ? row.history : []
  };
  return sanitizeUnearnedYamal(mapped);
};

const mapRosterRow = (row: any): StudentRosterRecord => {
  const stats = row.stats || {};
  const socialOutbox: SocialOutboxState | undefined =
    stats.socialOutbox && typeof stats.socialOutbox === 'object' ? stats.socialOutbox : undefined;
  const totalSolved = Number(row.total_solved ?? stats.totalSolved ?? 0);
  const totalCorrect = Number(row.total_correct ?? stats.totalCorrect ?? 0);
  const lastActiveDate = row.last_active_date
    ? String(row.last_active_date).slice(0, 10)
    : stats.lastActiveDate;
  const rawDaily = Number(row.daily_streak ?? stats.dailyStreak ?? 0);
  const counts = buildCharacterCounts(
    Array.isArray(row.unlocked_characters) ? row.unlocked_characters : [],
    row.character_counts,
    stats.characterCounts
  );
  const unlockedCharacters = Object.keys(counts);
  return {
    id: String(row.id),
    name: row.nickname || 'Math Champion',
    email: row.email || socialOutbox?.email || '',
    grade: 'Active Player',
    coins: Number(row.coins ?? 0),
    totalSolved,
    totalCorrect,
    accuracy: Number(row.accuracy ?? (totalSolved ? Math.round((totalCorrect / totalSolved) * 100) : 100)),
    bestStreak: Number(row.best_streak ?? stats.bestStreak ?? 0),
    dailyStreak:
      row.daily_streak !== undefined
        ? Number(row.daily_streak)
        : getActiveDisplayDailyStreak(rawDaily, lastActiveDate),
    lastActiveDate,
    equippedCharacterId: row.equipped_character_id || '',
    unlockedCount: Number(row.unlocked_count ?? unlockedCharacters.length ?? 0),
    unlockedCharacters,
    characterCounts: counts,
    squad: normalizeSquad(row.squad || stats.squad, counts),
    duelWins: Number(row.duel_wins ?? stats.duelWins ?? 0),
    duelLosses: Number(row.duel_losses ?? stats.duelLosses ?? 0),
    socialOutbox,
    lastActive: row.updated_at || 'Recently active'
  };
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [isAuthInitializing, setIsAuthInitializing] = useState<boolean>(true);
  const [teacherPasscode, setTeacherPasscode] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [studentRoster, setStudentRoster] = useState<StudentRosterRecord[]>([]);
  const [savedDeviceAccounts, setSavedDeviceAccounts] = useState<SavedDeviceAccount[]>(() =>
    readSavedDeviceAccounts()
  );
  const pendingSave = useRef<Promise<void>>(Promise.resolve());
  const isRegisteringRef = useRef(false);
  const sessionPasswordRef = useRef<string>('');
  const userRef = useRef<UserAccount | null>(null);
  userRef.current = user;
  const authUserIdRef = useRef<string | null>(null);
  authUserIdRef.current = authUserId;
  const teacherPasscodeRef = useRef<string | null>(null);
  teacherPasscodeRef.current = teacherPasscode;
  const inFlightSyncRef = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const inFlightRosterRef = useRef<Promise<StudentRosterRecord[]> | null>(null);
  const lastRosterJsonRef = useRef<string>('');

  const withTimeout = useCallback(async <T,>(promise: PromiseLike<T>, ms: number, fallback: T): Promise<T> => {
    let timerId: number | undefined;
    try {
      return await Promise.race([
        Promise.resolve(promise).catch(() => fallback),
        new Promise<T>((resolve) => {
          timerId = window.setTimeout(() => resolve(fallback), ms);
        })
      ]);
    } finally {
      if (timerId !== undefined) window.clearTimeout(timerId);
    }
  }, []);

  const refreshSavedDeviceAccounts = useCallback(() => {
    setSavedDeviceAccounts(readSavedDeviceAccounts());
  }, []);

  const loadTeacherRoster = useCallback(async (passcode: string) => {
    const clean = normalizePasscode(passcode);
    if (!clean) {
      throw new Error('الرجاء إدخال رمز المعلم / Please enter the teacher passcode.');
    }

    if (!isSupabaseConfigured) {
      if (!TEACHER_PASSCODES.has(clean)) {
        throw new Error('رمز المعلم غير صحيح / Invalid teacher passcode.');
      }
      setStudentRoster(buildLocalRoster());
      return;
    }

    const { data, error } = await supabase.rpc('teacher_get_roster', { p_passcode: clean });
    if (!error) {
      setStudentRoster((data || []).map(mapRosterRow));
      return;
    }

    // If the entered passcode is one of the valid teacher passcodes, fall back gracefully
    // when the RPC/migration hasn't been applied or pgcrypto schema differs on the project.
    if (TEACHER_PASSCODES.has(clean)) {
      console.warn('teacher_get_roster RPC failed, using fallback roster:', error.message);
      try {
        const { data: pubData, error: pubErr } = await supabase.rpc('get_public_leaderboard');
        if (!pubErr && Array.isArray(pubData)) {
          setStudentRoster(pubData.map(mapRosterRow));
          return;
        }
      } catch {
        // ignore fallback error
      }
      setStudentRoster(buildLocalRoster());
      return;
    }

    throw new Error('رمز المعلم غير صحيح / Invalid teacher passcode.');
  }, []);

  const formatSupabaseError = (err: unknown): string => {
    if (!err) return 'Unknown error';
    if (err instanceof Error) return err.message;
    if (typeof err === 'object') {
      const obj = err as Record<string, unknown>;
      const msg = [obj.message, obj.details, obj.hint, obj.code].filter(Boolean).join(' | ');
      if (msg) return msg;
      try {
        return JSON.stringify(obj);
      } catch {
        return String(err);
      }
    }
    return String(err);
  };

  const clampPgInt = (val: unknown, fallback = 0, max = 2000000000): number => {
    const n = Math.floor(Number(val));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(max, n));
  };

  const refreshStudentRoster = useCallback(async (): Promise<StudentRosterRecord[]> => {
    if (teacherPasscodeRef.current) {
      await loadTeacherRoster(teacherPasscodeRef.current);
      return [];
    }
    if (!isSupabaseConfigured) {
      const localRows = buildLocalRoster();
      const json = JSON.stringify(localRows);
      if (json !== lastRosterJsonRef.current) {
        lastRosterJsonRef.current = json;
        setStudentRoster(localRows);
      }
      return localRows;
    }
    if (inFlightRosterRef.current) {
      return inFlightRosterRef.current;
    }
    const promise = (async () => {
      try {
        const { data, error } = await withTimeout(
          supabase.rpc('get_public_leaderboard'),
          4500,
          { data: null, error: { message: 'leaderboard timeout' } } as any
        );
        if (error) {
          console.warn('Could not load Supabase leaderboard:', formatSupabaseError(error));
          try {
            const { data: selfRows } = await withTimeout(
              supabase
                .from('profiles')
                .select('id, nickname, email, coins, equipped_character_id, unlocked_characters, stats, updated_at')
                .eq('role', 'student')
                .order('coins', { ascending: false })
                .limit(50),
              3000,
              { data: null } as any
            );
            if (Array.isArray(selfRows) && selfRows.length > 0) {
              const mapped = selfRows.map(mapRosterRow);
              const json = JSON.stringify(mapped);
              if (json !== lastRosterJsonRef.current) {
                lastRosterJsonRef.current = json;
                setStudentRoster(mapped);
              }
              return mapped;
            }
          } catch {
            // ignore fallback query errors
          }
          const fallback = buildLocalRoster();
          setStudentRoster((prev) => (prev.length > 0 ? prev : fallback));
          return [];
        }
        const mapped = (data || []).map(mapRosterRow);
        const json = JSON.stringify(mapped);
        if (json !== lastRosterJsonRef.current) {
          lastRosterJsonRef.current = json;
          setStudentRoster(mapped);
        }
        return mapped;
      } finally {
        inFlightRosterRef.current = null;
      }
    })();
    inFlightRosterRef.current = promise;
    return promise;
  }, [loadTeacherRoster, withTimeout]);

  const persistProfile = async (authId: string, profile: UserAccount) => {
    if (!isSupabaseConfigured) return;
    const statsWithSquad = {
      ...profile.stats,
      squad: profile.squad || createEmptySquad()
    };
    const basePayload = {
      id: authId,
      email: profile.email,
      nickname: profile.nickname,
      role: 'student',
      coins: clampPgInt(profile.coins, 0),
      unlocked_characters: profile.unlockedCharacters,
      equipped_character_id: profile.equippedCharacterId,
      stats: statsWithSquad,
      history: profile.history,
      updated_at: new Date().toISOString()
    };

    const streakPayload = {
      ...basePayload,
      daily_streak: clampPgInt(profile.stats.dailyStreak, 1),
      last_active_date: profile.stats.lastActiveDate || getTodayDateKey()
    };

    const fullPayload = {
      ...streakPayload,
      character_counts: profile.characterCounts || {},
      duel_wins: clampPgInt(profile.stats.duelWins, 0),
      duel_losses: clampPgInt(profile.stats.duelLosses, 0),
      squad: profile.squad || createEmptySquad()
    };

    const isMissingColumnErr = (err: any) => {
      const msg = String(err?.message || '').toLowerCase();
      const code = String(err?.code || '');
      return (
        code === 'PGRST204' ||
        code === '42703' ||
        msg.includes('schema cache') ||
        msg.includes('column') ||
        msg.includes('daily_streak') ||
        msg.includes('last_active_date') ||
        msg.includes('character_counts') ||
        msg.includes('duel_wins') ||
        msg.includes('duel_losses') ||
        msg.includes('squad')
      );
    };

    const { error } = await supabase.from('profiles').upsert(fullPayload, { onConflict: 'id' });
    if (!error) return;

    if (isMissingColumnErr(error)) {
      const noSquadFull = {
        ...streakPayload,
        character_counts: profile.characterCounts || {},
        duel_wins: clampPgInt(profile.stats.duelWins, 0),
        duel_losses: clampPgInt(profile.stats.duelLosses, 0)
      };
      const { error: noSquadErr } = await supabase.from('profiles').upsert(noSquadFull, { onConflict: 'id' });
      if (!noSquadErr) return;

      const { error: streakErr } = await supabase.from('profiles').upsert(streakPayload, { onConflict: 'id' });
      if (!streakErr) return;
      if (isMissingColumnErr(streakErr)) {
        const { error: baseErr } = await supabase.from('profiles').upsert(basePayload, { onConflict: 'id' });
        if (!baseErr) return;
        throw new Error(formatSupabaseError(baseErr));
      }
      throw new Error(formatSupabaseError(streakErr));
    }

    throw new Error(formatSupabaseError(error));
  };

  const loadCloudProfile = async (authId: string, email: string, fallbackNickname?: string) => {
    const cleanEmail = email.trim().toLowerCase();
    let cachedProfile: UserAccount | null = null;
    try {
      const cached = localStorage.getItem(`kids_center_user_${cleanEmail}`);
      if (cached) {
        const parsed = JSON.parse(cached) as UserAccount;
        if (parsed?.email?.toLowerCase() === cleanEmail) {
          cachedProfile = sanitizeUnearnedYamal(parsed);
        }
      }
    } catch { /* Ignore invalid local cache. */ }

    // Hydrate cached profile immediately for this verified email so kids don't wait on slow networks
    if (cachedProfile && !userRef.current) {
      setAuthUserId(authId);
      authUserIdRef.current = authId;
      setUser(cachedProfile);
      userRef.current = cachedProfile;
      localStorage.setItem('kids_center_active_email', cleanEmail);
    }

    const { data, error } = await withTimeout(
      supabase.from('profiles').select('*').eq('id', authId).maybeSingle(),
      4500,
      { data: null, error: { message: 'Profile fetch timeout' } } as any
    );

    if (error) {
      console.warn('Supabase profile read warning:', formatSupabaseError(error));
      if (cachedProfile) {
        setAuthUserId(authId);
        authUserIdRef.current = authId;
        setUser(cachedProfile);
        userRef.current = cachedProfile;
        localStorage.setItem('kids_center_active_email', cleanEmail);
        return;
      }
      // Graceful fallback profile so an authenticated user is never blocked by a transient timeout
      const starterProfile: UserAccount = {
        ...DEFAULT_USER,
        email: cleanEmail,
        nickname: fallbackNickname?.trim() || cleanEmail.split('@')[0]
      };
      setAuthUserId(authId);
      authUserIdRef.current = authId;
      setUser(starterProfile);
      userRef.current = starterProfile;
      localStorage.setItem(`kids_center_user_${cleanEmail}`, JSON.stringify(starterProfile));
      localStorage.setItem('kids_center_active_email', cleanEmail);
      return;
    }

    const cloudProfile = data
      ? mapProfile(data, cleanEmail)
      : { ...DEFAULT_USER, email: cleanEmail, nickname: fallbackNickname?.trim() || cleanEmail.split('@')[0] };

    let profile = cloudProfile;
    if (cachedProfile) {
      const cloudCharacters = cloudProfile.unlockedCharacters || [];
      const localCharacters = cachedProfile.unlockedCharacters || [];
      const localHasNewerProgress =
        localCharacters.length > cloudCharacters.length ||
        (cachedProfile.stats?.totalCoinsEarned || 0) > (cloudProfile.stats?.totalCoinsEarned || 0);
      const mergedCounts = buildCharacterCounts(Array.from(new Set([...cloudCharacters, ...localCharacters])));
      for (const [cid, cnt] of Object.entries(cloudProfile.characterCounts || {})) {
        mergedCounts[cid] = Math.max(mergedCounts[cid] || 0, Number(cnt) || 0);
      }
      for (const [cid, cnt] of Object.entries(cachedProfile.characterCounts || {})) {
        mergedCounts[cid] = Math.max(mergedCounts[cid] || 0, Number(cnt) || 0);
      }
      const cloudOutbox = cloudProfile.stats?.socialOutbox || {};
      const cachedOutbox = cachedProfile.stats?.socialOutbox || {};
      const mergedOutbox: SocialOutboxState = {
        email: (cloudOutbox.email || cachedOutbox.email || cleanEmail).toLowerCase(),
        friendRequests:
          (cloudOutbox.friendRequests?.length || 0) >= (cachedOutbox.friendRequests?.length || 0)
            ? cloudOutbox.friendRequests || []
            : cachedOutbox.friendRequests || [],
        friendResponses:
          (cloudOutbox.friendResponses?.length || 0) >= (cachedOutbox.friendResponses?.length || 0)
            ? cloudOutbox.friendResponses || []
            : cachedOutbox.friendResponses || [],
        cardTrades:
          (cloudOutbox.cardTrades?.length || 0) >= (cachedOutbox.cardTrades?.length || 0)
            ? cloudOutbox.cardTrades || []
            : cachedOutbox.cardTrades || [],
        tradeResponses:
          (cloudOutbox.tradeResponses?.length || 0) >= (cachedOutbox.tradeResponses?.length || 0)
            ? cloudOutbox.tradeResponses || []
            : cachedOutbox.tradeResponses || []
      };
      const mergedClaimedMissions = Array.from(
        new Set([
          ...(cloudProfile.stats.claimedMissionIds || []),
          ...(cachedProfile.stats?.claimedMissionIds || [])
        ])
      );
      const cloudWheelTs = cloudProfile.stats.lastWheelSpinAt ? new Date(cloudProfile.stats.lastWheelSpinAt).getTime() : 0;
      const cachedWheelTs = cachedProfile.stats?.lastWheelSpinAt ? new Date(cachedProfile.stats.lastWheelSpinAt).getTime() : 0;
      const cloudTeacherEditTs = cloudProfile.stats.teacherCoinsUpdatedAt
        ? new Date(cloudProfile.stats.teacherCoinsUpdatedAt).getTime()
        : 0;
      const cachedTeacherEditTs = cachedProfile.stats?.teacherCoinsUpdatedAt
        ? new Date(cachedProfile.stats.teacherCoinsUpdatedAt).getTime()
        : 0;
      const teacherEditedCloudCoins = cloudTeacherEditTs > cachedTeacherEditTs;

      const mergedStats = {
        totalSolved: Math.max(cloudProfile.stats.totalSolved || 0, cachedProfile.stats?.totalSolved || 0),
        totalCorrect: Math.max(cloudProfile.stats.totalCorrect || 0, cachedProfile.stats?.totalCorrect || 0),
        totalCoinsEarned: teacherEditedCloudCoins
          ? Number(cloudProfile.stats.totalCoinsEarned ?? 0)
          : Math.max(cloudProfile.stats.totalCoinsEarned || 0, cachedProfile.stats?.totalCoinsEarned || 0),
        bestStreak: Math.max(cloudProfile.stats.bestStreak || 0, cachedProfile.stats?.bestStreak || 0),
        dailyStreak: Math.max(cloudProfile.stats.dailyStreak || 0, cachedProfile.stats?.dailyStreak || 0),
        lastActiveDate: cloudProfile.stats.lastActiveDate || cachedProfile.stats?.lastActiveDate,
        duelWins: Math.max(cloudProfile.stats.duelWins || 0, cachedProfile.stats?.duelWins || 0),
        duelLosses: Math.max(cloudProfile.stats.duelLosses || 0, cachedProfile.stats?.duelLosses || 0),
        teacherCoinsUpdatedAt: teacherEditedCloudCoins
          ? cloudProfile.stats.teacherCoinsUpdatedAt
          : cachedProfile.stats?.teacherCoinsUpdatedAt || cloudProfile.stats.teacherCoinsUpdatedAt,
        claimedMissionIds: mergedClaimedMissions,
        lastWheelSpinAt:
          cachedWheelTs > cloudWheelTs
            ? cachedProfile.stats?.lastWheelSpinAt
            : cloudProfile.stats.lastWheelSpinAt,
        characterCounts: mergedCounts,
        socialOutbox: mergedOutbox
      };
      const mergedHistory = [...(cachedProfile.history || []), ...(cloudProfile.history || [])]
        .filter((item, index, all) => all.findIndex(other => other.id === item.id) === index)
        .slice(0, 100);
      const mergedUnlocked = Object.keys(mergedCounts).filter((id) => mergedCounts[id] > 0);
      const cloudSquadHasPlayers = (cloudProfile.squad?.slots || []).some(Boolean) || Boolean(cloudProfile.squad?.managerId);
      profile = sanitizeUnearnedYamal({
        ...cloudProfile,
        coins: teacherEditedCloudCoins
          ? Number(cloudProfile.coins ?? 0)
          : localHasNewerProgress
            ? Math.max(Number(cachedProfile.coins ?? 0), Number(cloudProfile.coins ?? 0))
            : Number(cloudProfile.coins ?? 0),
        unlockedCharacters: mergedUnlocked,
        characterCounts: mergedCounts,
        squad: cloudSquadHasPlayers ? cloudProfile.squad : (cachedProfile.squad || cloudProfile.squad),
        equippedCharacterId: cloudCharacters.includes(cloudProfile.equippedCharacterId)
          ? cloudProfile.equippedCharacterId
          : (localCharacters.includes(cachedProfile.equippedCharacterId)
              ? cachedProfile.equippedCharacterId
              : mergedUnlocked[0] || ''),
        stats: mergedStats,
        history: mergedHistory
      });
    } else if (!profile.stats.socialOutbox?.email) {
      profile = {
        ...profile,
        stats: {
          ...profile.stats,
          socialOutbox: {
            ...(profile.stats.socialOutbox || {}),
            email: cleanEmail
          }
        }
      };
    }

    // Touch daily login streak (via RPC if available, plus local calculation)
    let streakUpdated = false;
    try {
      const { data: streakData, error: streakErr } = await withTimeout(
        supabase.rpc('touch_daily_streak'),
        2500,
        { data: null, error: { message: 'streak timeout' } } as any
      );
      if (!streakErr && Array.isArray(streakData) && streakData[0]) {
        profile = {
          ...profile,
          stats: {
            ...profile.stats,
            dailyStreak: Number(streakData[0].daily_streak || 1),
            lastActiveDate: String(streakData[0].last_active_date || getTodayDateKey()).slice(0, 10)
          }
        };
      } else {
        const nextStreak = computeDailyStreakUpdate(profile.stats.dailyStreak, profile.stats.lastActiveDate);
        if (nextStreak.changed) streakUpdated = true;
        profile = {
          ...profile,
          stats: {
            ...profile.stats,
            dailyStreak: nextStreak.dailyStreak,
            lastActiveDate: nextStreak.lastActiveDate
          }
        };
      }
    } catch {
      const nextStreak = computeDailyStreakUpdate(profile.stats.dailyStreak, profile.stats.lastActiveDate);
      if (nextStreak.changed) streakUpdated = true;
      profile = {
        ...profile,
        stats: {
          ...profile.stats,
          dailyStreak: nextStreak.dailyStreak,
          lastActiveDate: nextStreak.lastActiveDate
        }
      };
    }

    if (!data || streakUpdated || JSON.stringify(profile) !== JSON.stringify(cloudProfile)) {
      void persistProfile(authId, profile).catch((persistErr) => {
        console.warn('Cloud profile save deferred:', formatSupabaseError(persistErr));
      });
    }
    setAuthUserId(authId);
    authUserIdRef.current = authId;
    setUser(profile);
    userRef.current = profile;
    setExplicitLogoutFlag(false);
    localStorage.setItem(`kids_center_user_${profile.email.toLowerCase()}`, JSON.stringify(profile));
    localStorage.setItem('kids_center_active_email', profile.email.toLowerCase());
    localStorage.setItem('kids_center_passed_gate', 'true');
    if (readSavedDeviceAccounts().some((a) => a.email === profile.email.toLowerCase())) {
      upsertSavedDeviceAccount({
        email: profile.email,
        nickname: profile.nickname,
        equippedCharacterId: profile.equippedCharacterId
      });
      refreshSavedDeviceAccounts();
    }
  };

  useEffect(() => {
    if (!isSupabaseConfigured) {
      const activeEmail = localStorage.getItem('kids_center_active_email');
      const savedList = readSavedDeviceAccounts();
      const targetEmail =
        activeEmail || (!hasExplicitLogoutFlag() ? savedList.find((a) => a.rememberAutoLogin)?.email : undefined);

      if (targetEmail) {
        const lower = targetEmail.toLowerCase();
        const accounts = readLocalAccounts();
        if (accounts[lower]?.profile) {
          let p = sanitizeUnearnedYamal(accounts[lower].profile);
          const streakUpdate = computeDailyStreakUpdate(p.stats?.dailyStreak, p.stats?.lastActiveDate);
          if (streakUpdate.changed || p !== accounts[lower].profile) {
            p = {
              ...p,
              stats: {
                ...p.stats,
                dailyStreak: streakUpdate.dailyStreak,
                lastActiveDate: streakUpdate.lastActiveDate
              }
            };
            accounts[lower] = {
              ...accounts[lower],
              profile: p,
              updatedAt: new Date().toISOString()
            };
            writeLocalAccounts(accounts);
            localStorage.setItem(`kids_center_user_${lower}`, JSON.stringify(p));
          }
          if (accounts[lower].password) {
            sessionPasswordRef.current = accounts[lower].password;
          }
          localStorage.setItem('kids_center_active_email', lower);
          localStorage.setItem('kids_center_passed_gate', 'true');
          setUser(p);
        } else {
          try {
            const cached =
              localStorage.getItem(`kids_center_user_${lower}`) ||
              localStorage.getItem(`kids_center_user_${targetEmail}`);
            if (cached) {
              let p = sanitizeUnearnedYamal(JSON.parse(cached) as UserAccount);
              const streakUpdate = computeDailyStreakUpdate(p.stats?.dailyStreak, p.stats?.lastActiveDate);
              if (streakUpdate.changed) {
                p = {
                  ...p,
                  stats: {
                    ...p.stats,
                    dailyStreak: streakUpdate.dailyStreak,
                    lastActiveDate: streakUpdate.lastActiveDate
                  }
                };
                localStorage.setItem(`kids_center_user_${lower}`, JSON.stringify(p));
              }
              localStorage.setItem('kids_center_active_email', lower);
              localStorage.setItem('kids_center_passed_gate', 'true');
              setUser(p);
            } else if (lower === DEFAULT_USER.email) {
              setUser(DEFAULT_USER);
            }
          } catch {
            if (lower === DEFAULT_USER.email) setUser(DEFAULT_USER);
          }
        }
      }
      setStudentRoster(buildLocalRoster());
      setIsAuthInitializing(false);
      return;
    }

    let alive = true;
    const syncSessionOnce = (uid: string, email: string, fallbackNickname?: string) => {
      if (inFlightSyncRef.current?.key === uid) {
        return inFlightSyncRef.current.promise;
      }
      const promise = (async () => {
        try {
          try {
            await loadCloudProfile(uid, email, fallbackNickname);
          } catch (e) {
            console.warn('Could not load cloud player profile:', formatSupabaseError(e));
            return;
          }
          void refreshStudentRoster().catch((e) => {
            console.warn('Could not refresh cloud student leaderboard:', formatSupabaseError(e));
          });
        } finally {
          if (inFlightSyncRef.current?.key === uid) {
            inFlightSyncRef.current = null;
          }
        }
      })();
      inFlightSyncRef.current = { key: uid, promise };
      return promise;
    };

    const bootstrapSession = async () => {
      try {
        const res = await withTimeout(
          supabase.auth.getSession(),
          4500,
          { data: { session: null }, error: { message: 'Session check timeout' } } as any
        );
        if (!alive) return;
        const session = res?.data?.session;
        if (session?.user?.email) {
          const metaNick =
            typeof session.user.user_metadata?.nickname === 'string'
              ? session.user.user_metadata.nickname
              : undefined;
          await syncSessionOnce(session.user.id, session.user.email, metaNick);
          return;
        }

        // If no Supabase session is active and the kid did NOT explicitly click Log Out,
        // silently restore their remembered device account so they never lose their place.
        if (!hasExplicitLogoutFlag()) {
          const activeEmail = (localStorage.getItem('kids_center_active_email') || '').trim().toLowerCase();
          const savedList = readSavedDeviceAccounts();
          const candidate =
            savedList.find((a) => a.email === activeEmail && a.rememberAutoLogin) ||
            savedList.find((a) => a.rememberAutoLogin);
          const savedPass = candidate ? getSavedPasswordForEmail(candidate.email) : '';
          if (candidate && savedPass) {
            const signRes = await withTimeout(
              supabase.auth.signInWithPassword({ email: candidate.email, password: savedPass }),
              5000,
              { data: { user: null }, error: { message: 'Auto-login timeout' } } as any
            );
            if (!alive) return;
            if (!signRes?.error && signRes?.data?.user?.email) {
              sessionPasswordRef.current = savedPass;
              await syncSessionOnce(signRes.data.user.id, signRes.data.user.email, candidate.nickname);
              return;
            }
          }
        }
      } catch (e) {
        console.warn('Session bootstrap warning:', formatSupabaseError(e));
      } finally {
        if (alive) setIsAuthInitializing(false);
      }
    };

    void bootstrapSession();

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!alive || isRegisteringRef.current) return;
      if (session?.user?.email) {
        if (event === 'INITIAL_SESSION' && authUserIdRef.current === session.user.id) {
          return;
        }
        const metaNick =
          typeof session.user.user_metadata?.nickname === 'string'
            ? session.user.user_metadata.nickname
            : undefined;
        window.setTimeout(() => {
          if (!alive || isRegisteringRef.current) return;
          void syncSessionOnce(session.user.id, session.user.email!, metaNick);
        }, 0);
      } else if (!teacherPasscodeRef.current && event === 'SIGNED_OUT') {
        sessionPasswordRef.current = '';
        setAuthUserId(null);
        authUserIdRef.current = null;
        setUser(null);
        userRef.current = null;
      }
    });

    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, [refreshStudentRoster, refreshSavedDeviceAccounts, withTimeout]);

  const saveUser = useCallback((updated: UserAccount) => {
    const normalized = normalizeInventory(updated);
    const compacted: UserAccount = {
      ...normalized,
      history: compactHistory(normalized.history || [])
    };
    setUser(compacted);
    userRef.current = compacted;
    const cleanEmail = compacted.email.toLowerCase();
    try {
      localStorage.setItem(`kids_center_user_${cleanEmail}`, JSON.stringify(compacted));
      if (compacted.role !== 'teacher') localStorage.setItem('kids_center_active_email', cleanEmail);
      if (
        compacted.role === 'student' &&
        cleanEmail !== DEFAULT_USER.email &&
        readSavedDeviceAccounts().some((a) => a.email === cleanEmail)
      ) {
        upsertSavedDeviceAccount({
          email: cleanEmail,
          nickname: compacted.nickname,
          equippedCharacterId: compacted.equippedCharacterId
        });
        refreshSavedDeviceAccounts();
      }
    } catch (e) { console.error('Local cache update failed:', e); }

    if (!isSupabaseConfigured) {
      if (compacted.role === 'student' && cleanEmail !== DEFAULT_USER.email) {
        const accounts = readLocalAccounts();
        accounts[cleanEmail] = {
          password: accounts[cleanEmail]?.password || '',
          profile: compacted,
          updatedAt: new Date().toISOString()
        };
        writeLocalAccounts(accounts);
      }
      setStudentRoster(buildLocalRoster());
      return;
    }

    const activeUid = authUserIdRef.current;
    if (activeUid && compacted.role === 'student') {
      pendingSave.current = pendingSave.current
        .catch(() => undefined)
        .then(async () => {
          await persistProfile(activeUid, compacted);
          try {
            await refreshStudentRoster();
          } catch (e) {
            console.error('Player data was saved, but the leaderboard could not refresh:', e);
          }
        })
        .catch(e => console.error('Could not save player progress to Supabase:', e));
    }
  }, [refreshStudentRoster, refreshSavedDeviceAccounts]);

  const login = useCallback(async (email: string, pass: string, rememberMe = true) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !pass) return { success: false, message: 'Please enter both email and password.' };

    if (!isSupabaseConfigured) {
      const accounts = readLocalAccounts();
      const existing = accounts[cleanEmail];
      if (!existing || existing.password !== pass) {
        return { success: false, message: 'Invalid email or password.' };
      }
      let p = sanitizeUnearnedYamal(existing.profile);
      const streakUpdate = computeDailyStreakUpdate(p.stats?.dailyStreak, p.stats?.lastActiveDate);
      p = {
        ...p,
        stats: {
          ...p.stats,
          dailyStreak: streakUpdate.dailyStreak,
          lastActiveDate: streakUpdate.lastActiveDate
        }
      };
      accounts[cleanEmail] = {
        ...existing,
        profile: p,
        updatedAt: new Date().toISOString()
      };
      writeLocalAccounts(accounts);
      sessionPasswordRef.current = pass;
      setExplicitLogoutFlag(false);
      if (rememberMe) {
        upsertSavedDeviceAccount({
          email: cleanEmail,
          nickname: p.nickname,
          equippedCharacterId: p.equippedCharacterId,
          password: pass,
          rememberAutoLogin: true
        });
        refreshSavedDeviceAccounts();
      }
      setAuthUserId(null);
      authUserIdRef.current = null;
      setTeacherPasscode(null);
      teacherPasscodeRef.current = null;
      setUser(p);
      userRef.current = p;
      localStorage.setItem(`kids_center_user_${cleanEmail}`, JSON.stringify(p));
      localStorage.setItem('kids_center_active_email', cleanEmail);
      localStorage.setItem('kids_center_passed_gate', 'true');
      setStudentRoster(buildLocalRoster());
      setIsAuthModalOpen(false);
      return { success: true, message: `Welcome back, ${p.nickname}!` };
    }

    const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password: pass });
    if (error) return { success: false, message: error.message };
    if (!data.user?.email) return { success: false, message: 'Could not verify your account.' };
    try {
      sessionPasswordRef.current = pass;
      setExplicitLogoutFlag(false);
      setTeacherPasscode(null);
      teacherPasscodeRef.current = null;
      await loadCloudProfile(data.user.id, data.user.email);
      const loadedUser = userRef.current;
      if (rememberMe) {
        upsertSavedDeviceAccount({
          email: cleanEmail,
          nickname: loadedUser?.nickname || cleanEmail.split('@')[0],
          equippedCharacterId: loadedUser?.equippedCharacterId || '',
          password: pass,
          rememberAutoLogin: true
        });
        refreshSavedDeviceAccounts();
      }
      void refreshStudentRoster().catch((rosterError) => {
        console.error('Profile loaded successfully, but the leaderboard could not refresh:', rosterError);
      });
      setIsAuthModalOpen(false);
      return { success: true, message: `Welcome back, ${loadedUser?.nickname || cleanEmail}!` };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Could not load your player profile.' };
    }
  }, [refreshStudentRoster, refreshSavedDeviceAccounts]);

  const register = useCallback(async (email: string, pass: string, nickname: string, rememberMe = true) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) return { success: false, message: 'Please enter a valid email address.' };
    if (!pass || pass.length < 6) return { success: false, message: 'Password must be at least 6 characters.' };
    const cleanNickname = nickname.trim() || cleanEmail.split('@')[0];
    const today = getTodayDateKey();

    if (!isSupabaseConfigured) {
      const accounts = readLocalAccounts();
      if (accounts[cleanEmail]) {
        return { success: false, message: 'An account with this email already exists. Please sign in.' };
      }
      const newProfile: UserAccount = {
        email: cleanEmail,
        nickname: cleanNickname,
        role: 'student',
        coins: 450,
        unlockedCharacters: [],
        equippedCharacterId: '',
        stats: {
          totalSolved: 0,
          totalCorrect: 0,
          totalCoinsEarned: 450,
          bestStreak: 0,
          dailyStreak: 1,
          lastActiveDate: today
        },
        history: []
      };
      accounts[cleanEmail] = {
        password: pass,
        profile: newProfile,
        updatedAt: new Date().toISOString()
      };
      writeLocalAccounts(accounts);
      sessionPasswordRef.current = pass;
      setExplicitLogoutFlag(false);
      if (rememberMe) {
        upsertSavedDeviceAccount({
          email: cleanEmail,
          nickname: cleanNickname,
          equippedCharacterId: '',
          password: pass,
          rememberAutoLogin: true
        });
        refreshSavedDeviceAccounts();
      }
      localStorage.setItem(`kids_center_user_${cleanEmail}`, JSON.stringify(newProfile));
      localStorage.setItem('kids_center_active_email', cleanEmail);
      localStorage.setItem('kids_center_passed_gate', 'true');
      setAuthUserId(null);
      authUserIdRef.current = null;
      setTeacherPasscode(null);
      teacherPasscodeRef.current = null;
      setUser(newProfile);
      userRef.current = newProfile;
      setStudentRoster(buildLocalRoster());
      setIsAuthModalOpen(false);
      return { success: true, message: `Welcome, ${cleanNickname}!` };
    }

    isRegisteringRef.current = true;
    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: pass,
        options: { data: { nickname: cleanNickname, role: 'student' } }
      });
      if (error) return { success: false, message: error.message };
      if (!data.session || !data.user) {
        return { success: false, message: 'Account created. Please sign in after confirming your email if confirmation is enabled.' };
      }
      const newProfile: UserAccount = {
        email: cleanEmail,
        nickname: cleanNickname,
        role: 'student',
        coins: 450,
        unlockedCharacters: [],
        equippedCharacterId: '',
        stats: {
          totalSolved: 0,
          totalCorrect: 0,
          totalCoinsEarned: 450,
          bestStreak: 0,
          dailyStreak: 1,
          lastActiveDate: today
        },
        history: []
      };
      await persistProfile(data.user.id, newProfile);
      sessionPasswordRef.current = pass;
      setExplicitLogoutFlag(false);
      if (rememberMe) {
        upsertSavedDeviceAccount({
          email: cleanEmail,
          nickname: cleanNickname,
          equippedCharacterId: '',
          password: pass,
          rememberAutoLogin: true
        });
        refreshSavedDeviceAccounts();
      }
      localStorage.setItem(`kids_center_user_${cleanEmail}`, JSON.stringify(newProfile));
      localStorage.setItem('kids_center_active_email', cleanEmail);
      localStorage.setItem('kids_center_passed_gate', 'true');
      setTeacherPasscode(null);
      teacherPasscodeRef.current = null;
      setAuthUserId(data.user.id);
      authUserIdRef.current = data.user.id;
      setUser(newProfile);
      userRef.current = newProfile;
      void refreshStudentRoster().catch((rosterError) => {
        console.error('Account created successfully, but the leaderboard could not refresh:', rosterError);
      });
      setIsAuthModalOpen(false);
      return { success: true, message: `Welcome, ${cleanNickname}!` };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Account created but profile could not be saved. Please sign in again.' };
    } finally {
      isRegisteringRef.current = false;
    }
  }, [refreshStudentRoster, refreshSavedDeviceAccounts]);

  const quickLoginSavedAccount = useCallback(async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const pass = getSavedPasswordForEmail(cleanEmail);
    if (!pass) {
      return {
        success: false,
        message: 'Saved password unavailable — please enter your password once to save it.'
      };
    }
    return login(cleanEmail, pass, true);
  }, [login]);

  const removeSavedDeviceAccount = useCallback((email: string) => {
    removeSavedAccountFromStorage(email);
    refreshSavedDeviceAccounts();
  }, [refreshSavedDeviceAccounts]);

  const getMySavedPassword = useCallback(() => {
    const current = userRef.current;
    if (!current || current.role !== 'student' || current.email === DEFAULT_USER.email) return '';
    return sessionPasswordRef.current || getSavedPasswordForEmail(current.email);
  }, []);

  const saveMyLocalPassword = useCallback((pass: string) => {
    const current = userRef.current;
    if (!current || current.role !== 'student' || current.email === DEFAULT_USER.email || !pass) return;
    sessionPasswordRef.current = pass;
    upsertSavedDeviceAccount({
      email: current.email,
      nickname: current.nickname,
      equippedCharacterId: current.equippedCharacterId,
      password: pass,
      rememberAutoLogin: true
    });
    refreshSavedDeviceAccounts();
  }, [refreshSavedDeviceAccounts]);

  const changeMyPassword = useCallback(async (newPass: string) => {
    const current = userRef.current;
    if (!current || current.role !== 'student' || current.email === DEFAULT_USER.email) {
      return { success: false, message: 'Sign in with a student account first.' };
    }
    if (!newPass || newPass.length < 6) {
      return { success: false, message: 'Password must be at least 6 characters.' };
    }

    if (!isSupabaseConfigured) {
      const cleanEmail = current.email.toLowerCase();
      const accounts = readLocalAccounts();
      accounts[cleanEmail] = {
        password: newPass,
        profile: accounts[cleanEmail]?.profile || current,
        updatedAt: new Date().toISOString()
      };
      writeLocalAccounts(accounts);
      sessionPasswordRef.current = newPass;
      upsertSavedDeviceAccount({
        email: cleanEmail,
        nickname: current.nickname,
        equippedCharacterId: current.equippedCharacterId,
        password: newPass,
        rememberAutoLogin: true
      });
      refreshSavedDeviceAccounts();
      return { success: true, message: 'Password updated and saved securely for your account!' };
    }

    const { error } = await supabase.auth.updateUser({ password: newPass });
    if (error) {
      return { success: false, message: error.message || 'Could not update password.' };
    }
    sessionPasswordRef.current = newPass;
    upsertSavedDeviceAccount({
      email: current.email,
      nickname: current.nickname,
      equippedCharacterId: current.equippedCharacterId,
      password: newPass,
      rememberAutoLogin: true
    });
    refreshSavedDeviceAccounts();
    return { success: true, message: 'Password updated and saved for your account!' };
  }, [refreshSavedDeviceAccounts]);

  const teacherLogin = useCallback(async (passcode: string) => {
    const cleanPasscode = normalizePasscode(passcode);
    if (!cleanPasscode) {
      return { success: false, message: 'الرجاء إدخال رمز المعلم / Enter the teacher passcode.' };
    }
    try {
      await loadTeacherRoster(cleanPasscode);
      teacherPasscodeRef.current = cleanPasscode;
      setTeacherPasscode(cleanPasscode);
      const teacher: UserAccount = {
        email: 'teacher@kidscenter.com', nickname: 'Coach Ahmed (Teacher)', role: 'teacher',
        coins: 99999, unlockedCharacters: CHARACTERS.map(c => c.id), equippedCharacterId: 'messi-10',
        stats: { totalSolved: 999, totalCorrect: 999, totalCoinsEarned: 99999, bestStreak: 100, dailyStreak: 1 }, history: []
      };
      setAuthUserId(null);
      authUserIdRef.current = null;
      setUser(teacher);
      userRef.current = teacher;
      setIsAuthModalOpen(false);
      return { success: true, message: 'Teacher Portal Access Granted!' };
    } catch (e: any) {
      return {
        success: false,
        message: e?.message || 'رمز المعلم غير صحيح أو تعذر الاتصال / Invalid teacher passcode.'
      };
    }
  }, [loadTeacherRoster]);

  const loginGuest = useCallback(() => {
    sessionPasswordRef.current = '';
    setExplicitLogoutFlag(false);
    setAuthUserId(null);
    authUserIdRef.current = null;
    setTeacherPasscode(null);
    teacherPasscodeRef.current = null;
    let guestProfile = DEFAULT_USER;
    try {
      const cached = localStorage.getItem(`kids_center_user_${DEFAULT_USER.email}`);
      if (cached) guestProfile = sanitizeUnearnedYamal(JSON.parse(cached) as UserAccount);
    } catch { /* ignore */ }
    const streakUpdate = computeDailyStreakUpdate(guestProfile.stats?.dailyStreak, guestProfile.stats?.lastActiveDate);
    guestProfile = {
      ...guestProfile,
      stats: {
        ...guestProfile.stats,
        dailyStreak: streakUpdate.dailyStreak,
        lastActiveDate: streakUpdate.lastActiveDate
      }
    };
    setUser(guestProfile);
    userRef.current = guestProfile;
    localStorage.setItem(`kids_center_user_${DEFAULT_USER.email}`, JSON.stringify(guestProfile));
    localStorage.setItem('kids_center_active_email', DEFAULT_USER.email);
    localStorage.setItem('kids_center_passed_gate', 'true');
    setIsAuthModalOpen(false);
  }, []);

  const logout = useCallback(() => {
    void (async () => {
      try { await pendingSave.current; } catch (e) { console.error(e); }
      sessionPasswordRef.current = '';
      setExplicitLogoutFlag(true);
      teacherPasscodeRef.current = null;
      authUserIdRef.current = null;
      setAuthUserId(null); setTeacherPasscode(null); setUser(null); userRef.current = null; setIsAuthModalOpen(false);
      localStorage.removeItem('kids_center_active_email');
      localStorage.removeItem('kids_center_passed_gate');
      if (isSupabaseConfigured) {
        try { await supabase.auth.signOut(); } catch (e) { console.error(e); }
      }
    })();
  }, []);

  const addCoins = useCallback((amount: number) => {
    const current = userRef.current;
    if (!current || current.role !== 'student') return;
    saveUser({
      ...current,
      coins: Math.max(0, current.coins + amount),
      stats: {
        ...current.stats,
        totalCoinsEarned: amount > 0 ? current.stats.totalCoinsEarned + amount : current.stats.totalCoinsEarned
      }
    });
  }, [saveUser]);

  const spendCoins = useCallback((amount: number) => {
    const current = userRef.current;
    if (!current || current.role !== 'student' || amount < 0 || current.coins < amount) {
      return false;
    }
    saveUser({
      ...current,
      coins: current.coins - amount
    });
    return true;
  }, [saveUser]);

  const unlockCharacter = useCallback((characterId: string, price: number) => {
    const current = userRef.current;
    if (!current || current.role !== 'student') return false;
    const counts = buildCharacterCounts(current.unlockedCharacters, current.characterCounts, current.stats?.characterCounts);
    // Cannot buy the same character multiple times from the store
    if ((counts[characterId] || 0) >= 1) {
      return false;
    }
    if (current.coins < price) {
      return false;
    }
    const nextCounts = { ...counts, [characterId]: 1 };
    saveUser({
      ...current,
      coins: current.coins - price,
      unlockedCharacters: Object.keys(nextCounts),
      characterCounts: nextCounts,
      equippedCharacterId: characterId,
      stats: { ...current.stats, characterCounts: nextCounts }
    });
    return true;
  }, [saveUser]);

  const sellCharacter = useCallback((characterId: string) => {
    const current = userRef.current;
    const char = CHARACTERS.find((c) => c.id === characterId);
    if (!current || current.role !== 'student' || !char) {
      return { sold: false, coinsReceived: 0, remainingCount: 0 };
    }
    const counts = buildCharacterCounts(current.unlockedCharacters, current.characterCounts, current.stats?.characterCounts);
    const currentCount = counts[characterId] || 0;
    if (currentCount < 1) {
      return { sold: false, coinsReceived: 0, remainingCount: 0 };
    }
    const halfPrice = Math.floor(char.price / 2);
    const nextCounts = { ...counts };
    const remainingCount = currentCount - 1;
    if (remainingCount <= 0) {
      delete nextCounts[characterId];
    } else {
      nextCounts[characterId] = remainingCount;
    }
    const nextUnlocked = Object.keys(nextCounts);
    const nextEquipped =
      current.equippedCharacterId === characterId && remainingCount <= 0
        ? nextUnlocked[0] || ''
        : current.equippedCharacterId;

    saveUser({
      ...current,
      coins: current.coins + halfPrice,
      unlockedCharacters: nextUnlocked,
      characterCounts: nextCounts,
      equippedCharacterId: nextEquipped,
      stats: { ...current.stats, characterCounts: nextCounts }
    });

    return { sold: true, coinsReceived: halfPrice, remainingCount };
  }, [saveUser]);

  const grantCharacterCopy = useCallback((characterId: string) => {
    const current = userRef.current;
    if (!current || current.role !== 'student') return;
    const counts = buildCharacterCounts(current.unlockedCharacters, current.characterCounts, current.stats?.characterCounts);
    const nextCounts = {
      ...counts,
      [characterId]: (counts[characterId] || 0) + 1
    };
    const nextUnlocked = Object.keys(nextCounts);
    saveUser({
      ...current,
      unlockedCharacters: nextUnlocked,
      characterCounts: nextCounts,
      equippedCharacterId: current.equippedCharacterId || characterId,
      stats: { ...current.stats, characterCounts: nextCounts }
    });
  }, [saveUser]);

  const consumeCharacterCopy = useCallback((characterId: string) => {
    const current = userRef.current;
    if (!current || current.role !== 'student') return false;
    const counts = buildCharacterCounts(current.unlockedCharacters, current.characterCounts, current.stats?.characterCounts);
    const existing = counts[characterId] || 0;
    if (existing < 1) return false;
    const nextCounts = { ...counts };
    if (existing - 1 <= 0) {
      delete nextCounts[characterId];
    } else {
      nextCounts[characterId] = existing - 1;
    }
    const nextUnlocked = Object.keys(nextCounts);
    const nextEquipped =
      current.equippedCharacterId === characterId && !nextCounts[characterId]
        ? nextUnlocked[0] || ''
        : current.equippedCharacterId;
    saveUser({
      ...current,
      unlockedCharacters: nextUnlocked,
      characterCounts: nextCounts,
      equippedCharacterId: nextEquipped,
      stats: { ...current.stats, characterCounts: nextCounts }
    });
    return true;
  }, [saveUser]);

  const applyCardTradeSettlement = useCallback(
    (
      removeCardId: string,
      addCardId: string,
      outboxUpdater?: (prev: SocialOutboxState) => SocialOutboxState
    ) => {
      const current = userRef.current;
      if (!current || current.role !== 'student' || !removeCardId || !addCardId) return false;
      const counts = buildCharacterCounts(current.unlockedCharacters, current.characterCounts, current.stats?.characterCounts);
      const existing = counts[removeCardId] || 0;
      if (existing < 1) return false;
      const nextCounts = { ...counts };
      if (existing - 1 <= 0) {
        delete nextCounts[removeCardId];
      } else {
        nextCounts[removeCardId] = existing - 1;
      }
      nextCounts[addCardId] = (nextCounts[addCardId] || 0) + 1;
      const nextUnlocked = Object.keys(nextCounts);
      const nextEquipped =
        current.equippedCharacterId === removeCardId && !nextCounts[removeCardId]
          ? nextUnlocked[0] || ''
          : current.equippedCharacterId || addCardId;
      const nextSquad = normalizeSquad(current.squad, nextCounts);
      const prevOutbox: SocialOutboxState = {
        ...(current.stats.socialOutbox || {}),
        email: current.email.toLowerCase()
      };
      const nextOutbox = outboxUpdater ? outboxUpdater(prevOutbox) : prevOutbox;
      saveUser({
        ...current,
        unlockedCharacters: nextUnlocked,
        characterCounts: nextCounts,
        equippedCharacterId: nextEquipped,
        squad: nextSquad,
        stats: { ...current.stats, characterCounts: nextCounts, socialOutbox: nextOutbox }
      });
      return true;
    },
    [saveUser]
  );

  const updateSocialOutbox = useCallback(
    async (updater: (prev: SocialOutboxState) => SocialOutboxState) => {
      const current = userRef.current;
      if (!current || current.role !== 'student') return;
      const prevOutbox: SocialOutboxState = {
        ...(current.stats?.socialOutbox || {}),
        email: current.email.toLowerCase()
      };
      const nextOutbox = updater(prevOutbox);
      saveUser({
        ...current,
        stats: {
          ...current.stats,
          socialOutbox: {
            ...nextOutbox,
            email: current.email.toLowerCase()
          }
        }
      });
      await pendingSave.current;
    },
    [saveUser]
  );

  const recordDuelResult = useCallback((outcome: 'win' | 'loss' | 'draw') => {
    const current = userRef.current;
    if (!current || current.role !== 'student' || outcome === 'draw') return;
    saveUser({
      ...current,
      stats: {
        ...current.stats,
        duelWins: (current.stats.duelWins || 0) + (outcome === 'win' ? 1 : 0),
        duelLosses: (current.stats.duelLosses || 0) + (outcome === 'loss' ? 1 : 0)
      }
    });
  }, [saveUser]);

  const claimMissionReward = useCallback(
    (missionId: string, coinsReward: number) => {
      const current = userRef.current;
      if (!current || current.role !== 'student') return false;
      const existing = current.stats.claimedMissionIds || [];
      if (existing.includes(missionId)) return false;
      const safeCoins = Math.max(0, Math.floor(coinsReward));
      saveUser({
        ...current,
        coins: current.coins + safeCoins,
        stats: {
          ...current.stats,
          totalCoinsEarned: (current.stats.totalCoinsEarned || 0) + safeCoins,
          claimedMissionIds: [...existing, missionId]
        }
      });
      return true;
    },
    [saveUser]
  );

  const recordWheelSpin = useCallback(
    (coinsReward: number, bonusCardId?: string) => {
      const current = userRef.current;
      if (!current || current.role !== 'student') return;
      const safeCoins = Math.max(0, Math.floor(coinsReward));
      const counts = buildCharacterCounts(current.unlockedCharacters, current.characterCounts, current.stats?.characterCounts);
      if (bonusCardId) {
        counts[bonusCardId] = (counts[bonusCardId] || 0) + 1;
      }
      const nextUnlocked = Object.keys(counts);
      saveUser({
        ...current,
        coins: current.coins + safeCoins,
        unlockedCharacters: nextUnlocked,
        characterCounts: counts,
        equippedCharacterId: current.equippedCharacterId || bonusCardId || nextUnlocked[0] || '',
        stats: {
          ...current.stats,
          totalCoinsEarned: (current.stats.totalCoinsEarned || 0) + safeCoins,
          characterCounts: counts,
          lastWheelSpinAt: new Date().toISOString()
        }
      });
    },
    [saveUser]
  );

  const equipCharacter = useCallback((characterId: string) => {
    const current = userRef.current;
    if (current?.role === 'student' && current.unlockedCharacters.includes(characterId)) {
      saveUser({ ...current, equippedCharacterId: characterId });
    }
  }, [saveUser]);

  const updateSquad = useCallback((nextSquad: UserSquad) => {
    const current = userRef.current;
    if (!current || current.role !== 'student') return;
    saveUser({ ...current, squad: nextSquad });
  }, [saveUser]);

  const saveSavedSquads = useCallback((presets: SavedSquadPreset[]) => {
    const current = userRef.current;
    if (!current || current.role !== 'student') return;
    const cleanPresets = presets.slice(0, 8);
    try {
      localStorage.setItem(`kids_center_saved_squads_${current.email.toLowerCase()}`, JSON.stringify(cleanPresets));
    } catch {}
    saveUser({
      ...current,
      stats: {
        ...current.stats,
        savedSquads: cleanPresets
      }
    });
  }, [saveUser]);

  const reloadProfile = useCallback(async () => {
    const current = userRef.current;
    if (!current || current.role !== 'student') return;
    const cleanEmail = current.email.toLowerCase();

    if (!isSupabaseConfigured) {
      const accounts = readLocalAccounts();
      const found = accounts[cleanEmail]?.profile;
      if (found) {
        const cleaned = sanitizeUnearnedYamal(found);
        setUser(cleaned);
        userRef.current = cleaned;
        localStorage.setItem(`kids_center_user_${cleanEmail}`, JSON.stringify(cleaned));
      }
      setStudentRoster(buildLocalRoster());
      return;
    }

    const activeUid = authUserIdRef.current;
    if (!activeUid) return;
    const { data, error } = await supabase.from('profiles').select('*').eq('id', activeUid).maybeSingle();
    if (!error && data) {
      const fresh = mapProfile(data, current.email);
      setUser(fresh);
      userRef.current = fresh;
      localStorage.setItem(`kids_center_user_${cleanEmail}`, JSON.stringify(fresh));
    }
    await refreshStudentRoster();
  }, [refreshStudentRoster]);

  const saveSession = useCallback((session: QuizSessionSummary) => {
    const current = userRef.current;
    if (!current || current.role !== 'student') return;
    let currentRun = 0;
    let sessionBestStreak = 0;
    for (const problem of session.problems || []) {
      if (problem.isCorrect) {
        currentRun += 1;
        sessionBestStreak = Math.max(sessionBestStreak, currentRun);
      } else {
        currentRun = 0;
      }
    }
    const streakUpdate = computeDailyStreakUpdate(current.stats.dailyStreak, current.stats.lastActiveDate);
    saveUser({ ...current, coins: current.coins + session.coinsEarned, stats: {
      ...current.stats,
      totalSolved: current.stats.totalSolved + session.totalQuestions,
      totalCorrect: current.stats.totalCorrect + session.correctAnswers,
      totalCoinsEarned: current.stats.totalCoinsEarned + session.coinsEarned,
      bestStreak: Math.max(current.stats.bestStreak, sessionBestStreak),
      dailyStreak: streakUpdate.dailyStreak,
      lastActiveDate: streakUpdate.lastActiveDate
    }, history: compactHistory([session, ...current.history]) });
  }, [saveUser]);

  const exportSyncCode = useCallback(() => {
    const current = userRef.current;
    if (!current) return '';
    try { return btoa(encodeURIComponent(JSON.stringify(current))); } catch { return ''; }
  }, []);

  const importSyncCode = useCallback((code: string) => {
    try {
      const parsed: UserAccount = sanitizeUnearnedYamal(JSON.parse(decodeURIComponent(atob(code.trim()))));
      if (!parsed.email) return { success: false, message: 'Invalid code.' };
      saveUser(parsed); return { success: true, message: `Loaded profile: ${parsed.nickname}` };
    } catch { return { success: false, message: 'Invalid code format.' }; }
  }, [saveUser]);

  const awardStudentCoins = useCallback(async (studentId: string, amount: number) => {
    const activePasscode = teacherPasscodeRef.current;
    if (!activePasscode) throw new Error('Teacher session expired. Please sign in again.');
    const safeAmount = Math.max(1, Math.min(10000, Math.floor(amount)));

    if (!isSupabaseConfigured) {
      const accounts = readLocalAccounts();
      const entry = accounts[studentId];
      if (!entry) throw new Error('Student profile not found');
      const updatedProfile: UserAccount = {
        ...entry.profile,
        coins: entry.profile.coins + safeAmount,
        stats: {
          ...entry.profile.stats,
          totalCoinsEarned: (entry.profile.stats?.totalCoinsEarned || 0) + safeAmount
        }
      };
      accounts[studentId] = {
        ...entry,
        profile: updatedProfile,
        updatedAt: new Date().toISOString()
      };
      writeLocalAccounts(accounts);
      localStorage.setItem(`kids_center_user_${studentId}`, JSON.stringify(updatedProfile));
      setStudentRoster(buildLocalRoster());
      return;
    }

    const { error } = await supabase.rpc('teacher_award_coins', {
      p_passcode: activePasscode, p_student_id: studentId, p_amount: safeAmount
    });
    if (error) throw error;
    await loadTeacherRoster(activePasscode);
  }, [loadTeacherRoster]);

  const setStudentCoins = useCallback(async (studentId: string, newCoins: number) => {
    const activePasscode = teacherPasscodeRef.current;
    if (!activePasscode) throw new Error('Teacher session expired. Please sign in again.');
    const safeCoins = Math.max(0, Math.min(2000000000, Math.floor(Number(newCoins) || 0)));

    if (!isSupabaseConfigured) {
      const accounts = readLocalAccounts();
      const entry = accounts[studentId];
      if (!entry) throw new Error('Student profile not found');
      const prevCoins = Number(entry.profile.coins || 0);
      const diff = safeCoins - prevCoins;
      const updatedProfile: UserAccount = {
        ...entry.profile,
        coins: safeCoins,
        stats: {
          ...entry.profile.stats,
          totalCoinsEarned: diff > 0
            ? (entry.profile.stats?.totalCoinsEarned || 0) + diff
            : Math.max(0, entry.profile.stats?.totalCoinsEarned || 0),
          teacherCoinsUpdatedAt: new Date().toISOString()
        }
      };
      accounts[studentId] = {
        ...entry,
        profile: updatedProfile,
        updatedAt: new Date().toISOString()
      };
      writeLocalAccounts(accounts);
      localStorage.setItem(`kids_center_user_${studentId}`, JSON.stringify(updatedProfile));
      setStudentRoster(buildLocalRoster());
      return safeCoins;
    }

    const { data, error } = await supabase.rpc('teacher_set_coins', {
      p_passcode: activePasscode,
      p_student_id: studentId,
      p_new_coins: safeCoins
    });
    if (error) {
      const msg = String(error.message || '').toLowerCase();
      if (msg.includes('teacher_set_coins') || error.code === 'PGRST202') {
        throw new Error(
          'يرجى تشغيل كود SQL الجديد في Supabase SQL Editor لتفعيل تعديل كوينات الطلاب (teacher_set_coins) / Please run the updated SQL migration in Supabase.'
        );
      }
      throw error;
    }
    await loadTeacherRoster(activePasscode);
    return Number(data ?? safeCoins);
  }, [loadTeacherRoster]);

  const deleteStudentAccount = useCallback(async (studentId: string, studentEmail?: string) => {
    const activePasscode = teacherPasscodeRef.current;
    if (!activePasscode) throw new Error('Teacher session expired. Please sign in again.');
    const cleanEmail = (studentEmail || '').trim().toLowerCase();

    if (!isSupabaseConfigured) {
      const accounts = readLocalAccounts();
      const targetKey = accounts[studentId] ? studentId : cleanEmail;
      if (targetKey && accounts[targetKey]) {
        delete accounts[targetKey];
        writeLocalAccounts(accounts);
      }
      if (targetKey) {
        localStorage.removeItem(`kids_center_user_${targetKey}`);
      }
      if (cleanEmail) {
        removeSavedAccountFromStorage(cleanEmail);
        setSavedDeviceAccounts(readSavedDeviceAccounts());
      }
      setStudentRoster(buildLocalRoster());
      return;
    }

    const { error } = await supabase.rpc('teacher_delete_student', {
      p_passcode: activePasscode,
      p_student_id: studentId
    });
    if (error) {
      const msg = String(error.message || '').toLowerCase();
      if (msg.includes('teacher_delete_student') || error.code === 'PGRST202') {
        throw new Error(
          'يرجى تشغيل كود SQL الجديد في Supabase SQL Editor لتفعيل حذف حسابات الطلاب من سوبابيس (teacher_delete_student) / Please run the updated SQL migration in Supabase.'
        );
      }
      throw error;
    }

    if (cleanEmail) {
      localStorage.removeItem(`kids_center_user_${cleanEmail}`);
      removeSavedAccountFromStorage(cleanEmail);
      setSavedDeviceAccounts(readSavedDeviceAccounts());
    }
    await loadTeacherRoster(activePasscode);
  }, [loadTeacherRoster]);

  const openAuthModal = useCallback(() => setIsAuthModalOpen(true), []);
  const closeAuthModal = useCallback(() => setIsAuthModalOpen(false), []);

  const contextValue = useMemo<AuthContextType>(() => ({
    user,
    authUserId,
    isAuthInitializing,
    isAuthenticated: !!user && user.email !== DEFAULT_USER.email,
    isTeacher: user?.role === 'teacher',
    login,
    teacherLogin,
    register,
    loginGuest,
    logout,
    savedDeviceAccounts,
    quickLoginSavedAccount,
    removeSavedDeviceAccount,
    getMySavedPassword,
    saveMyLocalPassword,
    changeMyPassword,
    addCoins,
    spendCoins,
    unlockCharacter,
    sellCharacter,
    grantCharacterCopy,
    consumeCharacterCopy,
    applyCardTradeSettlement,
    updateSocialOutbox,
    recordDuelResult,
    claimMissionReward,
    recordWheelSpin,
    equipCharacter,
    updateSquad,
    saveSavedSquads,
    reloadProfile,
    saveSession,
    exportSyncCode,
    importSyncCode,
    openAuthModal,
    closeAuthModal,
    isAuthModalOpen,
    studentRoster,
    refreshStudentRoster,
    awardStudentCoins,
    setStudentCoins,
    deleteStudentAccount
  }), [
    user,
    authUserId,
    isAuthInitializing,
    login,
    teacherLogin,
    register,
    loginGuest,
    logout,
    savedDeviceAccounts,
    quickLoginSavedAccount,
    removeSavedDeviceAccount,
    getMySavedPassword,
    saveMyLocalPassword,
    changeMyPassword,
    addCoins,
    spendCoins,
    unlockCharacter,
    sellCharacter,
    grantCharacterCopy,
    consumeCharacterCopy,
    applyCardTradeSettlement,
    updateSocialOutbox,
    recordDuelResult,
    claimMissionReward,
    recordWheelSpin,
    equipCharacter,
    updateSquad,
    saveSavedSquads,
    reloadProfile,
    saveSession,
    exportSyncCode,
    importSyncCode,
    openAuthModal,
    closeAuthModal,
    isAuthModalOpen,
    studentRoster,
    refreshStudentRoster,
    awardStudentCoins,
    setStudentCoins,
    deleteStudentAccount
  ]);

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
