import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Calendar,
  CalendarPlus,
  Droplet,
  HeartHandshake,
  ShieldCheck
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { useLocation } from '../../context/LocationContext';
import { useLanguage } from '../../context/LanguageContext';
import { VERIFIED_BLOOD_BANKS } from '../../data/cityUpgradeData';
import type { BloodBankRecord } from '../../types/cityUpgrade';
import type { BloodCamp, CampRegistration } from '../../types/bloodConnect';
import {
  subscribeMyOrganizedCamps,
  subscribePublicBloodCamps,
  subscribeUserCampRegistrations
} from '../../services/bloodConnectService';
import { apiUrl } from '../../lib/apiUrl';
import { BloodHeroAndActions } from '../blood/BloodHeroAndActions';
import { EmergencyRequestsSection } from '../blood/EmergencyRequestsSection';
import { LiveCampsFeedSection } from '../blood/LiveCampsFeedSection';
import { BloodBankDirectorySection } from '../blood/BloodBankDirectorySection';
import { DonorDiscoverySection } from '../blood/DonorDiscoverySection';
import { CampPublishingWizard } from '../blood/CampPublishingWizard';
import { OrganizerCampManager } from '../blood/OrganizerCampManager';
import { MyBloodActivityView } from '../blood/MyBloodActivityView';

type BloodConnectTab = 'overview' | 'camps' | 'requests' | 'donors' | 'banks';

