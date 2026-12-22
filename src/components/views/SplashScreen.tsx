import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { useLocation } from '../../context/LocationContext';
import { isAuthorizedAdminEmail, ViewType } from '../../types';
import { AppLogo } from '../common/BrandLogo';

export interface PostSplashRoutingInput {
  isAuthenticated: boolean;
  isOfficialAdmin: boolean;
  isProfileComplete: boolean;
  serviceAreaStatus: string;
}

export function resolvePostSplashView({
  isAuthenticated,
  isOfficialAdmin,
  isProfileComplete,
  serviceAreaStatus,
}: PostSplashRoutingInput): ViewType {
  if (serviceAreaStatus === 'pending') return 'location-verification';
  if (serviceAreaStatus !== 'inside') return 'outside-area';
  if (!isAuthenticated) return 'onboarding';
  if (!isProfileComplete) return 'profile-setup';
  return 'home';
}

interface FloatingParticle {
  id: number;
  x: string;
  y: string;
  size: number;
  opacity: number;
  driftY: number;
  driftX: number;
  duration: number;
  delay: number;
}

const FLOATING_PARTICLES: FloatingParticle[] = [
  { id: 1, x: '12%', y: '18%', size: 5, opacity: 0.34, driftY: -28, driftX: 8, duration: 5.4, delay: 0.2 },
  { id: 2, x: '84%', y: '14%', size: 6, opacity: 0.28, driftY: -32, driftX: -10, duration: 6.1, delay: 0.5 },
  { id: 3, x: '24%', y: '34%', size: 4, opacity: 0.24, driftY: -22, driftX: 6, duration: 4.8, delay: 0.8 },
  { id: 4, x: '76%', y: '32%', size: 7, opacity: 0.3, driftY: -36, driftX: -8, duration: 6.4, delay: 0.1 },
  { id: 5, x: '16%', y: '66%', size: 6, opacity: 0.32, driftY: -30, driftX: 10, duration: 5.8, delay: 0.6 },
  { id: 6, x: '86%', y: '62%', size: 5, opacity: 0.26, driftY: -26, driftX: -6, duration: 5.2, delay: 0.4 },
  { id: 7, x: '34%', y: '78%', size: 4, opacity: 0.22, driftY: -24, driftX: 5, duration: 4.9, delay: 0.9 },
  { id: 8, x: '68%', y: '80%', size: 6, opacity: 0.3, driftY: -34, driftX: -9, duration: 6.0, delay: 0.3 },
  { id: 9, x: '48%', y: '12%', size: 4, opacity: 0.28, driftY: -20, driftX: 4, duration: 5.1, delay: 0.7 },
  { id: 10, x: '90%', y: '44%', size: 4, opacity: 0.22, driftY: -25, driftX: -7, duration: 5.6, delay: 1.0 },
  { id: 11, x: '8%', y: '48%', size: 5, opacity: 0.25, driftY: -26, driftX: 7, duration: 5.3, delay: 0.35 },
  { id: 12, x: '54%', y: '86%', size: 5, opacity: 0.24, driftY: -22, driftX: -5, duration: 5.7, delay: 0.55 },
];

const TAGLINE_WORDS = ['Discover.', 'Connect.', 'Explore', 'Jalpaiguri.'];

interface SplashScreenProps {
  onComplete?: (targetView: ViewType) => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const { replaceView } = useNav();
  const { isAuthenticated, isProfileComplete, isLoading, user, firebaseUser } = useAuth();
  const { serviceAreaStatus } = useLocation();
  const prefersReducedMotion = useReducedMotion();

  const [isExiting, setIsExiting] = useState(false);

  const hasTriggeredExitRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const routingRef = useRef({
    isLoading,
    targetView: resolvePostSplashView({
      isAuthenticated,
      isOfficialAdmin:
        user?.role === 'admin' || isAuthorizedAdminEmail(user?.email || firebaseUser?.email),
      isProfileComplete,
      serviceAreaStatus,
    }),
  });

  routingRef.current = {
    isLoading,
    targetView: resolvePostSplashView({
      isAuthenticated,
      isOfficialAdmin:
        user?.role === 'admin' || isAuthorizedAdminEmail(user?.email || firebaseUser?.email),
      isProfileComplete,
      serviceAreaStatus,
    }),
  };

