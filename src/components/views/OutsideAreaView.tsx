import React, { useState } from 'react';
import { JPGLogo } from '../common/JPGLogo';
import {
  MapPin,
  RefreshCw,
  Phone,
  ShieldAlert,
  Info,
  ChevronRight,
  ExternalLink,
  Compass,
  AlertCircle,
  LogOut,
  UserCheck
} from 'lucide-react';
import { useLocation } from '../../context/LocationContext';
import { useSafety } from '../../context/SafetyContext';
import { useAuth } from '../../context/AuthContext';
import { ViewType } from '../../types';

interface OutsideAreaViewProps {
  onNavigate: (view: ViewType) => void;
}

export const OutsideAreaView: React.FC<OutsideAreaViewProps> = ({ onNavigate }) => {
  const {
    location,
    requestCurrentLocation,
    status,
    errorMessage,
    serviceAreaValidation,
    serviceAreaMode,
    setServiceAreaMode,
    setSimulatedLocation,
    canUseDevSimulation,
    isSimulating
  } = useLocation();

  const { user, firebaseUser, isAuthenticated, isProfileComplete, logout } = useAuth();
  const { call112 } = useSafety();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showDevControls, setShowDevControls] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await requestCurrentLocation();
    setIsRefreshing(false);
  };

  const detectedCity = location?.city || location?.locality || 'Unknown City';
  const detectedState = location?.state || location?.country || 'Detected Region';
  const distanceText = serviceAreaValidation?.centerDistanceKm
    ? `${serviceAreaValidation.centerDistanceKm} km from Jalpaiguri`
    : null;

  return (
    <div className="min-h-screen bg-[#F8FBFF] dark:bg-[#020617] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col justify-between p-4 sm:p-6 max-w-lg mx-auto select-none transition-colors">
      {/* Top Header */}
      <div className="pt-4 sm:pt-6 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <JPGLogo size="sm" showText={true} />
          </div>

          <button
            onClick={() => onNavigate('safety-sos')}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/40 text-rose-600 dark:text-rose-400 text-xs font-bold rounded-full hover:bg-rose-100 dark:hover:bg-rose-900/80 transition-colors"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>SOS Hub</span>
          </button>
        </div>

        {/* User Auth Status Banner */}
        {isAuthenticated && (
          <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/40 rounded-2xl p-3 flex items-center justify-between text-xs transition-colors">
            <div className="flex items-center gap-2 min-w-0">
              <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="font-bold text-emerald-900 dark:text-emerald-200 truncate">
                  Authenticated: {user?.name || firebaseUser?.displayName || 'Citizen'}
                </p>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400/80 truncate">
                  Secure account session active
                </p>
              </div>
            </div>
            <button
              onClick={logout}
              className="px-2.5 py-1 text-[11px] font-bold text-rose-700 dark:text-rose-400 bg-rose-100/60 dark:bg-rose-950/60 rounded-lg hover:bg-rose-200/60 transition-colors shrink-0 flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              <span>Sign Out</span>
            </button>
          </div>
        )}

        {/* Primary Restriction Card */}
        <div className="bg-white dark:bg-[#0F172A] border border-[#E6EAF0] dark:border-white/10 rounded-[28px] p-6 sm:p-7 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] dark:shadow-none space-y-6 text-center transition-colors">
          <div className="relative w-16 h-16 rounded-2xl bg-[#FEF3F2] dark:bg-red-950/60 border border-[#FEE4E2] dark:border-red-800/40 text-[#D92D20] dark:text-red-400 mx-auto flex items-center justify-center">
            <MapPin className="w-7 h-7 text-[#D92D20] dark:text-red-400" />
          </div>

          <div className="space-y-2.5">
            <p className="inline-flex items-center justify-center gap-1.5 text-xs font-bold tracking-wide text-[#B42318] dark:text-red-400">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Service Area Restricted</span>
            </p>
            <h2 className="text-[21px] sm:text-[23px] font-extrabold text-[#11241C] dark:text-white tracking-tight leading-snug text-balance">
              MYJPG is currently available only in the Jalpaiguri service area.
            </h2>
            <p className="text-sm text-[#55685F] dark:text-[#A2B3AA] max-w-sm mx-auto leading-relaxed">
              MYJPG is a localized municipal platform built specifically for residents, workers, and civic services within Jalpaiguri.
            </p>
          </div>

          {/* Detected Location Box */}
          <div className="bg-[#F5F9FF] dark:bg-[#0B172A] border border-[#DCEAFE] dark:border-blue-900/40 rounded-2xl p-4 text-left space-y-3 transition-colors">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#DCEAFE]/80 dark:border-blue-900/30">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0052CC] dark:text-[#60A5FA]">
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span>Your current location</span>
              </div>
              <span className="text-xs font-bold text-[#B42318] dark:text-red-400 shrink-0">
                {isSimulating ? 'Simulated · ' : ''}Outside coverage
              </span>
            </div>

            <div className="space-y-1">
              <p className="text-base sm:text-[17px] font-extrabold text-[#11241C] dark:text-white tracking-tight leading-tight">
                {detectedCity}
              </p>
              <p className="text-xs font-medium text-[#475467] dark:text-[#A2B3AA] tabular-nums">
                {detectedState}{distanceText ? ` · ${distanceText}` : ''}
              </p>
            </div>
          </div>

          <p className="text-xs font-medium text-[#667085] dark:text-[#94A3B8]">
            We're not available in your current location yet.
          </p>

          {/* Action Buttons */}
          <div className="space-y-2.5 pt-1">
            <button
              onClick={handleRefresh}
              disabled={isRefreshing || status === 'detecting'}
              className="w-full min-h-[48px] py-3 px-5 rounded-2xl bg-[#007AFF] dark:bg-blue-600 hover:bg-[#0066D6] dark:hover:bg-blue-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm shadow-blue-600/20 active:scale-[0.985] transition-all duration-150 disabled:opacity-65 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] focus-visible:ring-offset-2"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Checking Real GPS...' : 'Check My Location Again'}</span>
            </button>

            <button
              onClick={call112}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-[#FFF5F5] dark:bg-red-950/35 border border-[#FECACA] dark:border-red-800/40 text-[#B42318] dark:text-red-300 font-bold text-xs flex items-center justify-center gap-2 hover:bg-[#FEE4E2]/80 dark:hover:bg-red-900/40 active:scale-[0.99] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
            >
              <Phone className="w-4 h-4 shrink-0 text-[#D92D20] dark:text-red-400" />
              <span>National Emergency 112 (Available Nationwide)</span>
            </button>
          </div>

          {errorMessage && (
            <div className="flex items-center gap-2 text-xs font-semibold text-[#B42318] dark:text-red-300 bg-[#FEF3F2] dark:bg-red-950/50 border border-[#FECDCA] dark:border-red-800/40 p-3 rounded-xl text-left">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Informative Guidance Card */}
        <div className="bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 rounded-3xl p-5 shadow-xs space-y-3 transition-colors">
          <div className="flex items-center gap-2 text-xs font-bold text-[#11241C] dark:text-white">
            <Info className="w-4 h-4 text-[#007AFF] dark:text-blue-400" />
            <span>Why is access restricted?</span>
          </div>
          <p className="text-xs text-[#55685F] dark:text-[#A2B3AA] leading-relaxed">
            To prevent misleading emergency response, phantom civic reporting, or inaccurate nearby service dispatch, MYJPG verifies your real device coordinates against the official municipal boundary.
          </p>
          <div className="pt-1 flex items-center justify-between text-xs font-bold text-[#007AFF] dark:text-blue-400">
            <button
              onClick={() => onNavigate('sexual-violence-support')}
              className="hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>View Emergency & Safety Resources</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Developer / Testing Switcher Toggle (hidden for ordinary production users) */}
      <div className="py-6 text-center space-y-3">
        {canUseDevSimulation && (
          <>
        <button
          type="button"
          onClick={() => setShowDevControls(prev => !prev)}
          className="text-xs font-semibold text-[#8C9B93] dark:text-[#A2B3AA] hover:text-[#11241C] dark:hover:text-white transition-colors cursor-pointer"
        >
          {showDevControls ? 'Hide Developer Test Controls ▲' : 'Developer / Testing Controls ▼'}
        </button>

        {showDevControls && (
          <div className="bg-white dark:bg-[#0F172A] border border-[#D2CEBE] dark:border-white/10 rounded-2xl p-4 text-left space-y-3 text-xs transition-colors">
            <div className="flex items-center justify-between border-b border-[#E8E4DA] dark:border-white/10 pb-2">
              <span className="font-bold text-[#11241C] dark:text-white">Coverage Mode:</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setServiceAreaMode('JALPAIGURI_CITY')}
                  className={`px-2 py-1 rounded-md font-bold cursor-pointer ${serviceAreaMode === 'JALPAIGURI_CITY' ? 'bg-[#007AFF] dark:bg-blue-600 text-white' : 'bg-[#F2F4F7] dark:bg-white/10 text-[#475467] dark:text-[#A2B3AA]'}`}
                >
                  City (Wards 1-25)
                </button>
                <button
                  type="button"
                  onClick={() => setServiceAreaMode('JALPAIGURI_DISTRICT')}
                  className={`px-2 py-1 rounded-md font-bold cursor-pointer ${serviceAreaMode === 'JALPAIGURI_DISTRICT' ? 'bg-[#007AFF] dark:bg-blue-600 text-white' : 'bg-[#F2F4F7] dark:bg-white/10 text-[#475467] dark:text-[#A2B3AA]'}`}
                >
                  District
                </button>
              </div>
            </div>

            <div>
              <p className="font-bold text-[#11241C] dark:text-white mb-1.5">Simulate Coordinates for Testing:</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSimulatedLocation('JALPAIGURI');
                    const nextView = !isAuthenticated
                      ? 'onboarding'
                      : !isProfileComplete
                        ? 'profile-setup'
                        : 'home';
                    console.log(`[LOCATION SIM] Onboarding state transition: outside-area -> ${nextView}`);
                    onNavigate(nextView);
                  }}
                  className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-transparent dark:border-blue-800/40 text-[#007AFF] dark:text-blue-300 font-bold text-center hover:bg-blue-100 cursor-pointer"
                >
                  ✓ Jalpaiguri (Inside)
                </button>
                <button
                  type="button"
                  onClick={() => setSimulatedLocation('CHENNAI')}
                  className="p-2 rounded-xl bg-[#FEF3F2] dark:bg-red-950/60 border border-transparent dark:border-red-800/40 text-[#D92D20] dark:text-red-400 font-bold text-center hover:bg-[#FEE4E2] cursor-pointer"
                >
                  ✕ Chennai (Outside)
                </button>
                <button
                  type="button"
                  onClick={() => setSimulatedLocation('KOLKATA')}
                  className="p-2 rounded-xl bg-[#FEF3F2] dark:bg-red-950/60 border border-transparent dark:border-red-800/40 text-[#D92D20] dark:text-red-400 font-bold text-center hover:bg-[#FEE4E2] cursor-pointer"
                >
                  ✕ Kolkata (Outside)
                </button>
                <button
                  type="button"
                  onClick={() => setSimulatedLocation('SILIGURI')}
                  className="p-2 rounded-xl bg-[#FEF3F2] dark:bg-red-950/60 border border-transparent dark:border-red-800/40 text-[#D92D20] dark:text-red-400 font-bold text-center hover:bg-[#FEE4E2] cursor-pointer"
                >
                  ✕ Siliguri (Outside)
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSimulatedLocation('RESET')}
              className="w-full py-2 rounded-xl bg-[#FAF8F5] dark:bg-[#121E19] border border-[#D2CEBE] dark:border-white/10 font-bold text-[#55685F] dark:text-[#A2B3AA] text-center hover:bg-[#F3F0E6] cursor-pointer"
            >
              Reset to Real Device GPS
            </button>
          </div>
        )}
          </>
        )}

        <p className="text-[11px] font-semibold text-[#8C9B93] dark:text-[#A2B3AA]">
          MYJPG • Official Municipal Service Area Protection
        </p>
      </div>
    </div>
  );
};
