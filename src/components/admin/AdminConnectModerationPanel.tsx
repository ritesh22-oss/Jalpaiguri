import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  Trash2,
  Eye,
  Loader2,
  RefreshCw,
  AlertTriangle,
  MessageSquare,
  MessagesSquare
} from 'lucide-react';
import { communityService } from '../../services/communityService';
import type { CommunityReport } from '../../types/community';

export const AdminConnectModerationPanel: React.FC = () => {
  const [reports, setReports] = useState<CommunityReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [actioningId, setActioningId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const data = await communityService.getAdminReports();
      setReports(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const handleAction = async (
    report: CommunityReport,
    action: 'dismiss' | 'remove_content'
  ) => {
    setActioningId(report.id);
    const success = await communityService.moderateReport({
      reportId: report.id,
      targetType: report.targetType,
      targetId: report.targetId,
      action
    });
    setActioningId(null);

    if (success) {
      setFeedback(
        action === 'dismiss'
          ? 'Report dismissed.'
          : 'Content successfully removed from JPG Connect.'
      );
      setTimeout(() => setFeedback(null), 3000);
      setReports((prev) => prev.filter((r) => r.id !== report.id));
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Top Header Card */}
      <div className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-sky-50 dark:bg-sky-950/60 border border-sky-100 dark:border-sky-900/40 flex items-center justify-center text-[#0284C7] dark:text-sky-400">
            <MessagesSquare className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              JPG Connect — Community Moderation
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Review flagged community discussions, inappropriate comments, and doxxing reports.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchReports}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Queue</span>
        </button>
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Reports List */}
      <div className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Open Citizen Reports ({reports.length})
            </h3>
          </div>
          <span className="text-xs text-slate-400">Privacy-First Moderation</span>
        </div>

        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-[#007AFF]" />
            <span className="text-xs">Loading pending reports...</span>
          </div>
        ) : reports.length === 0 ? (
          <div className="py-12 text-center text-slate-500 dark:text-slate-400 space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <p className="text-sm font-semibold">Moderation queue is clean!</p>
            <p className="text-xs text-slate-400">
              No reported community discussions or comments awaiting review.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {reports.map((report) => (
              <div
                key={report.id}
                className="p-4 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {report.requestType === 'author_removal_request' && (
                      <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 text-[11px] font-bold uppercase tracking-wider">
                        Removal Request
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[11px] font-bold uppercase tracking-wider">
                      {report.reason.replace(/_/g, ' ')}
                    </span>
                    <span className="text-xs text-slate-400">
                      Target: {report.targetType} ({report.targetId})
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {new Date(report.createdAt).toLocaleString()}
                  </span>
                </div>

                {report.postTitle && (
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Post: {report.postTitle}
                    {report.targetAuthorUsername ? ` · @${report.targetAuthorUsername}` : ''}
                  </div>
                )}

                {report.details && (
                  <div className="text-xs text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 p-3 rounded-lg border border-slate-200/60 dark:border-slate-700/60">
                    <strong>Report details:</strong> {report.details}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleAction(report, 'dismiss')}
                    disabled={actioningId === report.id}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Dismiss Report
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAction(report, 'remove_content')}
                    disabled={actioningId === report.id}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-2xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Content</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
