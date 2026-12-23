import React, { useState, useEffect } from 'react';
import {
  CalendarPlus,
  Edit,
  Clock,
  CheckCircle2,
  AlertCircle,
  Plus,
  Megaphone,
  Send,
  Users
} from 'lucide-react';
import type { HealthCamp, CampAnnouncement } from '../../types/healthConnect';
import {
  subscribeMyOrganizedHealthCamps,
  subscribeHealthCampAnnouncements
} from '../../services/healthConnectService';
import { addDoc, collection, serverTimestamp } from '../../lib/firestore';
import { auth, db } from '../../lib/firebase';

interface OrganizerHealthCampManagerProps {
  currentUserUid: string;
  isBengali: boolean;
  onOpenWizard: (camp?: HealthCamp) => void;
  onSelectCamp: (camp: HealthCamp) => void;
}

export const OrganizerHealthCampManager: React.FC<OrganizerHealthCampManagerProps> = ({
  currentUserUid,
  isBengali,
  onOpenWizard,
  onSelectCamp
}) => {
  const [myCamps, setMyCamps] = useState<HealthCamp[]>([]);
  const [selectedCampForAnnouncement, setSelectedCampForAnnouncement] = useState<HealthCamp | null>(null);
  const [announcementText, setAnnouncementText] = useState('');
  const [sendingAnnouncement, setSendingAnnouncement] = useState(false);

  useEffect(() => {
    return subscribeMyOrganizedHealthCamps(currentUserUid, (camps) => setMyCamps(camps));
  }, [currentUserUid]);

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCampForAnnouncement || !announcementText.trim() || !db) return;
    setSendingAnnouncement(true);
    try {
      await addDoc(collection(db, 'healthCampAnnouncements'), {
        campId: selectedCampForAnnouncement.id,
        authorUid: currentUserUid,
        authorName: selectedCampForAnnouncement.organizerOrg || 'Organizer',
        message: announcementText.trim(),
        type: 'update',
        createdAt: new Date().toISOString()
      });
      setAnnouncementText('');
      setSelectedCampForAnnouncement(null);
    } catch {
      // Ignored
    } finally {
      setSendingAnnouncement(false);
    }
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <div className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-900 shadow-xs">
        <div>
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
            {isBengali ? 'আমার আয়োজিত স্বাস্থ্য ও টিকাদান শিবির' : 'My Organized Health Camps'}
          </h2>
          <p className="text-xs text-slate-500">
            {isBengali ? 'আপনার প্রস্তাবিত এবং প্রকাশিত শিবিরগুলি পরিচালনা করুন' : 'Manage your proposed and published community health camps'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenWizard()}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#007AFF] hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isBengali ? 'শিবির আয়োজন করুন' : 'Organize New Camp'}</span>
        </button>
      </div>

      {myCamps.length === 0 ? (
        <div className="text-center py-12 p-6 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-100 dark:border-white/10 space-y-3">
          <CalendarPlus className="w-10 h-10 text-sky-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {isBengali ? 'আপনি এখনও কোনো শিবির আয়োজন করেননি' : 'No camps organized by you yet'}
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {isBengali
              ? 'আপনার এলাকার মানুষদের জন্য টিকাদান বা স্বাস্থ্য পরীক্ষা শিবির তৈরি করতে উপরে ক্লিক করুন।'
              : 'Create a vaccination or health check-up camp for your neighbourhood community.'}
          </p>
          <button
            type="button"
            onClick={() => onOpenWizard()}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#007AFF] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isBengali ? 'শিবির শুরু করুন' : 'Create First Camp'}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {myCamps.map((camp) => (
            <div key={camp.id} className="p-4 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-100 dark:border-white/10 shadow-xs space-y-3 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300">
                    {camp.status}
                  </span>
                  <span className="text-xs text-slate-500">{camp.eventDate}</span>
                </div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-1">
                  {camp.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                  {camp.venueName}, {camp.locality}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-sky-100 dark:border-sky-900/60">
                <button
                  type="button"
                  onClick={() => onSelectCamp(camp)}
                  className="text-xs font-bold text-[#007AFF] hover:underline cursor-pointer"
                >
                  {isBengali ? 'বিস্তারিত দেখুন' : 'View Details'}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCampForAnnouncement(camp)}
                    className="min-h-[34px] px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 text-[11px] font-bold flex items-center gap-1 hover:bg-sky-100 cursor-pointer"
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                    <span>{isBengali ? 'ঘোষণা' : 'Announcement'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWizard(camp)}
                    className="min-h-[34px] px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 hover:bg-slate-200 cursor-pointer"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>{isBengali ? 'সম্পাদনা' : 'Edit'}</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Announcement Modal */}
      {selectedCampForAnnouncement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-800 rounded-[24px] p-5 shadow-2xl space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#007AFF]" />
              <span>{isBengali ? 'ঘোষণা পোস্ট করুন' : 'Post Live Announcement'}</span>
            </h3>
            <p className="text-xs text-slate-500">
              {selectedCampForAnnouncement.title}
            </p>
            <textarea
              rows={3}
              value={announcementText}
              onChange={(e) => setAnnouncementText(e.target.value)}
              placeholder="e.g. Doctor has arrived at the venue. Vaccination started smoothly."
              className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-white dark:bg-[#0B132B] text-xs text-slate-900 dark:text-white focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedCampForAnnouncement(null)}
                className="min-h-[38px] px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold"
              >
                {isBengali ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={sendingAnnouncement || !announcementText.trim()}
                onClick={handlePostAnnouncement}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-[#007AFF] hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isBengali ? 'পাঠান' : 'Post Update'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
