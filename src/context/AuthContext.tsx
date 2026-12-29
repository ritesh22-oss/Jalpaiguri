import { sendPhoneCode, verifyPhoneCode, phoneAuthError, cancelPhoneAuth } from '../lib/phoneAuth';
import { authenticateWithTruecaller, TruecallerAuthResult, TruecallerPhase } from '../lib/truecallerAuth';
import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { UserProfile, BloodGroup, isAuthorizedAdminEmail } from '../types';
import { auth, db, googleProvider, isFirebaseConfigured, firebaseAuthReady } from '../lib/firebase';
import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithCredential,
  GoogleAuthProvider,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile as updateFirebaseProfile,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc } from '../lib/firestore';
import { unregisterCurrentToken } from '../services/pushNotificationService';
import { smartDiscoverService } from '../services/smartDiscoverService';

async function firebaseAdministrator(user: FirebaseUser) {
  if (user.emailVerified && isAuthorizedAdminEmail(user.email)) return true;
  try { return (await user.getIdTokenResult()).claims.admin === true; }
  catch { return false; }
}

function formatFirebaseAuthError(err: any): string {
  if (!err) return 'An error occurred. Please try again.';
  const code = err.code || '';
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
    return 'Incorrect email or password.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many login attempts. Please try again later.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Unable to connect. Please check your internet connection.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'This email is already registered. Try logging in instead.';
  }
  if (code === 'auth/user-not-found') {
    return 'No account found with this email.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 8 characters with a mix of characters.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'Please re-authenticate to perform this action.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in popup was closed before completing authentication.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked by your browser/WebView. Please allow popups or enable web popups in your app settings.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Sign-in request was cancelled by another authentication attempt.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized for Google Sign-In in Firebase Console.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email address using a different sign-in method.';
  }
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return 'Popups are not supported in this WebView environment. Falling back to web redirect...';
  }
  return err.message || 'Authentication error. Please try again.';
}

