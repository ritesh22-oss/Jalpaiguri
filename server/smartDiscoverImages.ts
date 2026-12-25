import {
  DiscoverBannerBatch,
  DiscoverCategoryId,
  DiscoverImageGenStatus,
  DiscoverTimeBucket
} from '../src/types/discover';
import { getIstParts } from '../src/utils/smartDiscoverEngine';

/**
 * Gemini AI image generation for Especially for You recommendations has been
 * disabled to remove the paid image-generation billing dependency.
 * All recommendation cards now render locally bundled custom SVG vector scenes
 * (or authentic business photographs when a listing provides one).
 *
 * Non-recommendation Gemini features elsewhere in MYJPG are unaffected.
 */

export function getCurrentTimeBucketIst(date: Date = new Date()): DiscoverTimeBucket {
  const { hour } = getIstParts(date);
  if (hour >= 6 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 16) return 'afternoon';
  if (hour >= 16 && hour < 21) return 'evening';
  return 'night';
}

export function getBatchIdForDate(date: Date = new Date()): {
  batchId: string;
  timeBucket: DiscoverTimeBucket;
  dayKey: string;
} {
  const { dayKey } = getIstParts(date);
  const timeBucket = getCurrentTimeBucketIst(date);
  return {
    batchId: `local_svg_${dayKey}_${timeBucket}`,
    timeBucket,
    dayKey
  };
}

export function isImageGenerationEnabledByConfig(): boolean {
  return false;
}

export function getDiscoverImageLifecycleStatus(): DiscoverImageGenStatus {
  return {
    status: 'disabled',
    model: 'local-vector-svg',
    enabledByConfig: false,
    hasApiKey: false,
    storageBucketConfigured: false,
    dailyGenerated: 0,
    dailyLimit: 0,
    message:
      'AI image generation is disabled for recommendations. Cards use locally bundled custom editorial SVG illustrations.'
  };
}

export function getActiveBannerBatch(): DiscoverBannerBatch {
  const { batchId, timeBucket } = getBatchIdForDate();
  const now = new Date();
  return {
    batchId,
    timeBucket,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 6 * 3_600_000).toISOString(),
    status: 'disabled',
    images: {}
  };
}

export async function refreshBannerBatchInBackground(
  _requestedCategories?: DiscoverCategoryId[]
): Promise<{ batch: DiscoverBannerBatch; status: DiscoverImageGenStatus; generatedCount: number }> {
  return {
    batch: getActiveBannerBatch(),
    status: getDiscoverImageLifecycleStatus(),
    generatedCount: 0
  };
}
