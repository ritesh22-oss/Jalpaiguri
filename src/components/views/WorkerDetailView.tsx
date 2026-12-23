import { openResidentContact } from '../../lib/developerTestMode';
import React from 'react';
import {
  ArrowLeft,
  Star,
  MapPin,
  Phone,
  MessageSquare,
  Wrench,
  ShieldCheck,
  Clock,
  Heart,
  MessageCircle
} from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useApp } from '../../context/AppContext';
import { useLocation } from '../../context/LocationContext';
import { EmptyState } from '../common/EmptyState';
import { getWorkerDistance, isWorkerAvailable } from '../../utils/workerLocation';

export const WorkerDetailView: React.FC = () => {
  const { goBack, navigate, activeParams } = useNav();
  const { workers, toggleSaveItem, savedItemIds } = useApp();
  const { location } = useLocation();

  const workerId = activeParams?.workerId;
  const worker = workerId ? workers.find((w) => w.id === workerId) : workers[0];

  if (!worker) {
    return (
      <div className="w-full min-h-screen bg-[#FAF8F5] dark:bg-[#0B1224] pb-24 select-none transition-colors">
        <header className="w-full sticky top-0 z-30 bg-[#FAF8F5]/95 dark:bg-[#0B1224]/95 backdrop-blur-md border-b border-[#E8E4DA] dark:border-white/10">
          <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
            <button
              onClick={goBack}
              className="w-10 h-10 rounded-full bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 flex items-center justify-center text-[#0F172A] dark:text-white shadow-sm cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-base font-bold text-[#0F172A] dark:text-white">Provider Profile</h1>
          </div>
        </header>
        <div className="max-w-3xl mx-auto p-6">
          <EmptyState
            icon={Wrench}
            title="Listing No Longer Available"
            description="This service provider may have paused or removed their profile. Explore other verified workers nearby."
            actionLabel="Browse Workers"
            onAction={() => navigate('workers')}
          />
        </div>
      </div>
    );
  }

  const isSaved = savedItemIds.includes(worker.id);
  const geo = getWorkerDistance(worker, location.lat, location.lng);

  const handleCall = () => {
    openResidentContact(`tel:${worker.phone.replace(/\s+/g, '')}`);
  };

  const handleSms = () => {
    openResidentContact(`sms:${worker.phone.replace(/\s+/g, '')}`);
  };

  const handleChat = () => {
    navigate('chat', {
      recipientId: worker.id,
      recipientName: worker.name,
      profession: worker.profession,
      phone: worker.phone,
      recipientUserId: worker.userId
    });
  };

  const handleRequest = () => {
    navigate('worker-request', { workerId: worker.id });
  };

  return (
    <div className="w-full min-h-screen bg-[#FAF8F5] dark:bg-[#0B1224] pb-28 select-none transition-colors">
      {/* Header */}
      <header className="w-full sticky top-0 z-30 bg-[#FAF8F5]/95 dark:bg-[#0B1224]/95 backdrop-blur-md border-b border-[#E8E4DA] dark:border-white/10 transition-colors">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <button
            onClick={goBack}
            className="w-10 h-10 rounded-full bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 flex items-center justify-center text-[#0F172A] dark:text-white shadow-sm hover:bg-[#F3F0E6] dark:hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-bold text-[#0F172A] dark:text-white">Provider Profile</h1>
          <div className="flex items-center gap-2">
            <button
              onClick={() => toggleSaveItem(worker.id)}
              className="w-10 h-10 rounded-full bg-white dark:bg-[#0F172A] border border-[#E8E4DA] dark:border-white/10 flex items-center justify-center text-[#0F172A] dark:text-white shadow-sm cursor-pointer"
            >
              <Heart className={`w-4 h-4 ${isSaved ? 'fill-[#D9383A] text-[#D9383A]' : 'text-[#0F172A] dark:text-white'}`} />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-3xl mx-auto p-5 space-y-5">
        {/* Profile Card */}
        <div className="bg-white dark:bg-[#0F172A] rounded-3xl p-5 border border-[#E8E4DA] dark:border-white/10 shadow-xs space-y-4 text-center transition-colors">
          <div className="relative inline-block mx-auto">
            <img
              src={worker.avatarUrl}
              alt={worker.name}
              className="w-24 h-24 rounded-3xl object-cover border-2 border-[#007AFF] dark:border-blue-500 shadow-sm"
            />
            {worker.verified && (
              <span className="absolute -bottom-1.5 -right-1.5 bg-[#007AFF] dark:bg-blue-600 text-white p-1 rounded-full shadow-xs">
                <ShieldCheck className="w-4 h-4" />
              </span>
            )}
          </div>

          <div>
            <h2 className="text-xl font-extrabold text-[#0F172A] dark:text-white tracking-tight">
              {worker.name}
            </h2>
            <p className="text-xs font-bold text-[#007AFF] dark:text-blue-400 mt-0.5">
              {worker.profession} • {worker.experience || (worker.experienceYears ? `${worker.experienceYears} yrs exp` : 'Local Professional')}
            </p>
            <div className="flex items-center justify-center gap-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 mt-2 flex-wrap">
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#007AFF] dark:text-blue-400" />
                <span>{geo.locality} ({geo.distanceText})</span>
              </span>
              <span>•</span>
              <span
                className={`flex items-center gap-1 font-bold px-2.5 py-0.5 rounded-full text-[11px] ${
                  isWorkerAvailable(worker.availability)
                    ? 'bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{worker.availability}</span>
              </span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-4 pt-2 border-t border-[#F0ECE1] dark:border-white/10">
            <div className="text-center">
              <div className="flex items-center justify-center gap-1 font-extrabold text-sm text-[#0F172A] dark:text-white">
                <Star className="w-4 h-4 fill-[#007AFF] dark:fill-blue-400 text-[#007AFF] dark:text-blue-400" />
                <span>{worker.rating || 5.0}</span>
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">{worker.reviewCount || 0} reviews</span>
            </div>
            <div className="w-px h-8 bg-[#E8E4DA] dark:bg-white/10"></div>
            <div className="text-center">
              <span className="font-extrabold text-sm text-[#007AFF] dark:text-blue-400">{worker.startingPrice}</span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Standard rate</span>
            </div>
          </div>
        </div>

        {/* Skills & Specialties */}
        <div className="bg-white dark:bg-[#0F172A] rounded-3xl p-5 border border-[#E8E4DA] dark:border-white/10 shadow-xs space-y-3 transition-colors">
          <h3 className="text-xs font-extrabold text-[#0F172A] dark:text-white uppercase tracking-wider">
            Skills & Services Offered
          </h3>
          <div className="flex flex-wrap gap-2">
            {(worker.skills || []).map((skill, i) => (
              <span
                key={i}
                className="px-3 py-1.5 rounded-full bg-[#FAF8F5] dark:bg-slate-900 border border-[#D2CEBE] dark:border-white/10 text-xs font-bold text-[#0F172A] dark:text-white"
              >
                {skill}
              </span>
            ))}
          </div>
        </div>

        {/* Tutor Profile (when applicable) */}
        {worker.tutorProfile && (
          <div className="bg-sky-50/70 dark:bg-sky-950/30 rounded-3xl p-5 border border-sky-200 dark:border-sky-800/50 space-y-2.5 transition-colors">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold text-[#0284C7] dark:text-sky-300 uppercase tracking-wider">
                Tutor & Coaching Profile
              </h3>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-900 text-slate-600 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                Self-registered tutor
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Subjects</span>
                <span className="font-bold text-[#0F172A] dark:text-white">{worker.tutorProfile.subjects.join(', ')}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Classes & Board</span>
                <span className="font-bold text-[#0F172A] dark:text-white">
                  {worker.tutorProfile.classes.join(', ')} ({worker.tutorProfile.board})
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Mode</span>
                <span className="font-bold text-[#0F172A] dark:text-white">
                  {worker.tutorProfile.mode}
                  {worker.tutorProfile.homeTuition ? ' • Home tuition available' : ''}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 block">Fee Range</span>
                <span className="font-bold text-[#007AFF] dark:text-sky-300">{worker.tutorProfile.feeRange || worker.startingPrice}</span>
              </div>
            </div>
          </div>
        )}

        {/* Portfolio Photos */}
        {Array.isArray(worker.portfolioPhotos) && worker.portfolioPhotos.length > 0 && (
          <div className="bg-white dark:bg-[#0F172A] rounded-3xl p-5 border border-[#E8E4DA] dark:border-white/10 shadow-xs space-y-2.5 transition-colors">
            <h3 className="text-xs font-extrabold text-[#0F172A] dark:text-white uppercase tracking-wider">
              Work Portfolio Samples
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {worker.portfolioPhotos.map((photo, idx) => (
                <img
                  key={idx}
                  src={photo}
                  alt={`${worker.name} sample ${idx + 1}`}
                  className="w-full h-24 rounded-2xl object-cover border border-[#E8E4DA] dark:border-white/10"
                />
              ))}
            </div>
          </div>
        )}

        {/* About & Bio */}
        <div className="bg-white dark:bg-[#0F172A] rounded-3xl p-5 border border-[#E8E4DA] dark:border-white/10 shadow-xs space-y-2 transition-colors">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-[#0F172A] dark:text-white uppercase tracking-wider">
              About Provider
            </h3>
            {worker.contactPreference && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-[#007AFF] dark:text-blue-300">
                Prefers {worker.contactPreference === 'in_app' ? 'In-App Chat' : worker.contactPreference}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {worker.bio || worker.description}
          </p>
        </div>

        {/* Related Service Requests & Status Management */}
        <WorkerRequestsForProvider workerId={worker.id} />
      </div>

      {/* Bottom Sticky Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#0B1224]/95 backdrop-blur-md border-t border-[#E8E4DA] dark:border-white/10 p-4 transition-colors">
        <div className="max-w-3xl mx-auto grid grid-cols-4 gap-2">
          <button
            onClick={handleCall}
            className="py-3.5 px-2 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#007AFF] dark:text-blue-300 font-bold text-xs flex items-center justify-center gap-1 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200/70 dark:border-blue-800/40 cursor-pointer"
          >
            <Phone className="w-4 h-4" />
            <span>Call</span>
          </button>
          <button
            onClick={handleSms}
            className="py-3.5 px-2 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 font-bold text-xs flex items-center justify-center gap-1 hover:bg-sky-100 dark:hover:bg-sky-900/60 border border-sky-200/70 dark:border-sky-800/40 cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>SMS</span>
          </button>
          <button
            onClick={handleChat}
            className="py-3.5 px-2 rounded-2xl bg-sky-100 dark:bg-sky-900/50 text-[#0369A1] dark:text-sky-200 font-bold text-xs flex items-center justify-center gap-1 hover:bg-sky-200/80 dark:hover:bg-sky-800/60 border border-sky-200 dark:border-sky-700/50 cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Chat</span>
          </button>
          <button
            onClick={handleRequest}
            className="py-3.5 px-2 rounded-2xl bg-[#007AFF] dark:bg-blue-600 text-white font-bold text-xs flex items-center justify-center gap-1 hover:bg-blue-700 shadow-md cursor-pointer"
          >
            <Wrench className="w-4 h-4" />
            <span>Book</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const WorkerRequestsForProvider: React.FC<{ workerId: string }> = ({ workerId }) => {
  const { serviceRequests, updateServiceRequestStatus } = useApp();
  const matching = serviceRequests.filter((r) => r.workerId === workerId);
  if (matching.length === 0) return null;

  return (
    <div className="bg-white dark:bg-[#0F172A] rounded-3xl p-5 border border-[#E8E4DA] dark:border-white/10 shadow-xs space-y-3 transition-colors">
      <h3 className="text-xs font-extrabold text-[#0F172A] dark:text-white uppercase tracking-wider">
        Your Service Requests ({matching.length})
      </h3>
      <div className="space-y-2.5">
        {matching.map((req) => (
          <div
            key={req.id}
            className="rounded-2xl bg-[#FAF8F5] dark:bg-slate-900/70 border border-[#E8E4DA] dark:border-white/10 p-3 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A] dark:text-white">
                  {req.preferredDate} • {req.approximateLocality || req.location}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{req.description}</p>
              </div>
              <span className="shrink-0 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-[#0284C7] dark:text-sky-300">
                {req.status}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {req.status === 'Pending' && (
                <button
                  type="button"
                  onClick={() => void updateServiceRequestStatus(req.id, 'Accepted')}
                  className="px-2.5 py-1 rounded-lg bg-[#007AFF] text-white text-[10px] font-bold cursor-pointer"
                >
                  Mark Accepted
                </button>
              )}
              {req.status === 'Accepted' && (
                <button
                  type="button"
                  onClick={() => void updateServiceRequestStatus(req.id, 'In progress')}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[10px] font-bold cursor-pointer"
                >
                  Start Work
                </button>
              )}
              {(req.status === 'Accepted' || req.status === 'In progress' || req.status === 'In Progress') && (
                <button
                  type="button"
                  onClick={() => void updateServiceRequestStatus(req.id, 'Completed')}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                >
                  Mark Completed
                </button>
              )}
              {req.status !== 'Completed' && req.status !== 'Cancelled' && (
                <button
                  type="button"
                  onClick={() => void updateServiceRequestStatus(req.id, 'Cancelled')}
                  className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/40 text-[10px] font-bold cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

