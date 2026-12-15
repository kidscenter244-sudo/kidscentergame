import React, { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import { useAuth, createEmptySquad } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { computeSquadOvr } from './SquadPitchView';
import { sounds } from '../utils/audio';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { UserSquad } from '../types';
import {
  Award,
  CheckCircle2,
  Crown,
  Flame,
  Lock,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Users,
  Zap
} from 'lucide-react';
import stadiumHeroImg from '../assets/images/stadium_night_arena_1797256499119.jpg';

interface MatchdayArenaProps {
  onGoToSquad: () => void;
}

interface UclTeam {
  id: string;
  nameEn: string;
  nameAr: string;
  isUser: boolean;
  isRealPlayer?: boolean;
  formation: string;
  captainId: string;
  managerName: string;
  ovr: number;
  attack: number;
  defense: number;
  seedRank: number;
  starNames: string[];
  goalsFor: number;
  goalsAgainst: number;
  eliminatedRound?: number; // 0=R16, 1=QF, 2=SF, 3=RunnerUp, 4=Champion
}

interface UclMatch {
  id: string;
  roundIndex: number; // 0=R16, 1=QF, 2=SF, 3=Final
  teamA: UclTeam;
  teamB: UclTeam;
  played: boolean;
  scoreA: number;
  scoreB: number;
  penalties?: string;
  winnerId?: string;
  mvpName?: string;
  summaryEn?: string;
  summaryAr?: string;
}

interface TournamentSlotState {
  slotId: 'A' | 'B';
  titleEn: string;
  titleAr: string;
  started: boolean;
  currentRound: number; // 0..3, 4 = finished
  teams: UclTeam[];
  rounds: UclMatch[][]; // rounds[0]=8 matches, rounds[1]=4, rounds[2]=2, rounds[3]=1
  championId: string | null;
  rewardClaimed: boolean;
}

const UCL_PRIZE_COINS = 10000;

const AI_CHAMPION_CLUBS: Array<{
  id: string;
  nameEn: string;
  nameAr: string;
  ovr: number;
  formation: string;
  captainId: string;
  managerName: string;
  starNames: string[];
}> = [
  { id: 'ai-rm', nameEn: 'Real Galácticos', nameAr: 'ريال المجرة', ovr: 92, formation: '4-3-3', captainId: 'mbappe-9', managerName: 'Carlo Ancelotti', starNames: ['Mbappé', 'Vinícius Jr', 'Bellingham'] },
  { id: 'ai-mc', nameEn: 'Manchester Sky XI', nameAr: 'سيتي النخبة', ovr: 91, formation: '4-2-3-1', captainId: 'haaland-9', managerName: 'Pep Guardiola', starNames: ['Haaland', 'De Bruyne', 'Foden'] },
  { id: 'ai-fcb', nameEn: 'Catalunya Blaugrana', nameAr: 'كتالونيا أبطال', ovr: 90, formation: '4-3-3', captainId: 'yamal-19', managerName: 'Xavi Tactician', starNames: ['Lamine Yamal', 'Pedri', 'Lewandowski'] },
  { id: 'ai-bay', nameEn: 'Bavaria Titans', nameAr: 'عمالقة بافاريا', ovr: 89, formation: '4-2-3-1', captainId: 'kane-9', managerName: 'Jürgen Klopp', starNames: ['Harry Kane', 'Musiala', 'Neuer'] },
  { id: 'ai-liv', nameEn: 'Anfield Reds', nameAr: 'أسود أنفيلد', ovr: 88, formation: '4-3-3', captainId: 'salah-11', managerName: 'José Mourinho', starNames: ['Mo Salah', 'Van Dijk', 'Alisson'] },
  { id: 'ai-ars', nameEn: 'North London Gunners', nameAr: 'مدفعجية لندن', ovr: 87, formation: '4-3-3', captainId: 'saka-7', managerName: 'Xabi Alonso', starNames: ['Saka', 'Saliba', 'Declan Rice'] },
  { id: 'ai-psg', nameEn: 'Paris Lumière FC', nameAr: 'باريس النجوم', ovr: 86, formation: '4-3-3', captainId: 'dembele-10', managerName: 'Pep Guardiola', starNames: ['Dembélé', 'Hakimi', 'Neymar'] },
  { id: 'ai-int', nameEn: 'Milano Nerazzurri', nameAr: 'إنتر ميلان الذهبي', ovr: 85, formation: '3-5-2', captainId: 'lautaro-10', managerName: 'Carlo Ancelotti', starNames: ['Lautaro', 'Rivaldo', 'Cannavaro'] },
  { id: 'ai-arg', nameEn: 'Albiceleste Icons', nameAr: 'أساطير التانجو', ovr: 93, formation: '4-3-3', captainId: 'messi-10', managerName: 'Carlo Ancelotti', starNames: ['Lionel Messi', 'Maradona', 'Dibu Martínez'] },
  { id: 'ai-por', nameEn: 'Lusitano Kings', nameAr: 'ملوك البرتغال', ovr: 91, formation: '4-4-2', captainId: 'ronaldo-7', managerName: 'José Mourinho', starNames: ['Cristiano Ronaldo', 'Bruno Fernandes', 'Bernardo'] },
  { id: 'ai-bra', nameEn: 'Seleção Legends', nameAr: 'سحرة السامبا', ovr: 90, formation: '4-3-3', captainId: 'ronaldinho-10', managerName: 'Jürgen Klopp', starNames: ['Ronaldinho', 'Pelé', 'Kaká'] },
  { id: 'ai-lev', nameEn: 'Rhine Invincibles', nameAr: 'أبطال الراين', ovr: 84, formation: '3-5-2', captainId: 'wirtz-10', managerName: 'Xabi Alonso', starNames: ['Florian Wirtz', 'Kimmich', 'Gvardiol'] },
  { id: 'ai-atm', nameEn: 'Madrid Rojiblancos', nameAr: 'روخيبلانكوس', ovr: 83, formation: '4-4-2', captainId: 'alvarez-19', managerName: 'José Mourinho', starNames: ['Julián Álvarez', 'Griezmann', 'Courtois'] },
  { id: 'ai-ned', nameEn: 'Oranje Total XI', nameAr: 'طواحين هولندا', ovr: 88, formation: '4-3-3', captainId: 'cruyff-14', managerName: 'Pep Guardiola', starNames: ['Johan Cruyff', 'Van Basten', 'Van Dijk'] },
  { id: 'ai-fra', nameEn: 'Les Bleus Classics', nameAr: 'ديوك فرنسا', ovr: 89, formation: '4-2-3-1', captainId: 'zidane-10', managerName: 'Carlo Ancelotti', starNames: ['Zidane', 'Benzema', 'Camavinga'] }
];

const ROUND_LABELS = [
  { en: 'Round of 16', ar: 'دور الـ 16' },
  { en: 'Quarter-Finals', ar: 'ربع النهائي' },
  { en: 'Semi-Finals', ar: 'نصف النهائي' },
  { en: 'Grand Final', ar: 'النهائي الكبير' }
];

const computeLineBreakdown = (squad: UserSquad) => {
  const { avgOvr, filledCount, managerBoost } = computeSquadOvr(squad);
  const slotChars = (squad.slots || [])
    .map((id) => (id ? CHARACTERS.find((c) => c.id === id) : null))
    .filter(Boolean) as typeof CHARACTERS;

  let atkSum = 0;
  let defSum = 0;
  slotChars.forEach((c, i) => {
    const rating = Math.min(99, Math.round((c.stats.speed + c.stats.power + c.stats.focus) / 3));
    if (i >= 6) atkSum += rating;
    else defSum += rating;
  });

  const attack = slotChars.length > 0 ? Math.round(atkSum / Math.max(1, slotChars.slice(6).length || 1)) + managerBoost : 70;
  const defense = slotChars.length > 0 ? Math.round(defSum / Math.max(1, slotChars.slice(0, 6).length || 1)) + managerBoost : 70;
  const manager = squad.managerId ? CHARACTERS.find((c) => c.id === squad.managerId) : null;
  const starNames = slotChars
    .slice()
    .sort((a, b) => b.price - a.price)
    .slice(0, 3)
    .map((c) => c.name);

  return {
    ovr: avgOvr || 70,
    filledCount,
    managerBoost,
    attack: Math.min(99, attack),
    defense: Math.min(99, defense),
    managerName: manager?.name || 'None',
    starNames: starNames.length > 0 ? starNames : ['Squad Striker']
  };
};

const simulateSingleMatchAI = (match: UclMatch): UclMatch => {
  const a = match.teamA;
  const b = match.teamB;

  const powerA = a.ovr * 0.65 + a.attack * 0.2 + a.defense * 0.15;
  const powerB = b.ovr * 0.65 + b.attack * 0.2 + b.defense * 0.15;
  const diff = powerA - powerB;

  // Expected goals scaled by relative squad strength + controlled matchday variance
  const expectedA = Math.max(0.5, Math.min(4.2, 1.45 + diff * 0.065 + (Math.random() - 0.45) * 1.4));
  const expectedB = Math.max(0.5, Math.min(4.2, 1.45 - diff * 0.065 + (Math.random() - 0.45) * 1.4));

  let scoreA = Math.max(0, Math.min(5, Math.round(expectedA)));
  let scoreB = Math.max(0, Math.min(5, Math.round(expectedB)));

  let penalties: string | undefined;
  let winnerId: string;

  if (scoreA === scoreB) {
    // Penalty shootout slightly favors higher OVR/defense team
    const penWinProbA = Math.max(0.28, Math.min(0.75, 0.5 + diff * 0.015));
    const aWinsPen = Math.random() < penWinProbA;
    const penLoser = 3 + Math.floor(Math.random() * 2); // 3 or 4
    const penWinner = penLoser + 1;
    penalties = aWinsPen ? `${penWinner}-${penLoser} P` : `${penLoser}-${penWinner} P`;
    winnerId = aWinsPen ? a.id : b.id;
  } else {
    winnerId = scoreA > scoreB ? a.id : b.id;
  }

  const winner = winnerId === a.id ? a : b;
  const mvpName = winner.starNames[Math.floor(Math.random() * winner.starNames.length)] || winner.nameEn;

  return {
    ...match,
    played: true,
    scoreA,
    scoreB,
    penalties,
    winnerId,
    mvpName,
    summaryEn: `${winner.nameEn} advances (${scoreA}-${scoreB}${penalties ? ` · ${penalties}` : ''}) · MVP: ${mvpName}`,
    summaryAr: `تأهل ${winner.nameAr} (${scoreA}-${scoreB}${penalties ? ` · ركلات ${penalties}` : ''}) · النجم: ${mvpName}`
  };
};

export const MatchdayArena: React.FC<MatchdayArenaProps> = ({ onGoToSquad }) => {
  const { user, studentRoster, recordMatchdayResult } = useAuth();
  const { t } = useLanguage();

  const mySquad: UserSquad = useMemo(() => user?.squad || createEmptySquad(), [user?.squad]);
  const myBreakdown = useMemo(() => computeLineBreakdown(mySquad), [mySquad]);
  const hasFullEleven = myBreakdown.filledCount === 11;
  const hasManager = Boolean(mySquad.managerId);
  const isSquadEligible = hasFullEleven && hasManager;

  const [activeSlot, setActiveSlot] = useState<'A' | 'B'>('A');

  const createEmptyTournamentSlot = (slotId: 'A' | 'B'): TournamentSlotState => ({
    slotId,
    titleEn: slotId === 'A' ? 'Champions League Cup #1' : 'Super Champions Cup #2',
    titleAr: slotId === 'A' ? 'دوري الأبطال — البطولة الأولى' : 'دوري السوبر — البطولة الثانية',
    started: false,
    currentRound: 0,
    teams: [],
    rounds: [],
    championId: null,
    rewardClaimed: false
  });

  const slotsStorageKey = `kids_center_ucl_slots_${(user?.email || 'guest').toLowerCase()}`;

  const [tournaments, setTournaments] = useState<Record<'A' | 'B', TournamentSlotState>>(() => {
    try {
      const raw = localStorage.getItem(slotsStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.A && parsed?.B) return parsed;
      }
    } catch {
      // ignore invalid saved bracket
    }
    return {
      A: createEmptyTournamentSlot('A'),
      B: createEmptyTournamentSlot('B')
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(slotsStorageKey, JSON.stringify(tournaments));
    } catch {
      // ignore storage quota
    }
  }, [tournaments, slotsStorageKey]);

  const currentTournament = tournaments[activeSlot];

  const build16TeamsForCup = (slotId: 'A' | 'B'): UclTeam[] => {
    const myEmail = (user?.email || '').toLowerCase();
    const myTeam: UclTeam = {
      id: 'user-club',
      nameEn: `${user?.nickname || 'Your'} FC`,
      nameAr: `نادي ${user?.nickname || 'بطلك'}`,
      isUser: true,
      formation: mySquad.formation,
      captainId: mySquad.slots.find(Boolean) || user?.equippedCharacterId || 'messi-10',
      managerName: myBreakdown.managerName,
      ovr: myBreakdown.ovr,
      attack: myBreakdown.attack,
      defense: myBreakdown.defense,
      seedRank: 1,
      starNames: myBreakdown.starNames,
      goalsFor: 0,
      goalsAgainst: 0
    };

    // Include real friends/players from roster who have built squads (up to 7 real rivals)
    const realRivals: UclTeam[] = studentRoster
      .filter((r) => (r.email || '').toLowerCase() !== myEmail && r.squad?.slots?.some(Boolean))
      .slice(0, 7)
      .map((r) => {
        const bd = computeLineBreakdown(r.squad!);
        return {
          id: `real-${r.id}`,
          nameEn: `${r.name} XI`,
          nameAr: `فريق ${r.name}`,
          isUser: false,
          isRealPlayer: true,
          formation: r.squad?.formation || '4-3-3',
          captainId: r.equippedCharacterId || r.squad?.slots?.find(Boolean) || 'mbappe-9',
          managerName: bd.managerName,
          ovr: bd.ovr,
          attack: bd.attack,
          defense: bd.defense,
          seedRank: 1,
          starNames: bd.starNames,
          goalsFor: 0,
          goalsAgainst: 0
        };
      });

    // Fill remaining slots to exactly 16 teams with AI Champions Clubs (shuffled differently per slot A/B)
    const aiPool = [...AI_CHAMPION_CLUBS].sort((a, b) =>
      slotId === 'A' ? b.ovr - a.ovr : Math.random() - 0.5
    );
    const neededAi = Math.max(0, 15 - realRivals.length);
    const aiTeams: UclTeam[] = aiPool.slice(0, neededAi).map((club) => ({
      id: `${slotId}-${club.id}`,
      nameEn: club.nameEn,
      nameAr: club.nameAr,
      isUser: false,
      formation: club.formation,
      captainId: club.captainId,
      managerName: club.managerName,
      ovr: club.ovr,
      attack: Math.min(99, club.ovr + 2),
      defense: Math.max(72, club.ovr - 1),
      seedRank: 1,
      starNames: club.starNames,
      goalsFor: 0,
      goalsAgainst: 0
    }));

    const combined = [myTeam, ...realRivals, ...aiTeams].slice(0, 16);
    // Assign official Seed Ranking 1..16 sorted by OVR descending
    const ranked = combined
      .slice()
      .sort((a, b) => b.ovr - a.ovr || b.attack - a.attack)
      .map((team, idx) => ({ ...team, seedRank: idx + 1 }));

    return ranked;
  };

  const startTournamentInSlot = (slotId: 'A' | 'B') => {
    if (!isSquadEligible) return;
    sounds.playKeyClick();
    const seededTeams = build16TeamsForCup(slotId);

    // Shuffle pairings fairly (top 8 seeded vs bottom 8 seeded for authentic Champions League R16 draw!)
    const pot1 = seededTeams.slice(0, 8);
    const pot2 = seededTeams.slice(8, 16).sort(() => Math.random() - 0.5);

    const r16Matches: UclMatch[] = Array.from({ length: 8 }, (_, idx) => ({
      id: `${slotId}-r0-m${idx}`,
      roundIndex: 0,
      teamA: pot1[idx],
      teamB: pot2[idx],
      played: false,
      scoreA: 0,
      scoreB: 0
    }));

    setTournaments((prev) => ({
      ...prev,
      [slotId]: {
        ...prev[slotId],
        started: true,
        currentRound: 0,
        teams: seededTeams,
        rounds: [r16Matches],
        championId: null,
        rewardClaimed: false
      }
    }));
  };

  const advanceRoundInSlot = (slotId: 'A' | 'B') => {
    const slot = tournaments[slotId];
    if (!slot.started || slot.currentRound > 3) return;
    sounds.playKeyClick();

    const rIdx = slot.currentRound;
    const simulatedMatches = slot.rounds[rIdx].map((m) => (m.played ? m : simulateSingleMatchAI(m)));

    // Update team stats (goals & elimination round)
    const teamMap = new Map<string, UclTeam>(slot.teams.map((tm) => [tm.id, { ...tm }]));
    const winners: UclTeam[] = [];

    for (const m of simulatedMatches) {
      const tA = teamMap.get(m.teamA.id);
      const tB = teamMap.get(m.teamB.id);
      if (tA) {
        tA.goalsFor += m.scoreA;
        tA.goalsAgainst += m.scoreB;
      }
      if (tB) {
        tB.goalsFor += m.scoreB;
        tB.goalsAgainst += m.scoreA;
      }
      const winner = m.winnerId === m.teamA.id ? tA || m.teamA : tB || m.teamB;
      const loser = m.winnerId === m.teamA.id ? tB || m.teamB : tA || m.teamA;
      if (loser) {
        loser.eliminatedRound = rIdx;
      }
      winners.push(winner);
    }

    const updatedRounds = [...slot.rounds];
    updatedRounds[rIdx] = simulatedMatches;

    let nextRound = rIdx + 1;
    let championId: string | null = null;
    let rewardClaimed = slot.rewardClaimed;

    if (rIdx < 3 && winners.length >= 2) {
      const nextMatches: UclMatch[] = [];
      for (let i = 0; i < winners.length; i += 2) {
        nextMatches.push({
          id: `${slotId}-r${rIdx + 1}-m${i / 2}`,
          roundIndex: rIdx + 1,
          teamA: winners[i],
          teamB: winners[i + 1],
          played: false,
          scoreA: 0,
          scoreB: 0
        });
      }
      updatedRounds[rIdx + 1] = nextMatches;
    } else if (rIdx === 3 && winners[0]) {
      championId = winners[0].id;
      const champTeam = teamMap.get(championId);
      if (champTeam) champTeam.eliminatedRound = 4;
      nextRound = 4;

      const userWon = championId === 'user-club';
      if (!rewardClaimed) {
        rewardClaimed = true;
        recordMatchdayResult(userWon, userWon ? UCL_PRIZE_COINS : 0);
        if (userWon) {
          sounds.playUnlock();
          confetti({ particleCount: 130, spread: 85, origin: { y: 0.6 } });
        }
        if (isSupabaseConfigured) {
          const myTeamRow = teamMap.get('user-club');
          const reachedRound = myTeamRow?.eliminatedRound ?? 4;
          Promise.resolve(
            supabase.rpc('record_matchday_tournament', {
              p_id: `ucl-${slotId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              p_slot_id: slotId,
              p_team_name: myTeamRow?.nameEn || `${user?.nickname || 'Player'} FC`,
              p_team_ovr: myTeamRow?.ovr || myBreakdown.ovr,
              p_won_title: userWon,
              p_reached_round: reachedRound,
              p_champion_name: champTeam?.nameEn || winners[0].nameEn,
              p_coins_awarded: userWon ? UCL_PRIZE_COINS : 0,
              p_goals_for: myTeamRow?.goalsFor || 0,
              p_goals_against: myTeamRow?.goalsAgainst || 0
            })
          ).catch(() => {});
        }
      }
    }

    const updatedTeams = Array.from(teamMap.values()).sort((a, b) => {
      const stageA = a.eliminatedRound ?? 99;
      const stageB = b.eliminatedRound ?? 99;
      if (stageA !== stageB) return stageB - stageA;
      return b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) || b.ovr - a.ovr;
    });

    setTournaments((prev) => ({
      ...prev,
      [slotId]: {
        ...slot,
        currentRound: nextRound,
        teams: updatedTeams,
        rounds: updatedRounds,
        championId,
        rewardClaimed
      }
    }));
  };

  const resetSlot = (slotId: 'A' | 'B') => {
    sounds.playKeyClick();
    setTournaments((prev) => ({
      ...prev,
      [slotId]: createEmptyTournamentSlot(slotId)
    }));
  };

  const championTeam = currentTournament.championId
    ? currentTournament.teams.find((tm) => tm.id === currentTournament.championId)
    : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Floodlit Champions League Stadium Hero */}
      <div className="relative rounded-3xl border-3 border-neutral-900 dark:border-emerald-500/40 overflow-hidden shadow-[0_8px_0_0_#171717] dark:shadow-[0_10px_30px_rgba(0,0,0,0.5)] bg-slate-900 text-white">
        <img
          src={stadiumHeroImg}
          alt={t('Champions League 16-Team Stadium', 'ملعب دوري الأبطال 16 فريقاً')}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/80 to-indigo-950/75" />

        <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-bold text-amber-300 tracking-wide">
              {t('Champions League Simulation · 16-Team Knockout · Dual Cups', 'دوري الأبطال · 16 فريقاً · بطولتان متزامنتان')}
            </p>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-balance">
              {t('16-Club Champions League AI Cup', 'محاكاة دوري أبطال الكرة (16 فريقاً)')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 font-medium leading-relaxed">
              {t(
                'Requires a complete 11-player squad + Head Coach. Our AI engine simulates Round of 16 through the Final based on real squad strength, attack, defense, and manager boost. Winner takes 10,000 Coins!',
                'شرط الدخول: تشكيلة كاملة من 11 لاعباً + مدرب. يحاكي الذكاء الاصطناعي البطولة من دور الـ 16 حتى النهائي حسب قوة فريقك وتصنيفه، والبطل يحصد 10,000 عملة ذهبية!'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="bg-slate-900/90 border-2 border-amber-400/70 rounded-2xl px-4 py-3 text-center min-w-[115px]">
              <span className="text-[11px] font-bold text-amber-300 block">{t('Champion Prize', 'جائزة البطل')}</span>
              <span className="font-mono text-xl font-black text-white">🪙 10,000</span>
            </div>
            <div className="bg-slate-900/90 border-2 border-emerald-400/70 rounded-2xl px-4 py-3 text-center min-w-[105px]">
              <span className="text-[11px] font-bold text-emerald-300 block">{t('Your Cups', 'بطولاتك')}</span>
              <span className="font-mono text-xl font-black text-white">{user?.stats?.matchdayWins || 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Entry Requirement Gate Banner (Must have 11 Players + 1 Manager) */}
      <div
        className={`rounded-3xl border-3 p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
          isSquadEligible
            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-neutral-900 dark:text-emerald-100'
            : 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-neutral-900 dark:text-rose-100'
        }`}
      >
        <div className="flex items-start gap-3">
          {isSquadEligible ? (
            <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <Lock className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <h2 className="font-black text-sm sm:text-base">
              {isSquadEligible
                ? t('Squad Qualified for Champions League Entry!', 'فريقك مؤهل تماماً لدخول دوري الأبطال!')
                : t('Complete Your 11-Player Squad + Manager to Enter', 'أكمل تشكيلتك (11 لاعب + المدرب) لفتح دوري الأبطال')}
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
              <span className={hasFullEleven ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}>
                {hasFullEleven ? '✓' : '✗'} {t(`Starting XI: ${myBreakdown.filledCount}/11 Players`, `اللاعبون: ${myBreakdown.filledCount}/11`)}
              </span>
              <span aria-hidden="true">·</span>
              <span className={hasManager ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}>
                {hasManager ? '✓' : '✗'} {hasManager ? `${t('Manager', 'المدرب')}: ${myBreakdown.managerName}` : t('Manager: Required', 'المدرب: مطلوب')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">OVR {myBreakdown.ovr}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            sounds.playKeyClick();
            onGoToSquad();
          }}
          className="px-4 py-2.5 bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90 rounded-xl font-black text-xs cursor-pointer whitespace-nowrap shrink-0"
        >
          {isSquadEligible ? t('Adjust Squad XI', 'تعديل التشكيلة') : t('Go Fill Squad & Manager', 'إكمال التشكيلة والمدرب')}
        </button>
      </div>

      {/* Dual Concurrent Tournament Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border-3 border-neutral-900 dark:border-slate-700 rounded-2xl p-2 shadow-[0_5px_0_0_#171717] dark:shadow-none">
        {(['A', 'B'] as const).map((slotId) => {
          const slot = tournaments[slotId];
          const active = activeSlot === slotId;
          const statusTxt = !slot.started
            ? t('Open', 'متاحة')
            : slot.championId
            ? t('Finished', 'انتهت')
            : t(ROUND_LABELS[slot.currentRound]?.en || 'Live', ROUND_LABELS[slot.currentRound]?.ar || 'جارية');
          return (
            <button
              key={slotId}
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                setActiveSlot(slotId);
              }}
              className={`flex-1 min-w-[200px] px-4 py-3 rounded-xl font-black text-xs sm:text-sm flex items-center justify-between gap-2 cursor-pointer transition-all ${
                active
                  ? 'bg-neutral-900 dark:bg-emerald-500 text-amber-300 dark:text-neutral-950'
                  : 'bg-slate-50 dark:bg-slate-800 text-neutral-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <span className="flex items-center gap-2">
                <Trophy className="w-4 h-4 shrink-0" />
                <span>{t(slot.titleEn, slot.titleAr)}</span>
              </span>
              <span className="font-mono text-[11px] opacity-85">{statusTxt}</span>
            </button>
          );
        })}
      </div>

      {/* Tournament Workspace */}
      {!currentTournament.started ? (
        <div className="bg-white dark:bg-slate-900 border-3 border-neutral-900 dark:border-slate-700 rounded-3xl p-6 sm:p-8 shadow-[0_8px_0_0_#171717] dark:shadow-none text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-amber-400 border-3 border-neutral-900 flex items-center justify-center mx-auto text-neutral-950">
            <Trophy className="w-8 h-8" />
          </div>
          <div className="space-y-1.5 max-w-xl mx-auto">
            <h2 className="text-2xl font-black text-neutral-900 dark:text-white">
              {t(currentTournament.titleEn, currentTournament.titleAr)}
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-neutral-600 dark:text-slate-300">
              {t(
                'Draws 16 clubs (your Starting XI + active rivals + Europe’s elite clubs) into a full Round of 16 knockout bracket. You can run both Cup #1 and Cup #2 at the exact same time!',
                'قرعة رسمية بين 16 فريقاً (تشكيلتك + لاعبين حقيقيين + أندية أوروبا) من دور الـ 16 حتى النهائي. يمكنك تشغيل البطولتين معاً في نفس الوقت!'
              )}
            </p>
          </div>

          <button
            type="button"
            disabled={!isSquadEligible}
            onClick={() => startTournamentInSlot(activeSlot)}
            className="px-7 py-4 bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 text-neutral-950 border-3 border-neutral-900 dark:border-slate-600 rounded-2xl font-black text-base inline-flex items-center gap-2 cursor-pointer shadow-[0_5px_0_0_#171717] active:translate-y-0.5 transition-all"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>
              {isSquadEligible
                ? t('Draw 16 Teams & Start Tournament', 'إجراء القرعة وبدء دوري الأبطال (16 فريقاً)')
                : t('Locked — Need 11 Players + Manager', 'مقفل — أكمل الـ 11 لاعب والمدرب أولاً')}
            </span>
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Tournament Action Bar */}
          <div className="bg-white dark:bg-slate-900 border-3 border-neutral-900 dark:border-slate-700 rounded-3xl p-5 shadow-[0_6px_0_0_#171717] dark:shadow-none flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-amber-600 dark:text-amber-400">
                {championTeam
                  ? t('Tournament Complete', 'انتهت البطولة')
                  : t(
                      `Next Up: ${ROUND_LABELS[currentTournament.currentRound]?.en}`,
                      `الدور القادم: ${ROUND_LABELS[currentTournament.currentRound]?.ar}`
                    )}
              </p>
              <h2 className="text-lg sm:text-xl font-black text-neutral-900 dark:text-white">
                {championTeam
                  ? t(
                      `Champion: ${championTeam.nameEn} ${championTeam.id === 'user-club' ? '(+10,000 Coins!)' : ''}`,
                      `البطل المتوّج: ${championTeam.nameAr} ${championTeam.id === 'user-club' ? '(+10,000 عملة!)' : ''}`
                    )
                  : t(currentTournament.titleEn, currentTournament.titleAr)}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {currentTournament.currentRound <= 3 && (
                <button
                  type="button"
                  onClick={() => advanceRoundInSlot(activeSlot)}
                  className="px-5 py-3 bg-emerald-500 hover:bg-emerald-400 text-neutral-950 border-2 border-neutral-900 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 cursor-pointer shadow-[0_4px_0_0_#171717] active:translate-y-0.5"
                >
                  <Zap className="w-4 h-4" />
                  <span>
                    {t(
                      `Simulate ${ROUND_LABELS[currentTournament.currentRound]?.en} (AI)`,
                      `محاكاة ${ROUND_LABELS[currentTournament.currentRound]?.ar} بالذكاء الاصطناعي`
                    )}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => resetSlot(activeSlot)}
                className="px-4 py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-neutral-900 dark:text-white border-2 border-neutral-900 dark:border-slate-600 rounded-2xl font-black text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{t('New Tournament', 'بطولة جديدة')}</span>
              </button>
            </div>
          </div>

          {/* Rounds & Matches Bracket View */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Bracket Matches (Left 7 cols) */}
            <div className="lg:col-span-7 space-y-4">
              {currentTournament.rounds
                .slice()
                .reverse()
                .map((matches, revIdx) => {
                  const rIdx = currentTournament.rounds.length - 1 - revIdx;
                  return (
                    <div
                      key={rIdx}
                      className="bg-white dark:bg-slate-900 border-3 border-neutral-900 dark:border-slate-700 rounded-3xl p-5 shadow-[0_6px_0_0_#171717] dark:shadow-none space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm sm:text-base font-black text-neutral-900 dark:text-white flex items-center gap-2">
                          <Crown className="w-4 h-4 text-amber-500" />
                          <span>{t(ROUND_LABELS[rIdx].en, ROUND_LABELS[rIdx].ar)}</span>
                        </h3>
                        <span className="font-mono text-xs font-bold text-neutral-500 dark:text-slate-400">
                          {matches.length} {t('Matches', 'مباريات')}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {matches.map((m) => {
                          const hasUser = m.teamA.isUser || m.teamB.isUser;
                          return (
                            <div
                              key={m.id}
                              className={`p-3 rounded-2xl border-2 space-y-2 ${
                                hasUser
                                  ? 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-400'
                                  : 'bg-slate-50 dark:bg-slate-800/70 border-neutral-200 dark:border-slate-700'
                              }`}
                            >
                              {[
                                { team: m.teamA, score: m.scoreA },
                                { team: m.teamB, score: m.scoreB }
                              ].map(({ team, score }, sideIdx) => {
                                const isWinner = m.played && m.winnerId === team.id;
                                const cap = CHARACTERS.find((c) => c.id === team.captainId);
                                return (
                                  <div
                                    key={`${m.id}-${sideIdx}`}
                                    className={`flex items-center justify-between gap-2 text-xs ${
                                      isWinner
                                        ? 'font-black text-emerald-700 dark:text-emerald-300'
                                        : m.played
                                        ? 'font-semibold text-neutral-500 dark:text-slate-400'
                                        : 'font-bold text-neutral-900 dark:text-white'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="font-mono text-[10px] text-neutral-400">#{team.seedRank}</span>
                                      <div className="w-6 h-6 rounded-md overflow-hidden border border-neutral-900 bg-neutral-800 shrink-0">
                                        {cap && (
                                          <img
                                            src={getPlayerPhotoUrl(cap)}
                                            alt={team.nameEn}
                                            referrerPolicy="no-referrer"
                                            className="w-full h-full object-cover object-top"
                                          />
                                        )}
                                      </div>
                                      <span className="truncate">
                                        {t(team.nameEn, team.nameAr)} {team.isUser ? '⭐' : ''}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 font-mono shrink-0">
                                      <span className="text-[10px] text-neutral-400">({team.ovr})</span>
                                      <span className="w-6 text-center font-black">
                                        {m.played ? score : '-'}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}

                              {m.played && (
                                <p className="text-[10px] font-bold text-neutral-600 dark:text-slate-300 pt-1 border-t border-neutral-200 dark:border-slate-700 truncate">
                                  {m.penalties ? `${m.penalties} · ` : ''}MVP: {m.mvpName}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
            </div>

            {/* Standings / Power Rankings Table (Right 5 cols) */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border-3 border-neutral-900 dark:border-slate-700 rounded-3xl p-5 shadow-[0_6px_0_0_#171717] dark:shadow-none space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-black text-neutral-900 dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-500" />
                  <span>{t('16-Club Power Seedings & Standings', 'تصنيف وترتيب الـ 16 فريقاً')}</span>
                </h3>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-slate-700 text-neutral-500 dark:text-slate-400 text-[10px] uppercase">
                      <th className="py-2 text-left">#</th>
                      <th className="py-2 text-left">{t('Club', 'الفريق')}</th>
                      <th className="py-2 text-center">OVR</th>
                      <th className="py-2 text-center">GD</th>
                      <th className="py-2 text-right">{t('Stage', 'الدور')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-slate-800">
                    {currentTournament.teams.map((tm, idx) => {
                      const gd = tm.goalsFor - tm.goalsAgainst;
                      const stageLabel =
                        tm.eliminatedRound === 4
                          ? t('Champion 🏆', 'البطل 🏆')
                          : tm.eliminatedRound !== undefined
                          ? t(`Out (${ROUND_LABELS[tm.eliminatedRound]?.en})`, `خرج (${ROUND_LABELS[tm.eliminatedRound]?.ar})`)
                          : t('Active', 'مستمر');
                      return (
                        <tr
                          key={tm.id}
                          className={
                            tm.isUser
                              ? 'bg-amber-50 dark:bg-amber-950/30 font-black'
                              : ''
                          }
                        >
                          <td className="py-2 font-mono text-neutral-500 dark:text-slate-400">{idx + 1}</td>
                          <td className="py-2 max-w-[130px] truncate text-neutral-900 dark:text-white">
                            {t(tm.nameEn, tm.nameAr)} {tm.isUser ? '⭐' : ''}
                          </td>
                          <td className="py-2 text-center font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {tm.ovr}
                          </td>
                          <td className="py-2 text-center font-mono text-neutral-700 dark:text-slate-300" dir="ltr">
                            {gd >= 0 ? `+${gd}` : gd}
                          </td>
                          <td className="py-2 text-right font-bold text-[10px] text-neutral-600 dark:text-slate-300 whitespace-nowrap">
                            {stageLabel}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
