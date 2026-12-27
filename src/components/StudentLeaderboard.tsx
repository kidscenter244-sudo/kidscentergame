import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useDuel } from '../context/DuelContext';
import { useSocial } from '../context/SocialContext';
import { useLanguage } from '../context/LanguageContext';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { sounds } from '../utils/audio';
import { Crown, Search, Swords, User, Users, Shield } from 'lucide-react';

interface StudentLeaderboardProps {
  onViewProfile?: (identifier: string, nickname?: string) => void;
}

export const StudentLeaderboard: React.FC<StudentLeaderboardProps> = ({ onViewProfile }) => {
  const { studentRoster, user } = useAuth();
  const { duelHistory } = useDuel();
  const { friends } = useSocial();
  const { t, lang } = useLanguage();
  const [viewMode, setViewMode] = useState<'hall' | 'friends' | 'duels'>('hall');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'coins' | 'dailyStreak' | 'accuracy' | 'solved'>('coins');

  const friendEmailSet = useMemo(() => {
    const set = new Set<string>();
    for (const f of friends) {
      if (f.email) set.add(f.email.toLowerCase());
    }
    if (user?.email) set.add(user.email.toLowerCase());
    return set;
  }, [friends, user?.email]);

  const sortedStudents = useMemo(() => {
    const getDaily = (stdEmail: string, rowDaily: number) => {
      if (user?.email && user.email.toLowerCase() === stdEmail.toLowerCase()) {
        return user.stats?.dailyStreak ?? rowDaily ?? 0;
      }
      return rowDaily ?? 0;
    };

    return [...studentRoster].sort((a, b) => {
      if (sortBy === 'coins') return b.coins - a.coins;
      if (sortBy === 'dailyStreak') {
        return getDaily(b.email, b.dailyStreak) - getDaily(a.email, a.dailyStreak) || b.coins - a.coins;
      }
      if (sortBy === 'accuracy') return b.accuracy - a.accuracy;
      return b.totalSolved - a.totalSolved;
    });
  }, [studentRoster, sortBy, user?.email, user?.stats?.dailyStreak]);

  const scopedStudents = useMemo(() => {
    if (viewMode === 'friends') {
      return sortedStudents.filter((s) => friendEmailSet.has((s.email || '').toLowerCase()));
    }
    return sortedStudents;
  }, [sortedStudents, viewMode, friendEmailSet]);

  const filteredStudents = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return scopedStudents;
    return scopedStudents.filter(
      (s) => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q)
    );
  }, [scopedStudents, searchTerm]);

  const getDailyStreakForRow = (stdEmail: string, rowDaily: number) => {
    if (user?.email && user.email.toLowerCase() === stdEmail.toLowerCase()) {
      return user.stats?.dailyStreak ?? rowDaily ?? 0;
    }
    return rowDaily ?? 0;
  };

  const top3 = scopedStudents.slice(0, 3);

  const renderAvatar = (equippedId: string, name: string) => {
    const char = CHARACTERS.find((c) => c.id === equippedId);
    if (!char) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-slate-800 text-lg font-bold text-slate-400">
          XI
        </div>
      );
    }
    return (
      <img
        src={getPlayerPhotoUrl(char)}
        alt={name}
        loading="lazy"
        decoding="async"
        className="w-full h-full object-cover object-top"
        onError={(e) => {
          (e.target as HTMLImageElement).src = '/images/players/kane-9.jpg';
        }}
      />
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="relative overflow-hidden bg-slate-950 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
        <div
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage: 'radial-gradient(circle at 85% 20%, rgba(245,158,11,0.55), transparent 55%)'
          }}
        />
        <div className="relative z-10 flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
            <Crown className="w-7 h-7" />
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-amber-300 block">
              {t('Hall of Fame & Standings', 'لوحة الشرف والترتيب')}
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {t('Student Leaderboards', 'ترتيب الطلاب والأصدقاء')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
              {t(
                'Live rankings across coins, daily streaks, accuracy, and 1v1 duel history.',
                'الترتيب المباشر حسب الكوينز والاستريك اليومي والدقة وسجل تحديات 1 ضد 1.'
              )}
            </p>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-3 shrink-0">
          <div className="bg-slate-900/90 border border-slate-700 px-4 py-2 rounded-xl text-center">
            <span className="text-[10px] font-semibold text-slate-400 block">{t('Players', 'اللاعبون')}</span>
            <span className="font-mono tabular-nums text-xl font-bold text-white">{studentRoster.length}</span>
          </div>
          <div className="bg-slate-900/90 border border-amber-400/40 px-4 py-2 rounded-xl text-center">
            <span className="text-[10px] font-semibold text-amber-300 block">{t('Friends', 'الأصدقاء')}</span>
            <span className="font-mono tabular-nums text-xl font-bold text-amber-300">{friends.length}</span>
          </div>
        </div>
      </div>

      {/* Category Switch: Global / Friends / 1v1 Match Log */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1.5 rounded-2xl shadow-sm w-full sm:w-fit">
        <button
          onClick={() => {
            sounds.playKeyClick();
            setViewMode('hall');
          }}
          className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            viewMode === 'hall'
              ? 'bg-slate-900 dark:bg-amber-400 text-amber-300 dark:text-slate-950'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Crown className="w-4 h-4" />
          <span>{t('Global', 'الترتيب العام')}</span>
        </button>
        <button
          onClick={() => {
            sounds.playKeyClick();
            setViewMode('friends');
          }}
          className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            viewMode === 'friends'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>{t(`Friends (${friends.length})`, `الأصدقاء (${friends.length})`)}</span>
        </button>
        <button
          onClick={() => {
            sounds.playKeyClick();
            setViewMode('duels');
          }}
          className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            viewMode === 'duels'
              ? 'bg-rose-600 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Swords className="w-4 h-4" />
          <span>{t(`1v1 Match Log (${duelHistory.length})`, `سجل 1 ضد 1 (${duelHistory.length})`)}</span>
        </button>
      </div>

      {viewMode === 'duels' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Swords className="w-5 h-5 text-rose-500" />
            <span>{t('1v1 Duel History & Outcomes', 'سجل نتائج تحديات 1 ضد 1')}</span>
          </h3>
          {duelHistory.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-10 text-center">
              {t('No 1v1 matches played yet. Challenge an online player from the 1v1 Duel tab.', 'لا توجد مباريات 1 ضد 1 بعد. تحدَّ لاعباً متصلاً من تبويب 1 ضد 1.')}
            </p>
          ) : (
            <div className="space-y-3">
              {duelHistory.map((m) => {
                const isVoid = m.winnerEmail === 'void';
                const isDraw = m.winnerEmail === 'draw';
                const aWon = !isVoid && !isDraw && m.winnerEmail.toLowerCase() === m.playerA.email.toLowerCase();
                const bWon = !isVoid && !isDraw && m.winnerEmail.toLowerCase() === m.playerB.email.toLowerCase();
                const cardA = CHARACTERS.find((c) => c.id === m.playerACardId);
                const cardB = CHARACTERS.find((c) => c.id === m.playerBCardId);
                const fmtTime = (p: typeof m.playerA) =>
                  typeof p.timeMs === 'number' && p.timeMs > 0 ? `${(p.timeMs / 1000).toFixed(1)}s` : `${p.timeSeconds}s`;

                return (
                  <div
                    key={m.id}
                    className={`border rounded-2xl p-4 space-y-2.5 ${
                      isVoid
                        ? 'bg-slate-100/80 dark:bg-slate-800/50 border-slate-300 dark:border-slate-700'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/80'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2.5 py-1 rounded-lg border text-xs ${aWon ? 'bg-amber-100 dark:bg-amber-950/50 border-amber-500 font-bold text-slate-900 dark:text-amber-200' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 font-semibold text-slate-800 dark:text-slate-200'}`}>
                          {aWon ? '👑 ' : ''}{m.playerA.nickname}
                        </span>
                        <span className="font-mono tabular-nums font-bold text-sm px-2.5 py-1 bg-slate-900 dark:bg-slate-950 text-amber-300 rounded-lg" dir="ltr">
                          {m.playerA.score}/{m.playerA.totalQuestions} — {m.playerB.score}/{m.playerB.totalQuestions}
                        </span>
                        <span className={`px-2.5 py-1 rounded-lg border text-xs ${bWon ? 'bg-amber-100 dark:bg-amber-950/50 border-amber-500 font-bold text-slate-900 dark:text-amber-200' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 font-semibold text-slate-800 dark:text-slate-200'}`}>
                          {bWon ? '👑 ' : ''}{m.playerB.nickname}
                        </span>

                        {isVoid && (
                          <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                            {m.voidReason === 'both-zero'
                              ? t('Cancelled · Both scored 0', 'ملغاة · تعادل صفر–صفر')
                              : t('Cancelled · Player left', 'ملغاة · خروج لاعب')}
                          </span>
                        )}
                        {isDraw && (
                          <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                            {t('Exact Tie · Refunded', 'تعادل تام · استرجاع')}
                          </span>
                        )}
                        {!isVoid && !isDraw && m.wonBySpeed && (
                          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            {t('Won by speed', 'فوز بالسرعة')}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {new Date(m.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <span>
                        {t('Stake:', 'الرهان:')}{' '}
                        <strong className="text-amber-600 dark:text-amber-400">
                          {m.wagerType === 'coins' && m.wagerCoins
                            ? `${m.wagerCoins.toLocaleString()} ${t('Coins', 'عملة')}`
                            : `${cardA?.name || 'Card'} vs ${cardB?.name || 'Card'}`}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t('Type:', 'الأسئلة:')}{' '}
                        <strong className="text-slate-900 dark:text-white">{lang === 'ar' ? m.questionTypeLabelAr : m.questionTypeLabelEn}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400" dir="ltr">
                        {fmtTime(m.playerA)} vs {fmtTime(m.playerB)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          {top3.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              {top3[1] && (
                <div
                  onClick={() => onViewProfile?.(top3[1].email || top3[1].id, top3[1].name)}
                  className={`order-2 md:order-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-sm text-center relative ${
                    onViewProfile ? 'cursor-pointer hover:border-emerald-500/60 transition-colors' : ''
                  }`}
                >
                  <span className="absolute top-3 left-3 text-xs font-mono font-bold text-slate-400">#2</span>
                  <div className="w-16 h-16 mx-auto mb-2.5 rounded-2xl border-2 border-slate-300 dark:border-slate-600 overflow-hidden bg-slate-900">
                    {renderAvatar(top3[1].equippedCharacterId, top3[1].name)}
                  </div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white truncate">{top3[1].name}</h3>
                  <div className="mt-2 font-mono tabular-nums text-xs font-bold text-amber-600 dark:text-amber-400" dir="ltr">
                    {top3[1].coins.toLocaleString()} coins · {getDailyStreakForRow(top3[1].email, top3[1].dailyStreak)}d
                  </div>
                </div>
              )}

              {top3[0] && (
                <div
                  onClick={() => onViewProfile?.(top3[0].email || top3[0].id, top3[0].name)}
                  className={`order-1 md:order-2 bg-gradient-to-b from-amber-50 to-white dark:from-amber-950/35 dark:to-slate-900 border-2 border-amber-400/80 rounded-2xl p-6 shadow-lg text-center relative md:-translate-y-2 ${
                    onViewProfile ? 'cursor-pointer hover:border-amber-300 transition-colors' : ''
                  }`}
                >
                  <div className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400 mb-2">
                    <Crown className="w-4 h-4 fill-amber-400" />
                    <span>{t('CHAMPION #1', 'البطل #1')}</span>
                  </div>
                  <div className="w-20 h-20 mx-auto mb-2.5 rounded-2xl border-2 border-amber-400 overflow-hidden shadow-md bg-slate-900">
                    {renderAvatar(top3[0].equippedCharacterId, top3[0].name)}
                  </div>
                  <h3 className="font-bold text-lg text-slate-900 dark:text-white truncate">{top3[0].name}</h3>
                  <div className="mt-2 font-mono tabular-nums text-sm font-bold text-amber-600 dark:text-amber-300" dir="ltr">
                    {top3[0].coins.toLocaleString()} coins · {getDailyStreakForRow(top3[0].email, top3[0].dailyStreak)}d
                  </div>
                  <div className="mt-1.5 inline-flex items-center gap-1 text-xs font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                    <Shield className="w-3.5 h-3.5 text-emerald-500" />
                    <span>
                      {(user?.email.toLowerCase() === top3[0].email.toLowerCase()
                        ? user.unlockedCharacters?.length
                        : top3[0].unlockedCount) ?? 0}{' '}
                      / {CHARACTERS.length}
                    </span>
                  </div>
                </div>
              )}

              {top3[2] && (
                <div
                  onClick={() => onViewProfile?.(top3[2].email || top3[2].id, top3[2].name)}
                  className={`order-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-sm text-center relative ${
                    onViewProfile ? 'cursor-pointer hover:border-emerald-500/60 transition-colors' : ''
                  }`}
                >
                  <span className="absolute top-3 left-3 text-xs font-mono font-bold text-amber-700 dark:text-amber-500">#3</span>
                  <div className="w-16 h-16 mx-auto mb-2.5 rounded-2xl border-2 border-amber-700/40 overflow-hidden bg-slate-900">
                    {renderAvatar(top3[2].equippedCharacterId, top3[2].name)}
                  </div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white truncate">{top3[2].name}</h3>
                  <div className="mt-2 font-mono tabular-nums text-xs font-bold text-amber-600 dark:text-amber-400" dir="ltr">
                    {top3[2].coins.toLocaleString()} coins · {getDailyStreakForRow(top3[2].email, top3[2].dailyStreak)}d
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Controls & Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t('Search student by name or email...', 'ابحث عن طالب بالاسم أو البريد...')}
                  className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl font-semibold text-xs text-neutral-950 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl flex-wrap">
                {(
                  [
                    { id: 'coins', label: t('Coins', 'العملات') },
                    { id: 'dailyStreak', label: t('Streak', 'الاستريك') },
                    { id: 'accuracy', label: t('Accuracy', 'الدقة') },
                    { id: 'solved', label: t('Solved', 'المسائل') }
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      sounds.playKeyClick();
                      setSortBy(item.id);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      sortBy === item.id
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-amber-300 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredStudents.length === 0 ? (
              <div className="text-center py-10 text-sm text-slate-500 dark:text-slate-400">
                {viewMode === 'friends'
                  ? t('No friends on the board yet. Add friends from any student profile!', 'لا يوجد أصدقاء بعد. أضف أصدقاء من بروفايل أي طالب!')
                  : t('No matching students found.', 'لا توجد نتائج مطابقة.')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-3">{t('Rank', 'المركز')}</th>
                      <th className="py-3 px-3">{t('Student', 'الطالب')}</th>
                      <th className="py-3 px-3">{t('Star', 'النجم')}</th>
                      <th className="py-3 px-3">{t('Owned', 'المفتوح')}</th>
                      <th className="py-3 px-3">{t('Streak', 'الاستريك')}</th>
                      <th className="py-3 px-3">{t('Accuracy', 'الدقة')}</th>
                      <th className="py-3 px-3">{t('Solved', 'المسائل')}</th>
                      <th className="py-3 px-3 text-right">{t('Coins', 'العملات')}</th>
                      {onViewProfile && <th className="py-3 px-3 text-center">{t('Profile', 'البروفايل')}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredStudents.map((std, index) => {
                      const char = CHARACTERS.find((c) => c.id === std.equippedCharacterId);
                      const isCurrent = user?.email.toLowerCase() === std.email.toLowerCase();
                      const ownedCount = (isCurrent ? user?.unlockedCharacters?.length : std.unlockedCount) ?? 0;
                      const dailyStreak = getDailyStreakForRow(std.email, std.dailyStreak);

                      return (
                        <tr
                          key={std.id}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                            isCurrent ? 'bg-emerald-50/60 dark:bg-emerald-950/25' : ''
                          }`}
                        >
                          <td className="py-3 px-3 font-mono tabular-nums font-bold text-slate-700 dark:text-slate-300">
                            #{index + 1}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900 dark:text-white text-sm">{std.name}</span>
                              {isCurrent && (
                                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                  ({t('You', 'أنت')})
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-lg overflow-hidden shrink-0 bg-slate-900">
                                {renderAvatar(std.equippedCharacterId, std.name)}
                              </div>
                              <span className="font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[120px]">
                                {char?.name || '—'}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300" dir="ltr">
                            {ownedCount}/{CHARACTERS.length}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums font-semibold text-orange-600 dark:text-orange-400" dir="ltr">
                            {dailyStreak}d
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                            {std.accuracy}%
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300" dir="ltr">
                            {std.totalCorrect}/{std.totalSolved}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400 text-sm" dir="ltr">
                            {std.coins.toLocaleString()}
                          </td>
                          {onViewProfile && (
                            <td className="py-3 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  sounds.playKeyClick();
                                  onViewProfile(std.email || std.id, std.name);
                                }}
                                className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white rounded-lg font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <User className="w-3 h-3" />
                                <span>{t('Profile', 'البروفايل')}</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
