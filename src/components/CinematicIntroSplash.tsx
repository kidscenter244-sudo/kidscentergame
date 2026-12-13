import React, { useState, useEffect } from 'react';
import { CHARACTERS } from '../data/characters';
import { PlayerPhotoShowcase } from './PlayerPhotoShowcase';
import { sounds } from '../utils/audio';
import { MathRobloxLogo } from './MathRobloxLogo';
import { ArrowRight, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

interface CinematicIntroSplashProps {
  onComplete: () => void;
}

export const CinematicIntroSplash: React.FC<CinematicIntroSplashProps> = ({ onComplete }) => {
  const [secondsLeft, setSecondsLeft] = useState(5);
  const { user } = useAuth();
  const { t } = useLanguage();
  // Display the student's own equipped player!
  const equippedId = user?.equippedCharacterId || user?.unlockedCharacters?.[0] || '';
  const equippedHero = CHARACTERS.find((c) => c.id === equippedId);

  useEffect(() => {
    sounds.playStreak();

    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onComplete();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [onComplete]);

  const handleSkip = () => {
    sounds.playKeyClick();
    onComplete();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-950 flex items-center justify-center p-4 sm:p-8 overflow-hidden select-none animate-in fade-in duration-300"
      style={{
        backgroundImage: 'radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.14) 0%, transparent 55%)'
      }}
    >

      {/* Main Clean Card (Simple & Minimal) */}
      <div className="w-full max-w-4xl bg-neutral-900 border-2 sm:border-3 border-neutral-800 rounded-3xl p-6 sm:p-10 shadow-[0_16px_40px_rgba(0,0,0,0.8)] relative z-10 overflow-hidden">
        {/* Subtle Top 5s Progress Bar */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-neutral-800">
          <div
            className="h-full bg-amber-400 transition-all duration-1000 ease-linear"
            style={{ width: `${((5 - secondsLeft) / 5) * 100}%` }}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center pt-2">
          {/* Left Column: Kids Center Pro Games */}
          <div className="md:col-span-7 space-y-5 text-white">
            <div className="flex items-center gap-3">
              <MathRobloxLogo size="lg" />
              <div className="px-3 py-1 bg-neutral-800 border border-neutral-700 rounded-xl text-xs font-black uppercase text-amber-400 tracking-wider">
                {t('Math Champions Arena', 'ساحة أبطال الحساب الذهني')}
              </div>
            </div>

            <div className="space-y-2">
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-tight">
                Kids Center <br />
                <span className="text-amber-400">Pro Games</span>
              </h1>
              <p className="text-sm font-semibold text-neutral-400 max-w-md leading-relaxed">
                {t(
                  "Speed mental arithmetic training, real-time student leaderboards, and 50 official football stars with authentic Ballon d'Or powers.",
                  'تدريب سرعة الحساب الذهني، لوحة شرف الطلاب المباشرة، وأكثر من 50 نجم كرة قدم بقدرات الكرة الذهبية.'
                )}
              </p>
            </div>

            {/* Countdown & Enter Action */}
            <div className="pt-2 flex flex-wrap items-center gap-4">
              <button
                onClick={handleSkip}
                className="px-6 py-3 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-black text-sm uppercase tracking-wider rounded-2xl border-2 border-neutral-900 shadow-[0_4px_0_0_#171717] active:translate-y-0.5 cursor-pointer flex items-center gap-2 transition-all"
              >
                <span>{t('Enter Arena', 'دخول الساحة')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2 text-xs font-bold text-neutral-400">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                <span>{t(`Auto-starting in ${secondsLeft}s...`, `الدخول التلقائي خلال ${secondsLeft}ث...`)}</span>
              </div>
            </div>
          </div>

          {/* Right Column: Player Photo Showcase */}
          <div className="md:col-span-5 flex flex-col items-center">
            <div className="w-full max-w-xs">
              {equippedHero ? (
                <>
                  <div className="mb-2 text-center">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 bg-amber-950/80 px-2.5 py-0.5 rounded-full border border-amber-800">
                      {t('Your Equipped Champion', 'لاعبك المُجهز')}
                    </span>
                  </div>
                  <PlayerPhotoShowcase character={equippedHero} isCompact={true} showDetailsOverlay={true} />
                </>
              ) : (
                <div className="aspect-[3/4] min-h-[300px] rounded-3xl border-2 border-dashed border-neutral-700 bg-neutral-900/80 flex flex-col items-center justify-center text-center p-6 text-white">
                  <span className="text-6xl mb-4">⚽</span>
                  <h2 className="text-xl font-black">{t('No Player Yet', 'لا يوجد لاعب بعد')}</h2>
                  <p className="text-sm text-neutral-400 mt-2">
                    {t('Visit the Players Locker and buy your first football star.', 'قم بزيارة متجر اللاعبين واجمع العملات لشراء أول نجم لك.')}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
