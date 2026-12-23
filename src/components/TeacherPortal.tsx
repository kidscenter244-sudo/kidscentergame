import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { sounds } from '../utils/audio';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { Eye, EyeOff, RefreshCw, Search, Pencil, Trash2, Coins, AlertTriangle, X } from 'lucide-react';
import confetti from 'canvas-confetti';
import type { StudentRosterRecord } from '../types';

export const TeacherPortal: React.FC = () => {
  const {
    isTeacher,
    teacherLogin,
    studentRoster,
    awardStudentCoins,
    setStudentCoins,
    deleteStudentAccount,
    refreshStudentRoster
  } = useAuth();
  const { t } = useLanguage();

  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterTrack, setFilterTrack] = useState<'all' | 'high' | 'needs-practice'>('all');
  const [bonusAmount] = useState(100);
  const [rewardMsg, setRewardMsg] = useState('');
  const [actionError, setActionError] = useState('');

  // Edit Coins modal state
  const [editingStudent, setEditingStudent] = useState<StudentRosterRecord | null>(null);
  const [editCoinsValue, setEditCoinsValue] = useState<string>('0');
  const [isSavingCoins, setIsSavingCoins] = useState(false);

  // Delete Student modal state
  const [deletingStudent, setDeletingStudent] = useState<StudentRosterRecord | null>(null);
  const [isDeletingStudent, setIsDeletingStudent] = useState(false);

  useEffect(() => {
    if (!isTeacher) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshStudentRoster().catch(() => undefined);
      }
    }, 30000);
    return () => window.clearInterval(timer);
  }, [isTeacher, refreshStudentRoster]);

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    sounds.playKeyClick();
    setIsSubmitting(true);
    try {
      const res = await teacherLogin(passcode);
      if (!res.success) {
        setLoginError(res.message);
        sounds.playWrong();
      } else {
        setLoginError('');
        sounds.playUnlock();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const showToast = (msg: string, isErr = false) => {
    if (isErr) {
      setActionError(msg);
      setRewardMsg('');
      setTimeout(() => setActionError(''), 6000);
    } else {
      setRewardMsg(msg);
      setActionError('');
      setTimeout(() => setRewardMsg(''), 4000);
    }
  };

  const handleAwardCoins = async (studentId: string) => {
    sounds.playKeyClick();
    try {
      await awardStudentCoins(studentId, bonusAmount);
      sounds.playCoin();
      showToast(
        t(
          `Awarded +${bonusAmount} 🪙 coins to student!`,
          `تم منح +${bonusAmount} 🪙 عملة للطالب!`
        )
      );
      try {
        confetti({ particleCount: 40, spread: 50, origin: { y: 0.6 } });
      } catch {}
    } catch (error: any) {
      showToast(error?.message || t('Could not save the reward. Please try again.', 'تعذر حفظ المكافأة.'), true);
    }
  };

  const openEditCoins = (student: StudentRosterRecord) => {
    sounds.playKeyClick();
    setActionError('');
    setEditingStudent(student);
    setEditCoinsValue(String(Math.max(0, Math.floor(student.coins || 0))));
  };

  const handleSaveEditedCoins = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent || isSavingCoins) return;
    const parsed = Math.max(0, Math.min(2000000000, Math.floor(Number(editCoinsValue) || 0)));
    setIsSavingCoins(true);
    try {
      const updated = await setStudentCoins(editingStudent.id, parsed);
      sounds.playCoin();
      showToast(
        t(
          `Updated ${editingStudent.name}'s coins to ${updated.toLocaleString()} 🪙 in Supabase!`,
          `تم تحديث رصيد ${editingStudent.name} إلى ${updated.toLocaleString()} 🪙 في سوبابيس!`
        )
      );
      setEditingStudent(null);
    } catch (error: any) {
      sounds.playWrong();
      showToast(
        error?.message || t('Could not update coins in Supabase.', 'تعذر تعديل الكوينز في سوبابيس.'),
        true
      );
    } finally {
      setIsSavingCoins(false);
    }
  };

  const confirmDeleteStudent = async () => {
    if (!deletingStudent || isDeletingStudent) return;
    setIsDeletingStudent(true);
    try {
      const deletedName = deletingStudent.name;
      await deleteStudentAccount(deletingStudent.id, deletingStudent.email);
      sounds.playWrong();
      showToast(
        t(
          `Deleted ${deletedName}'s account permanently from Supabase!`,
          `تم حذف حساب الطالب ${deletedName} نهائياً من سوبابيس!`
        )
      );
      setDeletingStudent(null);
    } catch (error: any) {
      sounds.playWrong();
      showToast(
        error?.message || t('Could not delete student account.', 'تعذر حذف حساب الطالب من سوبابيس.'),
        true
      );
    } finally {
      setIsDeletingStudent(false);
    }
  };

  const filteredStudents = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return studentRoster.filter((s) => {
      const matchesSearch = s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (filterTrack === 'high') return s.accuracy >= 90;
      if (filterTrack === 'needs-practice') return s.accuracy < 90;
      return true;
    });
  }, [studentRoster, searchTerm, filterTrack]);

  const { totalClassSolved, avgAccuracy, totalCoinsDistributed } = useMemo(() => {
    const solved = studentRoster.reduce((acc, curr) => acc + curr.totalSolved, 0);
    const acc =
      studentRoster.length > 0
        ? Math.round(studentRoster.reduce((sum, curr) => sum + curr.accuracy, 0) / studentRoster.length)
        : 100;
    const coins = studentRoster.reduce((sum, curr) => sum + curr.coins, 0);
    return { totalClassSolved: solved, avgAccuracy: acc, totalCoinsDistributed: coins };
  }, [studentRoster]);

  if (!isTeacher) {
    return (
      <div className="max-w-md mx-auto my-12 bg-white border-3 border-neutral-900 rounded-3xl p-8 shadow-[0_10px_0_0_#171717] animate-in zoom-in-95 duration-200">
        <div className="text-center space-y-3 mb-6">
          <div className="w-16 h-16 rounded-2xl bg-amber-400 border-2 border-neutral-900 shadow-[0_4px_0_0_#171717] flex items-center justify-center mx-auto text-3xl">
            👨‍🏫
          </div>
          <h2 className="text-2xl font-black text-neutral-900 tracking-tight">
            {t('Teacher Portal Login', 'دخول بوابة المعلم')}
          </h2>
          <p className="text-xs font-semibold text-neutral-600">
            {t(
              "Dedicated portal for math coaches and teachers to monitor all students' arithmetic accuracy, speed, and stats.",
              'بوابة مخصصة للمعلمين لمتابعة دقة الطلاب وسلاسل الدخول والإحصائيات.'
            )}
          </p>
        </div>

        {loginError && (
          <div className="mb-4 p-3 bg-rose-100 border-2 border-neutral-900 text-rose-900 rounded-xl text-xs font-black">
            {loginError}
          </div>
        )}

        <form onSubmit={handleTeacherSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-black uppercase text-neutral-700 mb-1">
              {t('Teacher Access Passcode:', 'رمز دخول المعلم:')}
            </label>
            <div className="relative">
              <input
                type={showPasscode ? 'text' : 'password'}
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="••••••••"
                dir="ltr"
                autoComplete="off"
                className="w-full px-4 pr-11 py-3 bg-neutral-50 border-2 border-neutral-900 rounded-xl font-mono font-bold text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              <button
                type="button"
                onClick={() => setShowPasscode((v) => !v)}
                className="absolute right-3 top-3 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
              >
                {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-60 text-white border-2 border-neutral-900 rounded-xl font-black text-xs uppercase tracking-wider cursor-pointer shadow-[0_4px_0_0_#171717] active:translate-y-0.5 transition-all"
          >
            {isSubmitting
              ? t('Verifying...', 'جاري التحقق...')
              : t('Access Teacher Dashboard →', 'دخول لوحة المعلم ←')}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="bg-white border-2 border-neutral-900 rounded-3xl p-6 sm:p-8 shadow-[0_8px_0_0_#171717] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-400 border-2 border-neutral-900 shadow-[0_3px_0_0_#171717] flex items-center justify-center text-3xl">
            🎓
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 bg-neutral-900 text-white rounded-md text-[10px] font-black uppercase">
                {t('Coach / Teacher Mode', 'وضع المعلم / المدرب')}
              </span>
              <span className="text-xs font-bold text-neutral-500">
                {t('Classroom Live Portal', 'بوابة الفصل المباشرة')}
              </span>
            </div>
            <h2 className="text-2xl font-black text-neutral-900">
              {t('Student Performance & Roster Monitor', 'متابعة أداء وسجلات الطلاب')}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end md:self-center flex-wrap justify-end">
          <button
            type="button"
            onClick={() => {
              sounds.playKeyClick();
              refreshStudentRoster().catch(() => undefined);
            }}
            className="px-3.5 py-2 bg-neutral-100 hover:bg-neutral-200 border-2 border-neutral-900 rounded-xl font-black text-xs text-neutral-900 cursor-pointer flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t('Refresh', 'تحديث')}</span>
          </button>

          {rewardMsg && (
            <div className="px-4 py-2 bg-emerald-100 border-2 border-neutral-900 rounded-xl font-black text-xs text-emerald-950">
              {rewardMsg}
            </div>
          )}

          {actionError && (
            <div className="px-4 py-2 bg-rose-100 border-2 border-neutral-900 rounded-xl font-black text-xs text-rose-950 max-w-md">
              {actionError}
            </div>
          )}
        </div>
      </div>

      {/* Class Metric Highlights */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 bg-white border-2 border-neutral-900 rounded-2xl shadow-[0_3px_0_0_#171717] text-center">
          <span className="text-[10px] font-black uppercase text-neutral-500 block">
            {t('Enrolled Students', 'الطلاب المسجلون')}
          </span>
          <span className="font-mono text-2xl font-black text-neutral-900">
            {studentRoster.length} {t('Active', 'نشط')}
          </span>
        </div>

        <div className="p-4 bg-emerald-50 border-2 border-neutral-900 rounded-2xl shadow-[0_3px_0_0_#171717] text-center">
          <span className="text-[10px] font-black uppercase text-neutral-500 block">
            {t('Class Avg Accuracy', 'متوسط دقة الفصل')}
          </span>
          <span className="font-mono text-2xl font-black text-emerald-700">{avgAccuracy}%</span>
        </div>

        <div className="p-4 bg-sky-50 border-2 border-neutral-900 rounded-2xl shadow-[0_3px_0_0_#171717] text-center">
          <span className="text-[10px] font-black uppercase text-neutral-500 block">
            {t('Problems Solved', 'المسائل المحلولة')}
          </span>
          <span className="font-mono text-2xl font-black text-sky-700">
            {totalClassSolved.toLocaleString()}
          </span>
        </div>

        <div className="p-4 bg-amber-50 border-2 border-neutral-900 rounded-2xl shadow-[0_3px_0_0_#171717] text-center">
          <span className="text-[10px] font-black uppercase text-neutral-500 block">
            {t('Class Coins Earned', 'إجمالي عملات الفصل')}
          </span>
          <span className="font-mono text-2xl font-black text-amber-700" dir="ltr">
            🪙 {totalCoinsDistributed.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Roster Controls: Search & Filter */}
      <div className="bg-white border-2 border-neutral-900 rounded-3xl p-6 shadow-[0_8px_0_0_#171717] space-y-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t('Search student by name or email...', 'ابحث عن طالب بالاسم أو البريد...')}
              className="w-full pl-9 pr-3 py-2 bg-neutral-50 border-2 border-neutral-900 rounded-xl font-bold text-xs text-neutral-950 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-neutral-100 p-1 rounded-xl border border-neutral-300 w-full sm:w-auto justify-between sm:justify-end">
            <button
              onClick={() => {
                sounds.playKeyClick();
                setFilterTrack('all');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                filterTrack === 'all' ? 'bg-neutral-900 text-white' : 'text-neutral-700'
              }`}
            >
              {t(`All (${studentRoster.length})`, `الكل (${studentRoster.length})`)}
            </button>
            <button
              onClick={() => {
                sounds.playKeyClick();
                setFilterTrack('high');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                filterTrack === 'high' ? 'bg-emerald-600 text-white' : 'text-neutral-700'
              }`}
            >
              {t('Top (90%+)', 'متفوق (90%+)')}
            </button>
            <button
              onClick={() => {
                sounds.playKeyClick();
                setFilterTrack('needs-practice');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                filterTrack === 'needs-practice' ? 'bg-rose-600 text-white' : 'text-neutral-700'
              }`}
            >
              {t('Needs Practice', 'يحتاج تدريب')}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-bold border-collapse">
            <thead>
              <tr className="border-b-2 border-neutral-900 bg-neutral-100 text-[11px] font-black uppercase text-neutral-600">
                <th className="py-3 px-3">{t('Student', 'الطالب')}</th>
                <th className="py-3 px-3">{t('Active Star', 'اللاعب النشط')}</th>
                <th className="py-3 px-3">{t('Daily Streak', 'الاستريك اليومي')}</th>
                <th className="py-3 px-3">{t('Accuracy', 'الدقة')}</th>
                <th className="py-3 px-3">{t('Solved / Correct', 'المحلول / الصحيح')}</th>
                <th className="py-3 px-3">{t('Answer Streak', 'سلسلة الإجابات')}</th>
                <th className="py-3 px-3">{t('Coins', 'العملات')}</th>
                <th className="py-3 px-3 text-right">{t('Teacher Actions', 'تحكم المعلم')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-neutral-500 font-bold">
                    {t(
                      'No registered students found yet. Once students register and practice math questions, their stats will appear here automatically!',
                      'لا يوجد طلاب مسجلون بعد. بمجرد تسجيل الطلاب وحل المسائل ستظهر إحصائياتهم هنا!'
                    )}
                  </td>
                </tr>
              ) : (
                filteredStudents.map((std) => {
                  const char = CHARACTERS.find((c) => c.id === std.equippedCharacterId);
                  return (
                    <tr key={std.id} className="hover:bg-amber-50/50 transition-colors">
                      <td className="py-3 px-3">
                        <div>
                          <span className="font-black text-neutral-900 block text-sm">{std.name}</span>
                          <span className="text-[10px] text-neutral-500 font-medium">
                            {std.email} • {t('Active Player', 'لاعب نشط')}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg border border-neutral-900 overflow-hidden shrink-0 bg-neutral-900 flex items-center justify-center">
                            {char ? (
                              <img
                                src={getPlayerPhotoUrl(char)}
                                alt={char.name}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover object-top"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src = '/images/players/kane-9.jpg';
                                }}
                              />
                            ) : (
                              <span className="text-xs">⚽</span>
                            )}
                          </div>
                          <span className="font-black text-neutral-800">
                            {char?.name || t('No player equipped', 'بدون لاعب')}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono font-black text-orange-700" dir="ltr">
                        🔥 {std.dailyStreak ?? 0} {t('d', 'ي')}
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={`px-2.5 py-1 rounded-lg border font-mono font-black ${
                            std.accuracy >= 95
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-400'
                              : std.accuracy >= 88
                              ? 'bg-sky-100 text-sky-800 border-sky-400'
                              : 'bg-rose-100 text-rose-800 border-rose-400'
                          }`}
                        >
                          {std.accuracy}%
                        </span>
                      </td>

                      <td className="py-3 px-3 font-mono" dir="ltr">
                        <span className="text-neutral-900">{std.totalCorrect}</span>
                        <span className="text-neutral-400"> / {std.totalSolved}</span>
                      </td>

                      <td className="py-3 px-3 font-mono text-rose-600 font-black" dir="ltr">
                        {std.bestStreak}x ⚡
                      </td>

                      <td className="py-3 px-3 font-mono font-black text-amber-700" dir="ltr">
                        🪙 {std.coins.toLocaleString()}
                      </td>

                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleAwardCoins(std.id)}
                            className="px-2.5 py-1.5 bg-amber-300 hover:bg-amber-400 border border-neutral-900 rounded-xl text-[11px] font-black text-neutral-900 cursor-pointer shadow-xs active:translate-y-0.5 inline-flex items-center gap-1"
                            title={t('Award 100 bonus coins', 'منح 100 عملة مكافأة')}
                          >
                            <span>+100 🪙</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditCoins(std)}
                            className="px-2.5 py-1.5 bg-sky-200 hover:bg-sky-300 border border-neutral-900 rounded-xl text-[11px] font-black text-neutral-900 cursor-pointer shadow-xs active:translate-y-0.5 inline-flex items-center gap-1"
                            title={t('Edit student coins directly in Supabase', 'تعديل كوينات الطالب في سوبابيس')}
                          >
                            <Pencil className="w-3 h-3" />
                            <span>{t('Edit Coins', 'تعديل الكوينز')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              sounds.playKeyClick();
                              setActionError('');
                              setDeletingStudent(std);
                            }}
                            className="px-2.5 py-1.5 bg-rose-500 hover:bg-rose-600 border border-neutral-900 rounded-xl text-[11px] font-black text-white cursor-pointer shadow-xs active:translate-y-0.5 inline-flex items-center gap-1"
                            title={t('Delete student account permanently from Supabase', 'حذف حساب الطالب نهائياً من سوبابيس')}
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{t('Delete', 'حذف')}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* EDIT STUDENT COINS MODAL */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-neutral-950/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border-3 border-neutral-900 rounded-3xl shadow-[0_10px_0_0_#171717] overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="bg-neutral-900 text-white p-4 flex items-center justify-between border-b-2 border-neutral-900">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-400 text-neutral-900 flex items-center justify-center">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase text-amber-300 block">
                    {t('Update Student Balance', 'تعديل رصيد الطالب')}
                  </span>
                  <h3 className="text-base font-black leading-tight">{editingStudent.name}</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="w-8 h-8 rounded-xl bg-neutral-800 hover:bg-neutral-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedCoins} className="p-5 space-y-4">
              <div className="p-3 bg-amber-50 border-2 border-amber-300 rounded-2xl text-xs font-bold text-neutral-800 flex items-center justify-between">
                <span>{t('Current Balance:', 'الرصيد الحالي:')}</span>
                <span className="font-mono font-black text-amber-900 text-sm" dir="ltr">
                  🪙 {editingStudent.coins.toLocaleString()}
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black uppercase text-neutral-800 block">
                  {t('New Exact Coin Balance:', 'الرصيد الجديد بالكوينز:')}
                </label>
                <input
                  type="number"
                  min={0}
                  max={2000000000}
                  step={1}
                  required
                  value={editCoinsValue}
                  onChange={(e) => setEditCoinsValue(e.target.value)}
                  className="w-full px-4 py-3 bg-neutral-50 border-2 border-neutral-900 rounded-2xl font-mono font-black text-xl text-neutral-950 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  dir="ltr"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-black text-neutral-600 block">
                  {t('Quick Adjust:', 'تعديل سريع:')}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[-1000, -500, -100, 100, 500, 1000, 5000].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() => {
                        sounds.playKeyClick();
                        const current = Math.floor(Number(editCoinsValue) || 0);
                        const next = Math.max(0, Math.min(2000000000, current + delta));
                        setEditCoinsValue(String(next));
                      }}
                      className={`px-2.5 py-1.5 rounded-xl border-2 border-neutral-900 text-xs font-mono font-black cursor-pointer ${
                        delta < 0
                          ? 'bg-rose-100 hover:bg-rose-200 text-rose-900'
                          : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900'
                      }`}
                      dir="ltr"
                    >
                      {delta > 0 ? `+${delta}` : delta}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      sounds.playKeyClick();
                      setEditCoinsValue('0');
                    }}
                    className="px-2.5 py-1.5 rounded-xl border-2 border-neutral-900 text-xs font-black bg-neutral-200 hover:bg-neutral-300 text-neutral-900 cursor-pointer"
                  >
                    {t('Set 0', 'تصفير')}
                  </button>
                </div>
              </div>

              <p className="text-[11px] font-bold text-neutral-500">
                {t(
                  'Saves directly to Supabase and syncs to the student’s profile.',
                  'يتم الحفظ مباشرة في قاعدة بيانات سوبابيس ويتحدث في حساب الطالب تلقائياً.'
                )}
              </p>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="flex-1 py-2.5 bg-neutral-100 hover:bg-neutral-200 border-2 border-neutral-900 rounded-xl font-black text-xs text-neutral-900 cursor-pointer"
                >
                  {t('Cancel', 'إلغاء')}
                </button>
                <button
                  type="submit"
                  disabled={isSavingCoins}
                  className="flex-[1.5] py-2.5 bg-amber-400 hover:bg-amber-500 disabled:opacity-60 border-2 border-neutral-900 rounded-xl font-black text-xs text-neutral-900 shadow-[0_3px_0_0_#171717] active:translate-y-0.5 cursor-pointer"
                >
                  {isSavingCoins
                    ? t('Saving...', 'جاري الحفظ...')
                    : t('Save Coins to Supabase', 'حفظ الكوينز في سوبابيس')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE STUDENT CONFIRMATION MODAL */}
      {deletingStudent && (
        <div className="fixed inset-0 z-50 bg-neutral-950/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border-3 border-neutral-900 rounded-3xl shadow-[0_10px_0_0_#171717] overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="bg-rose-600 text-white p-4 flex items-center justify-between border-b-2 border-neutral-900">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-neutral-900 text-rose-400 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase text-rose-100 block">
                    {t('Permanent Action', 'حذف نهائي')}
                  </span>
                  <h3 className="text-base font-black leading-tight">
                    {t('Delete Student Account?', 'هل أنت متأكد من حذف حساب الطالب؟')}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeletingStudent(null)}
                className="w-8 h-8 rounded-xl bg-rose-700 hover:bg-rose-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3.5 bg-rose-50 border-2 border-rose-300 rounded-2xl space-y-1">
                <p className="font-black text-sm text-neutral-900">{deletingStudent.name}</p>
                <p className="text-xs font-bold text-neutral-600" dir="ltr">{deletingStudent.email}</p>
                <p className="text-xs font-mono font-black text-amber-800" dir="ltr">
                  🪙 {deletingStudent.coins.toLocaleString()} {t('coins', 'كوين')}
                </p>
              </div>

              <p className="text-xs font-bold text-neutral-700 leading-relaxed">
                {t(
                  'This will permanently remove this student account, their Supabase Auth login, profile, squad, friendships, trades, and duel records. This cannot be undone.',
                  'سيتم حذف حساب الطالب نهائياً من سوبابيس (حساب الدخول + البروفايل + التشكيلة + الصداقات والتبديل + سجل التحديات). لا يمكن التراجع عن هذه الخطوة.'
                )}
              </p>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setDeletingStudent(null)}
                  disabled={isDeletingStudent}
                  className="flex-1 py-2.5 bg-neutral-100 hover:bg-neutral-200 border-2 border-neutral-900 rounded-xl font-black text-xs text-neutral-900 cursor-pointer"
                >
                  {t('Cancel', 'إلغاء')}
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteStudent}
                  disabled={isDeletingStudent}
                  className="flex-[1.5] py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 border-2 border-neutral-900 rounded-xl font-black text-xs text-white shadow-[0_3px_0_0_#171717] active:translate-y-0.5 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {isDeletingStudent
                      ? t('Deleting...', 'جاري الحذف...')
                      : t('Yes, Delete Permanently', 'نعم، احذف الحساب نهائياً')}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
