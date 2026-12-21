import React, { useState, useMemo } from 'react';
import { EducationHeader } from './EducationHeader';
import { EducationSearch } from './EducationSearch';
import { EducationCategoryCard } from './EducationCategoryCard';
import { EducationInstitutionModal } from './EducationInstitutionModal';
import { EDUCATIONAL_INSTITUTIONS } from '../../data/educationData';
import { EducationalInstitution } from '../../types';
import { GraduationCap, ShieldCheck, Bookmark, AlertCircle, BookOpen, Search, Calendar, ChevronRight, Camera } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { UploadPlacePhotoModal } from '../common/UploadPlacePhotoModal';

export const EducationView: React.FC = () => {
  const { isBengali } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'institutions' | 'notices' | 'register' | 'courses'>('institutions');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedInstitution, setSelectedInstitution] = useState<EducationalInstitution | null>(null);
  const [uploadInstitution, setUploadInstitution] = useState<EducationalInstitution | null>(null);

  const filteredInstitutions = useMemo(() => {
    return EDUCATIONAL_INSTITUTIONS.filter(inst => {
        const matchesQuery = inst.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                             inst.locality.toLowerCase().includes(searchQuery.toLowerCase()) ||
                             inst.overview.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesCategory = !selectedCategory || inst.category === selectedCategory;
        return matchesQuery && matchesCategory;
      });
  }, [searchQuery, selectedCategory]);

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0B132B] text-slate-900 dark:text-white pb-20 transition-colors">
      <EducationHeader />
      <EducationSearch 
        searchQuery={searchQuery} 
        setSearchQuery={setSearchQuery} 
        onOpenFilters={() => {}} 
      />
      
      <div className="max-w-2xl mx-auto px-4 mt-8">
        <h2 className="text-lg font-black text-slate-900 dark:text-white mb-4">
            {isBengali ? 'শ্রেণীসমূহ' : 'Explore Categories'}
        </h2>
        <div className="grid grid-cols-2 gap-4">
            <EducationCategoryCard 
                icon={<BookOpen className="w-5 h-5"/>}
                title={isBengali ? 'স্কুল' : 'Schools'}
                description={isBengali ? 'প্রাথমিক ও মাধ্যমিক' : 'Primary & Secondary'}
                onClick={() => { setSelectedCategory('School'); setActiveTab('institutions'); }}
            />
            <EducationCategoryCard 
                icon={<GraduationCap className="w-5 h-5"/>}
                title={isBengali ? 'কলেজ' : 'Colleges'}
                description={isBengali ? 'উচ্চ শিক্ষা' : 'Higher Education'}
                onClick={() => { setSelectedCategory('College'); setActiveTab('institutions'); }}
            />
             <EducationCategoryCard 
                icon={<Search className="w-5 h-5"/>}
                title={isBengali ? 'কোর্স' : 'Courses'}
                description={isBengali ? 'নতুন দক্ষতা' : 'Explore Skills'}
                onClick={() => { setSelectedCategory(null); setActiveTab('courses'); }}
            />
             <EducationCategoryCard 
                icon={<Calendar className="w-5 h-5"/>}
                title={isBengali ? 'ভর্তি' : 'Admissions'}
                description={isBengali ? 'গুরুত্বপূর্ণ তারিখ' : 'Important Dates'}
                onClick={() => { setSelectedCategory(null); setActiveTab('notices'); }}
            />
        </div>

        {activeTab === 'institutions' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between mt-8 mb-4">
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  {selectedCategory ? `${selectedCategory}s (${filteredInstitutions.length})` : (isBengali ? 'প্রতিষ্ঠানসমূহ' : `All Institutions (${filteredInstitutions.length})`)}
              </h2>
              {selectedCategory && (
                <button 
                  onClick={() => setSelectedCategory(null)}
                  className="text-xs font-bold text-[#007AFF] dark:text-sky-400 hover:underline"
                >
                  Show All
                </button>
              )}
            </div>
            <div className="space-y-3">
                {filteredInstitutions.map(inst => (
                    <div 
                      key={inst.id} 
                      onClick={() => setSelectedInstitution(inst)}
                      className="bg-gradient-to-br from-[#F7FBFF] via-[#EDF5FF] to-[#E0EEFF] dark:from-[#0F1F3A] dark:via-[#122647] dark:to-[#0D1B33] p-4 rounded-2xl border border-sky-200/80 dark:border-sky-700/40 shadow-sm hover:border-[#007AFF]/60 hover:shadow-md transition-all cursor-pointer group"
                    >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="p-2.5 rounded-xl bg-white/85 text-[#007AFF] border border-sky-100 dark:bg-sky-900/40 dark:border-sky-700/40 dark:text-sky-300 group-hover:bg-[#007AFF] group-hover:text-white transition-colors">
                                <GraduationCap className="w-5 h-5" />
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white group-hover:text-[#007AFF] dark:group-hover:text-sky-300 transition-colors">{inst.name}</h3>
                                  <ShieldCheck className="w-4 h-4 text-[#007AFF] dark:text-sky-400 shrink-0" />
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-sky-200/70 font-semibold">{inst.category} • {inst.locality} • {inst.address}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setUploadInstitution(inst);
                                }}
                                className="p-2 rounded-xl bg-white/85 dark:bg-sky-900/40 text-[#007AFF] dark:text-sky-300 border border-sky-200/70 dark:border-sky-700/40 hover:bg-sky-100 dark:hover:bg-sky-800/60 transition-colors cursor-pointer"
                                title="Upload Photo"
                              >
                                <Camera className="w-4 h-4" />
                              </button>
                              <ChevronRight className="w-4 h-4 text-sky-500 dark:text-sky-400 group-hover:translate-x-1 transition-transform" />
                            </div>
                          </div>
                    </div>
                ))}
            </div>
          </div>
        )}

        {activeTab === 'notices' && (
            <div className="mt-8 space-y-4">
                <h2 className="text-lg font-black text-slate-900 dark:text-white mb-4">
                    {isBengali ? 'ভর্তি ও নোটিশ' : 'Admissions & Notices'}
                </h2>
                {EDUCATIONAL_INSTITUTIONS.flatMap(inst => inst.notices.map(n => ({ ...n, instName: inst.name }))).map(notice => (
                    <div key={notice.id} className="bg-gradient-to-br from-[#F7FBFF] via-[#EDF5FF] to-[#E0EEFF] dark:from-[#0F1F3A] dark:via-[#122647] dark:to-[#0D1B33] p-4 rounded-2xl border border-sky-200/80 dark:border-sky-700/40 shadow-sm space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-sky-800 bg-white/85 border border-sky-200/70 dark:bg-sky-900/50 dark:text-sky-200 dark:border-sky-700/40 px-2.5 py-0.5 rounded-full">
                            {notice.instName}
                          </span>
                          {notice.deadline && (
                            <span className="text-[10px] text-rose-600 dark:text-rose-400 font-bold">
                              Deadline: {notice.deadline}
                            </span>
                          )}
                        </div>
                        <h4 className="text-xs font-black text-slate-900 dark:text-white">{notice.title}</h4>
                        <p className="text-xs text-slate-700 dark:text-sky-100/85">{notice.description}</p>
                    </div>
                ))}
            </div>
        )}
        
        {activeTab === 'courses' && (
            <div className="mt-8 space-y-4">
                <h2 className="text-lg font-black text-slate-900 dark:text-white mb-4">
                    {isBengali ? 'কোর্স' : 'Available Courses'}
                </h2>
                {EDUCATIONAL_INSTITUTIONS.flatMap(inst => inst.courses.map(c => ({ ...c, instName: inst.name }))).map(course => (
                    <div key={course.id} className="bg-gradient-to-br from-[#F7FBFF] via-[#EDF5FF] to-[#E0EEFF] dark:from-[#0F1F3A] dark:via-[#122647] dark:to-[#0D1B33] p-4 rounded-2xl border border-sky-200/80 dark:border-sky-700/40 shadow-sm space-y-2">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">{course.name}</h4>
                        <p className="text-xs text-slate-600 dark:text-sky-200/70">{course.instName} • {course.category}</p>
                        <div className="flex justify-between items-center pt-2">
                            <span className="text-[10px] bg-white/85 text-[#007AFF] border border-sky-200/70 dark:bg-sky-900/50 dark:text-sky-200 dark:border-sky-700/40 px-2.5 py-0.5 rounded-full font-bold">{course.duration}</span>
                            <span className="text-xs font-bold text-[#0284C7] dark:text-sky-300">{course.fees}</span>
                        </div>
                    </div>
                ))}
            </div>
        )}
      </div>

      {/* Institution Detail Modal */}
      <EducationInstitutionModal
        institution={selectedInstitution}
        onClose={() => setSelectedInstitution(null)}
      />

      {uploadInstitution && (
        <UploadPlacePhotoModal
          placeId={uploadInstitution.id}
          placeName={uploadInstitution.name}
          category={`Education - ${uploadInstitution.category}`}
          isOpen={!!uploadInstitution}
          onClose={() => setUploadInstitution(null)}
        />
      )}
    </div>
  );
};
