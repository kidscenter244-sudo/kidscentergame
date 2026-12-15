import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { getSavedPasswordForEmail } from '../utils/savedAccounts';
import { sounds } from '../utils/audio';
import { MathRobloxLogo } from './MathRobloxLogo';
import { Lock, Mail, User, ArrowRight, GraduationCap, Eye, EyeOff, Sparkles, KeyRound, Languages, CheckCircle2, Trash2 } from 'lucide-react';

interface AuthGateProps {
  onSuccess: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({ onSuccess }) => {
  const {
    login,
    register,
    teacherLogin,
    loginGuest,
    savedDeviceAccounts,
    quickLoginSavedAccount,
    removeSavedDeviceAccount
  } = useAuth();
  const { lang, toggleLang, t } = useLanguage();

  const [authMode, setAuthMode] = useState<'login' | 'register' | 'teacher'>('login');
  const [email, setEmail] = useState(() => savedDeviceAccounts[0]?.email || '');
  const [password, setPassword] = useState(() => {
    const first = savedDeviceAccounts[0]?.email;
    return first ? getSavedPasswordForEmail(first) : '';
  });
  const [rememberMe, setRememberMe] = useState(true);
  const [nickname, setNickname] = useState('');
  const [teacherPasscode, setTeacherPasscode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showTeacherPasscode, setShowTeacherPasscode] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (authMode === 'login' && !email && savedDeviceAccounts.length > 0) {
      const firstEmail = savedDeviceAccounts[0].email;
      setEmail(firstEmail);
      const savedPass = getSavedPasswordForEmail(firstEmail);
      if (savedPass) setPassword(savedPass);
    }
  }, [authMode, email, savedDeviceAccounts]);

  const handleQuickSavedSignIn = async (savedEmail: string) => {
    if (isSubmitting) return;
    sounds.playKeyClick();
    setErrorMsg('');
    const savedPass = getSavedPasswordForEmail(savedEmail);
    if (!savedPass) {
      setEmail(savedEmail);
      setPassword('');
      setAuthMode('login');
      setErrorMsg(t('Enter your password once so it stays saved on this device.', 'أدخل كلمة المرور مرة واحدة لحفظها على هذا الجهاز.'));
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await quickLoginSavedAccount(savedEmail);
      if (!res.success) {
        setEmail(savedEmail);
        setPassword('');
        setErrorMsg(res.message);
        sounds.playWrong();
      } else {
        setSuccessMsg(res.message);
        sounds.playCorrect();
        setTimeout(onSuccess, 200);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    sounds.playKeyClick();
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const res = await login(email, password, rememberMe);
      if (!res.success) {
        setErrorMsg(res.message);
        sounds.playWrong();
      } else {
        setSuccessMsg(res.message);
        sounds.playCorrect();
        setTimeout(onSuccess, 200);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStudentRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    sounds.playKeyClick();
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const res = await register(email, password, nickname, rememberMe);
      if (!res.success) {
        setErrorMsg(res.message);
        sounds.playWrong();
      } else {
        setSuccessMsg(res.message);
        sounds.playCorrect();
        setTimeout(onSuccess, 200);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    sounds.playKeyClick();
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const res = await teacherLogin(teacherPasscode);
      if (!res.success) {
        setErrorMsg(res.message);
        sounds.playWrong();
      } else {
        setSuccessMsg(t('Teacher Portal Access Granted!', 'تم الدخول إلى بوابة المعلم بنجاح!'));
        sounds.playUnlock();
        setTimeout(onSuccess, 250);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGuestQuickStart = () => {
    sounds.playKeyClick();
    loginGuest();
    onSuccess();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-950 flex items-center justify-center p-3 sm:p-6 overflow-y-auto select-none"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.16) 0%, transparent 52%), radial-gradient(circle at 80% 100%, rgba(14, 165, 233, 0.12) 0%, transparent 45%)'
      }}
    >
      {/* Lightweight Subtle Dot Grid */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.04]"
        style={{
          backgroundImage: 'radial-gradient(#ffffff 1.5px, transparent 1.5px)',
          backgroundSize: '24px 24px'
        }}
      />

      {/* Main Authentication Card */}
      <div className="w-full max-w-md sm:max-w-lg bg-white border-3 border-neutral-900 rounded-3xl shadow-[0_16px_0_0_#171717] overflow-hidden flex flex-col relative z-10 my-4 animate-in zoom-in-95 duration-200">
        {/* Animated Top Gradient Accent */}
        <div className="h-2 w-full bg-gradient-to-r from-amber-400 via-rose-500 to-yellow-400" />

        {/* Language Toggle Button */}
        <button
          type="button"
          onClick={() => {
            sounds.playKeyClick();
            toggleLang();
          }}
          className="absolute top-4 right-4 z-20 px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-amber-300 border-2 border-neutral-900 rounded-xl text-xs font-black cursor-pointer shadow-[0_2px_0_0_#171717] flex items-center gap-1.5"
        >
          <Languages className="w-3.5 h-3.5" />
          <span>{lang === 'en' ? 'عربي' : 'EN'}</span>
        </button>

        {/* Card Header with MathRobloxLogo */}
        <div className="px-6 pt-6 pb-4 bg-gradient-to-b from-amber-50 to-white text-center border-b-2 border-neutral-200">
          <div className="flex justify-center mb-2">
            <MathRobloxLogo size="xl" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-neutral-900 tracking-tight leading-tight">
            {t('Kids Center', 'كيدز سنتر')} <span className="text-amber-600">{t('Pro Games', 'برو جيمز')}</span>
          </h1>
          <p className="text-xs font-bold text-neutral-500 uppercase tracking-wider mt-0.5">
            {t(
              "50 Football Stars • 15 Ballon d'Or Legends • Mental Math",
              '50 نجم كرة قدم • 15 أسطورة بالون دور • حساب ذهني'
            )}
          </p>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-3 border-b-2 border-neutral-900 bg-neutral-100 text-xs font-black">
          <button
            type="button"
            onClick={() => {
              sounds.playKeyClick();
              setAuthMode('login');
              setErrorMsg('');
              setSuccessMsg('');
            }}
            className={`py-3 text-center transition-all cursor-pointer border-r border-neutral-300 ${
              authMode === 'login'
                ? 'bg-white text-neutral-900 shadow-sm border-b-2 border-b-amber-400'
                : 'text-neutral-500 hover:text-neutral-900'
            }`}
          >
            {t('Sign In', 'تسجيل الدخول')}
          </button>
          <button
            type="button"
            onClick={() => {
              sounds.playKeyClick();
              setAuthMode('register');
              setErrorMsg('');
              setSuccessMsg('');
            }}
            className={`py-3 text-center transition-all cursor-pointer border-r border-neutral-300 ${
              authMode === 'register'
                ? 'bg-white text-neutral-900 shadow-sm border-b-2 border-b-amber-400'
                : 'text-neutral-500 hover:text-neutral-900'
            }`}
          >
            {t('Create Account', 'إنشاء حساب')}
          </button>
          <button
            type="button"
            onClick={() => {
              sounds.playKeyClick();
              setAuthMode('teacher');
              setErrorMsg('');
              setSuccessMsg('');
            }}
            className={`py-3 text-center transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              authMode === 'teacher'
                ? 'bg-neutral-900 text-amber-400 shadow-sm'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>{t('Teacher', 'المعلم')}</span>
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 sm:p-7 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-100 border-2 border-neutral-900 rounded-2xl text-xs font-black text-rose-950 flex items-center gap-2 animate-shake">
              <span>⚠️</span>
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-100 border-2 border-neutral-900 rounded-2xl text-xs font-black text-emerald-950 flex items-center gap-2">
              <span>🎉</span>
              <span>{successMsg}</span>
            </div>
          )}

          {/* 1. Student Login Form */}
          {authMode === 'login' && (
            <form onSubmit={handleStudentLogin} className="space-y-4">
              {savedDeviceAccounts.length > 0 && (
                <div className="p-3 bg-emerald-50 border-2 border-neutral-900 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black text-emerald-950 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>{t('Saved Accounts (1-Tap Sign In):', 'الحسابات المحفوظة (دخول بضغطة واحدة):')}</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                    {savedDeviceAccounts.map((acc) => {
                      const avatar = CHARACTERS.find((c) => c.id === acc.equippedCharacterId);
                      return (
                        <div
                          key={acc.email}
                          className="flex items-center gap-2 p-2 bg-white border-2 border-neutral-900 rounded-xl shadow-[0_2px_0_0_#171717]"
                        >
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleQuickSavedSignIn(acc.email)}
                            className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <div className="w-9 h-9 rounded-lg border border-neutral-900 overflow-hidden bg-neutral-900 shrink-0 flex items-center justify-center">
                              {avatar ? (
                                <img
                                  src={getPlayerPhotoUrl(avatar)}
                                  alt={acc.nickname}
                                  className="w-full h-full object-cover object-top"
                                />
                              ) : (
                                <span className="text-base">⚽</span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <span className="block text-xs font-black text-neutral-900 truncate">
                                {acc.nickname}
                              </span>
                              <span className="block text-[10px] font-bold text-neutral-500 truncate" dir="ltr">
                                {acc.email}
                              </span>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              sounds.playKeyClick();
                              removeSavedDeviceAccount(acc.email);
                            }}
                            title={t('Remove from this device', 'إزالة من هذا الجهاز')}
                            className="p-1.5 text-neutral-400 hover:text-rose-600 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-black uppercase text-neutral-700 mb-1">
                  {t('Student Email:', 'البريد الإلكتروني للطالب:')}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@kidscenter.com"
                    dir="ltr"
                    autoComplete="email"
                    className="w-full pl-10 pr-4 py-3 bg-neutral-50 focus:bg-white border-2 border-neutral-900 rounded-2xl font-bold text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-400 shadow-xs transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-neutral-700 mb-1">
                  {t('Password:', 'كلمة المرور:')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    dir="ltr"
                    autoComplete="current-password"
                    className="w-full pl-10 pr-11 py-3 bg-neutral-50 focus:bg-white border-2 border-neutral-900 rounded-2xl font-bold text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-400 shadow-xs transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-3 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-neutral-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                />
                <span>
                  {t(
                    'Keep me signed in & save account automatically on this device',
                    'حفظ الحساب والدخول تلقائياً على هذا الجهاز'
                  )}
                </span>
              </label>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 bg-amber-400 hover:bg-amber-500 disabled:opacity-60 border-2 border-neutral-900 rounded-2xl font-black text-sm uppercase tracking-wider text-neutral-900 cursor-pointer shadow-[0_4px_0_0_#171717] active:translate-y-0.5 transition-all flex items-center justify-center gap-2 mt-2"
              >
                <span>{isSubmitting ? t('Signing in...', 'جاري الدخول...') : t('Enter Math Arena', 'دخول ساحة الحساب الذهني')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* 2. Create Account Form */}
          {authMode === 'register' && (
            <form onSubmit={handleStudentRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-black uppercase text-neutral-700 mb-1">
                  {t('Player Nickname:', 'اسم اللاعب:')}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder={t('e.g. Math Ace Omar', 'مثال: عمر بطل الحساب')}
                    className="w-full pl-10 pr-4 py-3 bg-neutral-50 focus:bg-white border-2 border-neutral-900 rounded-2xl font-bold text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-400 shadow-xs transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-neutral-700 mb-1">
                  {t('Email Address:', 'البريد الإلكتروني:')}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@kidscenter.com"
                    dir="ltr"
                    className="w-full pl-10 pr-4 py-3 bg-neutral-50 focus:bg-white border-2 border-neutral-900 rounded-2xl font-bold text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-400 shadow-xs transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-neutral-700 mb-1">
                  {t('Password:', 'كلمة المرور:')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    dir="ltr"
                    className="w-full pl-10 pr-11 py-3 bg-neutral-50 focus:bg-white border-2 border-neutral-900 rounded-2xl font-bold text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-400 shadow-xs transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-3 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-neutral-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                />
                <span>
                  {t(
                    'Save account & keep me logged in automatically on this device',
                    'حفظ الحساب وتذكر بياناتي تلقائياً على هذا الجهاز'
                  )}
                </span>
              </label>

              <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-2xl text-[11px] font-bold text-amber-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  {t(
                    'Start with 450 Bonus Coins! Solve math challenges to unlock your first star player.',
                    'ابدأ برصيد 450 عملة مجانية! حل مسائل الحساب الذهني لفتح أول لاعب لك.'
                  )}
                </span>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 bg-emerald-400 hover:bg-emerald-500 disabled:opacity-60 border-2 border-neutral-900 rounded-2xl font-black text-sm uppercase tracking-wider text-neutral-900 cursor-pointer shadow-[0_4px_0_0_#171717] active:translate-y-0.5 transition-all flex items-center justify-center gap-2 mt-2"
              >
                <span>
                  {isSubmitting
                    ? t('Creating Account...', 'جاري إنشاء الحساب...')
                    : t('Create Account & Start Playing 🚀', 'إنشاء الحساب والبدء باللعب 🚀')}
                </span>
              </button>
            </form>
          )}

          {/* 3. Teacher Access Passcode Form */}
          {authMode === 'teacher' && (
            <form onSubmit={handleTeacherSubmit} className="space-y-4">
              <div className="p-3 bg-neutral-900 text-amber-300 border-2 border-neutral-900 rounded-2xl text-xs font-bold leading-relaxed">
                👨‍🏫{' '}
                <span className="font-black text-white">
                  {t('Private Teacher Portal:', 'بوابة المعلم الخاصة:')}
                </span>{' '}
                {t(
                  'Monitor live student performance, question accuracy, streaks, and award bonus homework tokens.',
                  'تابع أداء الطلاب، الدقة، سلاسل النجاح، وامنحهم عملات مكافأة إضافية.'
                )}
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-neutral-700 mb-1">
                  {t('Secret Teacher Passcode:', 'رمز دخول المعلم السري:')}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5" />
                  <input
                    type={showTeacherPasscode ? 'text' : 'password'}
                    required
                    value={teacherPasscode}
                    onChange={(e) => setTeacherPasscode(e.target.value)}
                    placeholder="••••••••••••"
                    dir="ltr"
                    autoComplete="off"
                    className="w-full pl-10 pr-11 py-3 bg-neutral-50 focus:bg-white border-2 border-neutral-900 rounded-2xl font-mono font-bold text-base text-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-400 shadow-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowTeacherPasscode((v) => !v)}
                    className="absolute right-3.5 top-3 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                    aria-label={showTeacherPasscode ? 'Hide passcode' : 'Show passcode'}
                  >
                    {showTeacherPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-60 text-amber-400 border-2 border-neutral-900 rounded-2xl font-black text-sm uppercase tracking-wider cursor-pointer shadow-[0_4px_0_0_#171717] active:translate-y-0.5 transition-all flex items-center justify-center gap-2 mt-2"
              >
                <span>
                  {isSubmitting
                    ? t('Verifying...', 'جاري التحقق...')
                    : t('Access Teacher Dashboard', 'دخول لوحة المعلم')}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* Quick Guest Start Divider */}
          <div className="pt-2 border-t border-neutral-200">
            <button
              type="button"
              onClick={handleGuestQuickStart}
              className="w-full py-2.5 bg-neutral-100 hover:bg-neutral-200 border-2 border-neutral-900 rounded-2xl text-xs font-black text-neutral-800 cursor-pointer transition-all flex items-center justify-center gap-1.5"
            >
              <span>🎮 {t('Quick Demo Access (Guest Mode)', 'دخول تجريبي سريع (ضيف)')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
