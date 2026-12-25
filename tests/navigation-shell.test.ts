import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (rel: string) => fs.readFileSync(rel, 'utf8');

test('HomeView and Header use minimal 56px MYJPG blue header with 48dp touch targets and no clipping overflow', () => {
  const home = read('src/components/views/HomeView.tsx');
  const header = read('src/components/common/Header.tsx');

  assert.ok(!home.includes('pb-28 transition-colors overflow-x-hidden'), 'HomeView root must not use overflow-x-hidden which interferes with sticky header');
  assert.ok(home.includes('overflow-x-clip'), 'HomeView root should use overflow-x-clip');
  assert.ok(home.includes('data-header-surface="cool"'));
  assert.ok(home.includes('dark:bg-[#091524]'));
  assert.ok(home.includes('h-14'));
  assert.ok(home.includes('id="home-top-logo"'));
  assert.ok(home.includes('id="home-locality-btn"'));
  assert.ok(home.includes('id="home-notifications"'));
  assert.ok(home.includes('id="home-language-toggle"'));
  assert.ok(home.includes('id="home-profile-btn"'));

  assert.ok(header.includes('data-header-surface="cool"'));
  assert.ok(header.includes('dark:bg-[#091524]'));
  assert.ok(header.includes('min-w-[48px] min-h-[48px]'));
  assert.ok(!header.includes('border border-[#E8E4DA]'), 'Shared header must not wrap every icon in bordered circles');
});

test('NotificationBell removes circular border and pulse animation while gating unread badge on real count', () => {
  const bell = read('src/components/common/NotificationBell.tsx');
  assert.ok(!bell.includes('animate-pulse'), 'NotificationBell must not continuously pulse');
  assert.ok(!bell.includes('border border-[#E8E4DA]'), 'NotificationBell must not have circular bordered shell');
  assert.ok(bell.includes('unreadCount > 0'));
  assert.ok(bell.includes('min-w-[48px] min-h-[48px]'));
  assert.ok(bell.includes('Open notifications'));
});

test('LanguageBottomSheet is completely removed and replaced with direct single-tap LanguageToggleButton', () => {
  assert.equal(
    fs.existsSync('src/components/common/LanguageBottomSheet.tsx'),
    false,
    'LanguageBottomSheet.tsx must be deleted'
  );

  const toggle = read('src/components/common/LanguageToggleButton.tsx');
  assert.ok(toggle.includes("const targetLabel = isEnglish ? 'বাংলা' : 'EN';"));
  assert.ok(toggle.includes("const ariaLabel = isEnglish ? 'Switch to Bengali' : 'Switch to English';"));
  assert.ok(toggle.includes('w-[52px] h-[48px]'), 'LanguageToggleButton must use fixed width/height to prevent header shift');
  assert.ok(toggle.includes('onClick={toggleLanguage}'));

  // Zero popup, dialog, modal, radio, or overlay markup
  for (const forbidden of ['role="dialog"', 'role="radiogroup"', 'role="radio"', 'aria-haspopup', 'fixed inset-0', 'LanguageBottomSheet']) {
    assert.ok(!toggle.includes(forbidden), `LanguageToggleButton must not contain ${forbidden}`);
  }

  // Verify no leftover imports anywhere in src/
  for (const file of ['src/components/views/HomeView.tsx', 'src/components/common/Header.tsx']) {
    const src = read(file);
    assert.ok(!src.includes('LanguageBottomSheet'), `${file} still imports LanguageBottomSheet`);
    assert.ok(!src.includes('LanguageMenuButton'), `${file} still references LanguageMenuButton`);
    assert.ok(src.includes('LanguageToggleButton'), `${file} should use LanguageToggleButton`);
  }

  // Verify consistent target-language label across DiscoverView and EmergencyView
  const discover = read('src/components/views/DiscoverView.tsx');
  assert.ok(discover.includes("isBengali ? 'EN' : 'বাংলা'"), 'DiscoverView toggle must show target language');
  assert.ok(discover.includes("isBengali ? 'Switch to English' : 'Switch to Bengali'"));

  const emergency = read('src/components/views/EmergencyView.tsx');
  assert.ok(emergency.includes("isBengali ? 'EN' : 'বাংলা'"));
  assert.ok(emergency.includes("isBengali ? 'Switch to English' : 'Switch to Bengali'"));
});

