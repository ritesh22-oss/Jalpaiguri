import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CURRENT_TOUR_VERSION, TOUR_STEPS } from '../src/config/onboardingTour';

test('onboarding tour configuration has valid version and unique step IDs', () => {
  assert.ok(CURRENT_TOUR_VERSION >= 2);
  assert.ok(TOUR_STEPS.length >= 8);
  const ids = new Set(TOUR_STEPS.map((s) => s.id));
  assert.equal(ids.size, TOUR_STEPS.length, 'Duplicate tour step IDs found');
});

test('every onboarding tour targetId exists in current HomeView or BottomNav source', () => {
  const home = fs.readFileSync(path.join(process.cwd(), 'src/components/views/HomeView.tsx'), 'utf8');
  const bottomNav = fs.readFileSync(path.join(process.cwd(), 'src/components/common/BottomNav.tsx'), 'utf8');
  const combined = `${home}\n${bottomNav}`;

  for (const step of TOUR_STEPS) {
    const hasId =
      combined.includes(`id="${step.targetId}"`) ||
      combined.includes(`id='${step.targetId}'`) ||
      combined.includes(`id: '${step.targetId}'`) ||
      combined.includes(`id: "${step.targetId}"`);
    assert.ok(hasId, `Missing DOM target "${step.targetId}" for tour step "${step.id}"`);
  }
});
