import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useDuel } from '../context/DuelContext';
import { useLanguage } from '../context/LanguageContext';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { DuelExamConfig, DuelWagerType, OnlinePlayerPresence } from '../types';
import { sounds } from '../utils/audio';
import { Swords, Users, Trophy, Coins, Sparkles, Dices, Handshake, Zap, X, Clock, Shield } from 'lucide-react';

export const DuelArena: React.FC = () => {
  const { user } = useAuth();
  const { connected, myClientId, onlinePlayers, duelHistory, sendInvite } = useDuel();
  const { t, lang } = useLanguage();

  const [subTab, setSubTab] = useState<'online' | 'history'>('online');
  const [selectedTarget, setSelectedTarget] = useState<OnlinePlayerPresence | null>(null);

  // Challenge builder state
  const [wagerType, setWagerType] = useState<DuelWagerType>('coins');
  const [wagerCoins, setWagerCoins] = useState<number>(2000);
  const [selectedCardId, setSelectedCardId] = useState<string>(
    user?.equippedCharacterId || user?.unlockedCharacters?.[0] || ''
  );
  const [selectionMode, setSelectionMode] = useState<'dual-pick' | 'mystery-wheel' | 'challenger-pick'>('dual-pick');
  const [examType, setExamType] = useState<'add-sub' | 'multiplication' | 'division' | 'mixed'>('multiplication');
  const [digitsDifficulty, setDigitsDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [timeLimitSeconds, setTimeLimitSeconds] = useState<number>(60);

  const otherOnlinePlayers = useMemo(
    () => onlinePlayers.filter((p) => p.clientId !== myClientId),
    [onlinePlayers, myClientId]
  );

  const ownedCards = useMemo(() => {
    const counts = user?.characterCounts || {};
    return CHARACTERS.filter((c) => (counts[c.id] || (user?.unlockedCharacters.includes(c.id) ? 1 : 0)) > 0);
  }, [user?.characterCounts, user?.unlockedCharacters]);

  // Build PvP leaderboard from match history
  const pvpStandings = useMemo(() => {
    const map = new Map<
      string,
      { email: string; nickname: string; equippedCharacterId: string; wins: number; losses: number; draws: number; matches: number }
    >();

    const ensure = (p: { email: string; nickname: string; equippedCharacterId: string }) => {
      const key = p.email.toLowerCase();
      let row = map.get(key);
      if (!row) {
        row = {
          email: p.email,
          nickname: p.nickname,
          equippedCharacterId: p.equippedCharacterId,
          wins: 0,
          losses: 0,
          draws: 0,
          matches: 0
        };
        map.set(key, row);
      }
      return row;
    };

    for (const m of duelHistory) {
      const rowA = ensure(m.playerA);
      const rowB = ensure(m.playerB);
      rowA.matches += 1;
      rowB.matches += 1;
      if (m.winnerEmail === 'draw') {
        rowA.draws += 1;
        rowB.draws += 1;
      } else if (m.winnerEmail.toLowerCase() === m.playerA.email.toLowerCase()) {
        rowA.wins += 1;
        rowB.losses += 1;
      } else {
        rowB.wins += 1;
        rowA.losses += 1;
      }
    }

    return Array.from(map.values()).sort((a, b) => b.wins - a.wins || a.losses - b.losses);
  }, [duelHistory]);

  const buildExamConfig = (): DuelExamConfig => {
    const qCount = Math.max(5, Math.min(20, questionCount));
    const tSec = Math.max(30, Math.min(240, timeLimitSeconds));

    if (selectionMode === 'mystery-wheel') {
      return {
        type: 'mixed',
        questionCount: 10,
        timeLimitSeconds: 75,
        settings: {
          includeAddSub: true,
          addSubCount: 4,
          addSubNumbers: 3,
          addSubDigits: 2,
          includeMultiplication: true,
          multCount: 4,
          multDigits1: 2,
          multDigits2: 1,
          includeDivision: true,
          divCount: 2,
          divDividendDigits: 3,
          divDivisorDigits: 1,
          timeLimitSeconds: 75
        },
        labelEn: 'Mystery Wheel Spin (Random Fair Mix)',
        labelAr: 'عجلة الحظ (تحدي عشوائي عادل)',
        selectionMode: 'mystery-wheel'
      };
    }

    if (examType === 'add-sub') {
      const digits = digitsDifficulty === 'easy' ? 1 : digitsDifficulty === 'medium' ? 2 : 3;
      const formulaMode = digitsDifficulty === 'easy' ? 'friends-5' : 'friends-10';
      return {
        type: 'add-sub',
        questionCount: qCount,
        timeLimitSeconds: tSec,
        settings: {
          numbersCount: digitsDifficulty === 'hard' ? 4 : 3,
          digitsCount: digits,
          questionCount: qCount,
          timeLimitSeconds: tSec,
          formulaMode
        },
        labelEn: `Add & Subtract (${digits}-Digit ${digitsDifficulty}) • ${qCount} Qs / ${tSec}s`,
        labelAr: `جمع وطرح (${digits} أرقام) • ${qCount} سؤال / ${tSec}ث`,
        selectionMode
      };
    }

    if (examType === 'multiplication') {
      const d1 = digitsDifficulty === 'easy' ? 1 : digitsDifficulty === 'medium' ? 2 : 3;
      const d2 = digitsDifficulty === 'hard' ? 2 : 1;
      return {
        type: 'multiplication',
        questionCount: qCount,
        timeLimitSeconds: tSec,
        settings: {
          digits1: d1,
          digits2: d2,
          questionCount: qCount,
          timeLimitSeconds: tSec
        },
        labelEn: `Multiplication (${d1}×${d2} Digits) • ${qCount} Qs / ${tSec}s`,
        labelAr: `ضرب (${d1}×${d2} أرقام) • ${qCount} سؤال / ${tSec}ث`,
        selectionMode
      };
    }

    if (examType === 'division') {
      const div1 = digitsDifficulty === 'easy' ? 2 : digitsDifficulty === 'medium' ? 3 : 4;
      const div2 = 1;
      return {
        type: 'division',
        questionCount: qCount,
        timeLimitSeconds: tSec,
        settings: {
          dividendDigits: div1,
          divisorDigits: div2,
          questionCount: qCount,
          timeLimitSeconds: tSec
        },
        labelEn: `Division (${div1}÷${div2} Digits) • ${qCount} Qs / ${tSec}s`,
        labelAr: `قسمة (${div1}÷${div2} أرقام) • ${qCount} سؤال / ${tSec}ث`,
        selectionMode
      };
    }

    const half = Math.max(1, Math.floor(qCount / 2));
    return {
      type: 'mixed',
      questionCount: qCount,
      timeLimitSeconds: tSec,
      settings: {
        includeAddSub: true,
        addSubCount: half,
        addSubNumbers: 3,
        addSubDigits: digitsDifficulty === 'easy' ? 1 : 2,
        includeMultiplication: true,
        multCount: qCount - half,
        multDigits1: digitsDifficulty === 'hard' ? 3 : 2,
        multDigits2: 1,
        includeDivision: false,
        divCount: 0,
        divDividendDigits: 3,
        divDivisorDigits: 1,
        timeLimitSeconds: tSec
      },
      labelEn: `Mixed Arena (${digitsDifficulty}) • ${qCount} Qs / ${tSec}s`,
      labelAr: `تحدي شامل (${digitsDifficulty === 'easy' ? 'سهل' : digitsDifficulty === 'medium' ? 'متوسط' : 'صعب'}) • ${qCount} سؤال / ${tSec}ث`,
      selectionMode
    };
  };

  const handleSendChallenge = () => {
    if (!selectedTarget) return;
    sounds.playUnlock();
    const safeWager = Math.max(1000, Math.floor(wagerCoins || 1000));
    sendInvite({
      targetClientId: selectedTarget.clientId,
      wagerType,
      wagerCoins: safeWager,
      challengerCardId: wagerType === 'character' ? selectedCardId : undefined,
      examConfig: buildExamConfig()
    });
    setSelectedTarget(null);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-neutral-900 via-rose-950 to-neutral-900 border-3 border-neutral-900 rounded-3xl p-6 sm:p-8 shadow-[0_8px_0_0_#171717] text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-rose-500 text-white rounded-xl text-xs font-black uppercase">
            <Swords className="w-3.5 h-3.5" />
            <span>{t('Live 1v1 Math Duels', 'تحديات 1 ضد 1 المباشرة')}</span>
            <span className="ml-1 px-1.5 py-0.5 rounded bg-neutral-900 text-[10px]" dir="ltr">
              {connected ? `🟢 ${onlinePlayers.length} ${t('Online', 'متصل')}` : t('Connecting...', 'جاري الاتصال...')}
            </span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
            {t('1v1 Duel Arena ⚔️', 'حلبة التحدي 1 ضد 1 ⚔️')}
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-neutral-300 max-w-xl">
            {t(
              'Pick any online player right now! Wager at least 1,000 coins or put your football star card on the line — winner takes all!',
              'اختر أي لاعب فاتح الموقع الآن! راهن بـ 1,000 عملة على الأقل أو راهن على بطاقة لاعبك — والفائز يأخذ كل شيء!'
            )}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="bg-neutral-800 border-2 border-neutral-700 px-4 py-2.5 rounded-2xl text-center">
            <span className="text-[10px] font-black uppercase text-neutral-400 block">{t('1v1 Record', 'سجلك')}</span>
            <span className="font-mono text-lg font-black text-amber-400" dir="ltr">
              {user?.stats?.duelWins || 0}W - {user?.stats?.duelLosses || 0}L
            </span>
          </div>
          <div className="bg-neutral-800 border-2 border-neutral-700 px-4 py-2.5 rounded-2xl text-center">
            <span className="text-[10px] font-black uppercase text-neutral-400 block">{t('Your Coins', 'عملاتك')}</span>
            <span className="font-mono text-lg font-black text-white" dir="ltr">
              🪙 {(user?.coins ?? 0).toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2 bg-white border-2 border-neutral-900 p-1.5 rounded-2xl shadow-[0_4px_0_0_#171717] w-full sm:w-fit">
        <button
          onClick={() => {
            sounds.playKeyClick();
            setSubTab('online');
          }}
          className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer transition-all ${
            subTab === 'online' ? 'bg-neutral-900 text-amber-300' : 'text-neutral-700 hover:bg-neutral-100'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>{t(`Online Players (${otherOnlinePlayers.length})`, `المتصلون الآن (${otherOnlinePlayers.length})`)}</span>
        </button>

        <button
          onClick={() => {
            sounds.playKeyClick();
            setSubTab('history');
          }}
          className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer transition-all ${
            subTab === 'history' ? 'bg-neutral-900 text-amber-300' : 'text-neutral-700 hover:bg-neutral-100'
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>{t(`1v1 Leaderboard & Match Log (${duelHistory.length})`, `ليدر بورد وسجل 1v1 (${duelHistory.length})`)}</span>
        </button>
      </div>

      {/* TAB 1: ONLINE PLAYERS */}
      {subTab === 'online' && (
        <div className="bg-white border-3 border-neutral-900 rounded-3xl p-5 sm:p-6 shadow-[0_8px_0_0_#171717] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b-2 border-neutral-200 pb-3">
            <div>
              <h2 className="text-lg font-black text-neutral-900">
                {t('Players Currently Online on the Site', 'اللاعبون المتواجدون على الموقع الآن')}
              </h2>
              <p className="text-xs font-bold text-neutral-500">
                {t(
                  'Select an online challenger to set up a coin wager (min 1,000) or player card duel.',
                  'اختر أي منافس متصل لبدء تحدي عملات (أقل شيء 1,000) أو تحدي على بطاقة لاعب.'
                )}
              </p>
            </div>
            <span className="text-xs font-black bg-emerald-100 text-emerald-900 border border-emerald-400 px-3 py-1 rounded-xl self-start sm:self-auto">
              {t('You are visible as:', 'أنت ظاهر باسم:')} {user?.nickname}
            </span>
          </div>

          {otherOnlinePlayers.length === 0 ? (
            <div className="py-12 text-center space-y-3 bg-neutral-50 rounded-2xl border-2 border-dashed border-neutral-300 px-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 border-2 border-neutral-900 mx-auto flex items-center justify-center text-3xl">
                ⚔️
              </div>
              <h3 className="text-lg font-black text-neutral-900">
                {t('No Other Players Online Right Now', 'لا يوجد لاعبون آخرون متصلون في هذه اللحظة')}
              </h3>
              <p className="text-xs font-bold text-neutral-500 max-w-md mx-auto">
                {t(
                  'Share the app link with a friend—or open another browser tab/window with a second account—and they will appear here live right away!',
                  'شارك رابط الموقع مع صديقك — أو افتح تبويب متصفح آخر بحساب ثانٍ — وسيظهر هنا فوراً للدخول في تحدي مباشر!'
                )}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {otherOnlinePlayers.map((player) => {
                const avatar = CHARACTERS.find((c) => c.id === player.equippedCharacterId);
                const isBusy = player.status === 'in-duel';
                return (
                  <div
                    key={player.clientId}
                    className="border-2 border-neutral-900 rounded-2xl p-4 bg-neutral-50 flex items-center justify-between gap-3 shadow-[0_4px_0_0_#171717]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-14 h-14 rounded-2xl border-2 border-neutral-900 overflow-hidden bg-neutral-900 shrink-0 flex items-center justify-center">
                        {avatar ? (
                          <img src={getPlayerPhotoUrl(avatar)} alt={player.nickname} className="w-full h-full object-cover object-top" />
                        ) : (
                          <span className="text-2xl">⚽</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-black text-base text-neutral-900 truncate">{player.nickname}</h3>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black shrink-0 ${
                              isBusy ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {isBusy ? t('In Match', 'في مباراة') : t('Online', 'متاح')}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-neutral-600 mt-1" dir="ltr">
                          <span>🪙 {player.coins.toLocaleString()}</span>
                          <span>•</span>
                          <span>🃏 {player.unlockedCharacters.length} {t('Stars', 'لاعب')}</span>
                          <span>•</span>
                          <span>🎯 {player.accuracy}%</span>
                        </div>
                      </div>
                    </div>

                    <button
                      disabled={isBusy}
                      onClick={() => {
                        sounds.playKeyClick();
                        setSelectedCardId(user?.equippedCharacterId || ownedCards[0]?.id || '');
                        setSelectedTarget(player);
                      }}
                      className={`px-4 py-2.5 rounded-xl border-2 border-neutral-900 font-black text-xs uppercase shrink-0 cursor-pointer transition-all ${
                        isBusy
                          ? 'bg-neutral-200 text-neutral-400 border-neutral-400 cursor-not-allowed'
                          : 'bg-rose-500 hover:bg-rose-600 text-white shadow-[0_3px_0_0_#171717] active:translate-y-0.5'
                      }`}
                    >
                      ⚔️ {t('Challenge', 'تحدي')}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: 1v1 MATCH HISTORY & LEADERBOARD */}
      {subTab === 'history' && (
        <div className="space-y-6">
          {/* PvP Leaderboard */}
          <div className="bg-white border-3 border-neutral-900 rounded-3xl p-5 sm:p-6 shadow-[0_8px_0_0_#171717] space-y-4">
            <h2 className="text-lg font-black text-neutral-900 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <span>{t('1v1 Duel Champions Leaderboard', 'ترتيب أبطال تحديات 1 ضد 1')}</span>
            </h2>

            {pvpStandings.length === 0 ? (
              <p className="text-xs font-bold text-neutral-500 py-4 text-center">
                {t('No 1v1 duels completed yet. Challenge an online player to claim Rank #1!', 'لم تُلعب تحديات 1 ضد 1 بعد. تحدَّ لاعباً الآن لتتصدر الترتيب!')}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-bold border-collapse">
                  <thead>
                    <tr className="border-b-2 border-neutral-900 bg-neutral-100 text-[11px] font-black uppercase text-neutral-600">
                      <th className="py-2.5 px-3">{t('Rank', 'المركز')}</th>
                      <th className="py-2.5 px-3">{t('Player', 'اللاعب')}</th>
                      <th className="py-2.5 px-3">{t('Matches', 'المباريات')}</th>
                      <th className="py-2.5 px-3">{t('Wins', 'فوز')}</th>
                      <th className="py-2.5 px-3">{t('Losses', 'خسارة')}</th>
                      <th className="py-2.5 px-3 text-right">{t('Win Rate', 'نسبة الفوز')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {pvpStandings.map((row, idx) => {
                      const avatar = CHARACTERS.find((c) => c.id === row.equippedCharacterId);
                      const winRate = row.matches > 0 ? Math.round((row.wins / row.matches) * 100) : 0;
                      return (
                        <tr key={row.email} className="hover:bg-amber-50/50">
                          <td className="py-3 px-3 font-mono font-black">#{idx + 1}</td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-lg border border-neutral-900 overflow-hidden bg-neutral-900 flex items-center justify-center shrink-0">
                                {avatar ? <img src={getPlayerPhotoUrl(avatar)} alt={row.nickname} className="w-full h-full object-cover object-top" /> : '⚽'}
                              </div>
                              <span className="font-black text-neutral-900">{row.nickname}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono">{row.matches}</td>
                          <td className="py-3 px-3 font-mono text-emerald-700 font-black">{row.wins}</td>
                          <td className="py-3 px-3 font-mono text-rose-600 font-black">{row.losses}</td>
                          <td className="py-3 px-3 text-right font-mono font-black text-amber-700">{winRate}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Match Log Feed */}
          <div className="bg-white border-3 border-neutral-900 rounded-3xl p-5 sm:p-6 shadow-[0_8px_0_0_#171717] space-y-4">
            <h2 className="text-lg font-black text-neutral-900 flex items-center gap-2">
              <Swords className="w-5 h-5 text-rose-600" />
              <span>{t('Recent 1v1 Matches Feed', 'سجل مباريات 1 ضد 1 التفصيلي')}</span>
            </h2>

            {duelHistory.length === 0 ? (
              <p className="text-xs font-bold text-neutral-500 py-6 text-center">
                {t('Completed matches will appear here with scores, stakes, and question types.', 'المباريات المكتملة ستظهر هنا بالنتيجة والرهان ونوع الأسئلة.')}
              </p>
            ) : (
              <div className="space-y-3">
                {duelHistory.map((m) => {
                  const aWon = m.winnerEmail.toLowerCase() === m.playerA.email.toLowerCase();
                  const bWon = m.winnerEmail.toLowerCase() === m.playerB.email.toLowerCase();
                  const cardA = CHARACTERS.find((c) => c.id === m.playerACardId);
                  const cardB = CHARACTERS.find((c) => c.id === m.playerBCardId);
                  const avA = CHARACTERS.find((c) => c.id === m.playerA.equippedCharacterId);
                  const avB = CHARACTERS.find((c) => c.id === m.playerB.equippedCharacterId);

                  return (
                    <div
                      key={m.id}
                      className="border-2 border-neutral-900 rounded-2xl p-4 bg-neutral-50 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        {/* Player A vs Player B & Score */}
                        <div className="flex items-center gap-2 flex-wrap">
                          <div className={`flex items-center gap-2 px-2.5 py-1 rounded-xl border ${aWon ? 'bg-amber-100 border-amber-500 font-black' : 'bg-white border-neutral-300'}`}>
                            <div className="w-6 h-6 rounded-md overflow-hidden bg-neutral-900 shrink-0 flex items-center justify-center">
                              {avA ? <img src={getPlayerPhotoUrl(avA)} alt={m.playerA.nickname} className="w-full h-full object-cover object-top" /> : '⚽'}
                            </div>
                            <span className="text-xs text-neutral-900">{aWon ? '👑 ' : ''}{m.playerA.nickname}</span>
                          </div>

                          <span className="font-mono font-black text-sm px-2.5 py-1 bg-neutral-900 text-amber-300 rounded-xl" dir="ltr">
                            {m.playerA.score}/{m.playerA.totalQuestions} — {m.playerB.score}/{m.playerB.totalQuestions}
                          </span>

                          <div className={`flex items-center gap-2 px-2.5 py-1 rounded-xl border ${bWon ? 'bg-amber-100 border-amber-500 font-black' : 'bg-white border-neutral-300'}`}>
                            <div className="w-6 h-6 rounded-md overflow-hidden bg-neutral-900 shrink-0 flex items-center justify-center">
                              {avB ? <img src={getPlayerPhotoUrl(avB)} alt={m.playerB.nickname} className="w-full h-full object-cover object-top" /> : '⚽'}
                            </div>
                            <span className="text-xs text-neutral-900">{bWon ? '👑 ' : ''}{m.playerB.nickname}</span>
                          </div>
                        </div>

                        <span className="text-[10px] font-bold text-neutral-500">
                          {new Date(m.createdAt).toLocaleString()}
                        </span>
                      </div>

                      {/* Stake & Question Type Metadata */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-neutral-700 pt-2 border-t border-neutral-200">
                        <span>
                          {t('Played For:', 'الرهان:')}{' '}
                          <strong className="text-amber-700">
                            {m.wagerType === 'coins' && m.wagerCoins
                              ? `🪙 ${m.wagerCoins.toLocaleString()} ${t('Coins Each', 'عملة لكل لاعب')}`
                              : `🃏 ${cardA?.name || 'Card'} vs ${cardB?.name || 'Card'}`}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t('Questions:', 'نوع الأسئلة:')}{' '}
                          <strong className="text-neutral-900">
                            {lang === 'ar' ? m.questionTypeLabelAr : m.questionTypeLabelEn}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px] text-neutral-500" dir="ltr">
                          ⏱️ {m.playerA.timeSeconds}s vs {m.playerB.timeSeconds}s
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CHALLENGE SETUP MODAL */}
      {selectedTarget && (
        <div className="fixed inset-0 z-50 bg-neutral-900/70 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white border-3 border-neutral-900 rounded-3xl shadow-[0_12px_0_0_#171717] overflow-hidden my-auto animate-in zoom-in-95 duration-200">
            <div className="bg-neutral-900 text-white p-5 flex items-center justify-between border-b-2 border-neutral-900">
              <div className="flex items-center gap-3">
                <Swords className="w-6 h-6 text-amber-400" />
                <div>
                  <span className="text-[10px] font-black uppercase text-amber-300 block">
                    {t('Configure 1v1 Challenge', 'إعداد تحدي 1 ضد 1')}
                  </span>
                  <h3 className="text-lg font-black">
                    {t(`Challenging ${selectedTarget.nickname}`, `تحدي ضد ${selectedTarget.nickname}`)}
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setSelectedTarget(null)}
                className="w-8 h-8 rounded-xl bg-neutral-800 hover:bg-neutral-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* 1. Wager Mode */}
              <div className="space-y-2.5">
                <label className="text-xs font-black uppercase text-neutral-700 block">
                  {t('1. Choose What You Play For:', '1. اختر نوع الرهان:')}
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      sounds.playKeyClick();
                      setWagerType('coins');
                    }}
                    className={`p-3 rounded-2xl border-2 text-left cursor-pointer transition-all ${
                      wagerType === 'coins'
                        ? 'bg-amber-100 border-neutral-900 shadow-[0_3px_0_0_#171717]'
                        : 'bg-neutral-50 border-neutral-300'
                    }`}
                  >
                    <Coins className="w-5 h-5 text-amber-600 mb-1" />
                    <span className="font-black text-xs text-neutral-900 block">{t('Coins Wager', 'رهان الكوينز')}</span>
                    <span className="text-[10px] font-bold text-neutral-600">{t('Min 1,000 coins each', 'أقل شيء 1,000 لكل لاعب')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      sounds.playKeyClick();
                      setWagerType('character');
                    }}
                    className={`p-3 rounded-2xl border-2 text-left cursor-pointer transition-all ${
                      wagerType === 'character'
                        ? 'bg-rose-100 border-neutral-900 shadow-[0_3px_0_0_#171717]'
                        : 'bg-neutral-50 border-neutral-300'
                    }`}
                  >
                    <Shield className="w-5 h-5 text-rose-600 mb-1" />
                    <span className="font-black text-xs text-neutral-900 block">{t('Player Card Duel', 'رهان على لاعب')}</span>
                    <span className="text-[10px] font-bold text-neutral-600">{t('Winner takes opponent card!', 'الفائز يأخذ بطاقة التاني!')}</span>
                  </button>
                </div>

                {wagerType === 'coins' ? (
                  <div className="p-3.5 bg-amber-50 border-2 border-amber-300 rounded-2xl space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {[1000, 2000, 5000, 10000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setWagerCoins(amt)}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-black cursor-pointer ${
                            wagerCoins === amt
                              ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                              : 'bg-white text-neutral-900 border-neutral-300'
                          }`}
                        >
                          🪙 {amt.toLocaleString()}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-neutral-800">{t('Custom (min 1,000):', 'مبلغ مخصص (أقل شيء 1000):')}</span>
                      <input
                        type="number"
                        min={1000}
                        step={500}
                        value={wagerCoins}
                        onChange={(e) => setWagerCoins(Math.max(1000, Number(e.target.value) || 1000))}
                        className="w-28 px-2.5 py-1.5 bg-white border-2 border-neutral-900 rounded-xl font-mono text-xs font-black"
                      />
                    </div>
                    <p className="text-[11px] font-bold text-amber-900">
                      {t(
                        `Both players put up 🪙 ${Math.max(1000, wagerCoins).toLocaleString()} coins. Winner takes 🪙 ${(Math.max(1000, wagerCoins) * 2).toLocaleString()}!`,
                        `كل لاعب يدخل بـ 🪙 ${Math.max(1000, wagerCoins).toLocaleString()} عملة. الفائز يأخذ 🪙 ${(Math.max(1000, wagerCoins) * 2).toLocaleString()}!`
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="p-3.5 bg-rose-50 border-2 border-rose-300 rounded-2xl space-y-2">
                    <span className="text-xs font-black text-rose-950 block">
                      {t('Pick Your Player Card to Put on the Line:', 'اختر بطاقة لاعبك للمراهنة بها:')}
                    </span>
                    {ownedCards.length === 0 ? (
                      <p className="text-xs font-bold text-rose-700">
                        {t('You do not own any players yet. Unlock a star or open a Pack first!', 'لا تمتلك أي لاعبين بعد. افتح لاعباً أو باكة أولاً!')}
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                        {ownedCards.map((card) => {
                          const count = user?.characterCounts?.[card.id] || 1;
                          const active = selectedCardId === card.id;
                          return (
                            <button
                              key={card.id}
                              type="button"
                              onClick={() => setSelectedCardId(card.id)}
                              className={`flex items-center gap-2 p-2 rounded-xl border-2 text-left cursor-pointer ${
                                active
                                  ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                                  : 'bg-white text-neutral-900 border-neutral-300'
                              }`}
                            >
                              <img src={getPlayerPhotoUrl(card)} alt={card.name} className="w-8 h-8 rounded-lg object-cover object-top shrink-0" />
                              <div className="min-w-0">
                                <span className="text-[11px] font-black block truncate">{card.name}</span>
                                <span className="text-[10px] font-mono opacity-80">
                                  {count > 1 ? `×${count} · ` : ''}🪙 {card.price.toLocaleString()}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 2. Who Chooses the Exam? */}
              <div className="space-y-2.5">
                <label className="text-xs font-black uppercase text-neutral-700 block">
                  {t('2. How Should the Exam Be Chosen?', '2. كيف يتم تحديد الامتحان بينكما؟')}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    {
                      id: 'dual-pick',
                      icon: <Handshake className="w-4 h-4" />,
                      title: t('Fair Dual-Pick', 'تحديد مشترك عادل'),
                      desc: t('You pick Math Type; Opponent picks Questions & Time', 'أنت تختار نوع الأسئلة والمنافس يختار العدد والوقت')
                    },
                    {
                      id: 'mystery-wheel',
                      icon: <Dices className="w-4 h-4" />,
                      title: t('Mystery Wheel', 'عجلة الحظ'),
                      desc: t('Server spins a random fair exam for both', 'السيرفر يختار امتحاناً عشوائياً عادلاً للطرفين')
                    },
                    {
                      id: 'challenger-pick',
                      icon: <Zap className="w-4 h-4" />,
                      title: t('Full Pick', 'اختيار المتحدي'),
                      desc: t('You set all exam rules upfront', 'أنت تحدد كل تفاصيل الامتحان')
                    }
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        sounds.playKeyClick();
                        setSelectionMode(m.id as any);
                      }}
                      className={`p-2.5 rounded-xl border-2 text-left cursor-pointer ${
                        selectionMode === m.id
                          ? 'bg-sky-100 border-neutral-900 shadow-[0_2px_0_0_#171717]'
                          : 'bg-neutral-50 border-neutral-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-black text-xs text-neutral-900">
                        {m.icon}
                        <span>{m.title}</span>
                      </div>
                      <p className="text-[10px] font-bold text-neutral-600 mt-1">{m.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Math Topic & Difficulty (when not Mystery Wheel) */}
              {selectionMode !== 'mystery-wheel' && (
                <div className="p-3.5 bg-neutral-100 border-2 border-neutral-300 rounded-2xl space-y-3">
                  <div>
                    <span className="text-[11px] font-black text-neutral-700 block mb-1.5">
                      {t('Math Operation:', 'نوع العمليات الحسابية:')}
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {[
                        { id: 'add-sub', label: t('Add / Sub ±', 'جمع وطرح ±') },
                        { id: 'multiplication', label: t('Multiply ×', 'ضرب ×') },
                        { id: 'division', label: t('Divide ÷', 'قسمة ÷') },
                        { id: 'mixed', label: t('Mixed 🎲', 'مختلط 🎲') }
                      ].map((op) => (
                        <button
                          key={op.id}
                          type="button"
                          onClick={() => setExamType(op.id as any)}
                          className={`py-2 px-2 rounded-xl border text-xs font-black cursor-pointer ${
                            examType === op.id
                              ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                              : 'bg-white text-neutral-800 border-neutral-300'
                          }`}
                        >
                          {op.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-[11px] font-black text-neutral-700 block mb-1.5">
                      {t('Difficulty Level:', 'مستوى الصعوبة:')}
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: 'easy', label: t('Easy (1-Digit)', 'سهل (رقم واحد)') },
                        { id: 'medium', label: t('Medium (2-Digit)', 'متوسط (رقمين)') },
                        { id: 'hard', label: t('Pro (3-Digit)', 'محترف (3 أرقام)') }
                      ].map((lvl) => (
                        <button
                          key={lvl.id}
                          type="button"
                          onClick={() => setDigitsDifficulty(lvl.id as any)}
                          className={`py-1.5 px-2 rounded-xl border text-[11px] font-black cursor-pointer ${
                            digitsDifficulty === lvl.id
                              ? 'bg-amber-400 text-neutral-900 border-neutral-900'
                              : 'bg-white text-neutral-700 border-neutral-300'
                          }`}
                        >
                          {lvl.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {selectionMode === 'challenger-pick' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <span className="text-[10px] font-black text-neutral-600 block mb-1">{t('Questions', 'عدد الأسئلة')}</span>
                        <div className="flex gap-1">
                          {[5, 10, 15].map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => setQuestionCount(q)}
                              className={`flex-1 py-1.5 rounded-lg border text-xs font-black cursor-pointer ${
                                questionCount === q ? 'bg-neutral-900 text-white border-neutral-900' : 'bg-white border-neutral-300'
                              }`}
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] font-black text-neutral-600 block mb-1 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {t('Timer', 'الوقت')}
                        </span>
                        <div className="flex gap-1">
                          {[60, 90, 120].map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setTimeLimitSeconds(s)}
                              className={`flex-1 py-1.5 rounded-lg border text-xs font-black cursor-pointer ${
                                timeLimitSeconds === s ? 'bg-neutral-900 text-white border-neutral-900' : 'bg-white border-neutral-300'
                              }`}
                            >
                              {s}s
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Send Challenge Button */}
              <button
                type="button"
                onClick={handleSendChallenge}
                disabled={
                  (wagerType === 'coins' && ((user?.coins ?? 0) < Math.max(1000, wagerCoins) || selectedTarget.coins < Math.max(1000, wagerCoins))) ||
                  (wagerType === 'character' && (!selectedCardId || selectedTarget.unlockedCharacters.length === 0))
                }
                className="w-full py-3.5 bg-rose-500 hover:bg-rose-600 disabled:bg-neutral-200 disabled:text-neutral-400 text-white border-2 border-neutral-900 rounded-2xl font-black text-sm uppercase shadow-[0_4px_0_0_#171717] cursor-pointer flex items-center justify-center gap-2"
              >
                <Swords className="w-4 h-4" />
                <span>
                  {wagerType === 'coins' && selectedTarget.coins < Math.max(1000, wagerCoins)
                    ? t(`${selectedTarget.nickname} needs ${Math.max(1000, wagerCoins).toLocaleString()} coins`, `${selectedTarget.nickname} لا يملك الكوينز الكافية`)
                    : wagerType === 'character' && selectedTarget.unlockedCharacters.length === 0
                    ? t(`${selectedTarget.nickname} has no player cards`, `${selectedTarget.nickname} لا يملك أي بطاقات`)
                    : t('Send 1v1 Challenge!', 'إرسال التحدي الآن!')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
