// Pure validation functions shared between client and server

// Reserved usernames that cannot be claimed by standard users
export const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'myjpg',
  'official',
  'support',
  'moderator',
  'help',
  'jalpaiguri',
  'police',
  'dm_jalpaiguri',
  'municipality',
  'hospital',
  'blood_bank',
  'system',
  'root',
  'connect',
  'jpg_connect',
  'anonymous',
  'emergency'
]);

// Offensive words / slurs filter list
export const BANNED_PATTERNS = [
  /\b(scam|fraud|free recharge|earnmoney|click here to win|crypto lottery)\b/i,
  /\b(sex|porn|nude|naked|xxx|escort|call girl)\b/i
];

// Doxxing check: Phone number pattern (India: 10 digits starting with 6-9)
export const PHONE_DOXX_REGEX = /(?:(?:\+|0{0,2})91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/;
// Email pattern
export const EMAIL_DOXX_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

export function validateUsernameFormat(username: string): { valid: boolean; reason?: string } {
  const trimmed = username.trim();
  if (trimmed.length < 3) {
    return { valid: false, reason: 'Username must be at least 3 characters long.' };
  }
  if (trimmed.length > 20) {
    return { valid: false, reason: 'Username cannot exceed 20 characters.' };
  }
  if (!/^[a-zA-Z0-9_.]+$/.test(trimmed)) {
    return { valid: false, reason: 'Only letters, numbers, underscores and periods are allowed.' };
  }
  if (trimmed.startsWith('.') || trimmed.startsWith('_') || trimmed.endsWith('.') || trimmed.endsWith('_')) {
    return { valid: false, reason: 'Username cannot start or end with a period or underscore.' };
  }
  if (trimmed.includes('..') || trimmed.includes('__') || trimmed.includes('._') || trimmed.includes('_.')) {
    return { valid: false, reason: 'Username cannot contain consecutive punctuation marks.' };
  }

  const normalized = trimmed.toLowerCase();
  if (RESERVED_USERNAMES.has(normalized)) {
    return { valid: false, reason: 'This username is reserved. Please choose another.' };
  }

  return { valid: true };
}

export function moderateTextContent(text: string): { clean: boolean; reason?: string } {
  if (!text || typeof text !== 'string') return { clean: true };

  // Check phone number doxxing
  if (PHONE_DOXX_REGEX.test(text)) {
    return {
      clean: false,
      reason: 'Personal phone numbers cannot be shared in public discussions to protect privacy.'
    };
  }

  // Check email doxxing
  if (EMAIL_DOXX_REGEX.test(text)) {
    return {
      clean: false,
      reason: 'Personal email addresses cannot be shared in public discussions to protect privacy.'
    };
  }

  // Check banned patterns
  for (const pattern of BANNED_PATTERNS) {
    if (pattern.test(text)) {
      return {
        clean: false,
        reason: 'Post contains prohibited or inappropriate content. Please adhere to community guidelines.'
      };
    }
  }

  return { clean: true };
}
