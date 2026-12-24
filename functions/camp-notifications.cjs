const {getFirestore, FieldValue} = require('firebase-admin/firestore');
const {onSchedule} = require('firebase-functions/v2/scheduler');
const {onDocumentCreated} = require('firebase-functions/v2/firestore');

async function notifyRegistrants(db, camp, kind, eventId, title, message, reminder = false) {
  const health = kind === 'health';
  if (health && !(await db.collection('_approvedHealthCamps').doc(camp.id).get()).exists) return;
  if (!camp.get('verified') || !['published','ongoing'].includes(camp.get('status'))) return;
  const registrations = db.collection(health ? 'healthCampRegistrations' : 'campRegistrations').where('campId','==',camp.id);
  for await (const reg of registrations.stream()) {
    const uid = reg.get('userId');
    if (!uid || reg.id !== camp.id + '_' + uid || reg.get('intent') === 'withdrawn' || reminder && reg.get('reminderSet') !== true) continue;
    const user = db.collection('users').doc(uid);
    const marker = user.collection('_pushHistory').doc(eventId);
    const record = user.collection('notifications').doc(eventId);
    await db.runTransaction(async tx => {
      if ((await tx.get(marker)).exists) return;
      const route = '/' + (health ? 'medical' : 'blood') + '/camps/' + camp.id;
      tx.create(marker,{createdAt:FieldValue.serverTimestamp()});
      tx.create(record,{notificationId:eventId,userId:uid,type:health ? 'HEALTH_CAMP' : 'BLOOD_CAMP',category:'medical',
        title,message,deepLink:route,actionType:route,read:false,createdAt:FieldValue.serverTimestamp()});
    });
  }
}

exports.campReminders = database => onSchedule({schedule:'every 30 minutes', timeZone:'Asia/Kolkata', region:'us-central1',
  retryCount:2, maxInstances:1}, async () => {
  const db = getFirestore(database.value());
  const now = Date.now();
  const localDate = t => new Date(t + 19800000).toISOString().slice(0,10);
  for (const kind of ['blood','health']) {
    const camps = db.collection(kind === 'blood' ? 'bloodCamps' : 'healthCamps')
      .where('eventDate','>=',localDate(now)).where('eventDate','<=',localDate(now+86400000));
    for await (const camp of camps.stream()) {
      const start = Date.parse(camp.get('eventDate') + 'T' + camp.get('startTime') + '+05:30');
      if (!Number.isFinite(start) || start <= now || start-now > 86400000) continue;
      await notifyRegistrants(db,camp,kind,kind+'_reminder_'+camp.id+'_'+start,
        'Saved camp reminder', String(camp.get('title')) + ' starts within 24 hours.',true);
    }
  }
});

exports.healthAnnouncements = database => onDocumentCreated({database, document:'healthCampAnnouncements/{id}',
  region:'us-central1',retry:true}, async event => {
  const notice = event.data;
  if (!notice || Date.now()-notice.createTime.toMillis()>86400000) return;
  const id = notice.get('campId');
  if (typeof id !== 'string' || !id || id.includes('/')) return;
  const db = notice.ref.firestore;
  const camp = await db.collection('healthCamps').doc(id).get();
  if (!camp.exists || !camp.get('organizerUid') || camp.get('organizerUid') !== notice.get('authorUid')) return;
  await notifyRegistrants(db,camp,'health','health_announcement_'+notice.id,'Health camp announcement',String(notice.get('message')).slice(0,500));
});
