import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { adminServices } from './firebaseAdmin';
import { requireFirebaseUser } from './phoneAuth';

const router = Router();

function isServerAdmin(user: any): boolean {
  return Boolean(
    user &&
      (user.admin === true ||
        (user.email_verified === true &&
          String(user.email || '').toLowerCase() === 'riteshganguly0911@gmail.com'))
  );
}

router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

router.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'myjpg-jobs-recruitment' });
});

router.post('/notify', requireFirebaseUser, async (req, res) => {
  const caller = res.locals.firebaseUser;
  const callerUid = String(caller?.uid || '');
  const {
    eventType,
    jobId,
    applicationId,
    targetUid,
    reportId,
    verificationRequestId,
    status,
    reason,
    interviewDetails
  } = req.body || {};

  if (typeof eventType !== 'string' || !eventType.trim()) {
    return res.status(400).json({ error: 'eventType is required.' });
  }

  try {
    const { db } = adminServices();

    const writeUserNotif = async (
      uid: string,
      notifId: string,
      payload: {
        type: string;
        title: string;
        message: string;
        category: string;
        priority?: 'critical' | 'high' | 'normal' | 'low';
        actionType: string;
        actionData?: Record<string, any>;
        referenceId?: string;
        currentStatus?: string;
      }
    ) => {
      if (!uid) return;
      const ref = db.collection('users').doc(uid).collection('notifications').doc(notifId);
      await db.runTransaction(async (tx) => {
        if ((await tx.get(ref)).exists) return;
        tx.set(ref, {
          notificationId: notifId,
          id: notifId,
          userId: uid,
          type: payload.type,
          title: payload.title,
          message: payload.message,
          previewMessage: payload.message.slice(0, 110),
          detailedMessage: payload.message,
          category: payload.category,
          priority: payload.priority || 'normal',
          senderName: 'MYJPG Jobs & Recruitment',
          department: 'Jalpaiguri Employment Exchange',
          issuingAuthority: 'MYJPG Recruitment Gateway',
          read: false,
          deliveryStatus: 'delivered',
          referenceId: payload.referenceId || '',
          currentStatus: payload.currentStatus || 'Active',
          actionType: payload.actionType,
          actionData: payload.actionData || {},
          primaryAction: {
            label: 'Open in Jobs',
            actionType: payload.actionType,
            actionData: payload.actionData || {}
          },
          createdAt: FieldValue.serverTimestamp(),
          timestamp: FieldValue.serverTimestamp()
        });
      });
    };

    const writeAdminNotif = async (
      notifId: string,
      payload: {
        type: string;
        title: string;
        message: string;
        entityId: string;
        entityType: string;
        actionType?: string;
        actionData?: Record<string, any>;
      }
    ) => {
      const ref = db.collection('adminNotifications').doc(notifId);
      await db.runTransaction(async (tx) => {
        if ((await tx.get(ref)).exists) return;
        tx.set(ref, {
          notificationId: notifId,
          type: payload.type,
          title: payload.title,
          message: payload.message,
          actorUid: callerUid,
          entityId: payload.entityId,
          entityType: payload.entityType,
          actionType: payload.actionType || 'admin-dashboard',
          actionData: payload.actionData || { section: 'jobs-recruitment' },
          read: false,
          createdAt: FieldValue.serverTimestamp()
        });
      });
    };

    if (eventType === 'APPLICATION_SUBMITTED') {
      if (typeof applicationId !== 'string' || !applicationId) {
        return res.status(400).json({ error: 'applicationId is required.' });
      }
      const appSnap = await db.collection('jobApplications').doc(applicationId).get();
      if (!appSnap.exists) return res.status(404).json({ error: 'Application not found.' });
      const appData = appSnap.data()!;
      if (appData.applicantUid !== callerUid && !isServerAdmin(caller)) {
        return res.status(403).json({ error: 'Not authorized.' });
      }
      const jobRef = db.collection('jobs').doc(appData.jobId);
      const appsForJob = await db.collection('jobApplications').where('jobId', '==', appData.jobId).count().get();
      await jobRef.update({
        applicationCount: appsForJob.data().count,
        updatedAt: FieldValue.serverTimestamp()
      });

      await writeUserNotif(appData.employerUid, `job_app_${applicationId}`, {
        type: 'JOB_APPLICATION_RECEIVED',
        title: `New application for ${appData.jobTitle}`,
        message: `${appData.applicantName} from ${appData.applicantLocality || 'Jalpaiguri'} applied for ${appData.jobTitle}.`,
        category: 'services',
        priority: 'high',
        actionType: 'employer-dashboard',
        actionData: { jobId: appData.jobId, applicationId },
        referenceId: applicationId,
        currentStatus: 'Submitted'
      });

      return res.json({ success: true });
    }

    if (eventType === 'APPLICATION_STATUS_UPDATED') {
      if (typeof applicationId !== 'string' || !applicationId) {
        return res.status(400).json({ error: 'applicationId is required.' });
      }
      const appSnap = await db.collection('jobApplications').doc(applicationId).get();
      if (!appSnap.exists) return res.status(404).json({ error: 'Application not found.' });
      const appData = appSnap.data()!;
      if (appData.employerUid !== callerUid && !isServerAdmin(caller)) {
        return res.status(403).json({ error: 'Only the hiring employer or admin can update status.' });
      }

      const nextStatus = String(status || appData.status || 'Updated');
      const statusSlug = nextStatus.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      const interviewHint =
        nextStatus === 'Interview Scheduled' && interviewDetails?.dateTime
          ? ` Interview: ${interviewDetails.dateTime} (${interviewDetails.mode || 'In-person'}).`
          : '';

      await writeUserNotif(appData.applicantUid, `job_app_status_${applicationId}_${statusSlug}`, {
        type: nextStatus === 'Interview Scheduled' ? 'INTERVIEW_SCHEDULED' : 'APPLICATION_STATUS_UPDATED',
        title: `Application ${nextStatus}: ${appData.jobTitle}`,
        message: `${appData.companyName} updated your application status to "${nextStatus}".${interviewHint}`,
        category: 'services',
        priority: nextStatus === 'Shortlisted' || nextStatus === 'Interview Scheduled' || nextStatus === 'Selected' ? 'high' : 'normal',
        actionType: 'my-applications',
        actionData: { applicationId, jobId: appData.jobId },
        referenceId: applicationId,
        currentStatus: nextStatus
      });

      return res.json({ success: true });
    }

    if (eventType === 'APPLICATION_WITHDRAWN') {
      if (typeof applicationId !== 'string' || !applicationId) {
        return res.status(400).json({ error: 'applicationId is required.' });
      }
      const appSnap = await db.collection('jobApplications').doc(applicationId).get();
      if (!appSnap.exists) return res.status(404).json({ error: 'Application not found.' });
      const appData = appSnap.data()!;
      if (appData.applicantUid !== callerUid && !isServerAdmin(caller)) {
        return res.status(403).json({ error: 'Not authorized.' });
      }

      await writeUserNotif(appData.employerUid, `job_app_withdrawn_${applicationId}`, {
        type: 'APPLICATION_WITHDRAWN',
        title: `Application withdrawn: ${appData.jobTitle}`,
        message: `${appData.applicantName} withdrew their application for ${appData.jobTitle}.`,
        category: 'services',
        actionType: 'employer-dashboard',
        actionData: { jobId: appData.jobId, applicationId },
        referenceId: applicationId,
        currentStatus: 'Withdrawn'
      });

      return res.json({ success: true });
    }

    if (eventType === 'JOB_PUBLISHED') {
      if (typeof jobId !== 'string' || !jobId) {
        return res.status(400).json({ error: 'jobId is required.' });
      }
      const jobSnap = await db.collection('jobs').doc(jobId).get();
      if (!jobSnap.exists) return res.status(404).json({ error: 'Job not found.' });
      const jobData = jobSnap.data()!;
      if (jobData.employerUid !== callerUid && !isServerAdmin(caller)) {
        return res.status(403).json({ error: 'Not authorized.' });
      }

      // Notify subscribed job seekers matching this category
      const seekersSnap = await db
        .collection('jobSeekerProfiles')
        .where('jobAlertsEnabled', '==', true)
        .limit(100)
        .get();

      let alerted = 0;
      for (const docSnap of seekersSnap.docs) {
        const seeker = docSnap.data();
        if (seeker.uid === jobData.employerUid) continue;
        const cats: string[] = Array.isArray(seeker.alertCategories) ? seeker.alertCategories : [];
        const matchesCat =
          cats.length === 0 ||
          cats.includes('All') ||
          cats.includes(jobData.category);
        if (!matchesCat) continue;
        await writeUserNotif(seeker.uid, `job_match_${jobId}_${seeker.uid}`, {
          type: 'MATCHING_JOB_ALERT',
          title: `New Job in ${jobData.locality || 'Jalpaiguri'}: ${jobData.title}`,
          message: `${jobData.companyName} is hiring for ${jobData.title} (${jobData.salary || 'Competitive pay'}).`,
          category: 'services',
          actionType: 'job-detail',
          actionData: { jobId },
          referenceId: jobId,
          currentStatus: 'Active'
        });
        alerted++;
      }

      await writeAdminNotif(`admin_job_pub_${jobId}`, {
        type: 'JOB_PUBLISHED',
        title: `New job posted: ${jobData.title}`,
        message: `${jobData.companyName} published "${jobData.title}" in ${jobData.locality || 'Jalpaiguri'}.`,
        entityId: jobId,
        entityType: 'job',
        actionData: { section: 'jobs-recruitment', jobId }
      });

      return res.json({ success: true, alerted });
    }

    if (eventType === 'JOB_REPORTED') {
      if (typeof reportId !== 'string' || !reportId) {
        return res.status(400).json({ error: 'reportId is required.' });
      }
      const repSnap = await db.collection('jobReports').doc(reportId).get();
      if (!repSnap.exists) return res.status(404).json({ error: 'Report not found.' });
      const repData = repSnap.data()!;
      if (repData.reporterUid !== callerUid && !isServerAdmin(caller)) {
        return res.status(403).json({ error: 'Not authorized.' });
      }
      await writeAdminNotif(`admin_job_report_${reportId}`, {
        type: 'JOB_REPORTED',
        title: `Reported Job: ${repData.jobTitle}`,
        message: `Reason: ${repData.reason}. ${repData.details || ''}`.trim(),
        entityId: repData.jobId,
        entityType: 'job_report',
        actionData: { section: 'jobs-recruitment', subSection: 'reports', jobId: repData.jobId }
      });
      return res.json({ success: true });
    }

    if (eventType === 'EMPLOYER_VERIFICATION_REQUESTED') {
      if (typeof verificationRequestId !== 'string' || !verificationRequestId) {
        return res.status(400).json({ error: 'verificationRequestId is required.' });
      }
      const reqSnap = await db.collection('employerVerificationRequests').doc(verificationRequestId).get();
      if (!reqSnap.exists) return res.status(404).json({ error: 'Request not found.' });
      const reqData = reqSnap.data()!;
      if (reqData.ownerUid !== callerUid && !isServerAdmin(caller)) {
        return res.status(403).json({ error: 'Not authorized.' });
      }
      await writeAdminNotif(`admin_emp_verif_${verificationRequestId}`, {
        type: 'EMPLOYER_VERIFICATION',
        title: `Employer Verification Request: ${reqData.companyName}`,
        message: `${reqData.companyName} (${reqData.businessCategory}) requested recruiter verification.`,
        entityId: reqData.employerProfileId,
        entityType: 'employer',
        actionData: { section: 'jobs-recruitment', subSection: 'approvals' }
      });
      return res.json({ success: true });
    }

    if (
      eventType === 'JOB_MODERATED' ||
      eventType === 'EMPLOYER_MODERATED'
    ) {
      if (!isServerAdmin(caller)) {
        return res.status(403).json({ error: 'Administrator permission required.' });
      }
      if (typeof targetUid !== 'string' || !targetUid) {
        return res.status(400).json({ error: 'targetUid is required.' });
      }
      const suffix = `${Date.now()}`;
      await writeUserNotif(targetUid, `admin_rec_${eventType.toLowerCase()}_${suffix}`, {
        type: eventType,
        title:
          eventType === 'EMPLOYER_MODERATED'
            ? `Employer Account ${status || 'Updated'}`
            : `Job Posting ${status || 'Updated'}`,
        message: reason
          ? `Admin decision (${status || 'Updated'}): ${reason}`
          : `Your recruitment listing status was updated to ${status || 'updated'} by MYJPG Administration.`,
        category: 'services',
        priority: 'high',
        actionType: jobId ? 'job-detail' : 'employer-dashboard',
        actionData: jobId ? { jobId } : {},
        referenceId: jobId || targetUid,
        currentStatus: String(status || 'Updated')
      });
      return res.json({ success: true });
    }

    return res.status(400).json({ error: `Unsupported eventType: ${eventType}` });
  } catch (err: any) {
    console.warn('[API /api/jobs/notify] Non-fatal error:', err?.message || err);
    return res.status(503).json({ error: 'Job notification gateway temporarily unavailable.' });
  }
});

export const jobsRouter = router;
