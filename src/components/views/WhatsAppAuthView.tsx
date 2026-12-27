import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronLeft,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  getWhatsAppOtpStatus,
  normalizeIndianWhatsAppInput,
  requestWhatsAppOtp,
  verifyWhatsAppOtp,
} from '../../lib/whatsappOtp';

const WhatsAppBadgeIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#25D366"
      d="M12 2a10 10 0 0 0-8.54 15.2L2 22l4.94-1.39A10 10 0 1 0 12 2z"
    />
    <path
      fill="#FFFFFF"
      d="M17.2 14.37c-.27-.14-1.6-.79-1.85-.88-.25-.09-.43-.14-.61.14-.18.27-.7.88-.86 1.06-.16.18-.32.2-.59.07-.27-.14-1.15-.42-2.19-1.35-.81-.72-1.36-1.61-1.52-1.88-.16-.27-.02-.42.12-.55.12-.12.27-.32.41-.48.14-.16.18-.27.27-.45.09-.18.05-.34-.02-.48-.07-.14-.61-1.47-.84-2.01-.22-.53-.45-.46-.61-.47h-.52c-.18 0-.48.07-.73.34-.25.27-.95.93-.95 2.27s.98 2.63 1.11 2.81c.14.18 1.92 2.93 4.65 4.11.65.28 1.16.45 1.55.58.65.21 1.24.18 1.71.11.52-.08 1.6-.65 1.83-1.29.23-.63.23-1.18.16-1.29-.07-.11-.25-.18-.52-.32z"
    />
  </svg>
);

