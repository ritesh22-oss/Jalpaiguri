import React from 'react';
import { Inbox } from '@novu/react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useNav } from '../../context/NavigationContext';

interface NovuNotificationInboxProps {
  subscriberId?: string;
}

export const NovuNotificationInbox: React.FC<NovuNotificationInboxProps> = ({ subscriberId: propSubscriberId }) => {
  const { user, firebaseUser } = useAuth();
  const { isDarkMode } = useTheme();
  const { navigate } = useNav();

  const resolvedSubscriberId =
    propSubscriberId ||
    user?.id ||
    user?.phone ||
    firebaseUser?.uid ||
    'jalpaiguri_citizen_demo_id';

  const applicationIdentifier =
    (typeof import.meta !== 'undefined' &&
      ((import.meta.env?.VITE_NOVU_APPLICATION_IDENTIFIER as string) ||
       (import.meta.env?.NEXT_PUBLIC_NOVU_APPLICATION_IDENTIFIER as string))) ||
    'GQ7NDHLR5sAE';

  return (
    <div className="novu-inbox-wrapper relative inline-flex items-center">
      <Inbox
        applicationIdentifier={applicationIdentifier}
        subscriberId={resolvedSubscriberId}
        appearance={{
          variables: {
            colorPrimary: '#007AFF',
            colorPrimaryForeground: '#ffffff',
            colorBackground: isDarkMode ? '#0F172A' : '#ffffff',
            colorForeground: isDarkMode ? '#F8FAFC' : '#11241C',
            colorNeutral: isDarkMode ? '#1E293B' : '#E8E4DA',
            fontSize: '13px',
          },
        } as any}
        routerPush={(path) => navigate(path as any)}
      />
    </div>
  );
};
