import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { useLanguage } from '../context/LanguageContext';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { sounds } from '../utils/audio';
import {
  ArrowLeftRight,
  Check,
  Clock,
  Inbox,
  Search,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  X
} from 'lucide-react';

interface FriendsInboxPageProps {
  onViewProfile: (identifier: string, fallbackNickname?: string, openTrade?: boolean) => void;
}

export const FriendsInboxPage: React.FC<FriendsInboxPageProps> = ({ onViewProfile }) => {
  const { user, authUserId, studentRoster } = useAuth();
  const {
    incomingFriendRequests,
    outgoingFriendRequests,
    friends,
    incomingTrades,
    outgoingTrades,
    completedTrades,
    unreadInboxCount,
    getFriendshipState,
    sendFriendRequest,
    respondFriendRequest,
    respondCardTrade,
    cancelCardTrade
  } = useSocial();
  const { t } = useLanguage();

  const [subTab, setSubTab] = useState<'inbox' | 'friends' | 'discover'>('inbox');
  const [searchTerm, setSearchTerm] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const myEmail = (user?.email || '').trim().toLowerCase();
  const myUid = (authUserId || '').trim().toLowerCase();

  const discoverPlayers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return studentRoster
      .filter(
        (s) =>
          (s.email || '').toLowerCase() !== myEmail &&
          (!myUid || s.id.toLowerCase() !== myUid)
      )
      .filter((s) => !q || s.name.toLowerCase().includes(q) || (s.email || '').toLowerCase().includes(q));
  }, [studentRoster, myEmail, myUid, searchTerm]);

  const handleRespondRequest = async (id: string, accept: boolean) => {
    sounds.playKeyClick();
    setBusyId(id);
    const res = await respondFriendRequest(id, accept);
    setBusyId(null);
    setBannerMsg({ ok: res.ok, text: res.message });
    if (res.ok && accept) sounds.playUnlock();
  };

  const handleRespondTrade = async (id: string, accept: boolean) => {
    sounds.playKeyClick();
    setBusyId(id);
    const res = await respondCardTrade(id, accept);
    setBusyId(null);
    setBannerMsg({ ok: res.ok, text: res.message });
    if (res.ok && accept) sounds.playUnlock();
  };

  const handleCancelTrade = async (id: string) => {
    sounds.playKeyClick();
    setBusyId(id);
    const res = await cancelCardTrade(id);
    setBusyId(null);
    setBannerMsg({ ok: res.ok, text: res.message });
  };

  const handleQuickAddFriend = async (identifier: string, name: string, avatarId: string) => {
    sounds.playKeyClick();
    setBusyId(identifier);
    const res = await sendFriendRequest(identifier, name, avatarId);
    setBusyId(null);
    setBannerMsg({ ok: res.ok, text: res.message });
    if (res.ok) sounds.playCorrect();
  };

  const renderCharCardMini = (cardId: string) => {
    const ch = CHARACTERS.find((c) => c.id === cardId);
    return (
      <div className="flex items-center gap-2 bg-white border-2 border-neutral-900 rounded-xl p-2 min-w-[130px]">
        <div className="w-10 h-11 rounded-lg border border-neutral-900 overflow-hidden bg-neutral-900 shrink-0 flex items-center justify-center">
          {ch ? (
            <img src={getPlayerPhotoUrl(ch)} alt={ch.name} className="w-full h-full object-cover object-top" />
          ) : (
            <span>⚽</span>
          )}
        </div>
        <div className="min-w-0">
          <span className="font-black text-xs text-neutral-900 block truncate">{ch?.name || cardId}</span>
          <span className="text-[10px] font-bold text-amber-700 block">
            {ch?.category === 'manager' ? t('Manager', 'مدرب') : ch?.tier || 'Star'}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-sky-500 via-indigo-600 to-purple-600 border-3 border-neutral-900 rounded-3xl p-6 sm:p-8 shadow-[0_8px_0_0_#171717] text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-400 text-neutral-950 rounded-xl text-xs font-black uppercase">
            <Inbox className="w-3.5 h-3.5" />
            <span>{t('Messages, Friends & Player Swaps', 'صندوق الرسائل والأصدقاء وتبادل اللاعبين')}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
            {t('Friends & Trade Inbox 📬🤝', 'الأصدقاء وصندوق الرسائل 📬🤝')}
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-sky-100 max-w-xl">
            {t(
              'Check incoming friend requests, accept or decline two-party player swap trades, inspect friends’ 11-player squads, and discover new players!',
              'شاهد طلبات الصداقة الواردة، وافق أو ارفض عروض تبديل اللاعبين (لازم موافقة الطرفين)، وتصفح تشكيلات أصدقائك!'
            )}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="bg-neutral-900 border-2 border-amber-400 px-4 py-2.5 rounded-2xl text-center">
            <span className="text-[10px] font-black uppercase text-amber-300 block">{t('Inbox', 'الرسائل')}</span>
            <span className="font-mono text-2xl font-black text-white">{unreadInboxCount}</span>
          </div>
          <div className="bg-neutral-900 border-2 border-emerald-400 px-4 py-2.5 rounded-2xl text-center">
            <span className="text-[10px] font-black uppercase text-emerald-300 block">{t('Friends', 'الأصدقاء')}</span>
            <span className="font-mono text-2xl font-black text-white">{friends.length}</span>
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white border-3 border-neutral-900 p-1.5 rounded-2xl shadow-[0_5px_0_0_#171717] w-full sm:w-fit">
        <button
          type="button"
          onClick={() => {
            sounds.playKeyClick();
            setSubTab('inbox');
          }}
          className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
            subTab === 'inbox' ? 'bg-neutral-900 text-amber-300' : 'text-neutral-700 hover:bg-neutral-100'
          }`}
        >
          <Inbox className="w-4 h-4" />
          <span>{t('Inbox Box', 'صندوق الرسائل')}</span>
          {unreadInboxCount > 0 && (
            <span className="px-1.5 py-0.2 bg-rose-500 text-white rounded-full text-[10px] font-mono">
              {unreadInboxCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            sounds.playKeyClick();
            setSubTab('friends');
          }}
          className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
            subTab === 'friends' ? 'bg-emerald-500 text-neutral-950 border border-neutral-900' : 'text-neutral-700 hover:bg-neutral-100'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>{t(`My Friends (${friends.length})`, `أصدقائي (${friends.length})`)}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            sounds.playKeyClick();
            setSubTab('discover');
          }}
          className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
            subTab === 'discover' ? 'bg-sky-500 text-white' : 'text-neutral-700 hover:bg-neutral-100'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>{t('Find Players & Squads', 'كل اللاعبين والتشكيلات')}</span>
        </button>
      </div>

      {bannerMsg && (
        <div
          className={`p-3.5 rounded-2xl border-2 border-neutral-900 text-xs font-black flex items-center justify-between gap-2 ${
            bannerMsg.ok ? 'bg-emerald-100 text-emerald-950' : 'bg-rose-100 text-rose-950'
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button type="button" onClick={() => setBannerMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: INBOX BOX */}
      {subTab === 'inbox' && (
        <div className="space-y-6">
          {/* Incoming Card Trade Offers */}
          <div className="bg-white border-3 border-neutral-900 rounded-3xl p-5 shadow-[0_8px_0_0_#171717] space-y-4">
            <h2 className="text-base sm:text-lg font-black text-neutral-900 flex items-center gap-2">
              <ArrowLeftRight className="w-5 h-5 text-amber-600" />
              <span>{t(`Incoming Card Trade Offers (${incomingTrades.length})`, `عروض تبديل اللاعبين الواردة (${incomingTrades.length})`)}</span>
            </h2>

            {incomingTrades.length === 0 ? (
              <p className="text-xs font-bold text-neutral-500 py-5 text-center bg-neutral-50 rounded-2xl border border-neutral-200">
                {t('No incoming trade offers right now.', 'لا توجد عروض تبديل لاعبين حالياً.')}
              </p>
            ) : (
              <div className="space-y-3">
                {incomingTrades.map((tr) => (
                  <div
                    key={tr.id}
                    className="border-2 border-neutral-900 rounded-2xl p-4 bg-amber-50 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onViewProfile(tr.senderEmail, tr.senderNickname)}
                          className="font-black text-sm text-sky-700 hover:underline cursor-pointer"
                        >
                          {tr.senderNickname}
                        </button>
                        <span className="text-xs font-bold text-neutral-700">
                          {t('wants to swap players with you!', 'يريد تبديل لاعب معك!')}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div>
                          <span className="text-[10px] font-black uppercase text-emerald-800 block mb-1">
                            {t('You Receive:', 'ستحصل على:')}
                          </span>
                          {renderCharCardMini(tr.offeredCardId)}
                        </div>
                        <ArrowLeftRight className="w-5 h-5 text-neutral-900 shrink-0 mt-4" />
                        <div>
                          <span className="text-[10px] font-black uppercase text-rose-800 block mb-1">
                            {t('You Give:', 'ستعطي من عندك:')}
                          </span>
                          {renderCharCardMini(tr.requestedCardId)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 w-full lg:w-auto justify-end">
                      <button
                        type="button"
                        disabled={busyId === tr.id}
                        onClick={() => handleRespondTrade(tr.id, true)}
                        className="px-4 py-2.5 bg-emerald-400 hover:bg-emerald-500 text-neutral-950 border-2 border-neutral-900 rounded-xl font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-[0_3px_0_0_#171717]"
                      >
                        <Check className="w-4 h-4" />
                        <span>{t('Accept & Swap', 'موافقة وتبديل')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === tr.id}
                        onClick={() => handleRespondTrade(tr.id, false)}
                        className="px-4 py-2.5 bg-rose-100 hover:bg-rose-200 text-rose-800 border-2 border-neutral-900 rounded-xl font-black text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                        <span>{t('Decline', 'رفض')}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Incoming Friend Requests */}
          <div className="bg-white border-3 border-neutral-900 rounded-3xl p-5 shadow-[0_8px_0_0_#171717] space-y-4">
            <h2 className="text-base sm:text-lg font-black text-neutral-900 flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-sky-600" />
              <span>{t(`Incoming Friend Requests (${incomingFriendRequests.length})`, `طلبات الصداقة الواردة (${incomingFriendRequests.length})`)}</span>
            </h2>

            {incomingFriendRequests.length === 0 ? (
              <p className="text-xs font-bold text-neutral-500 py-5 text-center bg-neutral-50 rounded-2xl border border-neutral-200">
                {t('No pending friend requests in your inbox.', 'صندوق طلبات الصداقة فارغ حالياً.')}
              </p>
            ) : (
              <div className="space-y-2.5">
                {incomingFriendRequests.map((req) => {
                  const avatar = CHARACTERS.find((c) => c.id === req.senderAvatarId);
                  return (
                    <div
                      key={req.id}
                      className="border-2 border-neutral-900 rounded-2xl p-3.5 bg-sky-50 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl border-2 border-neutral-900 overflow-hidden bg-neutral-900 shrink-0 flex items-center justify-center">
                          {avatar ? (
                            <img src={getPlayerPhotoUrl(avatar)} alt={req.senderNickname} className="w-full h-full object-cover object-top" />
                          ) : (
                            <span>⚽</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-black text-sm text-neutral-900 truncate">{req.senderNickname}</h4>
                          <p className="text-[11px] font-bold text-neutral-600">
                            {t('Wants to be your friend & trade players!', 'يريد أن يصبح صديقك ويتبادل معك اللاعبين!')}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onViewProfile(req.senderEmail, req.senderNickname)}
                          className="px-3 py-2 bg-white hover:bg-neutral-100 text-neutral-900 border-2 border-neutral-900 rounded-xl font-black text-xs cursor-pointer"
                        >
                          {t('Profile', 'البروفايل')}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleRespondRequest(req.id, true)}
                          className="px-3.5 py-2 bg-emerald-400 hover:bg-emerald-500 text-neutral-950 border-2 border-neutral-900 rounded-xl font-black text-xs flex items-center gap-1 cursor-pointer shadow-[0_2px_0_0_#171717]"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{t('Accept', 'موافق')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleRespondRequest(req.id, false)}
                          className="px-3 py-2 bg-rose-100 hover:bg-rose-200 text-rose-800 border-2 border-neutral-900 rounded-xl font-black text-xs cursor-pointer"
                        >
                          {t('Decline', 'رفض')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Outgoing Pending Requests & Trades */}
          {(outgoingFriendRequests.length > 0 || outgoingTrades.length > 0) && (
            <div className="bg-white border-3 border-neutral-900 rounded-3xl p-5 shadow-[0_8px_0_0_#171717] space-y-3">
              <h3 className="text-sm font-black text-neutral-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-neutral-600" />
                <span>{t('Sent & Waiting for Reply', 'طلبات مرسلة بانتظار الموافقة')}</span>
              </h3>

              {outgoingTrades.map((tr) => {
                const offered = CHARACTERS.find((c) => c.id === tr.offeredCardId);
                const requested = CHARACTERS.find((c) => c.id === tr.requestedCardId);
                return (
                  <div
                    key={tr.id}
                    className="border-2 border-neutral-300 rounded-2xl p-3 bg-neutral-50 flex flex-wrap items-center justify-between gap-2 text-xs font-bold"
                  >
                    <span>
                      {t('Trade to', 'عرض إلى')} <strong>{tr.receiverNickname}</strong>:{' '}
                      {offered?.name || tr.offeredCardId} ↔ {requested?.name || tr.requestedCardId}
                    </span>
                    <button
                      type="button"
                      disabled={busyId === tr.id}
                      onClick={() => handleCancelTrade(tr.id)}
                      className="px-3 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-800 border border-neutral-900 rounded-xl font-black cursor-pointer"
                    >
                      {t('Cancel Offer', 'إلغاء العرض')}
                    </button>
                  </div>
                );
              })}

              {outgoingFriendRequests.map((req) => (
                <div
                  key={req.id}
                  className="border border-neutral-300 rounded-2xl p-3 bg-neutral-50 flex items-center justify-between text-xs font-bold"
                >
                  <span>
                    {t('Friend request sent to', 'تم إرسال طلب صداقة إلى')} <strong>{req.receiverNickname}</strong>
                  </span>
                  <span className="px-2 py-0.5 bg-amber-100 text-amber-900 rounded-md font-black">
                    {t('Pending', 'معلق')}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Completed Trades Log */}
          {completedTrades.length > 0 && (
            <div className="bg-white border-3 border-neutral-900 rounded-3xl p-5 shadow-[0_8px_0_0_#171717] space-y-2.5">
              <h3 className="text-sm font-black text-neutral-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>{t('Recent Trade Activity', 'سجل التبادلات الأخيرة')}</span>
              </h3>
              {completedTrades.map((tr) => {
                const offered = CHARACTERS.find((c) => c.id === tr.offeredCardId);
                const requested = CHARACTERS.find((c) => c.id === tr.requestedCardId);
                return (
                  <div
                    key={tr.id}
                    className="border border-neutral-200 rounded-xl p-2.5 bg-neutral-50 flex flex-wrap items-center justify-between gap-2 text-xs font-bold"
                  >
                    <span>
                      <strong>{tr.senderNickname}</strong> ({offered?.name || tr.offeredCardId}) ↔{' '}
                      <strong>{tr.receiverNickname}</strong> ({requested?.name || tr.requestedCardId})
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                        tr.status === 'accepted'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-neutral-200 text-neutral-700'
                      }`}
                    >
                      {tr.status === 'accepted'
                        ? t('Swapped ✓', 'تم التبديل ✓')
                        : tr.status === 'declined'
                        ? t('Declined', 'مرفوض')
                        : t('Cancelled', 'ملغى')}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MY FRIENDS */}
      {subTab === 'friends' && (
        <div className="bg-white border-3 border-neutral-900 rounded-3xl p-5 shadow-[0_8px_0_0_#171717] space-y-4">
          <h2 className="text-lg font-black text-neutral-900">
            {t(`My Friends (${friends.length})`, `أصدقائي (${friends.length})`)}
          </h2>
          {friends.length === 0 ? (
            <div className="py-10 text-center space-y-3 bg-neutral-50 rounded-2xl border-2 border-dashed border-neutral-300 p-4">
              <Users className="w-10 h-10 text-neutral-400 mx-auto" />
              <p className="text-xs font-bold text-neutral-600">
                {t(
                  'No friends yet! Open any player profile from Ranks or Find Players and send a Friend Request.',
                  'لا يوجد أصدقاء بعد! افتح بروفايل أي لاعب من الترتيب أو قائمة اللاعبين وأرسل له طلب صداقة.'
                )}
              </p>
              <button
                type="button"
                onClick={() => setSubTab('discover')}
                className="px-4 py-2 bg-neutral-900 text-amber-300 rounded-xl text-xs font-black cursor-pointer"
              >
                {t('Find Players', 'تصفح اللاعبين')}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {friends.map((f) => {
                const avatar = CHARACTERS.find((c) => c.id === f.avatarId);
                return (
                  <div
                    key={f.email}
                    className="border-2 border-neutral-900 rounded-2xl p-4 bg-emerald-50/60 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl border-2 border-neutral-900 overflow-hidden bg-neutral-900 shrink-0 flex items-center justify-center">
                        {avatar ? (
                          <img src={getPlayerPhotoUrl(avatar)} alt={f.nickname} className="w-full h-full object-cover object-top" />
                        ) : (
                          <span>⚽</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-black text-sm text-neutral-900 truncate">{f.nickname}</h4>
                        <span className="text-[10px] font-bold text-emerald-800">✓ {t('Friend', 'صديق')}</span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onViewProfile(f.email, f.nickname, false)}
                        className="flex-1 py-2 px-2 bg-white hover:bg-neutral-100 border-2 border-neutral-900 rounded-xl font-black text-xs cursor-pointer"
                      >
                        {t('Squad & Profile', 'البروفايل والتشكيلة')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewProfile(f.email, f.nickname, true)}
                        className="flex-1 py-2 px-2 bg-amber-400 hover:bg-amber-500 text-neutral-950 border-2 border-neutral-900 rounded-xl font-black text-xs cursor-pointer flex items-center justify-center gap-1"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        <span>{t('Trade', 'تبديل')}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: FIND PLAYERS & VIEW SQUADS */}
      {subTab === 'discover' && (
        <div className="bg-white border-3 border-neutral-900 rounded-3xl p-5 shadow-[0_8px_0_0_#171717] space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t('Search any player to inspect their 11-player squad or add friend...', 'ابحث عن أي لاعب لمشاهدة تشكيلته أو إضافته صديقاً...')}
              className="w-full pl-9 pr-3 py-2.5 bg-neutral-50 border-2 border-neutral-900 rounded-xl text-xs font-bold text-neutral-950 placeholder:text-neutral-500"
            />
          </div>

          {discoverPlayers.length === 0 ? (
            <p className="text-xs font-bold text-neutral-500 text-center py-8">
              {t('No other players found.', 'لا يوجد لاعبون آخرون حالياً.')}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {discoverPlayers.map((std) => {
                const identifier = std.email || std.id;
                const fs = getFriendshipState(identifier);
                const char = CHARACTERS.find((c) => c.id === std.equippedCharacterId);
                return (
                  <div
                    key={std.id}
                    className="border-2 border-neutral-900 rounded-2xl p-3.5 bg-neutral-50 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-xl border-2 border-neutral-900 overflow-hidden bg-neutral-900 shrink-0 flex items-center justify-center">
                        {char ? (
                          <img src={getPlayerPhotoUrl(char)} alt={std.name} className="w-full h-full object-cover object-top" />
                        ) : (
                          <span>⚽</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-black text-sm text-neutral-900 truncate">{std.name}</h4>
                        <span className="text-[10px] font-mono font-bold text-neutral-600" dir="ltr">
                          🪙 {std.coins.toLocaleString()} · 🎯 {std.accuracy}%
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onViewProfile(identifier, std.name)}
                        className="px-3 py-2 bg-white hover:bg-neutral-100 border-2 border-neutral-900 rounded-xl font-black text-[11px] cursor-pointer"
                      >
                        {t('View Squad', 'التشكيلة')}
                      </button>

                      {fs.status === 'none' && (
                        <button
                          type="button"
                          disabled={busyId === identifier}
                          onClick={() => handleQuickAddFriend(identifier, std.name, std.equippedCharacterId)}
                          className="px-3 py-2 bg-sky-500 hover:bg-sky-600 text-white border-2 border-neutral-900 rounded-xl font-black text-[11px] cursor-pointer flex items-center gap-1"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>{t('Add', 'إضافة')}</span>
                        </button>
                      )}
                      {fs.status === 'outgoing' && (
                        <span className="px-2.5 py-2 bg-amber-100 text-amber-900 border border-amber-400 rounded-xl font-black text-[10px]">
                          {t('Sent', 'مُرسل')}
                        </span>
                      )}
                      {fs.status === 'friends' && (
                        <span className="px-2.5 py-2 bg-emerald-100 text-emerald-900 border border-emerald-400 rounded-xl font-black text-[10px]">
                          ✓ {t('Friend', 'صديق')}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