interface AuthContextType {
  user: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAuthUnavailable: boolean;
  isRedirectPending: boolean;
  isProfileComplete: boolean;
  deferProfileSetup: () => void;
  // Auth actions
  loginWithGoogle: (options?: { asAdmin?: boolean }) => Promise<{ success: boolean; isNewUser?: boolean; isAdmin?: boolean; message?: string }>;
  loginWithEmail: (email: string, password: string, options?: { asAdmin?: boolean }) => Promise<{ success: boolean; isNewUser?: boolean; isAdmin?: boolean; message?: string }>;
  registerWithEmail: (fullName: string, email: string, password: string) => Promise<{ success: boolean; needsVerification?: boolean; message?: string }>;
  sendVerificationEmail: () => Promise<{ success: boolean; message?: string }>;
  checkEmailVerified: () => Promise<{ verified: boolean; message?: string }>;
  resetPassword: (email: string) => Promise<{ success: boolean; message?: string }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; message?: string }>;
  sendPhoneOtp: (phoneNumber: string) => Promise<{ success: boolean; message?: string }>;
  verifyPhoneOtp: (otpCode: string) => Promise<{ success: boolean; isNewUser?: boolean; message?: string }>;
  loginWithTruecaller: (options?: { lang?: 'en' | 'bn'; onPhase?: (phase: TruecallerPhase) => void; signal?: AbortSignal }) => Promise<TruecallerAuthResult>;
  pendingPhone: string;
  setPendingPhone: (phone: string) => void;
  // Profile & Onboarding
  completeUserProfile: (data: Partial<UserProfile>) => Promise<boolean>;
  completeOnboarding: (data: Partial<UserProfile>) => Promise<boolean>;
  updateProfile: (data: Partial<UserProfile>) => Promise<boolean>;
  toggleRole: () => void;
  updateLocationInProfile: (locationInput: string | Partial<UserProfile>, coords?: { lat: number; lng: number }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** Authentication identity stays in Firebase Auth. Never copy email, role, or auth metadata
 * into the public Firestore profile document. */
const toPublicProfile = (profile: UserProfile): Omit<UserProfile, 'email' | 'role' | 'emailVerified' | 'authMethod'> => {
  const { email: _email, role: _role, emailVerified: _emailVerified, authMethod: _authMethod, ...publicProfile } = profile;
  return Object.fromEntries(Object.entries(publicProfile).filter(([, value]) => value !== undefined)) as typeof publicProfile;
};

const getFirebaseUserEmail = (fbUser: FirebaseUser | null | undefined): string => {
  if (!fbUser) return '';
  return (
    fbUser.email ||
    fbUser.providerData?.find((p) => Boolean(p?.email))?.email ||
    ''
  ).trim();
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAuthUnavailable, setIsAuthUnavailable] = useState(false);
  const [isRedirectPending, setIsRedirectPending] = useState<boolean>(() => {
    return localStorage.getItem('jpg_redirect_auth_pending') === 'true';
  });
  const [isProfileComplete, setIsProfileComplete] = useState(false);

  const [pendingPhone, setPendingPhone] = useState<string>('');
  const authEventGeneration = useRef(0);
  const authLog = (event: string, details: Record<string, unknown> = {}) => {
    console.info(`[AUTH ${new Date().toISOString()}] ${event}`, details);
  };

  // Helper to detect mobile browser or WebView / APK environment
  const isMobileOrWebView = (): boolean => {
    if (typeof window === 'undefined') return false;
    const ua = navigator.userAgent || navigator.vendor || (window as any).opera || '';
    
    // Explicit WebView indicators
    const isAndroidWebView = ua.includes('; wv') || (ua.includes('Android') && ua.includes('Version/'));
    const isIOSWebView = /(iPhone|iPod|iPad).*AppleWebKit(?!.*Safari)/i.test(ua);
    
    // Check for "wrapper" indicators commonly used by Webify or other APK creators
    const isWrapper = !!(window as any).ReactNativeWebView || 
                      !!(window as any).Android || 
                      !!(window as any).webkit?.messageHandlers ||
                      ua.includes('Webify') ||
                      ua.includes('FBAN') || ua.includes('FBAV') || 
                      ua.includes('Instagram');
                      
    const isMobileDevice = /android|iphone|ipad|ipod|blackberry|opera mini|iemobile|mobile/i.test(ua);
    const isStandalone = (window.navigator as any).standalone || window.matchMedia('(display-mode: standalone)').matches;
    
    // We favor popup for standard mobile browsers (Chrome/Safari) to avoid cross-origin storage issues on Vercel.
    // We only use redirect if it's a known restricted environment (PWA standalone, WebView, or Wrapper).
    // However, the user specifically requested to evaluate signInWithPopup for the web application.
    return isWrapper || isAndroidWebView || isIOSWebView || isStandalone;
  };

  const hasDismissedProfileSetup = (): boolean => {
    try {
      const uid = auth.currentUser?.uid;
      return Boolean(uid && localStorage.getItem(`jpg_has_dismissed_profile_setup:${uid}`) === 'true');
    } catch {
      return false;
    }
  };

  useEffect(() => {
    if (!user || user.id !== auth.currentUser?.uid) return;
    try {
      localStorage.setItem(`jpg_user_profile:${user.id}`, JSON.stringify(user));
      localStorage.setItem('jpg_user_profile', JSON.stringify(user));
    } catch { /* Firebase remains the identity source when storage is unavailable. */ }
  }, [user]);

  const deferProfileSetup = () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try { localStorage.setItem(`jpg_has_dismissed_profile_setup:${uid}`, 'true'); } catch {}
    setIsProfileComplete(true);
  };

  // Global Firebase Auth State Listener & Startup State Machine
  useEffect(() => {
    authLog('Firebase initialization started', { origin: window.location.origin, nativeAndroidBridge: Boolean((window as any).AndroidGoogleAuth) });

    let isMounted = true;
    let unsubscribe = () => {};

    if (isFirebaseConfigured && auth) {
      // Synchronize/Fetch Firestore Profile for Firebase User
      const syncUserProfile = async (fbUser: FirebaseUser, canApply: () => boolean = () => true) => {
        authLog('profile loading', { uid: fbUser.uid });
        try {
          const isOfficialAdmin = await firebaseAdministrator(fbUser);
          const userDocRef = doc(db, 'users', fbUser.uid);
          const userSnap = await getDoc(userDocRef);

          if (!isMounted || !canApply()) return;

          if (userSnap.exists()) {
            const data = userSnap.data() as UserProfile;
            const dismissedSetup = hasDismissedProfileSetup();
            const isComp = Boolean(((data.name || fbUser.displayName) && (data.location || isOfficialAdmin)) || dismissedSetup || data.tourCompleted === true);
            authLog('profile loaded', { uid: fbUser.uid, complete: isComp, adminResolved: isOfficialAdmin, adminSource: isOfficialAdmin ? 'configured-email-policy' : 'none' });

            const role = isOfficialAdmin ? 'admin' : 'citizen';

            let tourCompleted = data.tourCompleted;
            if (isComp) {
              tourCompleted = true;
              try {
                localStorage.setItem('jpg_has_onboarded', 'true');
                localStorage.setItem('jpg_has_seen_tour', 'true');
                if (data.tourCompleted !== true) {
                  updateDoc(userDocRef, { tourCompleted: true }).catch(() => {});
                }
              } catch (_) {}
            }

            const restoredUser: UserProfile = {
              id: fbUser.uid,
              name: data.name || fbUser.displayName || (isComp ? 'Citizen' : ''),
              phone: fbUser.phoneNumber || data.phone || '',
              email: fbUser.email || data.email || '',
              avatarUrl: data.avatarUrl || fbUser.photoURL || undefined,
              age: data.age,
              gender: data.gender,
              bloodGroup: data.bloodGroup || 'O+',
              location: data.location || '',
              role,
              language: data.language || 'English',
              isBloodDonor: data.isBloodDonor ?? false,
              isVolunteer: data.isVolunteer ?? false,
              cityPulseNotifications: data.cityPulseNotifications ?? true,
              themePreference: data.themePreference,
              tourCompleted: tourCompleted,
              tourLanguage: data.tourLanguage,
              tourVersion: data.tourVersion,
              createdAt: data.createdAt || new Date().toISOString()
            };

            setUser(restoredUser);
            setIsProfileComplete(isComp);
          } else {
            authLog('profile missing', { uid: fbUser.uid, adminResolved: isOfficialAdmin });
            const partialProfile: UserProfile = {
              id: fbUser.uid,
              name: fbUser.displayName || '',
              phone: fbUser.phoneNumber || '',
              email: fbUser.email || '',
              bloodGroup: 'O+',
              location: isOfficialAdmin ? 'Jalpaiguri' : '',
              role: isOfficialAdmin ? 'admin' : 'citizen',
              language: 'English',
              isBloodDonor: false,
              isVolunteer: false,
              cityPulseNotifications: true,
              createdAt: new Date().toISOString()
            };

            try {
              await setDoc(userDocRef, toPublicProfile(partialProfile));
            } catch (e) {
              console.warn('[PROFILE ERROR] Initial profile doc note:', e);
            }

            if (!isMounted || !canApply()) return;
            setUser(partialProfile);
            setIsProfileComplete(isOfficialAdmin || hasDismissedProfileSetup());
          }
        } catch (profileErr: any) {
          if (!isMounted || !canApply()) return;
          authLog('profile load failed; retaining Firebase session', { uid: fbUser.uid, code: profileErr?.code || 'unknown', message: profileErr?.message || String(profileErr) });
          // CRITICAL REQUIREMENT 6: Do NOT sign out if Firestore profile loading fails.
          // Restore matching cached profile from localStorage if available so returning users go straight to home offline.
          let cachedProfile: Partial<UserProfile> | null = null;
          try {
            const raw = localStorage.getItem(`jpg_user_profile:${fbUser.uid}`) || localStorage.getItem('jpg_user_profile');
            if (raw) {
              const parsed = JSON.parse(raw) as Partial<UserProfile>;
              if (parsed?.id === fbUser.uid) cachedProfile = parsed;
            }
          } catch (_) {}

          const isOfficialAdmin = await firebaseAdministrator(fbUser);
          const hadPriorSession = Boolean(
            cachedProfile?.location || cachedProfile?.tourCompleted || isOfficialAdmin || hasDismissedProfileSetup()
          );
          const fallbackProfile: UserProfile = {
            ...(cachedProfile || {}),
            id: fbUser.uid,
            name: cachedProfile?.name || fbUser.displayName || '',
            email: fbUser.email || cachedProfile?.email || '',
            phone: fbUser.phoneNumber || cachedProfile?.phone || '',
            bloodGroup: cachedProfile?.bloodGroup || 'O+',
            location: cachedProfile?.location || '',
            role: isOfficialAdmin ? 'admin' : 'citizen',
            language: cachedProfile?.language || 'English',
            createdAt: cachedProfile?.createdAt || new Date().toISOString()
          };
          setUser(fallbackProfile);
          setIsProfileComplete(Boolean((fallbackProfile.name && fallbackProfile.location) || hadPriorSession));
        }
      };

      firebaseAuthReady
        .then(async () => {
          try {
            const redirectPending = !(window as any).AndroidGoogleAuth && localStorage.getItem('jpg_redirect_auth_pending') === 'true';
            const result = redirectPending ? await getRedirectResult(auth) : null;
            if (result && result.user) {
              console.log('[AUTH] redirect result checked: Google sign-in success.');
              setFirebaseUser(result.user);
              await syncUserProfile(result.user);
            } else {
              console.log('[AUTH] redirect result checked: no pending redirect');
            }
          } catch (redirectErr: any) {
            console.warn(`[AUTH ERROR] code: ${redirectErr?.code || 'unknown'}, message: ${redirectErr?.message || redirectErr}`);
          } finally {
            localStorage.removeItem('jpg_redirect_auth_pending');
            if (isMounted) setIsRedirectPending(false);
          }

          // Attach onAuthStateChanged after persistence hydration
          if (!isMounted) return;
          unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
            if (!isMounted) return;
            setIsAuthUnavailable(false);
            const eventGeneration = ++authEventGeneration.current;
            authLog('Firebase auth state changed', { uid: fbUser?.uid || null, authenticated: Boolean(fbUser) });
            setFirebaseUser(fbUser);

            if (fbUser) {
              const isCurrentAuthEvent = () => eventGeneration === authEventGeneration.current && auth.currentUser?.uid === fbUser.uid;
              await syncUserProfile(fbUser, isCurrentAuthEvent);
              if (!isCurrentAuthEvent()) {
                authLog('discarded stale profile result', { uid: fbUser.uid, currentUid: auth.currentUser?.uid || null });
                return;
              }
            } else {
              authLog('Firebase confirmed signed out');
              setUser(null);
              setIsProfileComplete(false);
            }

            if (isMounted) {
              setIsLoading(false);
              console.log('[AUTH] Firebase initialization complete');
            }
          });
        }).catch((err: any) => {
          console.error(`[AUTH ERROR] code: ${err?.code || 'unknown'}, message: ${err?.message || err}`);
          if (isMounted) {
            setIsAuthUnavailable(true);
            setIsLoading(false);
          }
        });
    } else {
      setIsAuthUnavailable(true);
      setIsLoading(false);
    }

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  // 1. Google Sign-In with Firebase Popup (Primary) & Fallback Redirect
  const loginWithGoogle = async (
    options?: { asAdmin?: boolean }
  ): Promise<{ success: boolean; isNewUser?: boolean; isAdmin?: boolean; message?: string }> => {
    setIsLoading(true);
    authLog('Google sign-in started', { nativeAndroidBridge: Boolean((window as any).AndroidGoogleAuth) });

    try {
      if (!isFirebaseConfigured || !auth) {
        throw new Error('Firebase Auth is not initialized');
      }

      await firebaseAuthReady;
      let result;
      // Native Android APK Bridge Integration
      if (typeof window !== 'undefined' && (window as any).AndroidGoogleAuth) {
        console.log('[AUTH] Android Native GoogleAuth interface detected. Triggering Credential Manager...');
        try {
          const idToken: string = await new Promise((resolve, reject) => {
            const win = window as any;
            const cleanup = () => {
              if (win.onAndroidGoogleSignInSuccess === onSuccess) win.onAndroidGoogleSignInSuccess = undefined;
              if (win.onAndroidGoogleSignInError === onError) win.onAndroidGoogleSignInError = undefined;
            };
            const onSuccess = (token: string) => {
              cleanup();
              resolve(token);
            };
            const onError = (err: string) => {
              cleanup();
              reject(new Error(err || 'Google Sign-In could not complete. Please retry.'));
            };
            win.onAndroidGoogleSignInSuccess = onSuccess;
            win.onAndroidGoogleSignInError = onError;
            win.AndroidGoogleAuth.requestGoogleSignIn();
          });

          const credential = GoogleAuthProvider.credential(idToken);
          result = await signInWithCredential(auth, credential);
        } catch (nativeErr: any) {
          const rawMsg = String(nativeErr?.message || '');
          console.warn('[AUTH ERROR] Native Android GoogleAuth error:', rawMsg);
          if (/no credentials available|no eligible/i.test(rawMsg)) {
            throw new Error('No Google account is available on this device. Add a Google account in Settings and try again.');
          }
          throw nativeErr;
        }
      } else {
        try {
          // Primary: signInWithPopup opens Google Account Chooser
          result = await signInWithPopup(auth, googleProvider);
        } catch (popupErr: any) {
          if (
            popupErr?.code === 'auth/popup-blocked' ||
            popupErr?.code === 'auth/operation-not-supported-in-this-environment'
          ) {
            console.warn(`[AUTH ERROR] Popup blocked/unsupported (${popupErr?.code}), falling back to signInWithRedirect`);
            localStorage.setItem('jpg_redirect_auth_pending', 'true');
            setIsRedirectPending(true);
            if (options?.asAdmin) {
              try {
                sessionStorage.setItem('jpg_auth_as_admin', 'true');
              } catch (e) {}
            }
            await signInWithRedirect(auth, googleProvider);
            return { success: true, message: 'Redirecting to Google...' };
          }
          throw popupErr;
        }
      }

      const fbUser = result?.user;

      if (fbUser) {
        authLog('Google and Firebase sign-in succeeded', { uid: fbUser.uid, providerIds: fbUser.providerData.map((provider) => provider.providerId) });
        setFirebaseUser(fbUser);
        const isOfficialAdmin = await firebaseAdministrator(fbUser);

        if (options?.asAdmin && !isOfficialAdmin) {
          setIsLoading(false);
          return {
            success: false,
            isAdmin: false,
            message: 'Access Denied: Administrative console access is restricted exclusively to authorized municipal officers.'
          };
        }

        const userDocRef = doc(db, 'users', fbUser.uid);
        const assignedRole: 'admin' | 'citizen' = isOfficialAdmin ? 'admin' : 'citizen';

        let userSnap: any = null;
        try {
          userSnap = await getDoc(userDocRef);
        } catch (profileReadErr: any) {
          authLog('Google profile read failed; retaining identity', { uid: fbUser.uid, code: profileReadErr?.code || 'unknown', message: profileReadErr?.message || String(profileReadErr) });
        }

        if (userSnap && userSnap.exists()) {
          const profileData = userSnap.data() as UserProfile;
          const isExistingUser = Boolean(((profileData.name || fbUser.displayName) && (profileData.location || isOfficialAdmin)) || profileData.tourCompleted === true || hasDismissedProfileSetup());
          console.log(`[AUTH] profile loaded: Google user ${fbUser.uid}, complete=${isExistingUser}, admin=${isOfficialAdmin}`);
          localStorage.setItem('jpg_has_onboarded', 'true');
          if (isExistingUser) {
            try {
              localStorage.setItem('jpg_has_seen_tour', 'true');
              if (profileData.tourCompleted !== true) {
                updateDoc(userDocRef, { tourCompleted: true }).catch(() => {});
              }
            } catch (_) {}
          }

          const updatedProfile: UserProfile = {
            ...profileData,
            id: fbUser.uid,
            name: profileData.name || fbUser.displayName || '',
            avatarUrl: profileData.avatarUrl || fbUser.photoURL || undefined,
            location: profileData.location || (isOfficialAdmin || isExistingUser ? 'Jalpaiguri' : ''),
            role: assignedRole,
            email: fbUser.email || profileData.email || '',
            tourCompleted: isExistingUser ? true : profileData.tourCompleted
          };
          setUser(updatedProfile);
          setIsProfileComplete(isExistingUser);
          setIsLoading(false);
          return {
            success: true,
            isAdmin: isOfficialAdmin,
            isNewUser: !isExistingUser
          };
        } else {
          console.log(`[AUTH] profile initialized for Google user ${fbUser.uid} (admin=${isOfficialAdmin})`);
          const newProfile: UserProfile = {
            id: fbUser.uid,
            name: fbUser.displayName || (isOfficialAdmin ? 'Admin' : ''),
            email: fbUser.email || '',
            phone: fbUser.phoneNumber || '',
            avatarUrl: fbUser.photoURL || undefined,
            bloodGroup: 'O+',
            location: isOfficialAdmin ? 'Jalpaiguri' : '',
            role: assignedRole,
            language: 'English',
            isBloodDonor: false,
            isVolunteer: false,
            cityPulseNotifications: true,
            createdAt: new Date().toISOString()
          };

          if (userSnap !== null) {
            try {
              await setDoc(userDocRef, toPublicProfile(newProfile));
            } catch (e) {
              console.warn('[PROFILE ERROR] Initial profile doc creation note:', e);
            }
          }

          setUser(newProfile);
          setIsProfileComplete(isOfficialAdmin);
          setIsLoading(false);
          return {
            success: true,
            isAdmin: isOfficialAdmin,
            isNewUser: !isOfficialAdmin
          };
        }
      }
      setIsLoading(false);
      return { success: false, message: 'Google authentication was cancelled.' };
    } catch (err: any) {
      setIsLoading(false);
      console.warn(`[AUTH ERROR] code: ${err?.code || 'unknown'}, message: ${err?.message || err?.toString()}`);
      const msg = formatFirebaseAuthError(err);
      return { success: false, message: msg };
    }
  };

  // 1b. Email & Password Sign In
  const loginWithEmail = async (
    email: string,
    password: string,
    options?: { asAdmin?: boolean }
  ): Promise<{ success: boolean; isNewUser?: boolean; isAdmin?: boolean; message?: string }> => {
    setIsLoading(true);
    try {
      if (!isFirebaseConfigured || !auth) {
        throw new Error('Firebase Auth is not initialized');
      }

      const trimmedEmail = email.trim();
      const result = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      const fbUser = result.user;

      if (fbUser) {
        const isOfficialAdmin = await firebaseAdministrator(fbUser);

        // Strict Admin Security Check: Only authorized municipal administrators can access the Admin portal.
        if (options?.asAdmin && !isOfficialAdmin) {
          setIsLoading(false);
          return {
            success: false,
            isAdmin: false,
            message: 'Access Denied: Only verified municipal administrators can access the Admin portal. Standard accounts receive citizen privileges.'
          };
        }

        const userDocRef = doc(db, 'users', fbUser.uid);
        const userSnap = await getDoc(userDocRef);
        const assignedRole: 'admin' | 'citizen' = isOfficialAdmin ? 'admin' : 'citizen';

        if (userSnap.exists()) {
          const profileData = userSnap.data() as UserProfile;
          const isExistingUser = Boolean(profileData.name && profileData.location);
          if (isExistingUser) {
            try {
              localStorage.setItem('jpg_has_seen_tour', 'true');
              if (profileData.tourCompleted !== true) {
                updateDoc(userDocRef, { tourCompleted: true }).catch(() => {});
              }
            } catch (_) {}
          }

          const updatedProfile: UserProfile = {
            ...profileData,
            role: assignedRole,
            email: fbUser.email || profileData.email || '',
            emailVerified: fbUser.emailVerified,
            authMethod: 'email',
            tourCompleted: isExistingUser ? true : profileData.tourCompleted
          };
          setUser(updatedProfile);
          localStorage.setItem('jpg_user_profile', JSON.stringify(updatedProfile));
          localStorage.setItem('jpg_has_onboarded', 'true');
          setIsProfileComplete(Boolean(updatedProfile.name && updatedProfile.location));
          setIsLoading(false);
          return {
            success: true,
            isAdmin: isOfficialAdmin,
            isNewUser: !profileData.name || !profileData.location
          };
        } else {
          const newProfile: UserProfile = {
            id: fbUser.uid,
            name: fbUser.displayName || '',
            email: fbUser.email || '',
            phone: fbUser.phoneNumber || '',
            bloodGroup: 'O+',
            location: '',
            role: assignedRole,
            language: 'English',
            isBloodDonor: false,
            isVolunteer: false,
            cityPulseNotifications: true,
            emailVerified: fbUser.emailVerified,
            authMethod: 'email',
            createdAt: new Date().toISOString()
          };

          try {
            await setDoc(userDocRef, toPublicProfile(newProfile));
          } catch (e) {
            console.warn('Initial profile doc write note:', e);
          }

          setUser(newProfile);
          localStorage.setItem('jpg_user_profile', JSON.stringify(newProfile));
          localStorage.setItem('jpg_has_onboarded', 'true');
          setIsProfileComplete(false);
          setIsLoading(false);
          return {
            success: true,
            isAdmin: isOfficialAdmin,
            isNewUser: true
          };
        }
      }
      setIsLoading(false);
      return { success: false, message: 'Authentication was cancelled.' };
    } catch (err: any) {
      setIsLoading(false);
      console.warn('Email login error:', err);
      return { success: false, message: formatFirebaseAuthError(err) };
    }
  };

  // 1c. Email & Password Sign Up
  const registerWithEmail = async (
    fullName: string,
    email: string,
    password: string
  ): Promise<{ success: boolean; needsVerification?: boolean; message?: string }> => {
    setIsLoading(true);
    try {
      if (!isFirebaseConfigured || !auth) {
        throw new Error('Firebase Auth is not initialized');
      }

      const trimmedName = fullName.trim();
      const trimmedEmail = email.trim();

      const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
      const fbUser = cred.user;

      // Update Firebase Profile displayName
      try {
        await updateFirebaseProfile(fbUser, { displayName: trimmedName });
      } catch (pErr) {
        console.warn('Profile name update note:', pErr);
      }

      // Send Firebase Email Verification
      try {
        await sendEmailVerification(fbUser);
      } catch (vErr) {
        console.warn('Verification dispatch note:', vErr);
      }

      const isOfficialAdmin = await firebaseAdministrator(fbUser);
      const assignedRole: 'admin' | 'citizen' = isOfficialAdmin ? 'admin' : 'citizen';

      const newProfile: UserProfile = {
        id: fbUser.uid,
        name: trimmedName,
        email: trimmedEmail,
        phone: '',
        bloodGroup: 'O+',
        location: '',
        role: assignedRole,
        language: 'English',
        isBloodDonor: false,
        isVolunteer: false,
        cityPulseNotifications: true,
        emailVerified: fbUser.emailVerified,
        authMethod: 'email',
        createdAt: new Date().toISOString()
      };

      try {
        await setDoc(doc(db, 'users', fbUser.uid), toPublicProfile(newProfile));
      } catch (e) {
        console.warn('Initial firestore write note:', e);
      }

      setUser(newProfile);
      localStorage.setItem('jpg_user_profile', JSON.stringify(newProfile));
      localStorage.setItem('jpg_has_onboarded', 'true');
      setIsProfileComplete(false);
      setIsLoading(false);
      return {
        success: true,
        needsVerification: !fbUser.emailVerified,
        message: 'Account created! A verification link has been sent to your email.'
      };
    } catch (err: any) {
      setIsLoading(false);
      console.warn('Email registration error:', err);
      return { success: false, message: formatFirebaseAuthError(err) };
    }
  };

  // 1d. Resend Email Verification
  const sendVerificationEmail = async (): Promise<{ success: boolean; message?: string }> => {
    try {
      if (!auth || !auth.currentUser) {
        return { success: false, message: 'No active session found.' };
      }
      await sendEmailVerification(auth.currentUser);
      return { success: true, message: 'Verification email sent! Please check your inbox.' };
    } catch (err: any) {
      return { success: false, message: formatFirebaseAuthError(err) };
    }
  };

  // 1e. Check Email Verification Status
  const checkEmailVerified = async (): Promise<{ verified: boolean; message?: string }> => {
    try {
      if (!auth || !auth.currentUser) {
        return { verified: false, message: 'No active user found.' };
      }
      await auth.currentUser.reload();
      const verified = Boolean(auth.currentUser.emailVerified);
      if (verified && user) {
        const updated = { ...user, emailVerified: true };
        setUser(updated);
        localStorage.setItem('jpg_user_profile', JSON.stringify(updated));
        if (isFirebaseConfigured && db && user.id) {
          try {
            // Verification status is held by Firebase Auth; do not mirror auth metadata publicly.
          } catch (_) {}
        }
      }
      return {
        verified,
        message: verified ? 'Email verified successfully!' : 'Email not verified yet. Please click the link in your email.'
      };
    } catch (err: any) {
      return { verified: false, message: formatFirebaseAuthError(err) };
    }
  };

  // 1f. Send Password Reset Email
  const resetPassword = async (email: string): Promise<{ success: boolean; message?: string }> => {
    try {
      if (!isFirebaseConfigured || !auth) {
        throw new Error('Firebase Auth is not initialized');
      }
      await sendPasswordResetEmail(auth, email.trim());
      return {
        success: true,
        message: 'Password reset link sent to your email. Please check your inbox.'
      };
    } catch (err: any) {
      return { success: false, message: formatFirebaseAuthError(err) };
    }
  };

  // 1g. Change Password
  const changePassword = async (currentPassword: string, newPassword: string): Promise<{ success: boolean; message?: string }> => {
    try {
      if (!auth || !auth.currentUser || !auth.currentUser.email) {
        return { success: false, message: 'You must be logged in to change your password.' };
      }
      const credential = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
      await reauthenticateWithCredential(auth.currentUser, credential);
      await updatePassword(auth.currentUser, newPassword);
      return { success: true, message: 'Password updated successfully!' };
    } catch (err: any) {
      return { success: false, message: formatFirebaseAuthError(err) };
    }
  };

  const loginWithTruecaller = async (options?: {
    lang?: 'en' | 'bn';
    onPhase?: (phase: TruecallerPhase) => void;
    signal?: AbortSignal;
  }): Promise<TruecallerAuthResult> => {
    return authenticateWithTruecaller({
      lang: options?.lang || 'en',
      onPhase: options?.onPhase,
      signal: options?.signal,
    });
  };

  const sendPhoneOtp = async (phoneNumber: string) => {
    try {
      await sendPhoneCode(phoneNumber);
      setPendingPhone(phoneNumber);
      return { success: true };
    } catch (error) {
      return { success: false, message: phoneAuthError(error) };
    }
  };

  const verifyPhoneOtp = async (otpCode: string) => {
    try {
      const credential = await verifyPhoneCode(otpCode);
      setFirebaseUser(credential.user);
      const profile = await getDoc(doc(db, 'users', credential.user.uid));
      const data = profile.data();
      return { success: true, isNewUser: !data?.name || !data?.location };
    } catch (error) {
      return { success: false, message: phoneAuthError(error) };
    }
  };

  // 5. Complete or Update User Profile
  const completeUserProfile = async (data: Partial<UserProfile>): Promise<boolean> => {
    if (!auth.currentUser || !firebaseUser) return false;

    const userId = firebaseUser.uid;
    if (!userId) return false;

    const updatedProfile: UserProfile = {
      ...(user || {}),
      id: userId,
      name: data.name || user?.name || 'Citizen of Jalpaiguri',
      phone: firebaseUser?.phoneNumber || data.phone || user?.phone || '',
      email: data.email || user?.email || firebaseUser?.email || '',
      age: data.age ?? user?.age ?? 25,
      gender: data.gender ?? user?.gender ?? 'Male',
      bloodGroup: data.bloodGroup ?? user?.bloodGroup ?? 'O+',
      location: data.location || user?.location || 'Kadamtala, Jalpaiguri',
      role: user?.role || 'citizen',
      language: data.language || user?.language || 'English',
      isBloodDonor: data.isBloodDonor ?? user?.isBloodDonor ?? false,
      isVolunteer: data.isVolunteer ?? user?.isVolunteer ?? false,
      cityPulseNotifications: data.cityPulseNotifications !== undefined ? data.cityPulseNotifications : user?.cityPulseNotifications,
      themePreference: data.themePreference !== undefined ? data.themePreference : user?.themePreference,
      tourCompleted: data.tourCompleted ?? user?.tourCompleted,
      tourLanguage: data.tourLanguage ?? user?.tourLanguage,
      tourVersion: data.tourVersion ?? user?.tourVersion,
      avatarUrl: data.avatarUrl !== undefined ? data.avatarUrl : user?.avatarUrl,
      createdAt: user?.createdAt || new Date().toISOString()
    };

    try {
      await setDoc(doc(db, 'users', userId), toPublicProfile(updatedProfile), { merge: true });
    } catch (_) {
      return false;
    }
    setUser(updatedProfile);
    localStorage.setItem('jpg_has_onboarded', 'true');
    setIsProfileComplete(true);

    return true;
  };

  // 6. Update user's saved location with full geo-metadata
  const updateLocationInProfile = async (
    locationInput: string | Partial<UserProfile>,
    coords?: { lat: number; lng: number }
  ) => {
    if (!user) return;
    const locationData: Partial<UserProfile> = typeof locationInput === 'string'
      ? { location: locationInput, coordinates: coords }
      : locationInput;

    const updated: UserProfile = {
      ...user,
      ...locationData,
      locationUpdatedAt: new Date().toISOString()
    };
    setUser(updated);
    localStorage.setItem('jpg_user_profile', JSON.stringify(updated));

    if (isFirebaseConfigured && db && user.id) {
      try {
        const firestorePayload: Record<string, any> = {
          locationUpdatedAt: new Date().toISOString()
        };
        if (updated.location) firestorePayload.location = updated.location;
        if (updated.coordinates) firestorePayload.coordinates = updated.coordinates;
        if (updated.latitude !== undefined) firestorePayload.latitude = updated.latitude;
        if (updated.longitude !== undefined) firestorePayload.longitude = updated.longitude;
        if (updated.accuracy !== undefined) firestorePayload.accuracy = updated.accuracy;
        if (updated.city !== undefined) firestorePayload.city = updated.city;
        if (updated.district !== undefined) firestorePayload.district = updated.district;
        if (updated.state !== undefined) firestorePayload.state = updated.state;
        if (updated.pincode !== undefined) firestorePayload.pincode = updated.pincode;
        if (updated.locationSource !== undefined) firestorePayload.locationSource = updated.locationSource;
        if (updated.serviceAreaStatus !== undefined) firestorePayload.serviceAreaStatus = updated.serviceAreaStatus;

        await updateDoc(doc(db, 'users', user.id), firestorePayload);
      } catch (e) {
        console.warn('Error updating location in Firestore:', e);
      }
    }
  };

  const completeOnboarding = async (data: Partial<UserProfile>): Promise<boolean> => {
    return completeUserProfile(data);
  };

  const updateProfile = async (data: Partial<UserProfile>): Promise<boolean> => {
    return completeUserProfile(data);
  };

  const toggleRole = () => {
    if (!user || !firebaseUser) return;
    if (user.role !== 'admin') {
      if (!firebaseUser.emailVerified || !isAuthorizedAdminEmail(firebaseUser.email)) {
        console.warn('[AUTH] Admin role switch blocked: account lacks verified administrator authorization.');
        return;
      }
    }
    const nextRole = user.role === 'admin' ? 'citizen' : 'admin';
    const updated = { ...user, role: nextRole as any };
    setUser(updated);
    localStorage.setItem('jpg_user_profile', JSON.stringify(updated));
  };

  // 7. Logout



  const logout = async () => {
    authLog('explicit logout requested', { uid: auth.currentUser?.uid || null, source: 'AuthContext.logout' });
    cancelPhoneAuth();
    try {
      const currentToken = auth?.currentUser ? await auth.currentUser.getIdToken().catch(() => null) : null;
      await unregisterCurrentToken(currentToken);
    } catch {
      // Never block sign-out if push disassociation fails.
    }
    smartDiscoverService.clearLocalSessionOnLogout();
    try {
      if (isFirebaseConfigured && auth) {
        await firebaseSignOut(auth);
      }
    } catch (e) {
      console.warn('Firebase sign out error:', e);
    }
    setUser(null);
    setFirebaseUser(null);
    localStorage.removeItem('jpg_user_profile');
    localStorage.removeItem('jpg_has_dismissed_profile_setup');
    setIsProfileComplete(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        isAuthenticated: Boolean(firebaseUser),
        isLoading,
        isAuthUnavailable,
        isRedirectPending,
        isProfileComplete,
        deferProfileSetup,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        sendVerificationEmail,
        checkEmailVerified,
        resetPassword,
        changePassword,
        sendPhoneOtp,
        verifyPhoneOtp,
        loginWithTruecaller,
        pendingPhone,
        setPendingPhone,
        completeUserProfile,
        completeOnboarding,
        updateProfile,
        toggleRole,
        updateLocationInProfile,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