test('20 consecutive language toggles alternate cleanly, persist without reload, and preserve app state', async () => {
  const { getNextLanguage } = await import('../src/context/LanguageContext');
  let current: 'en' | 'bn' = 'en';
  for (let i = 1; i <= 20; i += 1) {
    current = getNextLanguage(current);
    const expected = i % 2 === 1 ? 'bn' : 'en';
    assert.equal(current, expected, `Toggle #${i} produced ${current}, expected ${expected}`);
  }

  const ctx = read('src/context/LanguageContext.tsx');
  assert.ok(ctx.includes('setLanguageState((prev) =>'), 'toggleLanguage must use functional updater to prevent stale closures');
  assert.ok(!ctx.includes('window.location.reload'));

  const indexHtml = read('index.html');
  assert.ok(indexHtml.includes("localStorage.getItem('jpg_language')"), 'index.html must restore saved language before first paint');

  const app = read('src/App.tsx');
  assert.ok(!/key=\{[^}]*(language|isBengali)/.test(app), 'App.tsx must never key routes or app root by language');

  const profile = read('src/components/views/ProfileView.tsx');
  assert.ok(!profile.includes('setLanguage(previousLang)'), 'ProfileView must not revert local language on offline profile sync failure');

  const css = read('src/index.css');
  assert.ok(css.includes('.font-brand'), 'Brand wordmark should stay excluded from Bengali font-metric reflow');
});

test('ProfileAvatarButton handles loading, real photo, initials fallback, and never leaks email', () => {
  const avatar = read('src/components/common/ProfileAvatarButton.tsx');
  assert.ok(avatar.includes('referrerPolicy="no-referrer"'));
  assert.ok(avatar.includes('isLoading'));
  assert.ok(avatar.includes('onError={() => setImageFailed(true)}'));
  assert.ok(!avatar.includes('firebaseUser?.email'), 'ProfileAvatarButton must not render email');
  assert.ok(!avatar.includes('user?.email'), 'ProfileAvatarButton must not render email');
  assert.ok(!avatar.includes('ring-2 hover:ring-[#22D3EE]'), 'ProfileAvatarButton must not use bright glowing cyan ring');
});

test('BottomNav preserves 5 equal destinations with restrained Blood tab and single safe-area inset', () => {
  const nav = read('src/components/common/BottomNav.tsx');
  for (const id of ['nav-home', 'nav-connect', 'nav-blood', 'nav-discover', 'nav-profile']) {
    assert.ok(nav.includes(`id: '${id}'`), `BottomNav missing destination ${id}`);
  }
  assert.ok(nav.includes('grid grid-cols-5'));
  assert.ok(!nav.includes('-mt-3.5'), 'Blood tab must not protrude above bottom nav bar');
  assert.ok(!nav.includes('ring-3 ring-rose-300'), 'Blood tab must not have glowing ring');
  assert.ok(nav.includes('var(--app-safe-bottom)'));
  assert.ok(nav.includes('dark:bg-[#091524]'));
  assert.ok(nav.includes('dark:bg-[#11283D]'));
});

test('Android MainActivity includes IME keyboard inset and origin-scoped theme bar sync', () => {
  const kt = read('MYJPG/androidApp/src/main/java/com/myjpg/app/MainActivity.kt');
  assert.ok(kt.includes('WindowInsetsCompat.Type.ime()'));
  assert.ok(kt.includes('"MYJPGTheme"'));
  assert.ok(kt.includes('Color.parseColor("#091524")'));
  const css = read('src/index.css');
  assert.ok(!css.includes('.app-bottom-nav {\n  padding-bottom: 0.35rem;'), 'Avoid duplicate bottom nav padding override');
});
