export interface SavedDeviceAccount {
  email: string;
  nickname: string;
  equippedCharacterId: string;
  rememberAutoLogin: boolean;
  /** Encoded credential stored locally on this browser only (never synced to public tables). */
  cred?: string;
  lastUsedAt: string;
}

const SAVED_ACCOUNTS_KEY = 'kids_center_saved_accounts_v1';
const EXPLICIT_LOGOUT_KEY = 'kids_center_explicit_logout';
const CRED_PREFIX = 'kc2:';

const encodeCred = (plain: string): string => {
  if (!plain) return '';
  try {
    const bytes = new TextEncoder().encode(plain);
    const xored = bytes.map((b, i) => b ^ (0x5a + (i % 19)));
    let bin = '';
    xored.forEach((b) => {
      bin += String.fromCharCode(b);
    });
    return CRED_PREFIX + btoa(bin);
  } catch {
    return '';
  }
};

const decodeCred = (encoded?: string): string => {
  if (!encoded) return '';
  try {
    if (!encoded.startsWith(CRED_PREFIX)) return '';
    const bin = atob(encoded.slice(CRED_PREFIX.length));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i) ^ (0x5a + (i % 19));
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
};

export const readSavedDeviceAccounts = (): SavedDeviceAccount[] => {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SavedDeviceAccount => Boolean(item && typeof item.email === 'string'))
      .sort((a, b) => new Date(b.lastUsedAt || 0).getTime() - new Date(a.lastUsedAt || 0).getTime());
  } catch {
    return [];
  }
};

const writeSavedDeviceAccounts = (list: SavedDeviceAccount[]) => {
  try {
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(list.slice(0, 15)));
  } catch {
    // ignore storage quota errors
  }
};

export const upsertSavedDeviceAccount = (params: {
  email: string;
  nickname?: string;
  equippedCharacterId?: string;
  password?: string;
  rememberAutoLogin?: boolean;
}) => {
  const cleanEmail = params.email.trim().toLowerCase();
  if (!cleanEmail || cleanEmail === 'champion@kidscenter.com' || cleanEmail === 'teacher@kidscenter.com') {
    return;
  }
  const list = readSavedDeviceAccounts();
  const existing = list.find((a) => a.email.toLowerCase() === cleanEmail);
  const nextCred =
    typeof params.password === 'string' && params.password.length > 0
      ? encodeCred(params.password)
      : existing?.cred;

  const updated: SavedDeviceAccount = {
    email: cleanEmail,
    nickname: params.nickname?.trim() || existing?.nickname || cleanEmail.split('@')[0],
    equippedCharacterId:
      params.equippedCharacterId !== undefined
        ? params.equippedCharacterId
        : existing?.equippedCharacterId || '',
    rememberAutoLogin:
      params.rememberAutoLogin !== undefined
        ? params.rememberAutoLogin
        : existing?.rememberAutoLogin ?? true,
    cred: nextCred,
    lastUsedAt: new Date().toISOString()
  };

  writeSavedDeviceAccounts([updated, ...list.filter((a) => a.email.toLowerCase() !== cleanEmail)]);
};

export const removeSavedDeviceAccount = (email: string) => {
  const cleanEmail = email.trim().toLowerCase();
  const next = readSavedDeviceAccounts().filter((a) => a.email.toLowerCase() !== cleanEmail);
  writeSavedDeviceAccounts(next);
};

export const getSavedPasswordForEmail = (email: string): string => {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return '';
  const match = readSavedDeviceAccounts().find((a) => a.email.toLowerCase() === cleanEmail);
  return decodeCred(match?.cred);
};

export const setExplicitLogoutFlag = (loggedOut: boolean) => {
  try {
    if (loggedOut) {
      localStorage.setItem(EXPLICIT_LOGOUT_KEY, 'true');
    } else {
      localStorage.removeItem(EXPLICIT_LOGOUT_KEY);
    }
  } catch {
    // ignore
  }
};

export const hasExplicitLogoutFlag = (): boolean => {
  try {
    return localStorage.getItem(EXPLICIT_LOGOUT_KEY) === 'true';
  } catch {
    return false;
  }
};
