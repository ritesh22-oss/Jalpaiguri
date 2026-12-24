import fs from 'node:fs';
import path from 'node:path';

const vercelConfigPath = path.resolve(process.cwd(), 'vercel.json');
const config = JSON.parse(fs.readFileSync(vercelConfigPath, 'utf8'));
const crons = Array.isArray(config.crons) ? config.crons : [];

let failed = false;

for (const cron of crons) {
  const expr = String(cron?.schedule || '').trim();
  const parts = expr.split(/\s+/);
  if (parts.length !== 5) {
    console.error(`[FAIL] Invalid cron expression for ${cron?.path}: "${expr}"`);
    failed = true;
    continue;
  }
  const [minute, hour] = parts;
  const isFixedMinute = /^\d+$/.test(minute) && Number(minute) >= 0 && Number(minute) <= 59;
  const isFixedHour = /^\d+$/.test(hour) && Number(hour) >= 0 && Number(hour) <= 23;

  if (!isFixedMinute || !isFixedHour) {
    console.error(
      `[FAIL] Vercel Hobby incompatible cron for ${cron?.path}: "${expr}". ` +
        'Hobby accounts allow at most once-per-day cron schedules (fixed minute and hour, e.g. "0 3 * * *").'
    );
    failed = true;
  } else {
    console.log(`[PASS] ${cron?.path}: "${expr}" (daily, Hobby-compatible)`);
  }
}

if (failed) {
  process.exit(1);
}
console.log(`[PASS] All ${crons.length} vercel.json cron entries are Vercel Hobby compatible.`);
