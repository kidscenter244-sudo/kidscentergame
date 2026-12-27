import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { Award, Calendar, Check, Copy, Eye, EyeOff, KeyRound, Lock, Mail, ShieldAlert, ShieldCheck } from 'lucide-react';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { sounds } from '../utils/audio';

export const StatsHistoryView: React.FC = () => {
  const {
    user,
    isAuthenticated,
    getMySavedPassword,
    saveMyLocalPassword,
    changeMyPassword,
    openAuthModal
  } = useAuth();
  const { t } = useLanguage();

  const [showPassword, setShowPassword] = useState(false);
  const [copiedPass, setCopiedPass] = useState(false);
  const [savedPass, setSavedPass] = useState('');
  const [isEditingPass, setIsEditingPass] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [passBusy, setPassBusy] = useState(false);
  const [passMsg, setPassMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setSavedPass(getMySavedPassword());
    setShowPassword(false);
    setPassMsg(null);
    setIsEditingPass(false);
    setNewPasswordInput('');
  }, [user?.email, getMySavedPassword]);

  const totalSolved = user?.stats.totalSolved || 0;
  const totalCorrect = user?.stats.totalCorrect || 0;
  const accuracy = totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 100) : 0;
  const totalCoins = user?.stats.totalCoinsEarned || 0;
  const bestStreak = user?.stats.bestStreak || 0;
  const dailyStreak = user?.stats.dailyStreak || 1;
  const unlockedCharsCount = user?.unlockedCharacters?.length || 0;

  const equippedChar = CHARACTERS.find((c) => c.id === user?.equippedCharacterId);

  const handleCopyPassword = () => {
    if (!savedPass) return;
    sounds.playKeyClick();
    navigator.clipboard.writeText(savedPass).then(() => {
      setCopiedPass(true);
      setTimeout(() => setCopiedPass(false), 1800);
    });
  };

  const handleSaveExistingLocalPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPasswordInput.trim()) return;
    sounds.playKeyClick();
    saveMyLocalPassword(newPasswordInput);
    setSavedPass(newPasswordInput);
    setNewPasswordInput('');
    setIsEditingPass(false);
    setPassMsg({
      ok: true,
      text: t('Password saved privately on this device for your profile.', 'تم حفظ كلمة المرور في بروفايلك الخاص على هذا الجهاز.')
    });
    sounds.playCorrect();
  };

  const handleChangeAccountPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passBusy) return;
    sounds.playKeyClick();
    setPassBusy(true);
    setPassMsg(null);
    try {
      const res = await changeMyPassword(newPasswordInput);
      setPassMsg({ ok: res.success, text: res.message });
      if (res.success) {
        setSavedPass(newPasswordInput);
        setNewPasswordInput('');
        setIsEditingPass(false);
        sounds.playUnlock();
      } else {
        sounds.playWrong();
      }
    } finally {
      setPassBusy(false);
    }
  };

  const badges = [
    {
      id: 'first-step',
      name: t('First Math Step', 'الخطوة الأولى'),
      desc: t('Solve your first mental math problem', 'حل أول مسألة حساب ذهني'),
      achieved: totalSolved >= 1,
      icon: '🌱'
    },
    {
      id: 'century',
      name: t('Century Club', 'نادي المئة'),
      desc: t('Solve 100 mental arithmetic problems', 'حل 100 مسألة حساب ذهني'),
      achieved: totalSolved >= 100,
      icon: '💯'
    },
    {
      id: 'sharp-aim',
      name: t('Sharpshooter', 'القناص الدقيق'),
      desc: t('Achieve 90%+ overall accuracy', 'تحقيق دقة 90% فأكثر'),
      achieved: totalSolved >= 20 && accuracy >= 90,
      icon: '🎯'
    },
    {
      id: 'fire-streak',
      name: t('Fire Streak', 'سلسلة الإجابات'),
      desc: t('Get 10 consecutive correct answers in a row', '10 إجابات صحيحة متتالية'),
      achieved: bestStreak >= 10,
      icon: '⚡'
    },
    {
      id: 'daily-habit',
      name: t('Daily Champion', 'بطل كل يوم'),
      desc: t('Visit & play 7 days in a row', 'الدخول واللعب 7 أيام متتالية'),
      achieved: dailyStreak >= 7,
      icon: '🔥'
    },
    {
      id: 'gold-tycoon',
      name: t('Math Tycoon', 'ثري الرياضيات'),
      desc: t('Earn 3,000 career coins', 'جمع 3,000 عملة ذهبية'),
      achieved: totalCoins >= 3000,
      icon: '👑'
    }
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-300">
      {/* Hero Stats Card */}
      <div className="bg-white dark:bg-slate-900 border-2 border-neutral-900 dark:border-slate-700 rounded-3xl p-6 shadow-[0_8px_0_0_#171717]">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b-2 border-neutral-200 dark:border-slate-700 pb-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl border-3 border-neutral-900 shadow-[0_4px_0_0_#171717] overflow-hidden shrink-0 relative bg-neutral-900 flex items-center justify-center">
              {equippedChar ? (
                <>
                  <img
                    src={getPlayerPhotoUrl(equippedChar)}
                    alt={equippedChar.name}
                    className="w-full h-full object-cover object-top"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = '/images/players/kane-9.jpg';
                    }}
                  />
                  <span className="absolute bottom-0 right-0 bg-neutral-900/90 text-amber-300 font-mono text-[9px] font-black px-1 rounded-tl">
                    #{equippedChar.jerseyNumber || '★'}
                  </span>
                </>
              ) : (
                <span className="text-3xl">⚽</span>
              )}
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-neutral-500 dark:text-slate-400 block">
                {t('Player Profile', 'ملف اللاعب')}
              </span>
              <h2 className="text-2xl font-black text-neutral-900 dark:text-white">
                {user?.nickname || t('Math Champion', 'بطل الرياضيات')}
              </h2>
              <span className="text-xs font-bold text-neutral-600 dark:text-slate-300">
                {equippedChar
                  ? `${t('Active Hero:', 'اللاعب المجهز:')} ${equippedChar.name}`
                  : t('No player equipped yet — unlock your first star!', 'لا يوجد لاعب مجهز بعد — افتح أول لاعب لك!')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="px-4 py-2 bg-amber-100 dark:bg-amber-950/60 border-2 border-neutral-900 dark:border-amber-400/60 rounded-2xl shadow-[0_3px_0_0_#171717] flex items-center gap-1.5 font-mono tabular-nums font-black text-neutral-900 dark:text-amber-200" dir="ltr">
              <span className="text-lg">🪙</span>
              <span className="text-base">{user?.coins.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* XP / Level & 1v1 Record Strip */}
        {(() => {
          const xpTotal = totalSolved * 15 + Math.floor(totalCoins / 10);
          const level = Math.max(1, Math.floor(xpTotal / 500) + 1);
          const xpInLevel = xpTotal % 500;
          const xpPct = Math.min(100, Math.round((xpInLevel / 500) * 100));
          const dWins = user?.stats.duelWins || 0;
          const dLosses = user?.stats.duelLosses || 0;
          const dTotal = dWins + dLosses;
          const winRate = dTotal > 0 ? Math.round((dWins / dTotal) * 100) : 0;
          return (
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-600 dark:text-slate-300">{t(`Level ${level} Progress`, `تقدم المستوى ${level}`)}</span>
                  <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400" dir="ltr">{xpInLevel}/500 XP</span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 rounded-full transition-all" style={{ width: `${xpPct}%` }} />
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">{t('1v1 Competition Record', 'سجل منافسات 1 ضد 1')}</span>
                  <span className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white" dir="ltr">{dWins}W – {dLosses}L</span>
                </div>
                <span className="font-mono tabular-nums text-sm font-bold text-sky-600 dark:text-sky-400" dir="ltr">
                  {dTotal > 0 ? `${winRate}% WR` : '—'}
                </span>
              </div>
            </div>
          );
        })()}

        {/* 5 Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-6">
          <div className="p-4 bg-neutral-50 dark:bg-slate-800 border-2 border-neutral-900 dark:border-slate-700 rounded-2xl shadow-[0_3px_0_0_#171717] text-center">
            <span className="text-[10px] font-black uppercase text-neutral-500 dark:text-slate-400 block">
              {t('Problems Solved', 'المسائل المحلولة')}
            </span>
            <span className="font-mono text-2xl font-black text-neutral-900 dark:text-white">{totalSolved}</span>
          </div>

          <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border-2 border-neutral-900 dark:border-emerald-700/60 rounded-2xl shadow-[0_3px_0_0_#171717] text-center">
            <span className="text-[10px] font-black uppercase text-neutral-500 dark:text-emerald-300 block">
              {t('Accuracy', 'الدقة')}
            </span>
            <span className="font-mono text-2xl font-black text-emerald-700 dark:text-emerald-300">{accuracy}%</span>
          </div>

          <div className="p-4 bg-orange-50 dark:bg-orange-950/40 border-2 border-neutral-900 dark:border-orange-700/60 rounded-2xl shadow-[0_3px_0_0_#171717] text-center">
            <span className="text-[10px] font-black uppercase text-neutral-500 dark:text-orange-300 block">
              {t('Daily Streak', 'الاستريك اليومي')}
            </span>
            <span className="font-mono text-2xl font-black text-orange-700 dark:text-orange-300" dir="ltr">
              {dailyStreak}d 🔥
            </span>
          </div>

          <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border-2 border-neutral-900 dark:border-rose-700/60 rounded-2xl shadow-[0_3px_0_0_#171717] text-center">
            <span className="text-[10px] font-black uppercase text-neutral-500 dark:text-rose-300 block">
              {t('Answer Streak', 'سلسلة الإجابات')}
            </span>
            <span className="font-mono text-2xl font-black text-rose-700 dark:text-rose-300" dir="ltr">
              {bestStreak}x ⚡
            </span>
          </div>

          <div className="p-4 bg-sky-50 dark:bg-sky-950/40 border-2 border-neutral-900 dark:border-sky-700/60 rounded-2xl shadow-[0_3px_0_0_#171717] text-center col-span-2 md:col-span-1">
            <span className="text-[10px] font-black uppercase text-neutral-500 dark:text-sky-300 block">
              {t('Stars Owned', 'النجوم المملوكة')}
            </span>
            <span className="font-mono text-2xl font-black text-sky-700 dark:text-sky-300" dir="ltr">
              {unlockedCharsCount} / {CHARACTERS.length}
            </span>
          </div>
        </div>
      </div>

      {/* Private Account & Password Card (Strictly visible ONLY to the logged-in account owner) */}
      <div className="bg-white dark:bg-slate-900 border-2 border-neutral-900 dark:border-slate-700 rounded-3xl p-6 shadow-[0_8px_0_0_#171717] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h3 className="font-black text-lg text-neutral-900 dark:text-white">
              {t('My Private Account & Password', 'بيانات حسابي وكلمة المرور')}
            </h3>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border border-emerald-500/60 rounded-xl text-[11px] font-black">
            <Lock className="w-3.5 h-3.5" />
            <span>{t('Private — Only you can see this', 'خاص بك فقط — لا يراه أي لاعب آخر')}</span>
          </span>
        </div>

        {!isAuthenticated || !user || user.role !== 'student' ? (
          <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border-2 border-neutral-900 dark:border-amber-500/50 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="text-xs font-bold text-amber-950 dark:text-amber-100">
              {t(
                'You are currently playing in Guest Mode. Create or sign in to a real account so your coins & password are saved automatically.',
                'أنت تلعب الآن في وضع الضيف. سجّل الدخول أو أنشئ حساباً حقيقياً ليتم حفظ عملاتك وكلمة مرورك تلقائياً.'
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                openAuthModal();
              }}
              className="px-4 py-2 bg-amber-400 hover:bg-amber-500 text-neutral-950 border-2 border-neutral-900 rounded-xl font-black text-xs cursor-pointer shrink-0"
            >
              {t('Sign In / Save Account', 'تسجيل الدخول / حفظ حساب')}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Email */}
              <div className="p-3.5 bg-neutral-50 dark:bg-slate-800 border-2 border-neutral-900 dark:border-slate-700 rounded-2xl">
                <span className="text-[10px] font-black uppercase text-neutral-500 dark:text-slate-400 flex items-center gap-1 mb-1">
                  <Mail className="w-3.5 h-3.5" />
                  <span>{t('Account Email', 'البريد الإلكتروني للحساب')}</span>
                </span>
                <p className="font-mono font-black text-sm text-neutral-900 dark:text-white truncate" dir="ltr">
                  {user.email}
                </p>
              </div>

              {/* Password */}
              <div className="p-3.5 bg-neutral-50 dark:bg-slate-800 border-2 border-neutral-900 dark:border-slate-700 rounded-2xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase text-neutral-500 dark:text-slate-400 flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>{t('Your Password (Only Visible to You)', 'كلمة المرور الخاصة بك (تظهر لك وحدك)')}</span>
                  </span>
                </div>

                {savedPass ? (
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="font-mono font-black text-sm text-neutral-900 dark:text-amber-300 tracking-wide truncate"
                      dir="ltr"
                    >
                      {showPassword ? savedPass : '•'.repeat(Math.min(12, Math.max(8, savedPass.length)))}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          sounds.playKeyClick();
                          setShowPassword((v) => !v);
                        }}
                        className="px-2.5 py-1.5 bg-white dark:bg-slate-700 hover:bg-neutral-100 dark:hover:bg-slate-600 border-2 border-neutral-900 dark:border-slate-500 rounded-xl text-xs font-black text-neutral-900 dark:text-white flex items-center gap-1 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{showPassword ? t('Hide', 'إخفاء') : t('Show', 'إظهار')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyPassword}
                        className="px-2.5 py-1.5 bg-amber-400 hover:bg-amber-500 border-2 border-neutral-900 rounded-xl text-xs font-black text-neutral-950 flex items-center gap-1 cursor-pointer"
                      >
                        {copiedPass ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedPass ? t('Copied', 'نُسخت') : t('Copy', 'نسخ')}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>
                      {t(
                        'Not saved on this browser yet — click below to save or update your password.',
                        'غير محفوظة على هذا المتصفح بعد — اضغط بالأسفل لحفظها أو تغييرها.'
                      )}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {passMsg && (
              <div
                className={`p-3 rounded-xl border-2 border-neutral-900 text-xs font-black ${
                  passMsg.ok ? 'bg-emerald-100 text-emerald-950' : 'bg-rose-100 text-rose-950'
                }`}
              >
                {passMsg.text}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-bold text-neutral-500 dark:text-slate-400">
                {t(
                  'Your account stays saved automatically on this device so you do not have to re-enter your email & password.',
                  'حسابك محفوظ تلقائياً على هذا الجهاز حتى لا تضطر لإدخال الإيميل والباسورد في كل مرة.'
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  sounds.playKeyClick();
                  setIsEditingPass((v) => !v);
                  setPassMsg(null);
                  setNewPasswordInput('');
                }}
                className="px-3.5 py-2 bg-neutral-900 dark:bg-amber-400 hover:bg-neutral-800 dark:hover:bg-amber-300 text-white dark:text-neutral-950 border-2 border-neutral-900 rounded-xl font-black text-xs cursor-pointer"
              >
                {isEditingPass
                  ? t('Cancel', 'إلغاء')
                  : savedPass
                  ? t('Change Password', 'تغيير كلمة المرور')
                  : t('Save / Set Password', 'حفظ / تعيين كلمة المرور')}
              </button>
            </div>

            {isEditingPass && (
              <form
                onSubmit={savedPass ? handleChangeAccountPassword : handleSaveExistingLocalPassword}
                className="p-4 bg-neutral-50 dark:bg-slate-800 border-2 border-neutral-900 dark:border-slate-700 rounded-2xl space-y-3"
              >
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    required
                    minLength={6}
                    dir="ltr"
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    placeholder={
                      savedPass
                        ? t('Enter new password (min 6 chars)...', 'اكتب كلمة المرور الجديدة (6 أحرف على الأقل)...')
                        : t('Enter your password to store privately on this device...', 'اكتب كلمة مرورك لحفظها في بروفايلك...')
                    }
                    className="flex-1 px-3 py-2.5 bg-white dark:bg-slate-900 border-2 border-neutral-900 dark:border-slate-600 rounded-xl font-mono font-bold text-sm text-neutral-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={passBusy}
                    className="px-4 py-2.5 bg-emerald-400 hover:bg-emerald-500 text-neutral-950 border-2 border-neutral-900 rounded-xl font-black text-xs cursor-pointer shrink-0"
                  >
                    {passBusy
                      ? t('Saving...', 'جاري الحفظ...')
                      : savedPass
                      ? t('Update Password', 'تحديث كلمة المرور')
                      : t('Save in My Profile', 'حفظ في بروفايلي')}
                  </button>
                  {!savedPass && (
                    <button
                      type="button"
                      disabled={passBusy || newPasswordInput.length < 6}
                      onClick={(e) => void handleChangeAccountPassword(e as unknown as React.FormEvent)}
                      className="px-4 py-2.5 bg-amber-400 hover:bg-amber-500 disabled:opacity-50 text-neutral-950 border-2 border-neutral-900 rounded-xl font-black text-xs cursor-pointer shrink-0"
                    >
                      {t('Set as New Password', 'تعيين ككلمة مرور جديدة')}
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Badges / Achievements */}
      <div className="bg-white dark:bg-slate-900 border-2 border-neutral-900 dark:border-slate-700 rounded-3xl p-6 shadow-[0_8px_0_0_#171717] space-y-4">
        <div className="flex items-center gap-2">
          <Award className="w-5 h-5 text-amber-500" />
          <h3 className="font-black text-lg text-neutral-900 dark:text-white">{t('Trophy Case & Badges', 'الأوسمة والإنجازات')}</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {badges.map((b) => (
            <div
              key={b.id}
              className={`p-3.5 rounded-2xl border-2 border-neutral-900 dark:border-slate-700 flex items-center gap-3 transition-all ${
                b.achieved
                  ? 'bg-amber-50 dark:bg-amber-950/40 shadow-[0_3px_0_0_#171717]'
                  : 'bg-neutral-100 dark:bg-slate-800/60 opacity-60 border-neutral-400'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-neutral-900 flex items-center justify-center text-xl shadow-xs">
                {b.icon}
              </div>
              <div>
                <h4 className="font-black text-xs text-neutral-900 dark:text-white flex items-center gap-1.5">
                  <span>{b.name}</span>
                  {b.achieved && <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-extrabold uppercase">✓</span>}
                </h4>
                <p className="text-[10px] font-semibold text-neutral-600 dark:text-slate-300 leading-tight mt-0.5">{b.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Match History */}
      <div className="bg-white dark:bg-slate-900 border-2 border-neutral-900 dark:border-slate-700 rounded-3xl p-6 shadow-[0_8px_0_0_#171717] space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-neutral-700 dark:text-slate-300" />
            <h3 className="font-black text-lg text-neutral-900 dark:text-white">{t('Recent Training Sessions', 'أحدث التحديات')}</h3>
          </div>
          <span className="text-xs font-bold text-neutral-500 dark:text-slate-400">
            {t(`Last ${user?.history.length || 0} matches`, `آخر ${user?.history.length || 0} جولات`)}
          </span>
        </div>

        {!user?.history || user.history.length === 0 ? (
          <div className="text-center py-10 bg-neutral-50 dark:bg-slate-800 rounded-2xl border border-neutral-200 dark:border-slate-700">
            <p className="font-bold text-xs text-neutral-500 dark:text-slate-400">
              {t(
                'No recent match history yet. Go to Math Arena and complete your first challenge!',
                'لا توجد جولات سابقة بعد. اذهب إلى الساحة وأكمل أول تحدي!'
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {user.history.map((sess) => (
              <div
                key={sess.id}
                className="p-3 bg-neutral-50 dark:bg-slate-800 border-2 border-neutral-900 dark:border-slate-700 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs font-bold"
              >
                <div>
                  <span className="font-black text-neutral-900 dark:text-white block">{sess.categoryTitle}</span>
                  <span className="text-[11px] font-medium text-neutral-500 dark:text-slate-400">
                    {sess.date} • {sess.timeSpentSeconds}s ({sess.averageTimePerQuestion}s / Q)
                  </span>
                </div>

                <div className="flex items-center gap-4 font-mono" dir="ltr">
                  <span className="text-emerald-700 dark:text-emerald-400 font-black">
                    {sess.correctAnswers} / {sess.totalQuestions} ({sess.accuracy}%)
                  </span>
                  <span className="text-amber-700 dark:text-amber-300 font-black bg-amber-100 dark:bg-amber-950/60 px-2 py-1 rounded-lg border border-neutral-900">
                    🪙 +{sess.coinsEarned}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
