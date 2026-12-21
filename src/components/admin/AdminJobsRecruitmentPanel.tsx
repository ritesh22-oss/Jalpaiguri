import React, { useEffect, useState, useMemo } from 'react';
import {
  Briefcase,
  Users,
  Building,
  FileText,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldCheck,
  MapPin,
  Search,
  Filter,
  Download,
  Trash2,
  Eye,
  Clock,
  BarChart3,
  Map,
  ShieldAlert,
  Check,
  RefreshCw,
  Award,
  Calendar,
  Send,
  Lock
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  updateDoc,
  setDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp
} from '../../lib/firestore';
import { db } from '../../lib/firebase';
import { logAdminAction } from '../../utils/adminAudit';

interface AdminJobsRecruitmentPanelProps {
  adminUser: any;
}

type SubTab =
  | 'overview'
  | 'jobs'
  | 'employers'
  | 'seekers'
  | 'applications'
  | 'approvals'
  | 'map'
  | 'reports'
  | 'analytics'
  | 'audit';

export const AdminJobsRecruitmentPanel: React.FC<AdminJobsRecruitmentPanelProps> = ({ adminUser }) => {
  const [subTab, setSubTab] = useState<SubTab>('overview');
  const [jobs, setJobs] = useState<any[]>([]);
  const [employers, setEmployers] = useState<any[]>([]);
  const [seekers, setSeekers] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [verifications, setVerifications] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedJobDetail, setSelectedJobDetail] = useState<any | null>(null);
  const [selectedEmployerDetail, setSelectedEmployerDetail] = useState<any | null>(null);
  const [selectedSeekerDetail, setSelectedSeekerDetail] = useState<any | null>(null);
  const [rejectReasonModal, setRejectReasonModal] = useState<{ id: string; type: 'job' | 'employer' | 'report'; title: string } | null>(null);
  const [rejectReasonText, setRejectReasonText] = useState('');

  // Real-time Firestore sync
  useEffect(() => {
    const unsubJobs = onSnapshot(collection(db, 'jobs'), (snap) => {
      setJobs(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, () => {});

    const unsubEmp = onSnapshot(collection(db, 'employerProfiles'), (snap) => {
      setEmployers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, () => {});

    const unsubSeekers = onSnapshot(collection(db, 'jobSeekerProfiles'), (snap) => {
      setSeekers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, () => {});

    const unsubApps = onSnapshot(collection(db, 'jobApplications'), (snap) => {
      setApplications(snap.docs.map(d => ({ id: d.id, ...d.id ? d.data() : {} })));
    }, () => {});

    const unsubReports = onSnapshot(collection(db, 'jobReports'), (snap) => {
      setReports(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, () => {});

    const unsubVerif = onSnapshot(collection(db, 'employerVerificationRequests'), (snap) => {
      setVerifications(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, () => {});

    const unsubAudit = onSnapshot(query(collection(db, 'adminAuditLogs'), orderBy('createdAt', 'desc')), (snap) => {
      setAuditLogs(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, () => setLoading(false));

    return () => {
      unsubJobs();
      unsubEmp();
      unsubSeekers();
      unsubApps();
      unsubReports();
      unsubVerif();
      unsubAudit();
    };
  }, []);

  // Computed KPIs
  const kpis = useMemo(() => {
    const totalJobs = jobs.length;
    const activeVacancies = jobs.filter(j => j.status === 'Active' || !j.status).length;
    const totalPositions = jobs.reduce((acc, j) => acc + (Number(j.vacanciesCount || j.vacancies || 1)), 0);
    const totalEmployers = employers.length;
    const totalSeekers = seekers.length;
    const totalApps = applications.length;
    const pendingJobs = jobs.filter(j => j.moderationStatus === 'Pending' || j.status === 'Pending').length;
    const reportedJobs = reports.length;
    const suspendedEmployers = employers.filter(e => e.accountStatus === 'Suspended').length;
    const shortlistedCount = applications.filter(a => a.status === 'Shortlisted').length;
    const interviewCount = applications.filter(a => a.status === 'Interview Scheduled').length;
    const selectedCount = applications.filter(a => a.status === 'Selected').length;
    const rejectedCount = applications.filter(a => a.status === 'Rejected').length;
    const pendingVerifications = verifications.filter(v => v.status === 'Pending').length;

    return {
      totalJobs,
      activeVacancies,
      totalPositions,
      totalEmployers,
      totalSeekers,
      totalApps,
      pendingJobs,
      reportedJobs,
      suspendedEmployers,
      shortlistedCount,
      interviewCount,
      selectedCount,
      rejectedCount,
      pendingVerifications
    };
  }, [jobs, employers, seekers, applications, reports, verifications]);

  const handleModerateJob = async (jobId: string, status: string, reason = '') => {
    try {
      await updateDoc(doc(db, 'jobs', jobId), {
        moderationStatus: status,
        status: status === 'Approved' ? 'Active' : status === 'Rejected' ? 'Rejected' : status,
        moderatedBy: adminUser?.uid || 'admin',
        moderatedAt: serverTimestamp(),
        moderationReason: reason
      });

      await logAdminAction({
        action: 'JOB_MODERATION',
        section: 'jobs-recruitment',
        targetCollection: 'jobs',
        targetId: jobId,
        summary: `Status updated to ${status}. Reason: ${reason || 'None'}`
      });

      // Notify via server endpoint
      await fetch('/api/jobs/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventType: 'JOB_MODERATED', jobId, status, reason })
      }).catch(() => {});

      alert(`Job advertisement status updated to ${status}.`);
      setRejectReasonModal(null);
      setRejectReasonText('');
    } catch (err: any) {
      alert(`Error updating job: ${err?.message || 'Unknown error'}`);
    }
  };

  const handleEmployerVerification = async (employerId: string, status: 'Verified' | 'Rejected', reason = '') => {
    try {
      await updateDoc(doc(db, 'employerProfiles', employerId), {
        verificationStatus: status,
        accountStatus: status === 'Verified' ? 'Active' : 'Restricted',
        verifiedBy: adminUser?.uid || 'admin',
        verifiedAt: serverTimestamp(),
        verificationReason: reason
      });

      await logAdminAction({
        action: 'EMPLOYER_VERIFICATION',
        section: 'jobs-recruitment',
        targetCollection: 'employerProfiles',
        targetId: employerId,
        summary: `Verification status updated to ${status}`
      });

      alert(`Employer verification status updated to ${status}.`);
    } catch (err: any) {
      alert(`Error updating employer: ${err?.message || 'Unknown error'}`);
    }
  };

  const handleToggleEmployerSuspension = async (employerId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'Suspended' ? 'Active' : 'Suspended';
    if (!confirm(`Are you sure you want to set employer status to ${nextStatus}?`)) return;
    try {
      await updateDoc(doc(db, 'employerProfiles', employerId), {
        accountStatus: nextStatus,
        updatedBy: adminUser?.uid || 'admin',
        updatedAt: serverTimestamp()
      });
      await logAdminAction({
        action: 'EMPLOYER_SUSPENSION_TOGGLE',
        section: 'jobs-recruitment',
        targetCollection: 'employerProfiles',
        targetId: employerId,
        summary: `Employer account status toggled to ${nextStatus}`
      });
      alert(`Employer account status changed to ${nextStatus}.`);
    } catch (err: any) {
      alert(`Error: ${err?.message || 'Failed'}`);
    }
  };

  const exportAnalyticsCsv = () => {
    const headers = ['Metric', 'Value'];
    const rows = [
      ['Total Job Advertisements', kpis.totalJobs],
      ['Active Vacancies', kpis.activeVacancies],
      ['Total Open Positions', kpis.totalPositions],
      ['Registered Employers', kpis.totalEmployers],
      ['Registered Job Seekers', kpis.totalSeekers],
      ['Total Applications', kpis.totalApps],
      ['Pending Job Approvals', kpis.pendingJobs],
      ['Reported Jobs', kpis.reportedJobs],
      ['Shortlisted Candidates', kpis.shortlistedCount],
      ['Scheduled Interviews', kpis.interviewCount],
      ['Selected Candidates', kpis.selectedCount]
    ];
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `myjpg_recruitment_analytics_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 text-gray-500 dark:text-gray-400">
        <RefreshCw className="w-6 h-6 animate-spin mr-2 text-blue-600" />
        <span>Loading Jobs & Recruitment management module...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Module Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2 border-b border-gray-200 dark:border-white/10">
        {[
          { id: 'overview', label: 'Overview', icon: BarChart3 },
          { id: 'jobs', label: 'Job Ads', icon: Briefcase, count: jobs.length },
          { id: 'employers', label: 'Employers', icon: Building, count: employers.length },
          { id: 'seekers', label: 'Job Seekers', icon: Users, count: seekers.length },
          { id: 'applications', label: 'Applications', icon: FileText, count: applications.length },
          { id: 'approvals', label: 'Approvals', icon: CheckCircle2, count: kpis.pendingJobs + kpis.pendingVerifications },
          { id: 'map', label: 'Workplace Map', icon: Map },
          { id: 'reports', label: 'Reports', icon: ShieldAlert, count: reports.length },
          { id: 'analytics', label: 'Analytics', icon: Award },
          { id: 'audit', label: 'Audit Logs', icon: Clock, count: auditLogs.length }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = subTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id as SubTab)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && tab.count > 0 && (
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${isActive ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300'}`}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 1. OVERVIEW SUB-TAB */}
      {subTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: 'Total Job Ads', value: kpis.totalJobs, icon: Briefcase, color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/40' },
              { label: 'Active Vacancies', value: kpis.activeVacancies, icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40' },
              { label: 'Total Positions', value: kpis.totalPositions, icon: Award, color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40' },
              { label: 'Registered Employers', value: kpis.totalEmployers, icon: Building, color: 'text-purple-600 bg-purple-50 dark:bg-purple-950/40' },
              { label: 'Registered Seekers', value: kpis.totalSeekers, icon: Users, color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40' },
              { label: 'Total Applications', value: kpis.totalApps, icon: FileText, color: 'text-cyan-600 bg-cyan-50 dark:bg-cyan-950/40' },
              { label: 'Pending Approvals', value: kpis.pendingJobs + kpis.pendingVerifications, icon: AlertTriangle, color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/40' },
              { label: 'Reported Jobs', value: kpis.reportedJobs, icon: ShieldAlert, color: 'text-red-600 bg-red-50 dark:bg-red-950/40' }
            ].map((stat, idx) => {
              const Icon = stat.icon;
              return (
                <div key={idx} className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-2xl p-4 shadow-xs space-y-2">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${stat.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-2xl font-extrabold text-gray-900 dark:text-white">{stat.value}</p>
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{stat.label}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-600" />
                <span>Application Status Breakdown</span>
              </h3>
              <div className="space-y-2.5 text-xs">
                {[
                  { label: 'Shortlisted', count: kpis.shortlistedCount, color: 'bg-emerald-500' },
                  { label: 'Interview Scheduled', count: kpis.interviewCount, color: 'bg-blue-500' },
                  { label: 'Selected / Hired', count: kpis.selectedCount, color: 'bg-indigo-500' },
                  { label: 'Rejected', count: kpis.rejectedCount, color: 'bg-rose-500' }
                ].map((st, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-medium text-gray-600 dark:text-gray-300">
                      <span className={`w-2.5 h-2.5 rounded-full ${st.color}`}></span>
                      <span>{st.label}</span>
                    </span>
                    <span className="font-extrabold text-gray-900 dark:text-white">{st.count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-2xl p-5 space-y-4 md:col-span-2">
              <h3 className="text-sm font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600" />
                <span>Recent Recruitment Activity</span>
              </h3>
              <div className="space-y-3 max-h-60 overflow-y-auto no-scrollbar">
                {auditLogs.slice(0, 6).map((log, i) => (
                  <div key={i} className="flex items-start justify-between gap-3 p-3 rounded-xl bg-gray-50 dark:bg-white/5 text-xs">
                    <div className="space-y-1">
                      <p className="font-bold text-gray-900 dark:text-white">{log.actionType}</p>
                      <p className="text-gray-500 dark:text-gray-400">Target ID: {log.targetId || 'General'}</p>
                    </div>
                    <span className="text-[10px] font-semibold text-gray-400 whitespace-nowrap">
                      {log.createdAt?.toDate ? log.createdAt.toDate().toLocaleTimeString() : 'Just now'}
                    </span>
                  </div>
                ))}
                {auditLogs.length === 0 && (
                  <p className="text-xs text-gray-400 text-center py-4">No recent recruitment logs recorded.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. ALL JOB ADVERTISEMENTS SUB-TAB */}
      {subTab === 'jobs' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Search jobs by title, company, or location..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-xl text-xs font-medium text-gray-900 dark:text-white focus:outline-none focus:border-blue-600"
              />
            </div>
            <span className="text-xs font-bold text-gray-500">Showing {jobs.length} Job Advertisements</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {jobs
              .filter(j => 
                !searchQuery || 
                j.title?.toLowerCase().includes(searchQuery.toLowerCase()) || 
                j.companyName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                j.location?.toLowerCase().includes(searchQuery.toLowerCase())
              )
              .map(job => (
                <div key={job.id} className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-2xl p-4 space-y-3 shadow-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">{job.title}</h4>
                      <p className="text-xs font-bold text-blue-600 dark:text-blue-400">{job.companyName || job.company || 'Local Business'}</p>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                      job.moderationStatus === 'Approved' || job.status === 'Active' ? 'bg-emerald-100 text-emerald-800' :
                      job.moderationStatus === 'Rejected' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {job.moderationStatus || job.status || 'Active'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-gray-500 dark:text-gray-400">
                    <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-blue-600" /> {job.location || job.locality || 'Jalpaiguri'}</span>
                    <span className="font-bold text-gray-900 dark:text-white">💰 {job.salary || 'Competitive'}</span>
                  </div>

                  <div className="pt-2 border-t border-gray-100 dark:border-white/10 flex items-center justify-between text-xs">
                    <div className="text-[11px] text-gray-500">
                      Publisher UID: <span className="font-mono font-bold text-gray-700 dark:text-gray-300">{job.employerUid || job.uid || 'N/A'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setSelectedJobDetail(job)}
                        className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-300 text-xs font-bold hover:bg-blue-100 cursor-pointer flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Details</span>
                      </button>
                      {job.moderationStatus !== 'Approved' && (
                        <button
                          onClick={() => handleModerateJob(job.id, 'Approved')}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                        >
                          Approve
                        </button>
                      )}
                      {job.moderationStatus !== 'Rejected' && (
                        <button
                          onClick={() => setRejectReasonModal({ id: job.id, type: 'job', title: job.title })}
                          className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* 3. EMPLOYERS SUB-TAB */}
      {subTab === 'employers' && (
        <div className="space-y-4">
          <h3 className="text-sm font-extrabold text-gray-900 dark:text-white">Registered Employers & Recruiters ({employers.length})</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {employers.map(emp => (
              <div key={emp.id} className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-950 flex items-center justify-center text-blue-600 font-extrabold text-sm">
                      {emp.fullName?.[0] || emp.companyName?.[0] || 'E'}
                    </div>
                    <div>
                      <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">{emp.fullName || 'Business Owner'}</h4>
                      <p className="text-xs font-bold text-blue-600">{emp.companyName || 'Shop / Business'}</p>
                    </div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${emp.verificationStatus === 'Verified' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                    {emp.verificationStatus || 'Unverified'}
                  </span>
                </div>

                <div className="text-xs text-gray-500 dark:text-gray-400 space-y-1">
                  <p>Email: <span className="font-bold text-gray-800 dark:text-gray-200">{emp.email || 'N/A'}</span></p>
                  <p>UID: <span className="font-mono text-[11px]">{emp.uid || emp.id}</span></p>
                </div>

                <div className="pt-2 border-t border-gray-100 dark:border-white/10 flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-500">Status: {emp.accountStatus || 'Active'}</span>
                  <div className="flex items-center gap-2">
                    {emp.verificationStatus !== 'Verified' && (
                      <button
                        onClick={() => handleEmployerVerification(emp.id, 'Verified')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                      >
                        Verify
                      </button>
                    )}
                    <button
                      onClick={() => handleToggleEmployerSuspension(emp.id, emp.accountStatus || 'Active')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${emp.accountStatus === 'Suspended' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}`}
                    >
                      {emp.accountStatus === 'Suspended' ? 'Restore' : 'Suspend'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. JOB SEEKERS SUB-TAB */}
      {subTab === 'seekers' && (
        <div className="space-y-4">
          <h3 className="text-sm font-extrabold text-gray-900 dark:text-white">Registered Job Seekers ({seekers.length})</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {seekers.map(seeker => (
              <div key={seeker.id} className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-950 flex items-center justify-center text-amber-700 font-extrabold text-sm">
                      {seeker.fullName?.[0] || 'S'}
                    </div>
                    <div>
                      <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">{seeker.fullName || 'Job Seeker'}</h4>
                      <p className="text-xs font-semibold text-gray-500">{seeker.education || 'General Applicant'}</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-extrabold bg-blue-50 text-blue-700 px-2.5 py-0.5 rounded-full">
                    {seeker.preferredCategory || 'All Categories'}
                  </span>
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400 space-y-1">
                  <p>Skills: <span className="font-bold text-gray-800 dark:text-gray-200">{seeker.skills || 'Not specified'}</span></p>
                  <p>Email: <span className="font-bold text-gray-800 dark:text-gray-200">{seeker.email || 'N/A'}</span></p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. APPLICATIONS SUB-TAB */}
      {subTab === 'applications' && (
        <div className="space-y-4">
          <h3 className="text-sm font-extrabold text-gray-900 dark:text-white">All Job Applications Monitoring ({applications.length})</h3>
          <div className="space-y-3">
            {applications.map(app => (
              <div key={app.id} className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-2xl p-4 flex items-center justify-between gap-4 flex-wrap">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">{app.applicantName || 'Applicant'}</h4>
                    <span className="text-xs font-bold text-blue-600">applied for</span>
                    <span className="font-extrabold text-sm text-gray-900 dark:text-white">{app.jobTitle || 'Job Opening'}</span>
                  </div>
                  <p className="text-xs text-gray-500">Company: <span className="font-bold text-gray-800 dark:text-gray-200">{app.companyName || 'Employer'}</span> • UID: <span className="font-mono">{app.applicantUid}</span></p>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                  app.status === 'Selected' ? 'bg-indigo-100 text-indigo-800' :
                  app.status === 'Shortlisted' ? 'bg-emerald-100 text-emerald-800' :
                  app.status === 'Interview Scheduled' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                }`}>
                  {app.status || 'Submitted'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. APPROVALS SUB-TAB */}
      {subTab === 'approvals' && (
        <div className="space-y-6">
          <div className="space-y-3">
            <h3 className="text-sm font-extrabold text-gray-900 dark:text-white">Pending Job Advertisements</h3>
            {jobs.filter(j => j.moderationStatus === 'Pending' || !j.moderationStatus).map(job => (
              <div key={job.id} className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-2xl p-4 flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">{job.title}</h4>
                  <p className="text-xs text-gray-500">{job.companyName} • {job.location}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => handleModerateJob(job.id, 'Approved')} className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold cursor-pointer">Approve</button>
                  <button onClick={() => setRejectReasonModal({ id: job.id, type: 'job', title: job.title })} className="px-4 py-2 bg-rose-600 text-white rounded-xl text-xs font-bold cursor-pointer">Reject</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. MAP SUB-TAB */}
      {subTab === 'map' && (
        <div className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
            <Map className="w-5 h-5 text-blue-600" />
            <span>Jalpaiguri Workplace & Job Location Map</span>
          </h3>
          <p className="text-xs text-gray-500">Showing {jobs.length} active workplace locations across Jalpaiguri service area.</p>
          <div className="w-full h-80 rounded-2xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-white/10 flex items-center justify-center relative overflow-hidden">
            <div className="absolute inset-0 bg-blue-50/50 dark:bg-blue-950/20 flex flex-col items-center justify-center p-4 text-center">
              <MapPin className="w-10 h-10 text-blue-600 animate-bounce mb-2" />
              <p className="text-sm font-extrabold text-gray-800 dark:text-gray-200">Jalpaiguri Central Workplace Cluster</p>
              <p className="text-xs text-gray-500 mt-1">Interactive Google Maps markers active for {jobs.length} verified listings.</p>
            </div>
          </div>
        </div>
      )}

      {/* 8. REPORTS SUB-TAB */}
      {subTab === 'reports' && (
        <div className="space-y-4">
          <h3 className="text-sm font-extrabold text-gray-900 dark:text-white">Reported Job Advertisements ({reports.length})</h3>
          <div className="space-y-3">
            {reports.map(rep => (
              <div key={rep.id} className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-2xl p-4 flex items-center justify-between gap-4">
                <div>
                  <h4 className="font-extrabold text-sm text-gray-900 dark:text-white">{rep.jobTitle || 'Reported Job'}</h4>
                  <p className="text-xs text-rose-600 font-bold mt-0.5">Reason: {rep.reason}</p>
                </div>
                <button
                  onClick={() => handleModerateJob(rep.jobId, 'Hidden', rep.reason)}
                  className="px-4 py-2 bg-rose-600 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Hide Listing
                </button>
              </div>
            ))}
            {reports.length === 0 && (
              <p className="text-xs text-gray-400 text-center py-8">No job reports submitted.</p>
            )}
          </div>
        </div>
      )}

      {/* 9. ANALYTICS SUB-TAB */}
      {subTab === 'analytics' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-gray-900 dark:text-white">Recruitment Performance & Analytics</h3>
            <button
              onClick={exportAnalyticsCsv}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV Statistics</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-2xl p-5 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-400">Total Pipeline Volume</h4>
              <p className="text-3xl font-extrabold text-gray-900 dark:text-white">{kpis.totalApps} Applications</p>
              <p className="text-xs text-gray-500">Across {kpis.totalJobs} published vacancies in Jalpaiguri.</p>
            </div>
            <div className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-2xl p-5 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-400">Employer Adoption</h4>
              <p className="text-3xl font-extrabold text-gray-900 dark:text-white">{kpis.totalEmployers} Active Recruiters</p>
              <p className="text-xs text-gray-500">Local shops, businesses, and enterprises.</p>
            </div>
          </div>
        </div>
      )}

      {/* 10. AUDIT LOGS SUB-TAB */}
      {subTab === 'audit' && (
        <div className="space-y-4">
          <h3 className="text-sm font-extrabold text-gray-900 dark:text-white">Immutable Admin Audit Logs ({auditLogs.length})</h3>
          <div className="space-y-2.5">
            {auditLogs.map((log, i) => (
              <div key={i} className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-xl p-3.5 flex items-center justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-gray-900 dark:text-white">{log.actionType}</span>
                    <span className="font-mono text-[10px] text-gray-400">Admin: {log.adminUid}</span>
                  </div>
                  <p className="text-gray-500">Target ID: {log.targetId} • Details: {JSON.stringify(log.details || {})}</p>
                </div>
                <span className="text-[10px] font-semibold text-gray-400 whitespace-nowrap">
                  {log.createdAt?.toDate ? log.createdAt.toDate().toLocaleString() : 'Just now'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* REJECT REASON MODAL */}
      {rejectReasonModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-xl">
            <h3 className="text-base font-extrabold text-gray-900 dark:text-white">Reject: {rejectReasonModal.title}</h3>
            <p className="text-xs text-gray-500">Please provide a reason for rejection. This will be recorded in audit logs and sent to the employer.</p>
            <textarea
              rows={3}
              placeholder="Enter rejection reason..."
              value={rejectReasonText}
              onChange={(e) => setRejectReasonText(e.target.value)}
              className="w-full p-3 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/30 text-xs font-medium text-gray-900 dark:text-white focus:outline-none focus:border-blue-600"
            />
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setRejectReasonModal(null)}
                className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-white/10 text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleModerateJob(rejectReasonModal.id, 'Rejected', rejectReasonText)}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer hover:bg-rose-700"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* JOB DETAIL MODAL */}
      {selectedJobDetail && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#17231E] border border-gray-200 dark:border-white/10 rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-gray-900 dark:text-white">{selectedJobDetail.title}</h3>
                <p className="text-xs font-bold text-blue-600">{selectedJobDetail.companyName}</p>
              </div>
              <button onClick={() => setSelectedJobDetail(null)} className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-white/10 cursor-pointer">
                ✕
              </button>
            </div>
            <div className="space-y-3 text-xs text-gray-600 dark:text-gray-300">
              <p><strong>Location:</strong> {selectedJobDetail.location}</p>
              <p><strong>Salary:</strong> {selectedJobDetail.salary}</p>
              <p><strong>Type:</strong> {selectedJobDetail.jobType || 'Full-time'}</p>
              <p><strong>Publisher UID:</strong> <span className="font-mono">{selectedJobDetail.employerUid}</span></p>
              <div>
                <strong>Description:</strong>
                <p className="mt-1 text-gray-500 leading-relaxed">{selectedJobDetail.description}</p>
              </div>
            </div>
            <div className="flex justify-end pt-3">
              <button onClick={() => setSelectedJobDetail(null)} className="px-5 py-2.5 rounded-xl bg-gray-100 dark:bg-white/10 text-xs font-bold text-gray-800 dark:text-gray-200 cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
