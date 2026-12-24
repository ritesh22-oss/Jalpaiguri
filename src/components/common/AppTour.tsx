import React, { useState, useEffect, useRef, useCallback, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ChevronRight,
  ChevronLeft,
  X,
  Compass,
  Languages,
  CheckCircle2,
  ArrowRight
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { JPGLogo } from './JPGLogo';
import {
  CURRENT_TOUR_VERSION,
  TOUR_STEPS,
  clearLocalTourState,
  readLocalTourState,
  writeLocalTourState
} from '../../config/onboardingTour';

export const AppTour: React.FC = () => {
  const { user, firebaseUser, updateProfile, isProfileComplete, isLoading: authLoading } = useAuth();
  const { isBengali, toggleLanguage: globalToggleLanguage } = useLanguage();
  const { currentView } = useNav();
  const prefersReducedMotion = useReducedMotion();

  const uid = firebaseUser?.uid || user?.id || '';

  const [isVisible, setIsVisible] = useState(false);
  const [isCompleteScreen, setIsCompleteScreen] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
    bottom: number;
    right: number;
  } | null>(null);
  const [showSkipConfirm, setShowSkipConfirm] = useState(false);
  const [tourLang, setTourLang] = useState<'bn' | 'en'>(isBengali ? 'bn' : 'en');

  const [viewport, setViewport] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 360,
    height: typeof window !== 'undefined' ? window.innerHeight : 640
  });

  const cardRef = useRef<HTMLDivElement>(null);
  const [measuredCardHeight, setMeasuredCardHeight] = useState(148);
  const initializedUidRef = useRef<string>('');

  // Keep tour language synchronized with app language
  useEffect(() => {
    setTourLang(isBengali ? 'bn' : 'en');
  }, [isBengali]);

  // Listen for explicit Replay App Guide event even when tour is currently hidden
  useEffect(() => {
    const handleReplay = () => {
      if (uid) clearLocalTourState(uid);
      setShowSkipConfirm(false);
      setIsCompleteScreen(false);
      setCurrentStepIndex(0);
      setTargetRect(null);
      setIsVisible(true);
    };
    window.addEventListener('replay-app-tour', handleReplay);
    return () => window.removeEventListener('replay-app-tour', handleReplay);
  }, [uid]);

  // Determine whether the tour should automatically start for the current user
  useEffect(() => {
    if (authLoading || !uid || !isProfileComplete || currentView !== 'home') {
      return;
    }
    if (initializedUidRef.current === uid) return;
    initializedUidRef.current = uid;

    const localState = readLocalTourState(uid);
    const completedRemote = Boolean(
      user?.tourCompleted && (user?.tourVersion ?? 1) >= CURRENT_TOUR_VERSION
    );
    const completedLocal = Boolean(
      localState &&
        (localState.status === 'completed' || localState.status === 'skipped') &&
        localState.completedVersion >= CURRENT_TOUR_VERSION
    );

    if (completedRemote || completedLocal) {
      setIsVisible(false);
      return;
    }

    // Resume from last completed step if previously interrupted
    if (localState?.status === 'in_progress' && localState.lastCompletedStepId) {
      const lastIdx = TOUR_STEPS.findIndex((s) => s.id === localState.lastCompletedStepId);
      setCurrentStepIndex(lastIdx >= 0 && lastIdx + 1 < TOUR_STEPS.length ? lastIdx + 1 : 0);
    } else {
      setCurrentStepIndex(0);
    }

    setIsCompleteScreen(false);
    setShowSkipConfirm(false);
    setIsVisible(true);
  }, [authLoading, uid, isProfileComplete, currentView, user?.tourCompleted, user?.tourVersion]);

  // Reset per-account ref on logout / account switch
  useEffect(() => {
    if (!uid) {
      initializedUidRef.current = '';
      setIsVisible(false);
      setIsCompleteScreen(false);
      setShowSkipConfirm(false);
    }
  }, [uid]);

  // Viewport resize listener (only when active)
  useEffect(() => {
    if (!isVisible) return;
    const handleResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, [isVisible]);

  useLayoutEffect(() => {
    if (!isVisible || !cardRef.current) return;
    const h = cardRef.current.offsetHeight;
    if (h > 0 && Math.abs(h - measuredCardHeight) > 2) {
      setMeasuredCardHeight(h);
    }
  }, [isVisible, currentStepIndex, isCompleteScreen, tourLang, measuredCardHeight]);

  const currentStep = TOUR_STEPS[currentStepIndex] || TOUR_STEPS[0];
  const isWelcomePhase = !isCompleteScreen && currentStep.id === 'welcome';

  const measureTarget = useCallback(() => {
    if (!isVisible || isCompleteScreen || isWelcomePhase || currentView !== 'home') {
      setTargetRect(null);
      return true;
    }
    const el = document.getElementById(currentStep.targetId);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setTargetRect({
          top: r.top,
          left: r.left,
          width: r.width,
          height: r.height,
          bottom: r.bottom,
          right: r.right
        });
        return true;
      }
    }
    setTargetRect(null);
    return false;
  }, [isVisible, isCompleteScreen, isWelcomePhase, currentView, currentStep.targetId]);

  // Scroll target into view and track position with bounded animation frames
  useEffect(() => {
    if (!isVisible || isCompleteScreen || isWelcomePhase || currentView !== 'home') {
      setTargetRect(null);
      return;
    }

    const el = document.getElementById(currentStep.targetId);
    if (el && !currentStep.targetId.startsWith('nav-')) {
      el.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'center'
      });
    }

    let rafId: number | null = null;
    let frames = 0;
    const poll = () => {
      measureTarget();
      frames++;
      if (frames < 24) {
        rafId = requestAnimationFrame(poll);
      }
    };

    const startTimer = window.setTimeout(poll, 50);
    const scrollContainer = document.querySelector('.app-content-scroll');
    const onScrollOrResize = () => {
      measureTarget();
    };

    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    scrollContainer?.addEventListener('scroll', onScrollOrResize, { passive: true });

    return () => {
      window.clearTimeout(startTimer);
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
      scrollContainer?.removeEventListener('scroll', onScrollOrResize);
    };
  }, [isVisible, isCompleteScreen, isWelcomePhase, currentStepIndex, currentView, currentStep.targetId, measureTarget, prefersReducedMotion]);

  const finishTour = useCallback(
    async (status: 'completed' | 'skipped') => {
      setIsVisible(false);
      setShowSkipConfirm(false);
      setIsCompleteScreen(false);
      if (uid) {
        writeLocalTourState(uid, {
          completedVersion: CURRENT_TOUR_VERSION,
          status,
          lastCompletedStepId: TOUR_STEPS[currentStepIndex]?.id || null,
          updatedAt: new Date().toISOString()
        });
      }
      // Best-effort Firestore persistence — never blocks or traps the user in a loop
      try {
        await updateProfile({ tourCompleted: true, tourVersion: CURRENT_TOUR_VERSION });
      } catch {
        // Local per-UID completion state prevents re-prompting on failure
      }
    },
    [uid, currentStepIndex, updateProfile]
  );

  const handleNext = useCallback(() => {
    if (isCompleteScreen) {
      void finishTour('completed');
      return;
    }
    if (uid) {
      writeLocalTourState(uid, {
        completedVersion: 0,
        status: 'in_progress',
        lastCompletedStepId: currentStep.id,
        updatedAt: new Date().toISOString()
      });
    }
    if (currentStepIndex < TOUR_STEPS.length - 1) {
      setCurrentStepIndex((prev) => prev + 1);
    } else {
      setIsCompleteScreen(true);
      setTargetRect(null);
    }
  }, [isCompleteScreen, finishTour, uid, currentStep.id, currentStepIndex]);

  const handleBack = useCallback(() => {
    if (isCompleteScreen) {
      setIsCompleteScreen(false);
      return;
    }
    if (currentStepIndex > 0) {
      setCurrentStepIndex((prev) => prev - 1);
    }
  }, [isCompleteScreen, currentStepIndex]);

  // Keyboard navigation — strictly active ONLY when tour is visible
  useEffect(() => {
    if (!isVisible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') handleNext();
      else if (e.key === 'ArrowLeft') handleBack();
      else if (e.key === 'Escape') setShowSkipConfirm(true);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isVisible, handleNext, handleBack]);

  if (!isVisible || currentView !== 'home' || typeof document === 'undefined') {
    return null;
  }

  const displayBengali = tourLang === 'bn';

  // Dedicated opaque full-screen welcome phase — zero spotlight cutouts, zero leaking background UI.
  if (isWelcomePhase) {
    return createPortal(
      <div
        role="dialog"
        aria-modal="true"
        aria-label={displayBengali ? 'MYJPG-এ স্বাগতম' : 'Welcome to MYJPG'}
        style={{
          paddingTop: 'max(env(safe-area-inset-top, 0px), 24px)',
          paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 24px)',
          paddingLeft: 'max(env(safe-area-inset-left, 0px), 20px)',
          paddingRight: 'max(env(safe-area-inset-right, 0px), 20px)'
        }}
        className="fixed inset-0 z-[1000] h-[100dvh] w-screen overflow-y-auto bg-gradient-to-b from-[#04142B] via-[#072247] to-[#04142B] text-white flex flex-col justify-between select-none"
      >
        <div className="flex items-center justify-end w-full max-w-md mx-auto">
          <button
            type="button"
            onClick={() => {
              const next = tourLang === 'bn' ? 'en' : 'bn';
              setTourLang(next);
              globalToggleLanguage();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-sky-100 cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5" />
            <span>{displayBengali ? 'EN' : 'বাংলা'}</span>
          </button>
        </div>

        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: prefersReducedMotion ? 0.15 : 0.35, ease: 'easeOut' }}
          className="w-full max-w-xs sm:max-w-sm mx-auto text-center flex flex-col items-center justify-center gap-4 my-auto py-4"
        >
          {/* Centered icon-only logo emblem inside glowing rounded badge */}
          <motion.div
            animate={prefersReducedMotion ? undefined : { y: [0, -4, 0] }}
            transition={prefersReducedMotion ? undefined : { duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            className="relative flex items-center justify-center"
          >
            <div
              aria-hidden="true"
              className="absolute -inset-3 rounded-[2rem] bg-cyan-400/20 blur-xl pointer-events-none"
            />
            <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-[1.75rem] bg-white/10 border border-cyan-300/35 shadow-2xl shadow-cyan-500/20 flex items-center justify-center p-3 overflow-hidden">
              <JPGLogo variant="icon-only" size="lg" className="w-full h-full" />
            </div>
          </motion.div>

          {/* Wordmark & Subtitle cleanly beneath the icon container */}
          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center tracking-tight leading-none text-2xl sm:text-3xl font-black">
              <span className="text-white">MY</span>
              <span className="text-[#38BDF8]">JPG</span>
            </div>
            <span className="font-extrabold text-cyan-200/90 text-[10px] sm:text-[11px] tracking-[0.22em] uppercase">
              {displayBengali ? 'জলপাইগুড়ির আপনার সাথী' : 'Jalpaiguri Connected'}
            </span>
          </div>

          <div className="space-y-2 px-1">
            <h1 className="text-2xl sm:text-[26px] font-black tracking-tight text-white leading-tight">
              {displayBengali ? 'MYJPG-এ স্বাগতম' : 'Welcome to MYJPG'}
            </h1>
            <p className="text-[13px] sm:text-sm text-sky-100/80 leading-relaxed max-w-[290px] mx-auto">
              {displayBengali
                ? 'স্থানীয় পরিষেবা, সিটি পালস সংবাদ, ম্যাপ, রক্তদান ও কমিউনিটি — সবকিছু এক জায়গায়।'
                : 'Discover local services, City Pulse news, maps, blood support, and community updates in one place.'}
            </p>
          </div>
        </motion.div>

        <div className="w-full max-w-xs sm:max-w-sm mx-auto space-y-2.5 pt-2">
          <button
            type="button"
            onClick={handleNext}
            className="w-full h-[52px] px-5 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#3B82F6] text-white font-extrabold text-sm shadow-lg shadow-sky-500/25 flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{displayBengali ? 'গাইড শুরু করুন' : 'Start Tour'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void finishTour('skipped')}
            className="w-full h-11 px-5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-sky-100/85 font-bold text-xs cursor-pointer"
          >
            {displayBengali ? 'এখন এড়িয়ে যান' : 'Skip Tour'}
          </button>
        </div>
      </div>,
      document.body
    );
  }

  const pad = 6;
  const hasTarget = !isCompleteScreen && Boolean(targetRect);
  const spotlight =
    hasTarget && targetRect
      ? {
          x: Math.max(
            4,
            Math.min(
              targetRect.left - pad,
              viewport.width - Math.min(viewport.width - 8, targetRect.width + pad * 2) - 4
            )
          ),
          y: Math.max(4, targetRect.top - pad),
          w: Math.min(viewport.width - 8, targetRect.width + pad * 2),
          h: targetRect.height + pad * 2,
          r: targetRect.width < 52 && targetRect.height < 52 ? 22 : 14
        }
      : null;

  const cardHeight = measuredCardHeight || 148;
  const minTop = 14;
  const maxTop = Math.max(minTop, viewport.height - cardHeight - 18);

  let cardTop = Math.max(minTop, Math.round((viewport.height - cardHeight) / 2));
  if (spotlight) {
    const spaceAbove = spotlight.y - 12;
    const spaceBelow = viewport.height - (spotlight.y + spotlight.h) - 12;
    const placeAbove =
      currentStep.preferredPlacement === 'top'
        ? spaceAbove >= cardHeight
        : currentStep.preferredPlacement === 'bottom'
          ? spaceBelow < cardHeight && spaceAbove >= cardHeight
          : spotlight.y > viewport.height * 0.55 && spaceAbove >= cardHeight;
    const rawTop = placeAbove ? spotlight.y - cardHeight - 10 : spotlight.y + spotlight.h + 10;
    cardTop = Math.min(Math.max(rawTop, minTop), maxTop);
  }

  const cardWidth = Math.min(viewport.width - 24, 340);
  const cardLeft = Math.max(12, Math.round((viewport.width - cardWidth) / 2));

  return createPortal(
    <div className="fixed inset-0 z-[1000] select-none pointer-events-none">
      {/* Backdrop / SVG spotlight cutout */}
      <svg
        className="fixed inset-0 w-full h-full pointer-events-auto"
        onClick={() => (isCompleteScreen ? void finishTour('completed') : handleNext())}
        aria-hidden="true"
      >
        <defs>
          <mask id="myjpg-tour-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {spotlight && (
              <rect
                x={spotlight.x}
                y={spotlight.y}
                width={spotlight.w}
                height={spotlight.h}
                rx={spotlight.r}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(2, 6, 23, 0.70)"
          mask="url(#myjpg-tour-mask)"
        />
        {spotlight && (
          <rect
            x={spotlight.x}
            y={spotlight.y}
            width={spotlight.w}
            height={spotlight.h}
            rx={spotlight.r}
            fill="none"
            stroke="#38BDF8"
            strokeWidth="2.5"
          />
        )}
      </svg>

      {/* Compact Guide Card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={isCompleteScreen ? 'complete' : currentStep.id}
          ref={cardRef}
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.97 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
          transition={{ duration: prefersReducedMotion ? 0.12 : 0.2, ease: 'easeOut' }}
          style={{ top: cardTop, left: cardLeft, width: cardWidth }}
          className="fixed pointer-events-auto rounded-2xl bg-white dark:bg-[#0F172A] border border-sky-200/80 dark:border-white/15 shadow-2xl p-4 space-y-3"
          role="dialog"
          aria-modal="true"
          aria-label={isCompleteScreen ? 'Tour complete' : currentStep.titleEn}
        >
          {isCompleteScreen ? (
            <div className="text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#007AFF] dark:text-sky-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {displayBengali ? 'আপনি প্রস্তুত!' : "You're all set!"}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {displayBengali
                    ? 'জলপাইগুড়ির সেবা, সংবাদ ও কমিউনিটি ঘুরে দেখতে শুরু করুন।'
                    : 'Start exploring Jalpaiguri services, news, and community updates.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void finishTour('completed')}
                className="w-full py-2.5 rounded-xl bg-[#007AFF] hover:bg-blue-600 text-white text-xs font-extrabold cursor-pointer"
              >
                {displayBengali ? 'এক্সপ্লোর শুরু করুন' : 'Start Exploring'}
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white"
                  style={{ backgroundColor: currentStep.accentColor }}
                >
                  {displayBengali ? currentStep.categoryBn : currentStep.categoryEn}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = tourLang === 'bn' ? 'en' : 'bn';
                      setTourLang(next);
                      globalToggleLanguage();
                    }}
                    aria-label="Toggle guide language"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Languages className="w-3 h-3" />
                    <span>{displayBengali ? 'EN' : 'বাংলা'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSkipConfirm(true)}
                    aria-label="Skip tour"
                    className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {displayBengali ? currentStep.titleBn : currentStep.titleEn}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {displayBengali ? currentStep.descBn : currentStep.descEn}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-bold text-slate-400">
                  {currentStepIndex + 1} / {TOUR_STEPS.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowSkipConfirm(true)}
                    className="px-2 py-1.5 text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                  >
                    {displayBengali ? 'স্কিপ' : 'Skip'}
                  </button>
                  {currentStepIndex > 0 && (
                    <button
                      type="button"
                      onClick={handleBack}
                      className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>{displayBengali ? 'পিছনে' : 'Back'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex items-center gap-0.5 px-3 py-1.5 rounded-xl bg-[#007AFF] hover:bg-blue-600 text-white text-[11px] font-extrabold cursor-pointer"
                  >
                    <span>
                      {currentStepIndex === TOUR_STEPS.length - 1
                        ? displayBengali
                          ? 'শেষ'
                          : 'Finish'
                        : displayBengali
                          ? 'পরবর্তী'
                          : 'Next'}
                    </span>
                    {currentStepIndex < TOUR_STEPS.length - 1 ? (
                      <ChevronRight className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Skip Confirmation Dialog */}
      <AnimatePresence>
        {showSkipConfirm && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 pointer-events-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              className="bg-white dark:bg-[#0F172A] rounded-2xl p-4 w-full max-w-[260px] shadow-2xl border border-slate-200 dark:border-white/10 space-y-3 text-center"
            >
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#007AFF] dark:text-sky-400 flex items-center justify-center mx-auto">
                <Compass className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  {displayBengali ? 'গাইড এড়িয়ে যাবেন?' : 'Skip guide?'}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {displayBengali
                    ? 'আপনি পরে প্রোফাইল থেকে গাইডটি আবার দেখতে পারবেন।'
                    : 'You can replay this guide anytime from your Profile.'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void finishTour('skipped')}
                  className="py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  {displayBengali ? 'হ্যাঁ, স্কিপ' : 'Yes, Skip'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSkipConfirm(false)}
                  className="py-2 bg-[#007AFF] text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  {displayBengali ? 'চালিয়ে যান' : 'Continue'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>,
    document.body
  );
};
