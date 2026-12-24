import React, { useState, useEffect, useRef, useCallback } from 'react';
import { User, Check, AlertCircle, Loader2, X, Sparkles, RotateCcw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { communityService } from '../../services/communityService';
import { validateUsernameFormat } from '../../utils/communityValidation';

interface CommunityIdentityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (username: string) => void;
  canDismiss?: boolean;
}

type CheckState =
  | 'empty'
  | 'invalid'
  | 'checking'
  | 'available'
  | 'taken'
  | 'unavailable'
  | 'auth_required';

export const CommunityIdentityModal: React.FC<CommunityIdentityModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  canDismiss = true
}) => {
  const { user, firebaseUser } = useAuth();
  const [usernameInput, setUsernameInput] = useState('');
  const [checkState, setCheckState] = useState<CheckState>('empty');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [suggestions, setSuggestions] = useState<string[] | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const checkSeqRef = useRef(0);

  // Derive private full name for visual display
  const privateFullName =
    user?.name || firebaseUser?.displayName || 'Citizen of Jalpaiguri';

  const runAvailabilityCheck = useCallback(async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setCheckState('empty');
      setStatusMessage('');
      setSuggestions(undefined);
      return;
    }

    const format = validateUsernameFormat(trimmed);
    if (!format.valid) {
      setCheckState('invalid');
      setStatusMessage(format.reason || 'Invalid username format.');
      setSuggestions(undefined);
      return;
    }

    const seq = ++checkSeqRef.current;
    setCheckState('checking');
    setStatusMessage('Checking availability...');
    setSuggestions(undefined);

    try {
      const result = await communityService.checkUsername(trimmed);
      if (seq !== checkSeqRef.current) return; // Ignore stale response

      if (result.status === 'available' || result.available) {
        setCheckState('available');
        setStatusMessage('Username is available');
      } else if (result.status === 'taken') {
        setCheckState('taken');
        setStatusMessage(result.reason || 'Username already taken. Try another one.');
        setSuggestions(result.suggestions);
      } else if (result.status === 'invalid') {
        setCheckState('invalid');
        setStatusMessage(result.reason || 'Username contains invalid characters.');
      } else if (result.status === 'auth_required') {
        setCheckState('auth_required');
        setStatusMessage(result.reason || 'Please sign in again to check availability.');
      } else {
        setCheckState('unavailable');
        setStatusMessage(result.reason || 'Unable to check availability. Try again shortly.');
      }
    } catch {
      if (seq !== checkSeqRef.current) return;
      setCheckState('unavailable');
      setStatusMessage('Unable to check availability. Try again shortly.');
    }
  }, []);

  // Debounced format & availability check
  useEffect(() => {
    const trimmed = usernameInput.trim();
    if (!trimmed) {
      checkSeqRef.current++;
      setCheckState('empty');
      setStatusMessage('');
      setSuggestions(undefined);
      return;
    }
    const format = validateUsernameFormat(trimmed);
    if (!format.valid) {
      checkSeqRef.current++;
      setCheckState('invalid');
      setStatusMessage(format.reason || 'Invalid username format.');
      setSuggestions(undefined);
      return;
    }

    const timer = setTimeout(() => {
      void runAvailabilityCheck(trimmed);
    }, 350);

    return () => clearTimeout(timer);
  }, [usernameInput, runAvailabilityCheck]);

  if (!isOpen) return null;

  const isFormatValid = Boolean(usernameInput.trim()) && validateUsernameFormat(usernameInput.trim()).valid;
  // Allow atomic server-side confirmation even when the precheck temporarily fails;
  // only block empty, invalid format, confirmed taken, or active checking/submission.
  const canConfirm =
    !isSubmitting &&
    isFormatValid &&
    checkState !== 'checking' &&
    checkState !== 'taken' &&
    checkState !== 'auth_required';

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = usernameInput.trim();
    if (!cleanUsername || !canConfirm) return;

    setIsSubmitting(true);
    setSubmitError(null);

    const res = await communityService.claimUsername(cleanUsername);
    setIsSubmitting(false);

    if (res.success && res.username) {
      onSuccess(res.username);
      onClose();
    } else {
      setSubmitError(res.error || 'Could not reserve username. Please try again.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white dark:bg-[#0F172A] rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 p-6 sm:p-7">
        {/* Optional close button if can dismiss */}
        {canDismiss && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-5 right-5 p-2 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        {/* Top Avatar Icon */}
        <div className="w-12 h-12 rounded-full bg-sky-100 dark:bg-sky-950/80 border border-sky-200/60 dark:border-sky-800 flex items-center justify-center text-[#0284C7] dark:text-sky-400 mb-5">
          <User className="w-6 h-6" />
        </div>

        {/* Heading & Subtitle */}
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
          Choose your community identity
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
          Your real name stays private. People in JPG Connect will only see your username.
        </p>

        <form onSubmit={handleClaim} className="mt-6 space-y-4">
          {/* Full Name (Private) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Full name — private
            </label>
            <div className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-700 dark:text-slate-200 text-sm font-medium">
              {privateFullName}
            </div>
          </div>

          {/* Public Username Input */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Public username
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-4 text-slate-400 dark:text-slate-500 font-semibold text-sm select-none">
                @
              </span>
              <input
                type="text"
                value={usernameInput}
                onChange={(e) => {
                  setSubmitError(null);
                  setUsernameInput(e.target.value.toLowerCase().replace(/\s+/g, ''));
                }}
                placeholder="ritesh_jpg"
                maxLength={20}
                autoFocus
                className="w-full pl-8 pr-10 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-900 dark:text-white text-sm font-medium placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#007AFF] focus:border-transparent transition-all"
              />
              <div className="absolute right-3.5">
                {checkState === 'checking' && <Loader2 className="w-4 h-4 text-sky-500 animate-spin" />}
                {checkState === 'available' && (
                  <Check className="w-4 h-4 text-emerald-500 stroke-[2.5]" />
                )}
                {(checkState === 'invalid' || checkState === 'taken' || checkState === 'unavailable' || checkState === 'auth_required') && (
                  <AlertCircle className="w-4 h-4 text-rose-500" />
                )}
              </div>
            </div>

            {/* Validation & Feedback message */}
            <div className="mt-2 min-h-[20px]">
              {checkState === 'available' && (
                <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold animate-in fade-in">
                  <Check className="w-3.5 h-3.5" />
                  <span>{statusMessage}</span>
                </div>
              )}
              {(checkState === 'invalid' || checkState === 'taken' || checkState === 'auth_required') && statusMessage && (
                <div className="text-xs text-rose-600 dark:text-rose-400 font-medium animate-in fade-in">
                  {statusMessage}
                </div>
              )}
              {checkState === 'unavailable' && (
                <div className="flex items-center justify-between gap-2 text-xs text-amber-700 dark:text-amber-300 font-medium animate-in fade-in">
                  <span>{statusMessage}</span>
                  <button
                    type="button"
                    onClick={() => void runAvailabilityCheck(usernameInput)}
                    className="shrink-0 inline-flex items-center gap-1 font-bold text-[#007AFF] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                </div>
              )}

              {/* Suggestions */}
              {suggestions && suggestions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span className="text-[11px] text-slate-400">Suggestions:</span>
                  {suggestions.map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => setUsernameInput(sug)}
                      className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-[11px] font-semibold border border-sky-200/60 dark:border-sky-800/60 hover:bg-sky-100 transition-colors cursor-pointer"
                    >
                      @{sug}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Public Identity Preview Box */}
          <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-100 dark:border-slate-800/80">
            <span className="block text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
              Your public identity preview
            </span>
            <div className="text-base font-bold text-[#0284C7] dark:text-sky-400">
              {usernameInput.trim() ? `@${usernameInput.trim()}` : '@your_username'}
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Your username is visible to other community members. Your personal information stays private.
          </p>

          {submitError && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-xl text-xs text-rose-700 dark:text-rose-300 font-medium">
              {submitError}
            </div>
          )}

          {/* Confirm Button */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={!canConfirm}
              className="w-full py-3.5 px-4 bg-[#007AFF] hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm rounded-2xl shadow-md shadow-blue-500/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Reserving identity...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Confirm Username</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
