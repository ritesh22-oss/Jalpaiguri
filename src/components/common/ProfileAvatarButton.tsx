import React, { useEffect, useState } from 'react';
import { User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNav } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';

interface ProfileAvatarButtonProps {
  id?: string;
}

export const ProfileAvatarButton: React.FC<ProfileAvatarButtonProps> = ({ id }) => {
  const { user, firebaseUser, isAuthenticated, isLoading } = useAuth();
  const { navigate } = useNav();
  const { isBengali } = useLanguage();
  const [imageFailed, setImageFailed] = useState(false);

  const rawPhotoUrl = (user?.avatarUrl || firebaseUser?.photoURL || '').trim();
  const safePhotoUrl =
    !imageFailed && /^https?:\/\//i.test(rawPhotoUrl) ? rawPhotoUrl : '';

  useEffect(() => {
    setImageFailed(false);
  }, [rawPhotoUrl]);

  const hasValidSession = Boolean(isAuthenticated || firebaseUser || user);
  const resolvedName = (user?.name || firebaseUser?.displayName || '').trim();

  const initial = (() => {
    if (resolvedName) {
      const first = resolvedName.charAt(0);
      return first ? first.toUpperCase() : 'M';
    }
    if (user?.phone || firebaseUser?.phoneNumber) {
      return 'C';
    }
    return 'M';
  })();

  if (isLoading) {
    return (
      <div
        className="min-w-[48px] min-h-[48px] flex items-center justify-center shrink-0"
        aria-label={isBengali ? 'প্রোফাইল লোড হচ্ছে' : 'Loading profile'}
      >
        <div className="w-[34px] h-[34px] rounded-full bg-slate-200 dark:bg-[#11283D] animate-pulse" />
      </div>
    );
  }

  if (!hasValidSession) {
    return (
      <button
        id={id || 'header-signin-btn'}
        type="button"
        onClick={() => navigate('auth')}
        aria-label={isBengali ? 'সাইন ইন করুন' : 'Sign in to your account'}
        title={isBengali ? 'সাইন ইন' : 'Sign in'}
        className="min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center text-slate-700 dark:text-[#91A5B9] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-900/5 dark:hover:bg-white/[0.06] active:scale-[0.92] transition-[transform,colors] duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
      >
        <span className="w-[34px] h-[34px] rounded-full bg-[#DBEAFE] dark:bg-[#11283D] text-[#1E40AF] dark:text-[#38BDF8] flex items-center justify-center">
          <User className="w-[18px] h-[18px] stroke-[1.85]" />
        </span>
      </button>
    );
  }

  return (
    <button
      id={id}
      type="button"
      onClick={() => navigate('profile')}
      aria-label={isBengali ? 'আপনার প্রোফাইল খুলুন' : 'Open your profile'}
      title={isBengali ? 'আপনার প্রোফাইল' : 'Profile'}
      className="min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center hover:bg-slate-900/5 dark:hover:bg-white/[0.06] active:scale-[0.92] transition-transform duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
    >
      <span className="w-[34px] h-[34px] rounded-full bg-[#DBEAFE] dark:bg-[#1E3A5F] text-[#1E40AF] dark:text-[#E0F2FE] flex items-center justify-center overflow-hidden text-xs font-bold select-none">
        {safePhotoUrl ? (
          <img
            src={safePhotoUrl}
            alt=""
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <span aria-hidden="true">{initial}</span>
        )}
      </span>
    </button>
  );
};
