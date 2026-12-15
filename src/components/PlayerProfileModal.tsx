import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { useLanguage } from '../context/LanguageContext';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { PublicPlayerProfile } from '../types';
import { SquadPitchView } from './SquadPitchView';
import { sounds } from '../utils/audio';
import {
  ArrowLeftRight,
  Check,
  Clock,
  Shield,
  Sparkles,
  Trophy,
  UserCheck,
  UserPlus,
  X
} from 'lucide-react';

interface PlayerProfileModalProps {
  identifier: string | null;
  fallbackNickname?: string;
  initialOpenTrade?: boolean;
  onClose: () => void;
}

export const PlayerProfileModal: React.FC<PlayerProfileModalProps> = ({
  identifier,
  fallbackNickname,
  initialOpenTrade = false,
  onClose
}) => {
  const { user } = useAuth();
  const {
    getPublicProfile,
    getFriendshipState,
    sendFriendRequest,
    respondFriendRequest,
    proposeCardTrade
  } = useSocial();
  const { t } = useLanguage();

  const [profile, setProfile] = useState<PublicPlayerProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showTradeBox, setShowTradeBox] = useState(initialOpenTrade);
  const [offeredCardId, setOfferedCardId] = useState<string>('');
  const [requestedCardId, setRequestedCardId] = useState<string>('');
  const getPublicProfileRef = React.useRef(getPublicProfile);
  getPublicProfileRef.current = getPublicProfile;

  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    if (!identifier) {
      setProfile(null);
      setFeedback(null);
      setShowTradeBox(false);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    setFeedback(null);
    setShowTradeBox(initialOpenTrade);
    setOfferedCardId('');
    setRequestedCardId('');

    const watchdogId = window.setTimeout(() => {
      if (alive) setLoading(false);
    }, 5000);

    void getPublicProfileRef
      .current(identifier, fallbackNickname)
      .then((res) => {
        if (!alive) return;
        setProfile(res);
      })
      .catch(() => {
        if (!alive) return;
        setProfile(null);
      })
      .finally(() => {
        window.clearTimeout(watchdogId);
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      window.clearTimeout(watchdogId);
    };
  }, [identifier, fallbackNickname, initialOpenTrade, reloadNonce]);

  const myOwnedCards = useMemo(() => {
    const counts = user?.characterCounts || {};
    return CHARACTERS.filter(
      (c) => (counts[c.id] || (user?.unlockedCharacters.includes(c.id) ? 1 : 0)) > 0
    ).sort((a, b) => b.price - a.price);
  }, [user?.characterCounts, user?.unlockedCharacters]);

  const targetOwnedCards = useMemo(() => {
    if (!profile) return [];
    const counts = profile.characterCounts || {};
    return CHARACTERS.filter(
      (c) => (counts[c.id] || (profile.unlockedCharacters.includes(c.id) ? 1 : 0)) > 0
    ).sort((a, b) => b.price - a.price);
  }, [profile]);

  if (!identifier) return null;

  const targetKey = profile?.email || identifier;
  const friendship = getFriendshipState(targetKey);
  const equippedChar = profile ? CHARACTERS.find((c) => c.id === profile.equippedCharacterId) : null;

  const handleAddFriend = async () => {
    if (!profile || busy) return;
    sounds.playKeyClick();
    setBusy(true);
    const res = await sendFriendRequest(profile.email || profile.id, profile.nickname, profile.equippedCharacterId);
    setBusy(false);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) sounds.playCorrect();
  };

  const handleRespondFriend = async (accept: boolean) => {
    if (!friendship.requestId || busy) return;
    sounds.playKeyClick();
    setBusy(true);
    const res = await respondFriendRequest(friendship.requestId, accept);
    setBusy(false);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok && accept) sounds.playUnlock();
  };

  const handleSendTrade = async () => {
    if (!profile || busy) return;
    if (!offeredCardId || !requestedCardId) {
      setFeedback({
        ok: false,
        text: t('Pick one card from you and one card from your friend!', 'اختر لاعباً من عندك ولاعباً من صديقك!')
      });
      return;
    }
    sounds.playKeyClick();
    setBusy(true);
    const res = await proposeCardTrade(
      profile.email || profile.id,
      offeredCardId,
      requestedCardId,
      profile.nickname,
      profile.equippedCharacterId
    );
    setBusy(false);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      sounds.playUnlock();
      setOfferedCardId('');
      setRequestedCardId('');
      setShowTradeBox(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-neutral-50 dark:bg-slate-900 border-4 border-neutral-900 dark:border-slate-700 rounded-3xl shadow-[0_12px_0_0_#171717] overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="bg-neutral-900 text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl border-2 border-amber-400 overflow-hidden bg-neutral-800 shrink-0 flex items-center justify-center">
              {equippedChar ? (
                <img
                  src={getPlayerPhotoUrl(equippedChar)}
                  alt={equippedChar.name}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <span className="text-2xl">⚽</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-black truncate">
                  {profile?.nickname || fallbackNickname || t('Player Profile', 'بروفايل اللاعب')}
                </h2>
                {friendship.status === 'friends' && (
                  <span className="px-2 py-0.5 bg-emerald-400 text-neutral-950 rounded-md text-[10px] font-black uppercase">
                    ✓ {t('Friend', 'صديق')}
                  </span>
                )}
                {friendship.status === 'self' && (
                  <span className="px-2 py-0.5 bg-amber-400 text-neutral-950 rounded-md text-[10px] font-black uppercase">
                    {t('You', 'أنت')}
                  </span>
                )}
              </div>
              <p className="text-[11px] font-bold text-neutral-400 truncate">
                {profile?.email || (identifier.includes('@') ? identifier : '')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 flex items-center justify-center text-white cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
          {loading && !profile ? (
            <div className="py-16 text-center space-y-2">
              <div className="w-10 h-10 border-4 border-neutral-900 dark:border-amber-400 border-t-amber-400 dark:border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-black text-neutral-600 dark:text-slate-300">{t('Loading player profile...', 'جاري تحميل البروفايل...')}</p>
            </div>
          ) : !profile ? (
            <div className="py-10 text-center space-y-3 bg-white dark:bg-slate-800 border-2 border-neutral-900 dark:border-slate-700 rounded-2xl p-6">
              <p className="text-sm font-black text-neutral-900 dark:text-white">
                {t('Player profile could not be loaded right now.', 'تعذر تحميل بروفايل هذا اللاعب حالياً.')}
              </p>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="px-4 py-2 bg-amber-400 hover:bg-amber-500 text-neutral-950 border-2 border-neutral-900 rounded-xl text-xs font-black cursor-pointer"
              >
                {t('Try Again', 'إعادة المحاولة')}
              </button>
            </div>
          ) : (
            <>
              {/* Stats Bar & Social Actions */}
              <div className="bg-white border-3 border-neutral-900 rounded-2xl p-4 shadow-[0_5px_0_0_#171717] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1">
                  <div className="bg-amber-50 border border-amber-300 rounded-xl p-2.5 text-center">
                    <span className="text-[10px] font-black text-amber-900 block">{t('Coins', 'العملات')}</span>
                    <span className="font-mono text-sm font-black text-neutral-900" dir="ltr">
                      🪙 {profile.coins.toLocaleString()}
                    </span>
                  </div>
                  <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-2.5 text-center">
                    <span className="text-[10px] font-black text-emerald-900 block">{t('Accuracy', 'الدقة')}</span>
                    <span className="font-mono text-sm font-black text-emerald-800" dir="ltr">
                      🎯 {profile.accuracy}%
                    </span>
                  </div>
                  <div className="bg-orange-50 border border-orange-300 rounded-xl p-2.5 text-center">
                    <span className="text-[10px] font-black text-orange-900 block">{t('Daily Streak', 'الاستريك')}</span>
                    <span className="font-mono text-sm font-black text-orange-800" dir="ltr">
                      🔥 {profile.dailyStreak}d
                    </span>
                  </div>
                  <div className="bg-rose-50 border border-rose-300 rounded-xl p-2.5 text-center">
                    <span className="text-[10px] font-black text-rose-900 block">{t('1v1 Record', 'تحديات 1v1')}</span>
                    <span className="font-mono text-sm font-black text-rose-800" dir="ltr">
                      ⚔️ {profile.duelWins}W-{profile.duelLosses}L
                    </span>
                  </div>
                </div>

                {/* Friendship & Trade Buttons */}
                {friendship.status !== 'self' && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {friendship.status === 'none' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleAddFriend}
                        className="px-4 py-2.5 bg-sky-500 hover:bg-sky-600 text-white border-2 border-neutral-900 rounded-xl font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-[0_3px_0_0_#171717] active:translate-y-0.5"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>{t('Add Friend', 'إضافة صديق')}</span>
                      </button>
                    )}

                    {friendship.status === 'outgoing' && (
                      <span className="px-4 py-2.5 bg-amber-100 text-amber-900 border-2 border-neutral-900 rounded-xl font-black text-xs flex items-center gap-1.5">
                        <Clock className="w-4 h-4" />
                        <span>{t('Request Sent', 'تم إرسال الطلب')}</span>
                      </span>
                    )}

                    {friendship.status === 'incoming' && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRespondFriend(true)}
                          className="px-3.5 py-2.5 bg-emerald-400 hover:bg-emerald-500 text-neutral-950 border-2 border-neutral-900 rounded-xl font-black text-xs flex items-center gap-1 cursor-pointer shadow-[0_3px_0_0_#171717]"
                        >
                          <Check className="w-4 h-4" />
                          <span>{t('Accept Friend', 'قبول الصداقة')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRespondFriend(false)}
                          className="px-3 py-2.5 bg-rose-100 hover:bg-rose-200 text-rose-800 border-2 border-neutral-900 rounded-xl font-black text-xs cursor-pointer"
                        >
                          {t('Decline', 'رفض')}
                        </button>
                      </div>
                    )}

                    {friendship.status === 'friends' && (
                      <>
                        <span className="px-3 py-2 bg-emerald-100 text-emerald-900 border-2 border-emerald-500 rounded-xl font-black text-xs flex items-center gap-1">
                          <UserCheck className="w-4 h-4" />
                          <span>{t('Friends ✓', 'أصدقاء ✓')}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            sounds.playKeyClick();
                            setShowTradeBox((prev) => !prev);
                          }}
                          className="px-4 py-2.5 bg-amber-400 hover:bg-amber-500 text-neutral-950 border-2 border-neutral-900 rounded-xl font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-[0_3px_0_0_#171717] active:translate-y-0.5"
                        >
                          <ArrowLeftRight className="w-4 h-4" />
                          <span>{showTradeBox ? t('Hide Trade', 'إخفاء التبديل') : t('Trade Player', 'تبديل لاعب')}</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-2xl border-2 border-neutral-900 text-xs font-black ${
                    feedback.ok ? 'bg-emerald-100 text-emerald-950' : 'bg-rose-100 text-rose-950'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              {/* Two-Party Card Trade Builder (Only when Friends) */}
              {friendship.status === 'friends' && showTradeBox && (
                <div className="bg-amber-50 border-3 border-neutral-900 rounded-3xl p-4 sm:p-5 shadow-[0_6px_0_0_#171717] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-black text-neutral-900 flex items-center gap-2">
                        <ArrowLeftRight className="w-4 h-4 text-amber-700" />
                        <span>{t('Propose Player Swap Trade', 'عرض تبديل لاعب مقابل لاعب')}</span>
                      </h3>
                      <p className="text-[11px] font-bold text-neutral-600">
                        {t(
                          'Pick one of your cards to offer and one card from your friend. Both players must agree before cards transfer!',
                          'اختر لاعباً من عندك ولاعباً من عند صديقك. يجب موافقة الطرفين معاً ليتم نقل اللاعبين!'
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* My Offered Card */}
                    <div className="bg-white border-2 border-neutral-900 rounded-2xl p-3 space-y-2">
                      <span className="text-xs font-black text-neutral-900 block">
                        1️⃣ {t(`Your Card to Offer (${myOwnedCards.length})`, `اللاعب الذي ستعرضه (${myOwnedCards.length})`)}
                      </span>
                      {myOwnedCards.length === 0 ? (
                        <p className="text-xs font-bold text-neutral-500 py-4 text-center">
                          {t('You do not own any cards yet.', 'لا تملك أي لاعبين حالياً.')}
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                          {myOwnedCards.map((c) => {
                            const selected = offeredCardId === c.id;
                            const cnt = user?.characterCounts?.[c.id] || 1;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => {
                                  sounds.playKeyClick();
                                  setOfferedCardId(c.id);
                                }}
                                className={`flex items-center gap-2 p-1.5 rounded-xl border-2 text-left cursor-pointer transition-all ${
                                  selected
                                    ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                                    : 'bg-neutral-50 hover:bg-neutral-100 border-neutral-200 text-neutral-900'
                                }`}
                              >
                                <img
                                  src={getPlayerPhotoUrl(c)}
                                  alt={c.name}
                                  className="w-8 h-9 rounded-lg object-cover object-top shrink-0 border border-neutral-900"
                                />
                                <div className="min-w-0">
                                  <span className="text-[11px] font-black block truncate">{c.name}</span>
                                  <span className="text-[9px] font-mono opacity-80">
                                    {c.category === 'manager' ? '👔 MGR' : '⚽'} ×{cnt}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Friend Requested Card */}
                    <div className="bg-white border-2 border-neutral-900 rounded-2xl p-3 space-y-2">
                      <span className="text-xs font-black text-neutral-900 block">
                        2️⃣ {t(`${profile.nickname}'s Card You Want (${targetOwnedCards.length})`, `اللاعب الذي تريده من ${profile.nickname} (${targetOwnedCards.length})`)}
                      </span>
                      {targetOwnedCards.length === 0 ? (
                        <p className="text-xs font-bold text-neutral-500 py-4 text-center">
                          {t('This friend has no cards yet.', 'صديقك لا يملك لاعبين حالياً.')}
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                          {targetOwnedCards.map((c) => {
                            const selected = requestedCardId === c.id;
                            const cnt = profile.characterCounts?.[c.id] || 1;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => {
                                  sounds.playKeyClick();
                                  setRequestedCardId(c.id);
                                }}
                                className={`flex items-center gap-2 p-1.5 rounded-xl border-2 text-left cursor-pointer transition-all ${
                                  selected
                                    ? 'bg-emerald-600 text-white border-neutral-900'
                                    : 'bg-neutral-50 hover:bg-neutral-100 border-neutral-200 text-neutral-900'
                                }`}
                              >
                                <img
                                  src={getPlayerPhotoUrl(c)}
                                  alt={c.name}
                                  className="w-8 h-9 rounded-lg object-cover object-top shrink-0 border border-neutral-900"
                                />
                                <div className="min-w-0">
                                  <span className="text-[11px] font-black block truncate">{c.name}</span>
                                  <span className="text-[9px] font-mono opacity-80">
                                    {c.category === 'manager' ? '👔 MGR' : '⚽'} ×{cnt}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busy || !offeredCardId || !requestedCardId}
                      onClick={handleSendTrade}
                      className="px-5 py-2.5 bg-neutral-900 hover:bg-neutral-800 disabled:bg-neutral-300 disabled:text-neutral-500 text-amber-300 border-2 border-neutral-900 rounded-xl font-black text-xs flex items-center gap-2 cursor-pointer shadow-[0_3px_0_0_#171717]"
                    >
                      <ArrowLeftRight className="w-4 h-4" />
                      <span>{t('Send Trade Offer (Requires Both to Agree)', 'إرسال عرض التبديل (يتطلب موافقة الطرفين)')}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 11-Player Starting XI + Manager Squad */}
              <div className="space-y-2">
                <h3 className="text-sm sm:text-base font-black text-neutral-900 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-emerald-700" />
                  <span>{t(`${profile.nickname}'s 11-Player Squad & Manager`, `تشكيلة ${profile.nickname} (11 لاعب + المدرب)`)}</span>
                </h3>
                <SquadPitchView squad={profile.squad} compact />
              </div>

              {/* Owned Locker Collection Preview */}
              <div className="bg-white border-2 border-neutral-900 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-neutral-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>{t(`Owned Players & Managers (${targetOwnedCards.length})`, `اللاعبون والمدربون المملوكون (${targetOwnedCards.length})`)}</span>
                  </h3>
                </div>
                {targetOwnedCards.length === 0 ? (
                  <p className="text-xs font-bold text-neutral-500 text-center py-4">
                    {t('No players unlocked yet.', 'لا يملك لاعبين بعد.')}
                  </p>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2 max-h-56 overflow-y-auto pr-1">
                    {targetOwnedCards.map((c) => {
                      const cnt = profile.characterCounts?.[c.id] || 1;
                      return (
                        <div
                          key={c.id}
                          className="border-2 border-neutral-900 rounded-xl overflow-hidden bg-neutral-900 text-white relative"
                        >
                          <img
                            src={getPlayerPhotoUrl(c)}
                            alt={c.name}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-20 object-cover object-top"
                          />
                          {cnt > 1 && (
                            <span className="absolute top-1 left-1 px-1.5 py-0.2 bg-amber-400 text-neutral-950 rounded text-[9px] font-mono font-black">
                              ×{cnt}
                            </span>
                          )}
                          {c.hasBallonDor && (
                            <span className="absolute top-1 right-1 bg-amber-400 text-neutral-950 rounded p-0.5">
                              <Trophy className="w-2.5 h-2.5" />
                            </span>
                          )}
                          <div className="p-1 text-center">
                            <span className="text-[10px] font-black block truncate">{c.name}</span>
                            <span className="text-[9px] text-amber-300 font-bold">
                              {c.category === 'manager' ? t('Manager', 'مدرب') : c.tier}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
