/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, Suspense, lazy } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DuelProvider } from './context/DuelContext';
import { SocialProvider } from './context/SocialContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { AuthGate } from './components/AuthGate';
import { Navbar, AppNavTab } from './components/Navbar';
import { MathTrainingArena } from './components/MathTrainingArena';
import { AnimatedMathBackground } from './components/AnimatedMathBackground';
import {
  AddSubSettings,
  MultiplicationSettings,
  DivisionSettings,
  MixedSettings,
  MathProblem,
  QuizSessionSummary
} from './types';
import { generateQuizProblems } from './utils/mathGenerator';
import { sounds } from './utils/audio';

const CinematicIntroSplash = lazy(() =>
  import('./components/CinematicIntroSplash').then((m) => ({ default: m.CinematicIntroSplash }))
);
const ActiveQuizPlayer = lazy(() =>
  import('./components/ActiveQuizPlayer').then((m) => ({ default: m.ActiveQuizPlayer }))
);
const QuizSummaryModal = lazy(() =>
  import('./components/QuizSummaryModal').then((m) => ({ default: m.QuizSummaryModal }))
);
const CharacterLockerStore = lazy(() =>
  import('./components/CharacterLockerStore').then((m) => ({ default: m.CharacterLockerStore }))
);
const TeacherPortal = lazy(() =>
  import('./components/TeacherPortal').then((m) => ({ default: m.TeacherPortal }))
);
const StatsHistoryView = lazy(() =>
  import('./components/StatsHistoryView').then((m) => ({ default: m.StatsHistoryView }))
);
const ScoringGuide = lazy(() =>
  import('./components/ScoringGuide').then((m) => ({ default: m.ScoringGuide }))
);
const StudentLeaderboard = lazy(() =>
  import('./components/StudentLeaderboard').then((m) => ({ default: m.StudentLeaderboard }))
);
const DuelArena = lazy(() =>
  import('./components/DuelArena').then((m) => ({ default: m.DuelArena }))
);
const DuelGlobalOverlays = lazy(() =>
  import('./components/DuelGlobalOverlays').then((m) => ({ default: m.DuelGlobalOverlays }))
);
const FifaPacksStore = lazy(() =>
  import('./components/FifaPacksStore').then((m) => ({ default: m.FifaPacksStore }))
);
const SquadBuilderPage = lazy(() =>
  import('./components/SquadBuilderPage').then((m) => ({ default: m.SquadBuilderPage }))
);
const FriendsInboxPage = lazy(() =>
  import('./components/FriendsInboxPage').then((m) => ({ default: m.FriendsInboxPage }))
);
const PlayerProfileModal = lazy(() =>
  import('./components/PlayerProfileModal').then((m) => ({ default: m.PlayerProfileModal }))
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const MatchdayArena = lazy(() =>
  import('./components/MatchdayArena').then((m) => ({ default: m.MatchdayArena }))
);
const MissionsWheelPage = lazy(() =>
  import('./components/MissionsWheelPage').then((m) => ({ default: m.MissionsWheelPage }))
);

const LazyFallback = () => (
  <div className="py-12 flex items-center justify-center">
    <div className="w-8 h-8 border-4 border-neutral-900 border-t-amber-400 rounded-full animate-spin" />
  </div>
);

function MainAppContent() {
  const { user, isAuthInitializing, saveSession, isTeacher, logout } = useAuth();
  const { lang, toggleLang, t } = useLanguage();

  const [hasPassedAuthGate, setHasPassedAuthGate] = useState<boolean>(() => {
    const passed = localStorage.getItem('kids_center_passed_gate') === 'true';
    const email = localStorage.getItem('kids_center_active_email');
    return passed && !!email;
  });

  useEffect(() => {
    if (user) {
      setHasPassedAuthGate(true);
      localStorage.setItem('kids_center_passed_gate', 'true');
      return;
    }
    const email = localStorage.getItem('kids_center_active_email');
    if (!email && !isAuthInitializing) {
      setHasPassedAuthGate(false);
    }
  }, [user, isAuthInitializing]);

  const [showCinematicSplash, setShowCinematicSplash] = useState<boolean>(() => {
    return localStorage.getItem('kids_center_saw_splash') !== 'true';
  });

  const [activeTab, setActiveTab] = useState<AppNavTab>('training');
  const [inspectedProfile, setInspectedProfile] = useState<{
    identifier: string;
    nickname?: string;
    openTrade?: boolean;
  } | null>(null);

  const [activeQuizProblems, setActiveQuizProblems] = useState<MathProblem[] | null>(null);
  const [activeQuizTitle, setActiveQuizTitle] = useState<string>('');
  const [activeQuizTime, setActiveQuizTime] = useState<number>(0);
  const [currentSessionSummary, setCurrentSessionSummary] = useState<QuizSessionSummary | null>(null);

  const handleAuthGateSuccess = () => {
    setHasPassedAuthGate(true);
    localStorage.setItem('kids_center_passed_gate', 'true');
    if (localStorage.getItem('kids_center_saw_splash') !== 'true') {
      setShowCinematicSplash(true);
    }
  };

  const handleCinematicSplashComplete = () => {
    setShowCinematicSplash(false);
    localStorage.setItem('kids_center_saw_splash', 'true');
  };

  const startQuiz = (
    type: 'add-sub' | 'multiplication' | 'division' | 'mixed',
    settings: AddSubSettings | MultiplicationSettings | DivisionSettings | MixedSettings,
    categoryName: string
  ) => {
    const problems = generateQuizProblems(type, settings);
    setActiveQuizProblems(problems);
    setActiveQuizTitle(categoryName);
    setActiveQuizTime(settings.timeLimitSeconds || 0);
  };

  const handleFinishQuiz = (summary: QuizSessionSummary) => {
    saveSession(summary);
    setCurrentSessionSummary(summary);
    setActiveQuizProblems(null);
  };

  const handleExitQuiz = () => {
    setActiveQuizProblems(null);
  };

  const handleBackToArenaFromSummary = () => {
    setCurrentSessionSummary(null);
    setActiveTab('training');
  };

  const handleGoToLockerFromSummary = () => {
    setCurrentSessionSummary(null);
    setActiveTab('locker');
  };

  if (isAuthInitializing && !user) {
    return (
      <div className="fixed inset-0 z-50 bg-neutral-950 text-white flex flex-col items-center justify-center p-6 gap-4">
        <div className="w-12 h-12 border-4 border-amber-400 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-black text-amber-300 text-center">
          {t('Loading your account automatically...', 'جاري فتح حسابك تلقائياً...')}
        </p>
      </div>
    );
  }

  if (!hasPassedAuthGate || !user) {
    return <AuthGate onSuccess={handleAuthGateSuccess} />;
  }

  if (showCinematicSplash && !isTeacher) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-neutral-950" />}>
        <CinematicIntroSplash onComplete={handleCinematicSplashComplete} />
      </Suspense>
    );
  }

  if (isTeacher) {
    return (
      <div className="min-h-screen bg-neutral-100 flex flex-col font-sans selection:bg-amber-300 selection:text-neutral-900 pb-12 relative">
        <AnimatedMathBackground />

        <header className="sticky top-2 z-40 w-full px-2 py-1">
          <div className="w-[94%] sm:w-[88%] md:w-[82%] max-w-6xl mx-auto bg-neutral-900 border-3 border-neutral-900 text-white shadow-[0_6px_0_0_#000000] rounded-3xl px-4 sm:px-6 py-3 flex items-center justify-between gap-3 relative overflow-hidden">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-400 border-2 border-neutral-900 flex items-center justify-center font-black text-2xl text-neutral-900 shadow-sm">
                👨‍🏫
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-sm sm:text-base font-black tracking-tight text-white leading-none">
                    Kids Center Pro Games
                  </h1>
                  <span className="px-2 py-0.5 bg-amber-400 text-neutral-900 rounded font-black text-[10px] uppercase">
                    {t('Teacher Mode', 'وضع المعلم')}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-neutral-400">
                  {t(
                    'Coach Portal • Real Live Student Accuracy & Stats Monitor',
                    'بوابة المدرب • متابعة دقة وإحصائيات الطلاب مباشرة'
                  )}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  sounds.playKeyClick();
                  toggleLang();
                }}
                className="px-3 py-2 bg-neutral-800 hover:bg-neutral-700 text-amber-300 border-2 border-neutral-700 rounded-xl text-xs font-black cursor-pointer"
              >
                {lang === 'en' ? '🌐 عربي' : '🌐 EN'}
              </button>
              <button
                onClick={() => {
                  sounds.playKeyClick();
                  logout();
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white border-2 border-neutral-900 rounded-xl text-xs font-black cursor-pointer shadow-[0_2px_0_0_#000000] active:translate-y-0.5 flex items-center gap-1.5"
                title={t('Log Out and return to initial login screen', 'تسجيل الخروج')}
              >
                <span>🚪 {t('Log Out', 'خروج')}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="w-[94%] sm:w-[88%] md:w-[82%] max-w-6xl mx-auto mt-4 flex-1 relative z-10">
          <Suspense fallback={<LazyFallback />}>
            <TeacherPortal />
          </Suspense>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-neutral-900 dark:text-slate-100 flex flex-col font-sans selection:bg-amber-300 selection:text-neutral-900 pb-32 sm:pb-36 relative transition-colors duration-200">
      <AnimatedMathBackground />

      <Navbar activeTab={activeTab} setActiveTab={setActiveTab} />

      <main className="w-[94%] sm:w-[88%] md:w-[82%] max-w-6xl mx-auto mt-4 flex-1 relative z-10">
        {activeQuizProblems ? (
          <Suspense fallback={<LazyFallback />}>
            <ActiveQuizPlayer
              problems={activeQuizProblems}
              categoryTitle={activeQuizTitle}
              timeLimitTotalSeconds={activeQuizTime}
              onFinishQuiz={handleFinishQuiz}
              onExit={handleExitQuiz}
            />
          </Suspense>
        ) : (
          <Suspense fallback={<LazyFallback />}>
            {activeTab === 'training' && (
              <MathTrainingArena
                onStartQuiz={startQuiz}
                onQuickNavigate={(tab) => setActiveTab(tab)}
              />
            )}

            {activeTab === 'matchday' && (
              <MatchdayArena onGoToSquad={() => setActiveTab('squad')} />
            )}

            {activeTab === 'missions' && (
              <MissionsWheelPage onNavigateTab={(tab) => setActiveTab(tab)} />
            )}

            {activeTab === 'rewards-guide' && (
              <ScoringGuide
                onStartQuizFromGuide={(type, settings, title) => {
                  startQuiz(type, settings, title);
                }}
              />
            )}

            {activeTab === 'leaderboard' && (
              <StudentLeaderboard
                onViewProfile={(identifier, nickname) =>
                  setInspectedProfile({ identifier, nickname, openTrade: false })
                }
              />
            )}

            {activeTab === 'duel' && (
              <DuelArena
                onViewProfile={(email, nickname) =>
                  setInspectedProfile({ identifier: email, nickname, openTrade: false })
                }
              />
            )}

            {activeTab === 'squad' && (
              <SquadBuilderPage
                onGoToLocker={() => setActiveTab('locker')}
                onGoToPacks={() => setActiveTab('packs')}
              />
            )}

            {activeTab === 'packs' && <FifaPacksStore />}

            {activeTab === 'locker' && <CharacterLockerStore />}

            {activeTab === 'friends' && (
              <FriendsInboxPage
                onViewProfile={(identifier, nickname, openTrade) =>
                  setInspectedProfile({ identifier, nickname, openTrade })
                }
              />
            )}

            {activeTab === 'history' && <StatsHistoryView />}
          </Suspense>
        )}
      </main>

      {currentSessionSummary && (
        <Suspense fallback={null}>
          <QuizSummaryModal
            summary={currentSessionSummary}
            onBackToArena={handleBackToArenaFromSummary}
            onGoToLocker={handleGoToLockerFromSummary}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <DuelGlobalOverlays />
      </Suspense>

      {inspectedProfile && (
        <Suspense fallback={null}>
          <PlayerProfileModal
            identifier={inspectedProfile.identifier}
            fallbackNickname={inspectedProfile.nickname}
            initialOpenTrade={inspectedProfile.openTrade}
            onClose={() => setInspectedProfile(null)}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <AuthModal />
      </Suspense>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <SocialProvider>
            <DuelProvider>
              <MainAppContent />
            </DuelProvider>
          </SocialProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
