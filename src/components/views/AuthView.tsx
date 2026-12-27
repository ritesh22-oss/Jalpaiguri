import React, { useState, useRef, useEffect } from 'react';
import {
  ShieldCheck,
  ChevronLeft,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Phone,
  RotateCcw
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNav } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';
import { JPGLogo } from '../common/JPGLogo';
import { TruecallerPhase } from '../../lib/truecallerAuth';

export const AuthView: React.FC = () => {
  const { loginWithGoogle, loginWithTruecaller } = useAuth();
  const { navigate, replaceView } = useNav();
  const { isBengali, language, setLanguage } = useLanguage();

  // Loading & Alert states
  const [loading, setLoading] = useState(false);
  const [tcStatusText, setTcStatusText] = useState('');
  const [canRetryTruecaller, setCanRetryTruecaller] = useState(false);
  const [canRetryGoogle, setCanRetryGoogle] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const tcAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      tcAbortRef.current?.abort();
    };
  }, []);

  // 1. Google Sign-In
  const handleGoogleClick = async () => {
    if (loading) return;
    setLoading(true);
    setCanRetryGoogle(false);
    setCanRetryTruecaller(false);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await loginWithGoogle();
      setLoading(false);

      if (res.success) {
        setSuccessMsg(res.isNewUser ? (isBengali ? 'MYJPG-এ স্বাগতম!' : 'Welcome to MYJPG!') : (isBengali ? 'আবার স্বাগতম!' : 'Welcome back!'));
        setTimeout(() => {
          if (res.isNewUser && !res.isAdmin) {
            replaceView('profile-setup');
          } else {
            replaceView('home');
          }
        }, 500);
      } else {
        if (res.message) {
          setErrorMsg(res.message);
          setCanRetryGoogle(true);
        }
      }
    } catch (err: any) {
      setLoading(false);
      setCanRetryGoogle(true);
      setErrorMsg(isBengali ? 'গুগল সাইন ইন সম্পন্ন করা যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।' : 'Google sign-in could not be completed. Please try again.');
    }
  };

  // 2. Admin Google Sign-In
  const handleAdminGoogleClick = async () => {
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await loginWithGoogle({ asAdmin: true });
      setLoading(false);

      if (res.success) {
        localStorage.setItem('jpg_admin_login_detected', 'true');
        setSuccessMsg(isBengali ? 'অ্যাডমিন ড্যাশবোর্ডে স্বাগতম!' : 'Welcome to Municipal Admin Console!');
        setTimeout(() => {
          replaceView('admin-dashboard');
        }, 300);
      } else {
        // Specifically show the exact message requested by the user, if denied
        if (res.message) {
          if (res.message.toLowerCase().includes('denied')) {
            setErrorMsg('Admin access denied by the developer.');
          } else {
            setErrorMsg(res.message);
          }
        } else {
          setErrorMsg('Admin access denied by the developer.');
        }
      }
    } catch (err: any) {
      setLoading(false);
      setErrorMsg('Admin access denied by the developer.');
    }
  };

  // 3. Truecaller Sign-In
  const handleTruecallerClick = async () => {
    if (loading) return;
    tcAbortRef.current?.abort();
    const controller = new AbortController();
    tcAbortRef.current = controller;

    setLoading(true);
    setCanRetryTruecaller(false);
    setErrorMsg('');
    setSuccessMsg('');
    setTcStatusText(isBengali ? 'ট্রুকলারের সাথে সংযোগ করা হচ্ছে...' : 'Connecting to Truecaller...');

    const onPhase = (phase: TruecallerPhase) => {
      if (phase === 'connecting') {
        setTcStatusText(isBengali ? 'ট্রুকলারের সাথে সংযোগ করা হচ্ছে...' : 'Connecting to Truecaller...');
      } else if (phase === 'waiting') {
        setTcStatusText(isBengali ? 'যাচাইয়ের জন্য অপেক্ষা করা হচ্ছে...' : 'Waiting for verification...');
      } else if (phase === 'verified') {
        setTcStatusText('');
        setSuccessMsg(isBengali ? 'ফোন নম্বর সফলভাবে যাচাই হয়েছে।' : 'Phone number verified successfully.');
      }
    };

    try {
      const res = await loginWithTruecaller({
        lang: isBengali ? 'bn' : 'en',
        onPhase,
        signal: controller.signal,
      });
      setLoading(false);
      setTcStatusText('');

      if (res.success) {
        setSuccessMsg(isBengali ? 'ফোন নম্বর সফলভাবে যাচাই হয়েছে।' : 'Phone number verified successfully.');
        setTimeout(() => {
          replaceView(res.isNewUser ? 'profile-setup' : 'home');
        }, 500);
        return;
      }

      setCanRetryTruecaller(res.code !== 'unavailable');
      if (res.code === 'unavailable') {
        setErrorMsg(isBengali ? 'এই ডিভাইসে ট্রুকলার উপলব্ধ নয়।' : 'Truecaller is unavailable on this device.');
      } else if (res.code === 'cancelled') {
        setErrorMsg(isBengali ? 'ট্রুকলার যাচাইকরণ বাতিল করা হয়েছে।' : 'Truecaller authentication cancelled.');
      } else {
        setErrorMsg(isBengali ? 'যাচাইকরণ ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।' : (res.message || 'Verification failed. Please try again.'));
      }
    } catch {
      setLoading(false);
      setTcStatusText('');
      setCanRetryTruecaller(true);
      setErrorMsg(isBengali ? 'যাচাইকরণ ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।' : 'Verification failed. Please try again.');
    }
  };

  return (
    <div className="w-full min-h-screen bg-[#F8FBFF] dark:bg-[#020617] text-[#11241C] dark:text-white flex flex-col p-6 select-none relative transition-colors overflow-hidden">
      {/* Background Orbs for Depth */}
      <div className="absolute top-[-10%] right-[-10%] w-64 h-64 bg-blue-400/10 dark:bg-blue-600/5 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-[-5%] left-[-5%] w-48 h-48 bg-blue-300/10 dark:bg-blue-500/5 rounded-full blur-2xl pointer-events-none"></div>

      <div className="w-full max-w-lg mx-auto flex-1 flex flex-col justify-between">
      {/* Top Navigation */}
      <div className="w-full flex items-center justify-between mb-8 z-10">
        <button
          onClick={() => navigate('onboarding')}
          className="p-2 -ml-2 text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 active:scale-95 transition-all cursor-pointer rounded-full"
          aria-label="Go Back"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <div className="flex items-center bg-white/50 dark:bg-white/5 backdrop-blur-sm p-1 rounded-full border border-blue-100 dark:border-white/10 shadow-sm">
          <button
            onClick={() => setLanguage(language === 'bn' ? 'en' : 'bn')}
            className="text-[11px] font-bold px-3 py-1 rounded-full text-[#2563EB] dark:text-[#3B82F6] hover:bg-white dark:hover:bg-white/10 transition-all cursor-pointer"
          >
            {language === 'bn' ? 'ENGLISH' : 'বাংলা'}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col items-center justify-center space-y-8 z-10">
        {/* Brand Logo & Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          {/* Transparent Logo without background card or border */}
          <div className="flex flex-col items-center select-none">
            <div className="relative mb-3 flex items-center justify-center">
              <JPGLogo size="xl" showText={false} />
            </div>

            {/* Unified Brand Typography: MY in black, JPG in brand blue */}
            <div className="flex items-center tracking-tight leading-none text-3xl sm:text-4xl font-black font-sans">
              <span className="text-black dark:text-white font-black">
                MY
              </span>
              <span className="text-[#2563EB] dark:text-[#38BDF8] font-black ml-1">
                JPG
              </span>
            </div>

            {/* Subtitle: Your Jalpaiguri Connected */}
            <span className="mt-2 font-extrabold text-[#1D4ED8] dark:text-[#60A5FA] text-[9.5px] sm:text-[10.5px] tracking-[0.24em] uppercase font-sans">
              {isBengali ? 'আপনার জলপাইগুড়ি, সংযুক্ত' : 'Your Jalpaiguri Connected'}
            </span>
          </div>
          
          <div className="space-y-1 px-2 pt-1">
            <p className="text-gray-500 dark:text-gray-400 text-[13px] leading-relaxed max-w-[280px] mx-auto font-medium">
              {isBengali 
                ? 'নির্ভরযোগ্য স্থানীয় পরিষেবা, দোকান, শ্রমিক এবং স্বাস্থ্যসেবার সাথে সরাসরি সংযুক্ত হন।'
                : 'Connect with trusted local services, shops, workers, and healthcare.'}
            </p>
          </div>
        </div>

        {/* Status Alerts */}
        <div className="w-full max-w-sm px-4 space-y-2">
          {tcStatusText && (
            <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-800/40 rounded-xl p-3 text-blue-900 dark:text-blue-200 flex items-center gap-2.5 font-semibold animate-in fade-in slide-in-from-top-1 duration-300">
              <Loader2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 animate-spin" />
              <p className="text-[12px] leading-snug">{tcStatusText}</p>
            </div>
          )}

          {errorMsg && (
            <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-800/40 rounded-xl p-3 text-rose-900 dark:text-rose-200 flex items-start justify-between gap-2.5 animate-in fade-in slide-in-from-top-1 duration-300">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
                <p className="text-[11px] font-semibold leading-relaxed">{errorMsg}</p>
              </div>
              {(canRetryTruecaller || canRetryGoogle) && !loading && (
                <button
                  type="button"
                  onClick={canRetryGoogle ? handleGoogleClick : handleTruecallerClick}
                  className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{isBengali ? 'আবার চেষ্টা করুন' : 'Retry'}</span>
                </button>
              )}
            </div>
          )}

          {successMsg && (
            <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-800/40 rounded-xl p-3 text-blue-900 dark:text-blue-200 flex items-center gap-2.5 font-bold animate-in fade-in slide-in-from-top-1 duration-300">
              <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <p className="text-[12px] leading-snug">{successMsg}</p>
            </div>
          )}
        </div>

        {/* Auth Buttons */}
        <div className="w-full max-w-[320px] space-y-3">
          {/* Google Sign In */}
          <button
            onClick={handleGoogleClick}
            disabled={loading}
            className="w-full h-12 rounded-xl bg-white dark:bg-[#111C35] border border-gray-200 dark:border-white/10 text-gray-800 dark:text-white font-bold text-sm flex items-center justify-center gap-3 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>{isBengali ? 'গুগল দিয়ে প্রবেশ' : 'Sign in with Google'}</span>
          </button>

          {/* Divider */}
          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-gray-100 dark:border-white/5"></div>
            <span className="flex-shrink mx-3 text-[9px] font-black text-gray-300 dark:text-white/20 uppercase tracking-widest">
              {isBengali ? 'অথবা' : 'OR'}
            </span>
            <div className="flex-grow border-t border-gray-100 dark:border-white/5"></div>
          </div>

          {/* Truecaller Sign In */}
          <button
            type="button"
            onClick={handleTruecallerClick}
            disabled={loading}
            className="w-full h-12 rounded-xl bg-white dark:bg-[#111C35] border border-[#2563EB]/30 dark:border-[#3B82F6]/40 text-[#1D4ED8] dark:text-[#60A5FA] font-bold text-sm flex items-center justify-center gap-3 hover:bg-blue-50/70 dark:hover:bg-blue-950/30 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
          >
            {tcStatusText ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="10" fill="#0087FF" />
                <path
                  fill="#FFFFFF"
                  d="M15.4 13.7c-.6-.3-1.3-.1-1.7.4l-.6.7c-1.3-.7-2.4-1.8-3.1-3.1l.7-.6c.5-.4.7-1.1.4-1.7l-.7-1.6c-.3-.6-1-.9-1.6-.7l-1.5.4c-.6.2-1 .8-.9 1.4.4 4.5 4 8.1 8.5 8.5.6.1 1.2-.3 1.4-.9l.4-1.5c.2-.6-.1-1.3-.7-1.6l-1.6-.7z"
                />
              </svg>
            )}
            <span>{isBengali ? 'ট্রুকলার দিয়ে প্রবেশ' : 'Continue with Truecaller'}</span>
          </button>

          {/* WhatsApp OTP Sign In (OpenWA-backed, feature-flagged server-side) */}
          <button
            type="button"
            onClick={() => navigate('whatsapp-auth')}
            disabled={loading}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-[#0284C7] to-[#2563EB] text-white font-bold text-sm flex items-center justify-center gap-3 shadow-md hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
              <path
                fill="#25D366"
                d="M12 2a10 10 0 0 0-8.54 15.2L2 22l4.94-1.39A10 10 0 1 0 12 2z"
              />
              <path
                fill="#FFFFFF"
                d="M17.2 14.37c-.27-.14-1.6-.79-1.85-.88-.25-.09-.43-.14-.61.14-.18.27-.7.88-.86 1.06-.16.18-.32.2-.59.07-.27-.14-1.15-.42-2.19-1.35-.81-.72-1.36-1.61-1.52-1.88-.16-.27-.02-.42.12-.55.12-.12.27-.32.41-.48.14-.16.18-.27.27-.45.09-.18.05-.34-.02-.48-.07-.14-.61-1.47-.84-2.01-.22-.53-.45-.46-.61-.47h-.52c-.18 0-.48.07-.73.34-.25.27-.95.93-.95 2.27s.98 2.63 1.11 2.81c.14.18 1.92 2.93 4.65 4.11.65.28 1.16.45 1.55.58.65.21 1.24.18 1.71.11.52-.08 1.6-.65 1.83-1.29.23-.63.23-1.18.16-1.29-.07-.11-.25-.18-.52-.32z"
              />
            </svg>
            <span>{isBengali ? 'হোয়াটসঅ্যাপ ওটিপি দিয়ে প্রবেশ' : 'Continue with WhatsApp'}</span>
          </button>

          {/* Phone Sign In */}
          <button
            onClick={() => navigate('phone-auth')}
            disabled={loading}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 dark:from-sky-400 dark:to-blue-500 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-3 shadow-md hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
          >
            <Phone className="w-5 h-5" />
            <span>{isBengali ? 'ফোন নম্বর দিয়ে প্রবেশ' : 'Continue with Phone'}</span>
          </button>
        </div>
      </div>

      {/* Footer Legal & Privacy Notice */}
      <div className="w-full flex flex-col items-center pt-6 pb-4 z-10 text-center space-y-1">
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {isBengali ? 'প্রবেশ করে আপনি আমাদের' : 'By continuing, you agree to our'}{' '}
          <a href="#terms" onClick={(e) => { e.preventDefault(); navigate('faq'); }} className="text-[#007AFF] dark:text-sky-400 underline font-semibold">
            {isBengali ? 'শর্তাবলী' : 'Terms of Service'}
          </a>{' '}
          {isBengali ? 'এবং' : 'and'}{' '}
          <a href="#privacy" onClick={(e) => { e.preventDefault(); navigate('faq'); }} className="text-[#007AFF] dark:text-sky-400 underline font-semibold">
            {isBengali ? 'গোপনীয়তা নীতি' : 'Privacy Policy'}
          </a>
        </p>
      </div>
      </div>
    </div>
  );
};
