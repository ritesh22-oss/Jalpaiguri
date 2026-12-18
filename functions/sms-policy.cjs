/** Pure counter policy shared by the Firebase SMS hook and boundary tests. */
exports.nextCounter = function nextCounter(old, policy, now, eventId) {
  if (old?.eventId === eventId) return old;
  const value = old && old.resetAt > now ? old : { count: 0, resetAt: now + 3_600_000, lastAt: 0 };
  if (value.count >= policy.max || now - value.lastAt < policy.cooldown) {
    throw new Error('SMS_RATE_LIMIT');
  }
  return { count: value.count + 1, lastAt: now, resetAt: value.resetAt,
    expiresAt: new Date(value.resetAt), eventId };
};
