# MYJPG Connect Test Report

Updated: 2026-12-24
Project: `MYJPG` (`/Users/ritesh/jpg/Jalpaiguri`, Android package `com.myjpg.app`)
Firebase Project: `gen-lang-client-0813805041`
Firestore Database: `ai-studio-jalpaiguri-c7f24f1b-1627-4ebc-b7c6-5ea86cab913a`
Production URL: `https://jalpaiguri-9xup.vercel.app`

## 1. Root Causes Fixed

1. **Disabled `Publish to Jalpaiguri` button on short titles (`"Jpg"`)**
   - Both [PostComposerModal.tsx](file:///Users/ritesh/jpg/Jalpaiguri/src/components/connect/PostComposerModal.tsx) and [server/connect.ts](file:///Users/ritesh/jpg/Jalpaiguri/server/connect.ts) silently enforced a 5-character minimum title with no helper text.
   - **Fix:** Lowered minimum title length to **3 characters** (`min 3`), added a live `X/150` counter and inline amber validation message below the title field when `< 3`, and kept description/media/poll genuinely optional.
2. **Developer Test Mode / Sandbox Guard blocking community mutations**
   - [server/testSessionGuard.ts](file:///Users/ritesh/jpg/Jalpaiguri/server/testSessionGuard.ts) previously blocked `POST /api/connect/posts`, `PATCH /api/connect/posts/:id`, and `DELETE /api/connect/posts/:id` with `HTTP 409` whenever `myjpg_sandbox=1` or an active `_developerSessions/{uid}` lock existed.
   - **Fix:** Allowlisted verified (`auth.verifyIdToken(token, true)`) JPG Connect identity and personal post create/edit/delete endpoints. Anonymous/invalid tokens still receive `401`, and emergency SOS / blood / civic / booking / broadcast routes remain strictly blocked (`409`) in sandbox mode.
3. **Missing Post Edit & Delete workflow**
   - Added `PATCH /api/connect/posts/:id` (owner-only, moderation re-check, `isEdited: true`) and `DELETE /api/connect/posts/:id` (soft-delete to `status: 'deleted'`, owner or admin only) in [server/connect.ts](file:///Users/ritesh/jpg/Jalpaiguri/server/connect.ts).
   - Wired `updatePost` and `deletePost` into [communityService.ts](file:///Users/ritesh/jpg/Jalpaiguri/src/services/communityService.ts), [PostCard.tsx](file:///Users/ritesh/jpg/Jalpaiguri/src/components/connect/PostCard.tsx) (3-dot menu with author-only Edit/Delete + `"Delete this post?"` confirmation dialog, and Report/Hide for other users), and [ConnectView.tsx](file:///Users/ritesh/jpg/Jalpaiguri/src/components/views/ConnectView.tsx).
4. **Previously resolved blockers preserved**
   - Vercel Hobby daily cron compatibility (`d1810ee` + `verify:vercel-crons`).
   - Undefined Firestore field omission in `POST /api/connect/posts` + `ignoreUndefinedProperties: true` (`c085e54`).
   - Verified `claim-username` allowlisted in `testSessionGuard` (`f82a424`).

## 2. Verification Matrix

| Check | Status | Result |
|---|---|---|
| `npm run verify:vercel-crons` | PASS | All 3 cron schedules are daily Hobby-compatible |
| `npm run lint` (`tsc --noEmit`) | PASS | 0 errors |
| `tests/community-username.test.ts` | PASS | Verified `claim-username`, `POST/PATCH/DELETE /api/connect/posts` allowed for verified tokens during test mode; anonymous rejected (`401`); SOS blocked (`409`) |
| `tests/developer-access.test.ts` | PASS | All passed |
| `tests/public-sandbox.test.ts` | PASS | All passed |
| `npm run build` (`vite build` + `build/server.cjs`) | PASS | `build/server.cjs` `869.6kb` |
| `tests/packaged-backend.mjs` | PASS | Node 24 strict CJS boot and routes OK |
| Live `GET /api/health` (prior deploy `f82a424`) | PASS | `HTTP 200` on `https://jalpaiguri-9xup.vercel.app` |
| Physical Android device E2E QA | NOT TESTED | No Android device connected via `adb` |
| Signed Release APK / AAB | BLOCKED | `MYJPG_RELEASE_*` signing variables are unset |