export const WhatsAppAuthView: React.FC = () => {
  const { navigate, replaceView } = useNav();
  const { isBengali, language, setLanguage } = useLanguage();

  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [rawPhone, setRawPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [challengeId, setChallengeId] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [gatewayAvailable, setGatewayAvailable] = useState<boolean | null>(null);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    let active = true;
    void getWhatsAppOtpStatus().then(status => {
      if (active) setGatewayAvailable(status.available);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const t = window.setInterval(() => setResendSeconds(s => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [resendSeconds]);

  const handleRequestOtp = async (isResend = false) => {
    if (loading) return;
    const phoneE164 = normalizeIndianWhatsAppInput(rawPhone);
    if (!phoneE164) {
      setErrorMsg(
        isBengali
          ? 'অনুগ্রহ করে একটি সঠিক ১০-সংখ্যার ভারতীয় (+91) মোবাইল নম্বর লিখুন।'
          : 'Please enter a valid 10-digit Indian (+91) mobile number.'
      );
      return;
    }
    if (!consent) {
      setErrorMsg(
        isBengali
          ? 'হোয়াটসঅ্যাপে যাচাইকরণ কোড পাওয়ার সম্মতি দিন।'
          : 'Please confirm consent to receive a verification code on WhatsApp.'
      );
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');
    const res = await requestWhatsAppOtp({ phone: phoneE164, consent, isResend });
    setLoading(false);

    if (!res.success || !res.challengeId) {
      setErrorMsg(
        res.error ||
          (isBengali
            ? 'হোয়াটসঅ্যাপে কোড পাঠানো যায়নি। অনুগ্রহ করে গুগল বা এসএমএস দিয়ে চেষ্টা করুন।'
            : 'Could not queue the WhatsApp verification code. Please use Google Sign-In or Phone SMS.')
      );
      return;
    }

    setChallengeId(res.challengeId);
    setMaskedPhone(res.maskedPhone || '+91 ******');
    setOtpDigits(['', '', '', '', '', '']);
    setResendSeconds(res.resendAfterSeconds || 60);
    setStep('otp');
    setInfoMsg(
      isBengali
        ? 'আপনার হোয়াটসঅ্যাপে যাচাইকরণ কোড পাঠানোর অনুরোধ করা হয়েছে।'
        : 'Verification code queued for WhatsApp delivery. Check your WhatsApp messages.'
    );
    window.setTimeout(() => inputRefs.current[0]?.focus(), 100);
  };

  const handleDigitChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '');
    if (clean.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < 6 && i < clean.length; i++) {
        next[i] = clean[i];
      }
      setOtpDigits(next);
      inputRefs.current[Math.min(clean.length, 5)]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (clean && index < 5) inputRefs.current[index + 1]?.focus();
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const phoneE164 = normalizeIndianWhatsAppInput(rawPhone);
    const code = otpDigits.join('');
    if (!phoneE164 || !challengeId || !/^\d{6}$/.test(code)) {
      setErrorMsg(
        isBengali
          ? 'অনুগ্রহ করে ৬-সংখ্যার হোয়াটসঅ্যাপ কোড লিখুন।'
          : 'Please enter the 6-digit verification code.'
      );
      return;
    }

    setLoading(true);
    setErrorMsg('');
    const res = await verifyWhatsAppOtp({ phone: phoneE164, challengeId, otp: code });
    setLoading(false);

    if (!res.success) {
      setErrorMsg(
        res.error ||
          (isBengali ? 'যাচাইকরণ ব্যর্থ হয়েছে। আবার চেষ্টা করুন।' : 'Verification failed. Please try again.')
      );
      return;
    }

    setInfoMsg(isBengali ? 'সফলভাবে যাচাই হয়েছে!' : 'Verified successfully!');
    window.setTimeout(() => {
      replaceView(res.isNewUser ? 'profile-setup' : 'home');
    }, 350);
  };

  return (
    <div className="w-full min-h-screen bg-[#F8FBFF] dark:bg-[#020617] text-[#11241C] dark:text-white flex flex-col p-6 select-none relative transition-colors overflow-hidden">
      <div className="w-full max-w-lg mx-auto flex-1 flex flex-col justify-between">
        <div className="w-full flex items-center justify-between mb-6 z-10">
          <button
            type="button"
            onClick={() => (step === 'otp' ? setStep('phone') : navigate('auth'))}
            className="p-2 -ml-2 text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer rounded-full"
            aria-label="Go Back"
          >
            <ChevronLeft className="w-5 h-5 stroke-[2.2]" />
          </button>

          <h1 className="text-base font-black text-gray-900 dark:text-white tracking-tight flex items-center gap-2">
            <WhatsAppBadgeIcon className="w-5 h-5" />
            <span>{isBengali ? 'হোয়াটসঅ্যাপ ওটিপি' : 'WhatsApp OTP'}</span>
          </h1>

          <button
            type="button"
            onClick={() => setLanguage(language === 'bn' ? 'en' : 'bn')}
            className="text-[10px] font-bold px-3 py-1.5 rounded-full bg-white dark:bg-white/5 border border-blue-100 dark:border-white/10 text-[#2563EB] dark:text-[#60A5FA] cursor-pointer"
          >
            {language === 'bn' ? 'EN' : 'বাংলা'}
          </button>
        </div>

        <div className="flex-1 flex flex-col justify-center space-y-5 z-10">
          {gatewayAvailable === false && (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 rounded-xl p-3 text-xs text-amber-900 dark:text-amber-200 font-medium">
              {isBengali
                ? 'হোয়াটসঅ্যাপ যাচাইকরণ বর্তমানে নিষ্ক্রিয়। অনুগ্রহ করে গুগল বা ফোন এসএমএস দিয়ে প্রবেশ করুন।'
                : 'WhatsApp verification is currently disabled until the gateway is paired. Use Google Sign-In or Phone SMS.'}
            </div>
          )}

          {errorMsg && (
            <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/40 rounded-xl p-3 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/40 rounded-xl p-3 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {step === 'phone' ? (
            <form
              onSubmit={e => {
                e.preventDefault();
                void handleRequestOtp(false);
              }}
              className="space-y-4"
            >
              <div className="space-y-1">
                <h2 className="text-xl font-black">
                  {isBengali ? 'আপনার হোয়াটসঅ্যাপ নম্বর লিখুন' : 'Enter your WhatsApp number'}
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {isBengali
                    ? 'আমরা এসএমএস নয়, হোয়াটসঅ্যাপে একটি ৬-সংখ্যার যাচাইকরণ কোড পাঠাব।'
                    : 'We will send a 6-digit verification code via WhatsApp (not SMS).'}
                </p>
              </div>

              <div className="flex items-center rounded-2xl bg-white dark:bg-[#0F172A] border border-gray-200 dark:border-white/10 px-4 h-13 gap-3 focus-within:ring-2 focus-within:ring-[#007AFF]">
                <span className="text-sm font-black text-gray-700 dark:text-gray-200">+91</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  value={rawPhone}
                  onChange={e => setRawPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="9876543210"
                  className="flex-1 bg-transparent outline-none text-base font-bold tracking-wider"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-gray-600 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={e => setConsent(e.target.checked)}
                  className="mt-0.5 accent-[#007AFF]"
                />
                <span>
                  {isBengali
                    ? 'আমি এই নম্বরে হোয়াটসঅ্যাপের মাধ্যমে একটি এককালীন যাচাইকরণ কোড পেতে সম্মত।'
                    : 'I consent to receive a one-time verification code via WhatsApp on this number.'}
                </span>
              </label>

              <button
                type="submit"
                disabled={loading || gatewayAvailable === false}
                className="w-full h-12 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <WhatsAppBadgeIcon className="w-4 h-4" />
                )}
                <span>{isBengali ? 'হোয়াটসঅ্যাপ ওটিপি পাঠান' : 'Send WhatsApp OTP'}</span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-xl font-black">
                  {isBengali ? '৬-সংখ্যার কোড লিখুন' : 'Enter 6-digit code'}
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {isBengali
                    ? `হোয়াটসঅ্যাপ নম্বর: ${maskedPhone}`
                    : `WhatsApp number: ${maskedPhone}`}
                </p>
              </div>

              <div className="grid grid-cols-6 gap-2">
                {otpDigits.map((digit, i) => (
                  <input
                    key={i}
                    ref={el => {
                      inputRefs.current[i] = el;
                    }}
                    type="password"
                    inputMode="numeric"
                    autoComplete={i === 0 ? 'one-time-code' : 'off'}
                    maxLength={6}
                    value={digit}
                    onChange={e => handleDigitChange(i, e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Backspace' && !otpDigits[i] && i > 0) {
                        inputRefs.current[i - 1]?.focus();
                      }
                    }}
                    className="w-full h-12 text-center text-lg font-black rounded-xl bg-white dark:bg-[#0F172A] border border-gray-200 dark:border-white/15 focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                    aria-label={`Digit ${i + 1}`}
                  />
                ))}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md disabled:opacity-50 cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isBengali ? 'যাচাই করুন ও প্রবেশ করুন' : 'Verify & Continue'}</span>
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('phone');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className="text-gray-500 dark:text-gray-400 font-semibold hover:underline cursor-pointer"
                >
                  {isBengali ? 'নম্বর পরিবর্তন করুন' : 'Change number'}
                </button>
                <button
                  type="button"
                  disabled={loading || resendSeconds > 0}
                  onClick={() => void handleRequestOtp(true)}
                  className="inline-flex items-center gap-1 text-[#2563EB] dark:text-[#60A5FA] font-bold disabled:opacity-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {resendSeconds > 0
                      ? isBengali
                        ? `পুনরায় পাঠান (${resendSeconds}s)`
                        : `Resend in ${resendSeconds}s`
                      : isBengali
                        ? 'পুনরায় কোড পাঠান'
                        : 'Resend code'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="pt-4 space-y-2 text-center z-10">
          <button
            type="button"
            onClick={() => navigate('phone-auth')}
            className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:underline cursor-pointer"
          >
            {isBengali ? 'এসএমএস দিয়ে প্রবেশ করুন' : 'Use Phone SMS instead'}
          </button>
        </div>
      </div>
    </div>
  );
};
