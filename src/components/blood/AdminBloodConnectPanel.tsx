import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  Flag,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle
} from 'lucide-react';
import type { BloodRequest } from '../../types';
import type {
  BloodCamp,
  BloodConnectDiagnostics,
  CampModerationLog,
  CampReport,
  NotificationJob
} from '../../types/bloodConnect';
import {
  adminModerateBloodCamp,
  fetchAdminModerationData,
  subscribeAllBloodCampsForAdmin
} from '../../services/bloodConnectService';
import { collection, doc, limit, onSnapshot, query, updateDoc } from '../../lib/firestore';
import { db } from '../../lib/firebase';
import { apiUrl } from '../../lib/apiUrl';

interface AdminBloodConnectPanelProps {
  adminEmail?: string | null;
}

export const AdminBloodConnectPanel: React.FC<AdminBloodConnectPanelProps> = () => {
  const [subTab, setSubTab] = useState<'queue' | 'all' | 'requests' | 'reports' | 'logs'>('queue');
  const [camps, setCamps] = useState<BloodCamp[]>([]);
  const [requests, setRequests] = useState<BloodRequest[]>([]);
  const [logs, setLogs] = useState<CampModerationLog[]>([]);
  const [reports, setReports] = useState<CampReport[]>([]);
  const [jobs, setJobs] = useState<NotificationJob[]>([]);
  const [diagnostics, setDiagnostics] = useState<BloodConnectDiagnostics | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [partnerChecks, setPartnerChecks] = useState<Record<string, boolean>>({});

  const loadAuxData = useCallback(async () => {
    try {
      const [modData, diagRes] = await Promise.all([
        fetchAdminModerationData(),
        fetch(apiUrl('/api/blood-connect/diagnostics'))
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      ]);
      setLogs(modData.logs);
      setReports(modData.reports);
      setJobs(modData.jobs);
      if (diagRes) setDiagnostics(diagRes as BloodConnectDiagnostics);
    } catch {
      // ignore non-fatal
    }
  }, []);

  useEffect(() => {
    const unsubCamps = subscribeAllBloodCampsForAdmin(setCamps);
    const unsubReqs = db
      ? onSnapshot(
          query(collection(db, 'blood_requests'), limit(80)),
          (snap) => {
            const items = snap.docs.map((d) => ({ ...(d.data() as BloodRequest), id: d.id }));
            items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            setRequests(items);
          },
          () => {}
        )
      : () => {};

    void loadAuxData();
    return () => {
      unsubCamps();
      unsubReqs();
    };
  }, [loadAuxData]);

  const queueCamps = useMemo(
    () => camps.filter((c) => c.status === 'pending_review' || c.status === 'draft'),
    [camps]
  );

  const stats = useMemo(() => {
    const verifiedCount = camps.filter((c) => c.status === 'published' || c.status === 'ongoing').length;
    const totalParticipants = camps.reduce(
      (sum, c) => sum + Number(c.interestedCount || 0) + Number(c.registeredCount || 0),
      0
    );
    const activeRequestsCount = requests.filter((r) => r.status === 'Open' || r.status === 'Searching').length;
    const openReportsCount = reports.filter((r) => r.status === 'open').length;
    return { verifiedCount, totalParticipants, activeRequestsCount, openReportsCount };
  }, [camps, requests, reports]);

  const handleModerate = async (
    camp: BloodCamp,
    action: 'approve' | 'reject' | 'cancel' | 'ongoing' | 'complete'
  ) => {
    setBusyId(camp.id);
    setNotice('');
    setError('');
    try {
      const reason = (rejectReasons[camp.id] || '').trim();
      if ((action === 'reject' || action === 'cancel') && !reason) {
        setError('Please enter a short moderation reason before rejecting or cancelling.');
        setBusyId(null);
        return;
      }
      const partnerVerified = partnerChecks[camp.id] ?? true;
      const res = await adminModerateBloodCamp({ camp, action, reason, partnerVerified });
      setNotice(
        `Camp "${camp.title}" updated (${action}). Push status: ${
          res.pushStatus === 'sent' ? 'FCM sent' : res.pushStatus || 'logged cleanly'
        }.`
      );
      await loadAuxData();
    } catch (err: any) {
      setError(err?.message || 'Moderation failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateRequestStatus = async (req: BloodRequest, status: 'Fulfilled' | 'Cancelled') => {
    setBusyId(req.id);
    setNotice('');
    setError('');
    try {
      await updateDoc(doc(db, 'blood_requests', req.id), { status });
      setNotice(`Emergency request at ${req.hospitalName} marked ${status}.`);
    } catch (err: any) {
      setError(err?.message || 'Could not update request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveReport = async (rep: CampReport, status: 'reviewed' | 'dismissed') => {
    setBusyId(rep.id);
    try {
      await updateDoc(doc(db, 'campReports', rep.id), { status });
      setNotice(`Report for "${rep.campTitle}" marked ${status}.`);
      await loadAuxData();
    } catch (err: any) {
      setError(err?.message || 'Unable to update report.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 rounded-3xl border border-rose-200/80 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-[#11241C] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#E11D48]" />
            <span>Blood Connect Camp Verification &amp; Moderation</span>
          </h3>
          <p className="text-xs text-slate-500">
            Verify partner blood centre authorization before publishing community camps, review reports, and audit notification jobs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAuxData()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D2CEBE] bg-white px-3 py-2 text-xs font-bold text-[#11241C] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Sync Logs</span>
        </button>
      </div>

      {/* Diagnostics Banner */}
      {diagnostics && (
        <div
          className={`rounded-2xl border p-3.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
            diagnostics.firebaseAdminConfigured
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <div className="flex items-start gap-2">
            <Bell className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>
                Firebase Admin Push Status:{' '}
                {diagnostics.firebaseAdminConfigured ? 'Configured & Live' : 'Degraded (Client Moderation Active)'}
              </strong>
              <p className="text-[11px] opacity-90">{diagnostics.reason}</p>
            </div>
          </div>
          <span className="rounded-lg bg-white/80 px-2.5 py-1 text-[11px] font-bold">
            Source: {diagnostics.credentialSource}
          </span>
        </div>
      )}

      {/* Aggregate Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-rose-100 bg-rose-50/60 p-3">
          <span className="text-[11px] font-bold text-rose-700 uppercase">Pending Review</span>
          <p className="text-xl font-black text-[#11241C] mt-0.5">{queueCamps.length}</p>
        </div>
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3">
          <span className="text-[11px] font-bold text-emerald-700 uppercase">Verified Camps</span>
          <p className="text-xl font-black text-[#11241C] mt-0.5">{stats.verifiedCount}</p>
        </div>
        <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
          <span className="text-[11px] font-bold text-sky-700 uppercase">Active Requests</span>
          <p className="text-xl font-black text-[#11241C] mt-0.5">{stats.activeRequestsCount}</p>
        </div>
        <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-3">
          <span className="text-[11px] font-bold text-amber-700 uppercase">Camp RSVPs / Reports</span>
          <p className="text-xl font-black text-[#11241C] mt-0.5">
            {stats.totalParticipants} / {stats.openReportsCount}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'queue', label: `Verification Queue (${queueCamps.length})` },
            { id: 'all', label: `All Camps (${camps.length})` },
            { id: 'requests', label: `Emergency Requests (${requests.length})` },
            { id: 'reports', label: `Reports (${reports.length})` },
            { id: 'logs', label: `Audit & Push Jobs (${logs.length}/${jobs.length})` }
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`rounded-xl px-3 py-2 text-xs font-bold cursor-pointer ${
              subTab === t.id
                ? 'bg-[#E11D48] text-white'
                : 'bg-[#FAF8F5] border border-[#E8E4DA] text-[#55685F]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {/* Queue & All Camps */}
      {(subTab === 'queue' || subTab === 'all') && (
        <div className="space-y-3">
          {(subTab === 'queue' ? queueCamps : camps).length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              {subTab === 'queue' ? 'No camps currently waiting for review.' : 'No Blood Connect camps submitted yet.'}
            </p>
          ) : (
            (subTab === 'queue' ? queueCamps : camps).map((camp) => (
              <div
                key={camp.id}
                className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F5] p-4 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-bold uppercase text-slate-800">
                        {camp.status.replace('_', ' ')}
                      </span>
                      {camp.partnerVerified && (
                        <span className="rounded-md bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[11px] font-bold">
                          Partner Verified
                        </span>
                      )}
                    </div>
                    <h4 className="text-sm font-extrabold text-[#11241C]">{camp.title}</h4>
                    <p className="text-slate-600">
                      Organizer: <b>{camp.organizerOrg}</b> ({camp.organizerName} · {camp.organizerPhone})
                    </p>
                    <p className="text-slate-600 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-[#007AFF]" />
                      Partner Blood Centre: <b>{camp.partnerBloodBankName}</b>
                    </p>
                    <p className="text-slate-600 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#E11D48]" />
                      {camp.eventDate} · {camp.startTime} – {camp.endTime} · {camp.venueName}, {camp.locality}
                    </p>
                    {camp.partnerConfirmationNote && (
                      <p className="text-slate-700 bg-white rounded-xl p-2 border border-slate-200/70">
                        Approval Proof: {camp.partnerConfirmationNote}
                      </p>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 font-bold text-slate-600">
                    <Users className="w-3.5 h-3.5 text-[#E11D48]" />
                    {(camp.interestedCount || 0) + (camp.registeredCount || 0)} RSVPs
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 mr-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={partnerChecks[camp.id] ?? true}
                      onChange={(e) =>
                        setPartnerChecks((prev) => ({ ...prev, [camp.id]: e.target.checked }))
                      }
                      className="accent-emerald-600"
                    />
                    Confirm partner blood bank verification
                  </label>

                  <input
                    type="text"
                    value={rejectReasons[camp.id] || ''}
                    onChange={(e) =>
                      setRejectReasons((prev) => ({ ...prev, [camp.id]: e.target.value }))
                    }
                    placeholder="Reason (required for Reject / Cancel)"
                    className="flex-1 min-w-[180px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  {(camp.status === 'pending_review' || camp.status === 'draft' || camp.status === 'rejected') && (
                    <button
                      type="button"
                      disabled={busyId === camp.id}
                      onClick={() => void handleModerate(camp, 'approve')}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Publish
                    </button>
                  )}
                  {(camp.status === 'published' || camp.status === 'ongoing') && (
                    <>
                      {camp.status !== 'ongoing' && (
                        <button
                          type="button"
                          disabled={busyId === camp.id}
                          onClick={() => void handleModerate(camp, 'ongoing')}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#007AFF] px-3 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          Mark Ongoing
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === camp.id}
                        onClick={() => void handleModerate(camp, 'complete')}
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        Mark Completed
                      </button>
                    </>
                  )}
                  {camp.status !== 'rejected' && camp.status !== 'completed' && (
                    <button
                      type="button"
                      disabled={busyId === camp.id}
                      onClick={() => void handleModerate(camp, 'reject')}
                      className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  )}
                  {camp.status === 'published' || camp.status === 'ongoing' ? (
                    <button
                      type="button"
                      disabled={busyId === camp.id}
                      onClick={() => void handleModerate(camp, 'cancel')}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs font-bold text-rose-700 cursor-pointer"
                    >
                      Cancel Camp
                    </button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Emergency Requests */}
      {subTab === 'requests' && (
        <div className="space-y-2.5">
          {requests.map((req) => (
            <div key={req.id} className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F5] p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[#E11D48] text-white px-2 py-0.5 font-black">{req.bloodGroup}</span>
                  <b className="text-[#11241C]">{req.hospitalName}</b>
                  <span className="text-slate-500">({req.urgency} · {req.status})</span>
                </div>
                <p className="text-slate-500 mt-0.5">
                  {req.units} unit(s) · {req.district || 'Jalpaiguri'} · Attendant: {req.contactPhone}
                </p>
              </div>
              {req.status !== 'Fulfilled' && req.status !== 'Cancelled' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={() => void handleUpdateRequestStatus(req, 'Fulfilled')}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white cursor-pointer"
                  >
                    Mark Fulfilled
                  </button>
                  <button
                    type="button"
                    disabled={busyId === req.id}
                    onClick={() => void handleUpdateRequestStatus(req, 'Cancelled')}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Citizen Reports */}
      {subTab === 'reports' && (
        <div className="space-y-2.5">
          {reports.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No camp reports submitted.</p>
          ) : (
            reports.map((rep) => (
              <div key={rep.id} className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F5] p-3.5 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#11241C] flex items-center gap-1.5">
                    <Flag className="w-3.5 h-3.5 text-rose-600" />
                    {rep.campTitle} — {rep.reason}
                  </span>
                  <span className="uppercase font-bold text-[10px] px-2 py-0.5 rounded bg-white border border-slate-200">
                    {rep.status}
                  </span>
                </div>
                {rep.details && <p className="text-slate-600">{rep.details}</p>}
                {rep.status === 'open' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleResolveReport(rep, 'reviewed')}
                      className="rounded-lg bg-[#007AFF] px-3 py-1 font-bold text-white cursor-pointer"
                    >
                      Mark Reviewed
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleResolveReport(rep, 'dismissed')}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-bold text-slate-700 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Audit & Notification Jobs */}
      {subTab === 'logs' && (
        <div className="grid gap-4 lg:grid-cols-2 text-xs">
          <div className="space-y-2">
            <h4 className="font-extrabold text-[#11241C] flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-[#007AFF]" /> Moderation Audit Trail ({logs.length})
            </h4>
            {logs.slice(0, 20).map((log) => (
              <div key={log.id} className="rounded-xl border border-[#E8E4DA] bg-[#FAF8F5] p-2.5">
                <p className="font-bold text-[#11241C]">
                  {log.action} · {log.campTitle || log.campId}
                </p>
                <p className="text-[11px] text-slate-500">
                  By {log.actorRole} · {log.previousStatus ? `${log.previousStatus} → ` : ''}
                  {log.newStatus || ''} · {log.createdAt?.slice(0, 16)}
                </p>
                {log.reason && <p className="text-[11px] text-slate-700 mt-0.5">{log.reason}</p>}
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <h4 className="font-extrabold text-[#11241C] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#E11D48]" /> Notification Delivery Jobs ({jobs.length})
            </h4>
            {jobs.slice(0, 20).map((job) => (
              <div key={job.id} className="rounded-xl border border-[#E8E4DA] bg-[#FAF8F5] p-2.5">
                <p className="font-bold text-[#11241C]">
                  {job.title} ({job.eventType})
                </p>
                <p className="text-[11px] text-slate-500">
                  Status: <b>{job.pushStatus}</b> · Channel: {job.channelId} · Targeted: {job.recipientsCount} · Delivered: {job.deliveredCount}
                </p>
                {job.errorCode && <p className="text-[11px] text-amber-700 mt-0.5">{job.errorCode}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
