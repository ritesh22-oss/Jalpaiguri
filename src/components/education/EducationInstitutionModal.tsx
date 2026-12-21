import React, { useState, useEffect } from 'react';
import { EducationalInstitution } from '../../types';
import { X, MapPin, Phone, Globe, Award, BookOpen, Clock, ShieldCheck, ExternalLink, Camera } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { UploadPlacePhotoModal } from '../common/UploadPlacePhotoModal';

interface EducationInstitutionModalProps {
  institution: EducationalInstitution | null;
  onClose: () => void;
}

export const EducationInstitutionModal: React.FC<EducationInstitutionModalProps> = ({
  institution,
  onClose
}) => {
  const { isBengali } = useLanguage();
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [displayPhoto, setDisplayPhoto] = useState<string | null>(null);

  useEffect(() => {
    if (!institution) {
      setDisplayPhoto(null);
      return;
    }
    // Check if admin approved a custom thumbnail for this institution
    try {
      const customThumbs = JSON.parse(localStorage.getItem('jpg_custom_thumbnails') || '{}');
      if (customThumbs[institution.id]) {
        setDisplayPhoto(customThumbs[institution.id]);
        return;
      }
    } catch {}

    if (institution.photos && institution.photos.length > 0) {
      setDisplayPhoto(institution.photos[0]);
    } else {
      setDisplayPhoto(null);
    }
  }, [institution]);

  if (!institution) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
        <div 
          className="bg-gradient-to-br from-[#F7FBFF] via-[#EDF5FF] to-[#E0EEFF] dark:from-[#0F1F3A] dark:via-[#122647] dark:to-[#0D1B33] rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl border border-sky-200/80 dark:border-sky-700/40"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header with Photo / Banner */}
          <div className="relative h-48 bg-gradient-to-r from-[#007AFF] via-[#2B95FF] to-[#1D4ED8] rounded-t-3xl p-6 flex flex-col justify-end text-white overflow-hidden">
            {displayPhoto ? (
              <img 
                src={displayPhoto} 
                alt={institution.name}
                className="absolute inset-0 w-full h-full object-cover opacity-60"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-sky-500 to-blue-700 opacity-60" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-900/35 to-transparent" />

            <div className="absolute top-4 right-4 flex items-center gap-2">
              <button
                onClick={() => setIsUploadModalOpen(true)}
                className="px-3 py-1.5 bg-black/50 hover:bg-black/70 backdrop-blur-md rounded-full text-white text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer border border-white/20"
                title="Upload photo from camera or gallery"
              >
                <Camera className="w-3.5 h-3.5 text-sky-300" />
                <span>Upload Photo</span>
              </button>
              <button 
                onClick={onClose}
                className="p-2 bg-black/50 hover:bg-black/70 backdrop-blur-md rounded-full text-white transition-colors cursor-pointer border border-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            
            <div className="relative z-10">
              <span className="inline-block px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-xs font-semibold uppercase tracking-wider mb-2">
                {institution.category}
              </span>
              <h3 className="text-xl font-black leading-tight flex items-center gap-1.5">
                {isBengali && institution.nameBn ? institution.nameBn : institution.name}
                {institution.isVerified && (
                  <ShieldCheck className="w-5 h-5 text-sky-300 shrink-0 inline" />
                )}
              </h3>
              <p className="text-xs text-white/80 flex items-center gap-1 mt-1">
                <MapPin className="w-3.5 h-3.5" />
                {institution.locality}, Jalpaiguri
              </p>
            </div>
          </div>

        {/* Content Body */}
        <div className="p-6 space-y-6">
          {/* Overview */}
          {institution.overview && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-sky-200/70 mb-2">
                {isBengali ? 'বিবরণ' : 'Overview'}
              </h4>
              <p className="text-sm text-slate-700 dark:text-sky-100/90 leading-relaxed">
                {institution.overview}
              </p>
            </div>
          )}

          {/* Quick Details Grid */}
          <div className="grid grid-cols-2 gap-3">
            {institution.establishedYear && (
              <div className="bg-white/80 dark:bg-sky-950/45 border border-sky-200/70 dark:border-sky-800/40 p-3 rounded-2xl">
                <span className="text-[11px] text-slate-500 dark:text-sky-200/70 block">{isBengali ? 'প্রতিষ্ঠা সাল' : 'Established'}</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white">{institution.establishedYear}</span>
              </div>
            )}
            {institution.board && (
              <div className="bg-white/80 dark:bg-sky-950/45 border border-sky-200/70 dark:border-sky-800/40 p-3 rounded-2xl">
                <span className="text-[11px] text-slate-500 dark:text-sky-200/70 block">{isBengali ? 'বোর্ড / অধিভুক্তি' : 'Board'}</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white">{institution.board}</span>
              </div>
            )}
            {institution.classes && (
              <div className="bg-white/80 dark:bg-sky-950/45 border border-sky-200/70 dark:border-sky-800/40 p-3 rounded-2xl">
                <span className="text-[11px] text-slate-500 dark:text-sky-200/70 block">{isBengali ? 'শ্রেণীসমূহ' : 'Classes'}</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white">{institution.classes}</span>
              </div>
            )}
            {institution.medium && (
              <div className="bg-white/80 dark:bg-sky-950/45 border border-sky-200/70 dark:border-sky-800/40 p-3 rounded-2xl">
                <span className="text-[11px] text-slate-500 dark:text-sky-200/70 block">{isBengali ? 'মাধ্যম' : 'Medium'}</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white">{institution.medium}</span>
              </div>
            )}
          </div>

          {/* Contact Details */}
          <div className="space-y-2 border-t border-sky-200/70 dark:border-sky-800/40 pt-4">
            {institution.phone && (
              <a 
                href={`tel:${institution.phone}`}
                className="flex items-center gap-3 p-3 rounded-2xl bg-gradient-to-r from-sky-100/90 to-blue-100/90 dark:from-sky-900/50 dark:to-blue-900/50 text-sky-800 dark:text-sky-200 border border-sky-200/80 dark:border-sky-700/40 font-semibold text-sm hover:from-sky-100 hover:to-blue-200/80 transition-colors"
              >
                <Phone className="w-4 h-4 text-[#007AFF] dark:text-sky-300" />
                <span>{institution.phone}</span>
              </a>
            )}
            {institution.websiteUrl && (
              <a 
                href={institution.websiteUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between p-3 rounded-2xl bg-white/80 dark:bg-sky-950/45 border border-sky-200/70 dark:border-sky-800/40 text-slate-700 dark:text-sky-100 font-medium text-sm hover:bg-white dark:hover:bg-sky-900/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Globe className="w-4 h-4 text-[#007AFF] dark:text-sky-400" />
                  <span className="truncate">{institution.websiteUrl.replace(/^https?:\/\//, '')}</span>
                </div>
                <ExternalLink className="w-4 h-4 text-sky-500 dark:text-sky-400 shrink-0" />
              </a>
            )}
          </div>

          {/* Facilities */}
          {institution.facilities && institution.facilities.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-sky-200/70 mb-2.5">
                {isBengali ? 'সুযোগ সুবিধা' : 'Facilities'}
              </h4>
              <div className="flex flex-wrap gap-2">
                {institution.facilities.map((fac, idx) => (
                  <span 
                    key={idx}
                    className="px-3 py-1 bg-white/80 dark:bg-sky-950/45 border border-sky-200/70 dark:border-sky-800/40 text-slate-700 dark:text-sky-100 text-xs rounded-full font-medium"
                  >
                    {fac}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Courses List */}
          {institution.courses && institution.courses.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-sky-200/70 mb-3 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-[#007AFF] dark:text-sky-400" />
                {isBengali ? 'পাঠ্যক্রম ও কোর্স' : 'Offered Courses'}
              </h4>
              <div className="space-y-2">
                {institution.courses.map((course) => (
                  <div 
                    key={course.id}
                    className="p-3 bg-white/80 dark:bg-sky-950/45 rounded-2xl border border-sky-200/70 dark:border-sky-800/40 flex justify-between items-center"
                  >
                    <div>
                      <h5 className="text-sm font-bold text-slate-900 dark:text-white">{course.name}</h5>
                      <p className="text-xs text-slate-500 dark:text-sky-200/70">{course.duration}</p>
                    </div>
                    {course.fees && (
                      <span className="text-xs font-bold text-[#0284C7] dark:text-sky-300">
                        {course.fees}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>

    <UploadPlacePhotoModal
      placeId={institution.id}
      placeName={institution.name}
      category={`Education - ${institution.category}`}
      isOpen={isUploadModalOpen}
      onClose={() => setIsUploadModalOpen(false)}
      onUploaded={(url) => setDisplayPhoto(url)}
    />
  </>
  );
};
