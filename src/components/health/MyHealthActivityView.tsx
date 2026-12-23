import React, { useState, useEffect } from 'react';
import { Calendar, CheckCircle2, Clock, MapPin, Syringe, Trash2 } from 'lucide-react';
import type { HealthCampRegistration, HealthCamp } from '../../types/healthConnect';
import { subscribeUserHealthCampRegistrations, subscribePublicHealthCamps } from '../../services/healthConnectService';

interface MyHealthActivityViewProps {
  currentUserUid: string;
  isBengali: boolean;
  onSelectCamp: (camp: HealthCamp) => void;
}

export const MyHealthActivityView: React.FC<MyHealthActivityViewProps> = ({
  currentUserUid,
  isBengali,
  onSelectCamp
}) => {
  const [registrations, setRegistrations] = useState<Record<string, HealthCampRegistration>>({});
  const [campsMap, setCampsMap] = useState<Record<string, HealthCamp>>({});

  useEffect(() => {
    const unsubRegs = subscribeUserHealthCampRegistrations(currentUserUid, (map) => setRegistrations(map));
    const unsubCamps = subscribePublicHealthCamps((camps) => {
      const map: Record<string, HealthCamp> = {};
      camps.forEach((c) => { map[c.id] = c; });
      setCampsMap(map);
    });
    return () => {
      unsubRegs();
      unsubCamps();
    };
  }, [currentUserUid]);

  const activeRegistrations = Object.values(registrations).filter((r) => r.intent !== 'withdrawn');

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <div className="p-4 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-200 dark:border-sky-900 shadow-xs">
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
          {isBengali ? 'আমার স্বাস্থ্য ও টিকাদান কার্যকলাপ' : 'My Health & Vaccination Activity'}
        </h2>
        <p className="text-xs text-slate-500">
          {isBengali ? 'আপনার সংরক্ষিত এবং পছন্দের স্বাস্থ্য শিবিরগুলির তালিকা' : 'Your registered and interested health & vaccination camps'}
        </p>
      </div>

      {activeRegistrations.length === 0 ? (
        <div className="text-center py-12 p-6 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-100 dark:border-white/10 space-y-2">
          <Calendar className="w-10 h-10 text-sky-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {isBengali ? 'কোনো শিবিরের জন্য রেজিস্টার করা হয়নি' : 'No camp registrations or interests yet'}
          </h3>
          <p className="text-xs text-slate-500">
            {isBengali ? 'স্বাস্থ্য শিবির ফিড থেকে যেকোনো শিবিরে রেজিস্টر করুন।' : 'Register for upcoming health camps from the Discover feed.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {activeRegistrations.map((reg) => {
            const camp = campsMap[reg.campId];
            return (
              <div key={reg.campId} className="p-4 rounded-2xl bg-white dark:bg-[#0F1E3A] border border-sky-100 dark:border-white/10 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                    {reg.intent === 'registered' ? (isBengali ? 'রেজিস্টার্ড' : 'Registered') : (isBengali ? 'আগ্রহী' : 'Interested')}
                  </span>
                  <span className="text-xs text-slate-500">{reg.campDate}</span>
                </div>

                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {reg.campTitle || camp?.title || 'Health Camp'}
                  </h3>
                  {camp && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                      {camp.venueName}, {camp.locality}
                    </p>
                  )}
                </div>

                {camp && (
                  <div className="pt-2 border-t border-sky-100 dark:border-sky-900 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => onSelectCamp(camp)}
                      className="text-xs font-bold text-[#007AFF] hover:underline cursor-pointer"
                    >
                      {isBengali ? 'শিবির দেখুন' : 'View Camp'}
                    </button>
                    <span className="text-[11px] text-slate-500">{camp.startTime}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
