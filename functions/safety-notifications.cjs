const {onDocumentCreated} = require('firebase-functions/v2/firestore');
const {FieldValue} = require('firebase-admin/firestore');

// Only trusted ingestion and verified moderation write this collection.
module.exports = database => onDocumentCreated({database, document:'_safetyDispatch/{eventId}',
  region:'us-central1',retry:true,maxInstances:2}, async event => {
  const source = event.data;
  if (!source || !(source.get('expiresMs') > Date.now())) return;
  const db = source.ref.firestore;
  const category = source.get('category');
  if (!['emergency','weather'].includes(category)) return;
  const recipients = db.collectionGroup('pushSettings').where(category,'==',true);
  for await (const settings of recipients.stream()) {
    if (Date.now() >= source.get('expiresMs')) break;
    const user = settings.ref.parent.parent;
    if (!user) continue;
    const id = 'alert_' + source.id;
    const marker = user.collection('_pushHistory').doc(id);
    const route = '/alerts?id='+encodeURIComponent(source.get('entityId'));
    await db.runTransaction(async tx => {
      if ((await tx.get(marker)).exists) return;
      tx.create(marker,{createdAt:FieldValue.serverTimestamp()});
      tx.create(user.collection('notifications').doc(id), {notificationId:id,userId:user.id,
        type:category === 'weather' ? 'WEATHER_ALERT' : 'DISASTER_ALERT', category, priority:source.get('priority'),
        title:source.get('title'),message:source.get('body'),read:false,deepLink:route,actionType:route,
        expiresAt:new Date(source.get('expiresMs')).toISOString(),createdAt:FieldValue.serverTimestamp()});
    });
  }
});