  useEffect(() => {
    sessionStorage.setItem('jpg_splash_shown', 'true');

    let finishTimer: number | undefined;
    let pollTimer: number | undefined;

    // Keep the branded animation inside the 1.5–2 second startup target.
    const minDisplayMs = prefersReducedMotion ? 900 : 1650;
    const exitTransitionMs = prefersReducedMotion ? 220 : 380;

    const triggerSmoothExit = () => {
      if (hasTriggeredExitRef.current) return;
      hasTriggeredExitRef.current = true;
      setIsExiting(true);

      finishTimer = window.setTimeout(() => {
        const nextView = routingRef.current.targetView;
        if (onCompleteRef.current) {
          onCompleteRef.current(nextView);
        } else {
          replaceView(nextView);
        }
      }, exitTransitionMs);
    };

    const startTime = performance.now();

    const mainTimer = window.setTimeout(() => {
      if (!routingRef.current.isLoading) {
        triggerSmoothExit();
        return;
      }

      // Wait briefly if Firebase auth restore is still completing (never hang past 4s total)
      pollTimer = window.setInterval(() => {
        const elapsed = performance.now() - startTime;
        if (!routingRef.current.isLoading || elapsed >= 4000) {
          if (pollTimer) window.clearInterval(pollTimer);
          triggerSmoothExit();
        }
      }, 50);
    }, minDisplayMs);

    return () => {
      window.clearTimeout(mainTimer);
      if (finishTimer) window.clearTimeout(finishTimer);
      if (pollTimer) window.clearInterval(pollTimer);
    };
  }, [prefersReducedMotion, replaceView]);