export const BloodView: React.FC = () => {
  const { navigate, goBack, params } = useNav();
  const { bloodDonors, bloodRequests, showToast } = useApp();
  const { user, firebaseUser } = useAuth();
  const { location: userLocation } = useLocation();
  const { isBengali } = useLanguage();

  const [activeTab, setActiveTab] = useState<BloodConnectTab>('overview');
  const [publicCamps, setPublicCamps] = useState<BloodCamp[]>([]);
  const [myOrganizedCamps, setMyOrganizedCamps] = useState<BloodCamp[]>([]);
  const [registrationsMap, setRegistrationsMap] = useState<Record<string, CampRegistration>>({});
  const [bloodBanks, setBloodBanks] = useState<BloodBankRecord[]>(VERIFIED_BLOOD_BANKS);
  const [loadingCamps, setLoadingCamps] = useState(true);

  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingCamp, setEditingCamp] = useState<BloodCamp | null>(null);
  const [managingCamp, setManagingCamp] = useState<BloodCamp | null>(null);
  const [activityOpen, setActivityOpen] = useState(false);

  const currentUid = firebaseUser?.uid || null;

  useEffect(() => {
    const reqTab = String(params?.tab || '').toLowerCase();
    const action = String(params?.action || '').toLowerCase();
    if (reqTab === 'camps') setActiveTab('camps');
    else if (reqTab === 'requests' || reqTab === 'request') setActiveTab('requests');
    else if (reqTab === 'donors') setActiveTab('donors');
    else if (reqTab === 'banks') setActiveTab('banks');
    else if (reqTab === 'overview') setActiveTab('overview');

    if (action === 'organize') {
      setEditingCamp(null);
      setWizardOpen(true);
    } else if (action === 'activity') {
      setActivityOpen(true);
    }
  }, [params?.tab, params?.action]);

  useEffect(() => {
    setLoadingCamps(true);
    const unsubPublic = subscribePublicBloodCamps(
      (list) => {
        setPublicCamps(list);
        setLoadingCamps(false);
      },
      () => setLoadingCamps(false)
    );
    const unsubOrg = subscribeMyOrganizedCamps(currentUid, setMyOrganizedCamps);
    const unsubReg = subscribeUserCampRegistrations(currentUid, setRegistrationsMap);

    fetch(apiUrl('/api/city/blood-hub'))
      .then((r) => (r.ok ? r.json() : null))
      .then((data: any) => {
        if (Array.isArray(data?.bloodBanks) && data.bloodBanks.length > 0) {
          setBloodBanks(data.bloodBanks);
        }
      })
      .catch(() => {});

    return () => {
      unsubPublic();
      unsubOrg();
      unsubReg();
    };
  }, [currentUid]);

  const activeRequestsCount = useMemo(() => {
    const now = Date.now();
    return bloodRequests.filter((r) => {
      let expiryMs: number | null = null;
      if (r.expiresAt) {
        const parsed = new Date(r.expiresAt).getTime();
        if (!Number.isNaN(parsed)) expiryMs = parsed;
      } else if (r.createdAt) {
        const created = new Date(r.createdAt).getTime();
        if (!Number.isNaN(created)) expiryMs = created + 48 * 60 * 60 * 1000;
      }
      const expired = expiryMs !== null ? expiryMs <= now : false;
      return (r.status === 'Open' || r.status === 'Searching') && !expired;
    }).length;
  }, [bloodRequests]);

  const liveCampsCount = useMemo(
    () => publicCamps.filter((c) => c.status === 'published' || c.status === 'ongoing').length,
    [publicCamps]
  );

  const myRequests = useMemo(
    () => (currentUid ? bloodRequests.filter((r) => r.userId === currentUid) : []),
    [bloodRequests, currentUid]
  );

  const requireAuthAndNavigate = (fallbackAction?: () => void) => {
    if (!currentUid) {
      showToast('Please sign in first to continue in Blood Connect.', 'info');
      navigate('auth');
      return;
    }
    if (fallbackAction) fallbackAction();
  };

  const openWizardForCreate = () => {
    if (!currentUid) {
      showToast('Please sign in first to organize a community blood camp.', 'info');
      navigate('auth');
      return;
    }
    setEditingCamp(null);
    setWizardOpen(true);
  };

  return (
    <div className="min-h-screen w-full bg-[#FFF9FA] dark:bg-[#0B132B] pb-24 transition-colors">
      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#0B132B]/90 backdrop-blur-md border-b border-rose-100 dark:border-white/10 px-4 py-3">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={goBack}
              aria-label="Go back"
              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-200 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950/70 text-[#E11D48] dark:text-rose-400 flex items-center justify-center shrink-0">
              <Droplet className="w-4 h-4 fill-current animate-blood-drop" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                {isBengali ? 'ব্লাড কানেক্ট' : 'Blood Connect'}
              </h1>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {isBengali ? 'জলপাইগুড়ি কমিউনিটি রক্তদান নেটওয়ার্ক' : 'Jalpaiguri Community Blood Network'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => requireAuthAndNavigate(() => setActivityOpen(true))}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-rose-50 dark:bg-[#132544] border border-rose-200/80 dark:border-white/10 text-[#E11D48] dark:text-rose-200 px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">{isBengali ? 'আমার কার্যক্রম' : 'My Activity'}</span>
            </button>
          </div>
        </div>

        {/* Clean Section Navigation Tabs */}
        <div className="max-w-4xl mx-auto mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'overview', label: isBengali ? 'সংক্ষিপ্ত' : 'Overview' },
              { id: 'camps', label: isBengali ? `শিবির (${liveCampsCount})` : `Camps (${liveCampsCount})` },
              { id: 'requests', label: isBengali ? `জরুরি (${activeRequestsCount})` : `Emergency (${activeRequestsCount})` },
              { id: 'donors', label: isBengali ? 'রক্তদাতা' : 'Donors' },
              { id: 'banks', label: isBengali ? 'ব্লাড ব্যাংক' : 'Blood Banks' }
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                activeTab === t.id
                  ? 'bg-[#E11D48] border-[#E11D48] text-white shadow-xs'
                  : 'bg-white dark:bg-[#0F1E3A] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-5 space-y-6">
        {activeTab === 'overview' && (
          <>
            <BloodHeroAndActions
              isBengali={isBengali}
              isDonorRegistered={Boolean(user?.isBloodDonor)}
              activeRequestsCount={activeRequestsCount}
              liveCampsCount={liveCampsCount}
              onBecomeDonor={() => navigate('donor-settings')}
              onRequestBlood={() => navigate('create-blood-request')}
              onFindDonors={() => setActiveTab('donors')}
              onOpenBloodBanks={() => setActiveTab('banks')}
              onOrganizeCamp={openWizardForCreate}
            />

            <EmergencyRequestsSection
              requests={bloodRequests}
              currentUid={currentUid}
              currentUserName={user?.name}
              currentUserLocality={userLocation?.locality || userLocation?.city || 'Jalpaiguri'}
              currentUserBloodGroup={user?.bloodGroup}
              userLocation={userLocation}
              isBengali={isBengali}
              compactMode
              onCreateRequest={() => navigate('create-blood-request')}
              onRequireAuth={() => {
                showToast('Please sign in first to respond to an urgent blood need.', 'info');
                navigate('auth');
              }}
              onNavigateDirections={(req) =>
                navigate('maps-explorer', {
                  destinationQuery: req.hospitalName,
                  destinationLat: req.lat,
                  destinationLng: req.lng
                })
              }
              onToast={showToast}
            />

            {loadingCamps ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {[0, 1].map((idx) => (
                  <div
                    key={idx}
                    className="h-56 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-rose-100 dark:border-white/10 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <LiveCampsFeedSection
                camps={publicCamps}
                userLocation={userLocation}
                registrationsMap={registrationsMap}
                isBengali={isBengali}
                compactStrip
                onSelectCamp={(camp) => navigate('blood-camp-detail', { campId: camp.id })}
                onExploreAll={() => setActiveTab('camps')}
                onOrganizeCamp={openWizardForCreate}
              />
            )}

            <BloodBankDirectorySection
              bloodBanks={bloodBanks}
              isBengali={isBengali}
              onNavigateDirections={(bank) =>
                navigate('maps-explorer', {
                  destinationQuery: bank.name,
                  destinationLat: bank.lat,
                  destinationLng: bank.lng
                })
              }
            />

            {/* Trust & Medical Safety Footer Notice */}
            <section className="rounded-2xl bg-white dark:bg-[#0F1E3A] border border-slate-200/80 dark:border-white/10 p-4 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#007AFF] shrink-0 mt-0.5" />
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 leading-relaxed">
                <p className="font-extrabold text-slate-900 dark:text-white">
                  {isBengali ? 'সুরক্ষা ও গোপনীয়তা নীতি' : 'Medical Screening & Privacy Standard'}
                </p>
                <p>
                  {isBengali
                    ? 'এমওয়াইজেপিজি কোনো চিকিৎসা কর্তৃপক্ষ বা ব্লাড ব্যাংক নয়। সমস্ত রক্ত পরীক্ষা ও দাতার যোগ্যতা অনুমোদিত ব্লাড ব্যাংকে চিকিৎসকের মাধ্যমে সম্পন্ন হয়।'
                    : 'MYJPG connects Jalpaiguri residents with consented donors, official blood centres, and verified camps. Medical donor eligibility and blood screening happen strictly onsite by partner medical staff.'}
                </p>
              </div>
            </section>
          </>
        )}

        {activeTab === 'camps' && (
          <LiveCampsFeedSection
            camps={publicCamps}
            userLocation={userLocation}
            registrationsMap={registrationsMap}
            isBengali={isBengali}
            onSelectCamp={(camp) => navigate('blood-camp-detail', { campId: camp.id })}
            onOrganizeCamp={openWizardForCreate}
          />
        )}

        {activeTab === 'requests' && (
          <EmergencyRequestsSection
            requests={bloodRequests}
            currentUid={currentUid}
            currentUserName={user?.name}
            currentUserLocality={userLocation?.locality || userLocation?.city || 'Jalpaiguri'}
            currentUserBloodGroup={user?.bloodGroup}
            userLocation={userLocation}
            isBengali={isBengali}
            onCreateRequest={() => navigate('create-blood-request')}
            onRequireAuth={() => {
              showToast('Please sign in first to respond.', 'info');
              navigate('auth');
            }}
            onNavigateDirections={(req) =>
              navigate('maps-explorer', {
                destinationQuery: req.hospitalName,
                destinationLat: req.lat,
                destinationLng: req.lng
              })
            }
            onToast={showToast}
          />
        )}

        {activeTab === 'donors' && (
          <DonorDiscoverySection
            donors={bloodDonors}
            currentUid={currentUid}
            currentUserName={user?.name}
            userLocation={userLocation}
            isBengali={isBengali}
            onBecomeDonor={() => navigate('donor-settings')}
            onCreateRequest={() => navigate('create-blood-request')}
            onExploreBanks={() => setActiveTab('banks')}
            onExploreCamps={() => setActiveTab('camps')}
            onRequireAuth={() => {
              showToast('Please sign in first to send a consent contact request.', 'info');
              navigate('auth');
            }}
            onToast={showToast}
          />
        )}

        {activeTab === 'banks' && (
          <BloodBankDirectorySection
            bloodBanks={bloodBanks}
            isBengali={isBengali}
            onNavigateDirections={(bank) =>
              navigate('maps-explorer', {
                destinationQuery: bank.name,
                destinationLat: bank.lat,
                destinationLng: bank.lng
              })
            }
          />
        )}

        {/* Organizer Prompt Strip on Camps tab if user has organized camps */}
        {myOrganizedCamps.length > 0 && activeTab !== 'donors' && (
          <section className="rounded-2xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/40 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <HeartHandshake className="w-4 h-4 text-[#E11D48] shrink-0" />
              <span className="font-bold text-slate-800 dark:text-rose-100">
                You have {myOrganizedCamps.length} organized camp(s) — view status, post updates, or manage outcomes.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActivityOpen(true)}
              className="min-h-[38px] rounded-xl bg-white dark:bg-[#0F1E3A] border border-rose-200 dark:border-rose-800/50 px-3 py-1.5 text-xs font-bold text-[#E11D48] dark:text-rose-300 cursor-pointer"
            >
              Open My Activity
            </button>
          </section>
        )}
      </main>

      {/* Floating Quick Organize Button on Camps tab */}
      {activeTab === 'camps' && (
        <div className="fixed bottom-20 right-4 z-30">
          <button
            type="button"
            onClick={openWizardForCreate}
            className="min-h-[46px] inline-flex items-center gap-2 rounded-2xl bg-[#E11D48] hover:bg-[#BE123C] text-white px-4 py-2.5 text-xs font-bold shadow-lg cursor-pointer"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>{isBengali ? 'শিবির প্রস্তাব' : 'Organize Camp'}</span>
          </button>
        </div>
      )}

      {/* Camp Publishing Wizard */}
      {wizardOpen && (
        <CampPublishingWizard
          existingCamp={editingCamp}
          verifiedBloodBanks={bloodBanks}
          onClose={() => {
            setWizardOpen(false);
            setEditingCamp(null);
          }}
          onSuccess={(campId, submitForReview, resetForReview) => {
            setWizardOpen(false);
            setEditingCamp(null);
            if (resetForReview) {
              showToast('Critical camp details updated — moved to admin re-verification queue.', 'info');
            } else if (submitForReview) {
              showToast('Camp submitted for verification before publishing.', 'success');
            } else {
              showToast('Camp draft saved in My Blood Activity.', 'info');
            }
            navigate('blood-camp-detail', { campId });
          }}
        />
      )}

      {/* Organizer Camp Manager */}
      {managingCamp && (
        <OrganizerCampManager
          camp={managingCamp}
          organizerName={user?.name || 'Organizer'}
          onClose={() => setManagingCamp(null)}
        />
      )}

      {/* My Blood Activity Modal */}
      {activityOpen && (
        <MyBloodActivityView
          currentUid={currentUid}
          currentUserName={user?.name}
          isDonorRegistered={Boolean(user?.isBloodDonor)}
          myRequests={myRequests}
          publicCamps={publicCamps}
          myOrganizedCamps={myOrganizedCamps}
          registrationsMap={registrationsMap}
          isBengali={isBengali}
          onClose={() => setActivityOpen(false)}
          onOpenDonorSettings={() => {
            setActivityOpen(false);
            navigate('donor-settings');
          }}
          onOpenCampDetail={(campId) => {
            setActivityOpen(false);
            navigate('blood-camp-detail', { campId });
          }}
          onManageCamp={(camp) => {
            setActivityOpen(false);
            setManagingCamp(camp);
          }}
          onEditCamp={(camp) => {
            setActivityOpen(false);
            setEditingCamp(camp);
            setWizardOpen(true);
          }}
          onToast={showToast}
        />
      )}
    </div>
  );
};
