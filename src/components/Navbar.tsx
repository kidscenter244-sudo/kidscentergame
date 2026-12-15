import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { sounds } from '../utils/audio';
import {
  Calculator,
  Sparkles,
  GraduationCap,
  Crown,
  Flame,
  LogOut,
  Languages,
  Swords,
  PackageOpen,
  Shield,
  Inbox,
  Trophy,
  Gift,
  Moon,
  Sun
} from 'lucide-react';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { MathRobloxLogo } from './MathRobloxLogo';

export type AppNavTab =
  | 'training'
  | 'matchday'
  | 'missions'
  | 'rewards-guide'
  | 'leaderboard'
  | 'duel'
  | 'squad'
  | 'packs'
  | 'locker'
  | 'friends'
  | 'history'
  | 'teacher';

interface NavbarProps {
  activeTab: AppNavTab;
  setActiveTab: (tab: AppNavTab) => void;
}

export const Navbar: React.FC<NavbarProps> = React.memo(({ activeTab, setActiveTab }) => {
  const { user, openAuthModal, isTeacher, logout } = useAuth();
  const { unreadInboxCount } = useSocial();
  const { lang, toggleLang, t } = useLanguage();
  const { isDark, toggleTheme } = useTheme();

  const equippedChar = CHARACTERS.find((c) => c.id === user?.equippedCharacterId);
  const dailyStreak = user?.stats?.dailyStreak ?? 1;

  return (
    <>
      {/* 1. TOP HEADER */}
      <header className="sticky top-0 sm:top-2 z-40 w-full px-2 sm:px-4 py-1.5">
        <div className="w-full lg:w-[88%] max-w-6xl mx-auto bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-2 sm:border-3 border-neutral-900 dark:border-slate-700 shadow-[0_4px_0_0_#171717] dark:shadow-[0_6px_24px_rgba(0,0,0,0.45)] rounded-2xl sm:rounded-3xl px-3 sm:px-5 py-2 flex items-center justify-between gap-2 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500" />

          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => {
              sounds.playKeyClick();
              setActiveTab('training');
            }}
            className="flex items-center gap-2.5 cursor-pointer shrink-0 text-left"
          >
            <MathRobloxLogo size="md" />
            <span className="hidden sm:inline text-sm sm:text-base font-black tracking-tight text-neutral-900 dark:text-white whitespace-nowrap">
              {t('Kids Center', 'كيدز سنتر')}
            </span>
          </button>

          {/* Right side Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Daily Login Streak */}
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                setActiveTab('missions');
              }}
              className="flex items-center gap-1 bg-orange-100 dark:bg-orange-950/60 hover:bg-orange-200 dark:hover:bg-orange-900/70 border-2 border-neutral-900 dark:border-orange-500/60 px-2 sm:px-2.5 py-1 rounded-xl shadow-[0_2px_0_0_#171717] cursor-pointer transition-all active:translate-y-0.5 whitespace-nowrap"
              title={t('Daily Streak & Missions', 'سلسلة الدخول والمهام')}
              dir="ltr"
            >
              <span className="text-xs sm:text-sm">🔥</span>
              <span className="font-black text-xs text-orange-950 dark:text-orange-200 font-mono">
                {dailyStreak}d
              </span>
            </button>

            {/* Coins Badge (opens Points & Rewards Guide) */}
            <button
              type="button"
              onClick={() => {
                sounds.playCoin();
                setActiveTab('rewards-guide');
              }}
              className="flex items-center gap-1 bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 dark:hover:bg-amber-900/70 border-2 border-neutral-900 dark:border-amber-400/60 px-2 sm:px-3 py-1 rounded-xl shadow-[0_2px_0_0_#171717] cursor-pointer transition-all active:translate-y-0.5 whitespace-nowrap"
              title={t('Points & Rewards Guide', 'دليل النقاط والمكافآت')}
              dir="ltr"
            >
              <span className="text-sm">🪙</span>
              <span className="font-black text-xs sm:text-sm text-neutral-900 dark:text-amber-200 font-mono">
                {(user?.coins ?? 0).toLocaleString()}
              </span>
            </button>

            {/* Friends & Inbox Button */}
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                setActiveTab('friends');
              }}
              className={`relative flex items-center gap-1 border-2 border-neutral-900 dark:border-sky-500/60 px-2 sm:px-2.5 py-1 rounded-xl shadow-[0_2px_0_0_#171717] cursor-pointer transition-all active:translate-y-0.5 text-xs font-black whitespace-nowrap ${
                activeTab === 'friends'
                  ? 'bg-sky-500 text-white'
                  : 'bg-sky-100 dark:bg-sky-950/60 hover:bg-sky-200 dark:hover:bg-sky-900/70 text-sky-950 dark:text-sky-200'
              }`}
              title={t('Friends & Trade Inbox', 'الأصدقاء وصندوق الرسائل')}
            >
              <Inbox className="w-3.5 h-3.5" />
              <span className="hidden md:inline text-[11px]">{t('Inbox', 'الرسائل')}</span>
              {unreadInboxCount > 0 && (
                <span className="px-1.5 py-0.2 bg-rose-600 text-white rounded-full text-[10px] font-mono leading-tight">
                  {unreadInboxCount}
                </span>
              )}
            </button>

            {/* Stadium Dark / Daylight Theme Switch */}
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                toggleTheme();
              }}
              className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border-2 border-neutral-900 dark:border-slate-600 rounded-xl cursor-pointer text-neutral-900 dark:text-amber-300 shadow-[0_2px_0_0_#171717] active:translate-y-0.5 transition-all"
              title={isDark ? t('Switch to Daylight Mode', 'التبديل للوضع النهاري') : t('Switch to Night Stadium Mode', 'التبديل للوضع الليلي')}
              aria-label="Toggle Theme"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {/* Language Toggle */}
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                toggleLang();
              }}
              className="px-2 sm:px-2.5 py-1 sm:py-1.5 bg-neutral-900 dark:bg-amber-400 hover:bg-neutral-800 dark:hover:bg-amber-300 text-amber-300 dark:text-neutral-950 border-2 border-neutral-900 rounded-xl cursor-pointer shadow-[0_2px_0_0_#171717] active:translate-y-0.5 flex items-center gap-1 text-[11px] font-black transition-all whitespace-nowrap"
              title={t('Switch Language', 'تغيير اللغة')}
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'عربي' : 'EN'}</span>
            </button>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={() => {
                sounds.setEnabled(!sounds.isEnabled());
                sounds.playKeyClick();
              }}
              className="p-1 sm:p-1.5 bg-neutral-100 dark:bg-slate-800 hover:bg-neutral-200 dark:hover:bg-slate-700 border-2 border-neutral-900 dark:border-slate-600 rounded-xl cursor-pointer text-neutral-800 dark:text-slate-100 shadow-[0_2px_0_0_#171717] active:translate-y-0.5 text-xs"
              title={t('Toggle Sound Effects', 'تشغيل / إيقاف الصوت')}
            >
              {sounds.isEnabled() ? '🔊' : '🔇'}
            </button>

            {/* Account Button */}
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                openAuthModal();
              }}
              className="flex items-center gap-1.5 bg-white dark:bg-slate-800 hover:bg-neutral-100 dark:hover:bg-slate-700 border-2 border-neutral-900 dark:border-slate-600 px-2 py-1 rounded-xl shadow-[0_2px_0_0_#171717] text-xs font-bold cursor-pointer transition-all active:translate-y-0.5 whitespace-nowrap"
              title={t('Account & Sync Settings', 'الحساب والمزامنة')}
            >
              <div className="w-5 h-5 rounded-full border border-neutral-900 overflow-hidden shrink-0 bg-neutral-100 flex items-center justify-center">
                {equippedChar ? (
                  <img src={getPlayerPhotoUrl(equippedChar)} alt={equippedChar.name} referrerPolicy="no-referrer" className="w-full h-full object-cover object-top" />
                ) : (
                  <span className="text-[11px]">⚽</span>
                )}
              </div>
              <span className="max-w-[70px] truncate text-neutral-900 dark:text-white hidden md:inline font-black text-[11px]">
                {user?.nickname || t('Player', 'اللاعب')}
              </span>
            </button>

            {/* Logout Button */}
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                logout();
              }}
              className="p-1 sm:px-2 py-1 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/70 text-rose-700 dark:text-rose-300 border-2 border-neutral-900 dark:border-rose-500/60 rounded-xl cursor-pointer shadow-[0_2px_0_0_#171717] active:translate-y-0.5 flex items-center gap-1 text-xs font-black transition-all whitespace-nowrap"
              title={t('Log Out', 'تسجيل الخروج')}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden lg:inline text-[11px]">{t('Log Out', 'خروج')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. FLOATING BOTTOM NAVIGATION DOCK */}
      <nav
        aria-label="Bottom Navigation"
        className="fixed bottom-2.5 left-1/2 -translate-x-1/2 z-40 w-[97%] max-w-5xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-2 sm:border-3 border-neutral-900 dark:border-slate-700 rounded-2xl sm:rounded-3xl p-1 sm:p-1.5 shadow-[0_6px_0_0_#171717] dark:shadow-[0_10px_28px_rgba(0,0,0,0.65)] select-none"
      >
        <div className="flex items-center justify-between gap-1 w-full overflow-x-auto">
          {[
            { id: 'training' as const, icon: Calculator, en: 'Arena', ar: 'الساحة', activeCls: 'bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950' },
            { id: 'matchday' as const, icon: Trophy, en: 'Matchday', ar: 'المباريات', activeCls: 'bg-emerald-500 text-neutral-950 border border-neutral-900' },
            { id: 'missions' as const, icon: Gift, en: 'Missions', ar: 'المهام', activeCls: 'bg-amber-400 text-neutral-950 border border-neutral-900' },
            { id: 'duel' as const, icon: Swords, en: '1v1 Duel', ar: '1 ضد 1', activeCls: 'bg-rose-600 text-white border border-neutral-900' },
            { id: 'squad' as const, icon: Shield, en: 'Squad', ar: 'تشكيلتي', activeCls: 'bg-emerald-600 text-white border border-neutral-900' },
            { id: 'packs' as const, icon: PackageOpen, en: 'Packs', ar: 'الباكات', activeCls: 'bg-amber-500 text-neutral-950 border border-neutral-900' },
            { id: 'locker' as const, icon: Sparkles, en: 'Stars', ar: 'اللاعبون', activeCls: 'bg-neutral-900 dark:bg-sky-500 text-white' },
            { id: 'leaderboard' as const, icon: Crown, en: 'Ranks', ar: 'الترتيب', activeCls: 'bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950' },
            { id: 'history' as const, icon: Flame, en: 'Stats', ar: 'إحصائياتي', activeCls: 'bg-neutral-900 dark:bg-rose-500 text-white' }
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  sounds.playKeyClick();
                  setActiveTab(item.id);
                }}
                className={`flex flex-col items-center justify-center py-1.5 px-2 sm:px-2.5 rounded-xl sm:rounded-2xl transition-all cursor-pointer flex-1 min-w-[54px] shrink-0 ${
                  active
                    ? `${item.activeCls} shadow-xs scale-[1.03]`
                    : 'text-neutral-600 dark:text-slate-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 sm:w-4.5 sm:h-4.5 mb-0.5" />
                <span className="text-[9px] sm:text-[11px] font-black leading-none whitespace-nowrap">
                  {t(item.en, item.ar)}
                </span>
              </button>
            );
          })}

          {isTeacher && (
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                setActiveTab('teacher');
              }}
              className={`flex flex-col items-center justify-center py-1.5 px-2 sm:px-3 rounded-xl sm:rounded-2xl transition-all cursor-pointer flex-1 min-w-[58px] shrink-0 ${
                activeTab === 'teacher'
                  ? 'bg-amber-400 text-neutral-900 font-black shadow-xs scale-[1.03] border-2 border-neutral-900'
                  : 'text-neutral-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/50 hover:bg-amber-200 dark:hover:bg-amber-900/60'
              }`}
            >
              <GraduationCap className="w-4 h-4 sm:w-4.5 sm:h-4.5 mb-0.5" />
              <span className="text-[9px] sm:text-[11px] font-black leading-none whitespace-nowrap">
                {t('Teacher', 'المعلم')}
              </span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
});