  return (
    <motion.div
      role="status"
      aria-label="Loading MYJPG"
      initial={{ opacity: 1, scale: 1 }}
      animate={
        isExiting
          ? { opacity: 0, scale: prefersReducedMotion ? 1 : 1.035 }
          : { opacity: 1, scale: 1 }
      }
      transition={{
        duration: prefersReducedMotion ? 0.22 : 0.38,
        ease: [0.22, 1, 0.36, 1],
      }}
      style={{
        backgroundColor: '#0A3B99',
        paddingTop: 'max(env(safe-area-inset-top, 0px), 1.5rem)',
        paddingRight: 'max(env(safe-area-inset-right, 0px), 1.5rem)',
        paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 1.5rem)',
        paddingLeft: 'max(env(safe-area-inset-left, 0px), 1.5rem)',
      }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center select-none overflow-hidden"
    >
      {/* Phase 1 (0-400ms): Smooth Branded Blue Gradient Backdrop */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: prefersReducedMotion ? 0.2 : 0.4, ease: 'easeOut' }}
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(96, 165, 250, 0.42) 0%, rgba(37, 99, 235, 0.16) 44%, rgba(7, 38, 97, 0) 74%), linear-gradient(165deg, #072661 0%, #0A46B8 46%, #1D6FF2 82%, #3B8FF6 100%)',
        }}
        className="absolute inset-0 pointer-events-none"
      />

      {/* Ambient Luminous Halos */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0, scale: 0.85 }}
        animate={
          prefersReducedMotion
            ? { opacity: 0.4, scale: 1 }
            : { opacity: [0.28, 0.48, 0.28], scale: [0.96, 1.06, 0.96] }
        }
        transition={
          prefersReducedMotion
            ? { duration: 0.3 }
            : { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
        }
        style={{
          background:
            'radial-gradient(circle, rgba(169, 208, 255, 0.45) 0%, rgba(40, 126, 240, 0.15) 50%, transparent 74%)',
        }}
        className="absolute w-[340px] h-[340px] sm:w-[440px] sm:h-[440px] rounded-full blur-3xl pointer-events-none"
      />

      {/* Subtle GPU-Friendly Floating Background Particles */}
      {!prefersReducedMotion && !isExiting && (
        <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
          {FLOATING_PARTICLES.map((p) => (
            <motion.span
              key={p.id}
              initial={{ opacity: 0, y: 0, x: 0 }}
              animate={{
                opacity: [0, p.opacity, p.opacity * 0.65, 0],
                y: [0, p.driftY * 0.5, p.driftY],
                x: [0, p.driftX * 0.5, p.driftX],
              }}
              transition={{
                duration: p.duration,
                delay: p.delay,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              style={{
                left: p.x,
                top: p.y,
                width: `${p.size}px`,
                height: `${p.size}px`,
                backgroundColor: '#D6E8FF',
                boxShadow: '0 0 10px rgba(169, 208, 255, 0.6)',
              }}
              className="absolute rounded-full"
            />
          ))}
        </div>
      )}

      {/* Centered Logo & Brand Typography Stack */}
      <div className="relative z-10 flex flex-col items-center justify-center w-full max-w-md text-center">
        {/* Phase 2 (400-1100ms): Hero Logo Container with Ripples, Orbital Light Trail & Bounce Settle */}
        <div className="relative flex items-center justify-center w-48 h-48 sm:w-56 sm:h-56 mb-6">
          {/* Glowing Circular Ripple 1 */}
          {!prefersReducedMotion && (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.55 }}
              animate={{ opacity: [0, 0.6, 0], scale: [0.55, 1.32, 1.65] }}
              transition={{
                delay: 0.4,
                duration: 1.4,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="absolute w-36 h-36 sm:w-44 sm:h-44 rounded-full border border-[#A9D0FF]/60 pointer-events-none"
            />
          )}

          {/* Continuous Subtle Circular Pulse Ring */}
          {!prefersReducedMotion && !isExiting && (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: [0.12, 0.38, 0.12], scale: [0.95, 1.16, 0.95] }}
              transition={{
                delay: 0.85,
                duration: 2.4,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className="absolute w-40 h-40 sm:w-48 sm:h-48 rounded-full border border-white/25 bg-[#60A5FA]/10 pointer-events-none"
            />
          )}

          {/* Animated Orbital Light Trail Arc around Logo */}
          {!prefersReducedMotion && !isExiting && (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0, rotate: 0 }}
              animate={{ opacity: 0.8, rotate: 360 }}
              transition={{
                opacity: { delay: 0.55, duration: 0.5 },
                rotate: { duration: 4.5, repeat: Infinity, ease: 'linear' },
              }}
              className="absolute w-44 h-44 sm:w-52 sm:h-52 pointer-events-none"
            >
              <svg viewBox="0 0 120 120" className="w-full h-full">
                <defs>
                  <linearGradient id="myjpg-light-trail" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#A9D0FF" stopOpacity="0" />
                    <stop offset="65%" stopColor="#D6E8FF" stopOpacity="0.65" />
                    <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.95" />
                  </linearGradient>
                </defs>
                <circle
                  cx="60"
                  cy="60"
                  r="56"
                  fill="none"
                  stroke="url(#myjpg-light-trail)"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeDasharray="95 260"
                />
              </svg>
            </motion.div>
          )}

          {/* Core Radial Glow Backdrop Behind Emblem */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 0.85, scale: 1 }}
            transition={{ delay: 0.4, duration: 0.65, ease: 'easeOut' }}
            style={{
              background:
                'radial-gradient(circle, rgba(255, 255, 255, 0.32) 0%, rgba(169, 208, 255, 0.16) 52%, transparent 75%)',
            }}
            className="absolute w-40 h-40 sm:w-44 sm:h-44 rounded-full blur-xl pointer-events-none"
          />

          {/* Exact Preserved MYJPG Transparent Logo with Scale + Gentle Settle Bounce */}
          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0, scale: 0.96 }
                : { opacity: 0, scale: 0.42 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1, scale: 1 }
                : { opacity: [0, 1, 1, 1], scale: [0.42, 1.07, 0.975, 1] }
            }
            transition={{
              delay: prefersReducedMotion ? 0.1 : 0.38,
              duration: prefersReducedMotion ? 0.3 : 0.72,
              times: prefersReducedMotion ? undefined : [0, 0.58, 0.8, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative flex items-center justify-center overflow-hidden rounded-full p-2"
          >
            <AppLogo
              variant="icon-only"
              size="2xl"
              showText={false}
              className="relative z-10 drop-shadow-[0_14px_30px_rgba(6,24,68,0.42)]"
            />

            {/* Subtle Diagonal Light Sweep across Emblem */}
            {!prefersReducedMotion && (
              <motion.div
                aria-hidden="true"
                initial={{ x: '-140%', opacity: 0 }}
                animate={{ x: '160%', opacity: [0, 0.65, 0] }}
                transition={{
                  delay: 0.72,
                  duration: 0.75,
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={{
                  background:
                    'linear-gradient(105deg, transparent 20%, rgba(255,255,255,0.45) 50%, transparent 80%)',
                }}
                className="absolute inset-0 z-20 pointer-events-none"
              />
            )}
          </motion.div>
        </div>

        {/* Phase 3 (1100-1600ms): MYJPG Brand Title */}
        <motion.h1
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            delay: prefersReducedMotion ? 0.2 : 1.08,
            duration: prefersReducedMotion ? 0.25 : 0.48,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="text-4xl sm:text-5xl font-black tracking-tight text-white drop-shadow-[0_4px_16px_rgba(7,38,97,0.35)] leading-none"
        >
          MY<span className="text-[#A9D0FF]">JPG</span>
        </motion.h1>

        {/* Phase 4 (1600-2200ms): Tagline with Staggered Word-by-Word Fade-In */}
        <p className="mt-3.5 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 px-4 text-sm sm:text-base font-semibold tracking-wide text-[#E6F1FF] leading-relaxed">
          {TAGLINE_WORDS.map((word, index) => (
            <motion.span
              key={word}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                delay: prefersReducedMotion ? 0.3 : 1.56 + index * 0.14,
                duration: prefersReducedMotion ? 0.2 : 0.36,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="inline-block"
            >
              {word}
            </motion.span>
          ))}
        </p>
      </div>
    </motion.div>
  );
};
