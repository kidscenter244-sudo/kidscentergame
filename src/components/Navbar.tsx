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
  Gift,
  Moon,
  Sun,
  Volume2,
  VolumeX
} from 'lucide-react';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { MathRobloxLogo } from './MathRobloxLogo';

export type AppNavTab =
  | 'training'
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
  const [soundOn, setSoundOn] = React.useState(() => sounds.isEnabled());

  const equippedChar = CHARACTERS.find((c) => c.id === user?.equippedCharacterId);
  const dailyStreak = user?.stats?.dailyStreak ?? 1;

  const navItems: {
    id: AppNavTab;
    icon: React.ComponentType<{ className?: string }>;
    en: string;
    ar: string;
    accent: string;
  }[] = [
    { id: 'training', icon: Calculator, en: 'Arena', ar: 'الساحة', accent: 'bg-slate-900 dark:bg-white text-white dark:text-slate-950' },
    { id: 'squad', icon: Shield, en: 'Squad', ar: 'تشكيلتي', accent: 'bg-slate-900 dark:bg-emerald-400 text-white dark:text-slate-950' },
    { id: 'duel', icon: Swords, en: '1v1 Duel', ar: '1 ضد 1', accent: 'bg-rose-500 text-white' },
    { id: 'missions', icon: Gift, en: 'Missions', ar: 'المهام', accent: 'bg-amber-400 text-slate-950' },
    { id: 'packs', icon: PackageOpen, en: 'Packs', ar: 'الباكات', accent: 'bg-amber-500 text-slate-950' },
    { id: 'locker', icon: Sparkles, en: 'Stars', ar: 'اللاعبون', accent: 'bg-sky-500 text-white' },
    { id: 'leaderboard', icon: Crown, en: 'Ranks', ar: 'الترتيب', accent: 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950' },
    { id: 'history', icon: Flame, en: 'Stats', ar: 'إحصائياتي', accent: 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950' }
  ];

  return (
    <>
      {/* Sleek Broadcast Top Bar */}
      <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 dark:border-slate-800/90 bg-white/85 dark:bg-[#090d16]/85 backdrop-blur-md">
        <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-4">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              sounds.playKeyClick();
              setActiveTab('training');
            }}
            className="flex items-center gap-2.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <MathRobloxLogo size="sm" />
            <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              {t('Kids Center', 'كيدز سنتر')}
            </span>
          </button>

          {/* Right Utility Strip */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
            {/* Streak */}
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                setActiveTab('missions');
              }}
              className="px-2.5 py-1.5 rounded-lg text-xs font-mono tabular-nums font-semibold text-orange-600 dark:text-orange-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0"
              title={t('Daily Streak & Missions', 'سلسلة الدخول والمهام')}
              dir="ltr"
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{dailyStreak}d</span>
            </button>

            {/* Coins Balance */}
            <button
              type="button"
              onClick={() => {
                sounds.playCoin();
                setActiveTab('rewards-guide');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-500/30 text-xs font-mono tabular-nums font-bold text-amber-800 dark:text-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title={t('Points & Rewards Guide', 'دليل النقاط والمكافآت')}
              dir="ltr"
            >
              {(user?.coins ?? 0).toLocaleString()} <span className="font-sans font-semibold text-[11px] opacity-80">{t('cr', 'كوين')}</span>
            </button>

            {/* Friends & Inbox */}
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                setActiveTab('friends');
              }}
              className={`relative px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'friends'
                  ? 'bg-sky-500 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
              }`}
              title={t('Friends & Trade Inbox', 'الأصدقاء وصندوق الرسائل')}
            >
              <Inbox className="w-4 h-4" />
              <span className="hidden md:inline">{t('Inbox', 'الرسائل')}</span>
              {unreadInboxCount > 0 && (
                <span className="ml-0.5 text-[10px] font-mono tabular-nums font-bold bg-rose-500 text-white rounded-full px-1.5 leading-4">
                  {unreadInboxCount}
                </span>
              )}
            </button>

            <div className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-0.5 hidden sm:block shrink-0" />

            {/* Theme */}
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                toggleTheme();
              }}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 cursor-pointer transition-colors shrink-0"
              title={isDark ? t('Daylight Mode', 'الوضع النهاري') : t('Night Stadium Mode', 'الوضع الليلي')}
              aria-label="Toggle Theme"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Sound */}
            <button
              type="button"
              onClick={() => {
                const next = !sounds.isEnabled();
                sounds.setEnabled(next);
                setSoundOn(next);
                if (next) sounds.playKeyClick();
              }}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 cursor-pointer transition-colors shrink-0"
              title={t('Toggle Sound', 'تشغيل / إيقاف الصوت')}
              aria-label="Toggle Sound"
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 opacity-60" />}
            </button>

            {/* Language */}
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                toggleLang();
              }}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 cursor-pointer flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
              title={t('Switch Language', 'تغيير اللغة')}
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'عربي' : 'EN'}</span>
            </button>

            {/* Account */}
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                openAuthModal();
              }}
              className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
              title={t('Account & Sync', 'الحساب والمزامنة')}
            >
              <div className="w-6 h-6 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 shrink-0 flex items-center justify-center">
                {equippedChar ? (
                  <img
                    src={getPlayerPhotoUrl(equippedChar)}
                    alt={equippedChar.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {(user?.nickname || 'P').slice(0, 1).toUpperCase()}
                  </span>
                )}
              </div>
              <span className="max-w-[78px] truncate text-slate-900 dark:text-white hidden md:inline">
                {user?.nickname || t('Player', 'اللاعب')}
              </span>
            </button>

            {/* Logout */}
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                logout();
              }}
              className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer transition-colors shrink-0"
              title={t('Log Out', 'تسجيل الخروج')}
              aria-label={t('Log Out', 'تسجيل الخروج')}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Sleek Floating Navigation Dock */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[96%] max-w-4xl bg-white/92 dark:bg-[#0f1623]/92 backdrop-blur-xl border border-slate-200 dark:border-slate-700/80 rounded-2xl p-1.5 shadow-2xl shadow-slate-950/20 dark:shadow-black/60 select-none"
      >
        <div className="flex items-center justify-between gap-1 w-full overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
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
                className={`flex flex-col items-center justify-center py-1.5 px-2.5 rounded-xl transition-all duration-150 cursor-pointer flex-1 min-w-[54px] shrink-0 ${
                  active
                    ? item.accent
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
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
              className={`flex flex-col items-center justify-center py-1.5 px-2.5 rounded-xl transition-all duration-150 cursor-pointer flex-1 min-w-[54px] shrink-0 ${
                activeTab === 'teacher'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
              }`}
            >
              <GraduationCap className="w-4 h-4 mb-0.5" />
              <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
                {t('Teacher', 'المعلم')}
              </span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
});
