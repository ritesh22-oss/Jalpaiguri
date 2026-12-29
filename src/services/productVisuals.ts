import type { CommerceProduct, ProductVisualFamily } from '../types/commerce';
import { taxonomyTypeFor } from '../data/productTaxonomy';

export type ResolvedProductAsset =
  | { kind: 'model'; url: string; provenance: string; representative: false }
  | { kind: 'photo'; url: string; provenance: string; representative: boolean; family: ProductVisualFamily }
  | { kind: 'procedural'; family: ProductVisualFamily; provenance: 'generated-representative'; representative: true };

const allowedFamilies = new Set<ProductVisualFamily>([
  'flexible_bag', 'standup_pouch', 'transparent_pulse_bag', 'spice_sachet', 'carton', 'milk_carton',
  'oil_bottle', 'bottle', 'jar', 'can', 'snack_bag', 'chocolate_bar', 'egg_tray', 'fruit', 'vegetable',
  'pen', 'pencil', 'notebook', 'spiral_notebook', 'eraser', 'sharpener', 'geometry_box', 'ruler',
  'pencil_case', 'calculator', 'soap_bar', 'toothpaste_tube', 'cleaning_bottle', 'electronics_accessory',
  'plate_meal', 'bowl_meal', 'coffee_cup', 'drinking_glass', 'food_tray', 'cake', 'pastry', 'bread',
  'sandwich', 'burger', 'generic_pack',
]);

export function resolveProductVisualFamily(product: CommerceProduct): ProductVisualFamily {
  if (product.modelFamily && allowedFamilies.has(product.modelFamily)) return product.modelFamily;
  const type = taxonomyTypeFor(product);
  if (type) return type.visualFamily;
  const name = `${product.name} ${product.category} ${product.brand || ''}`.toLowerCase();
  if (/pen|marker|highlighter/.test(name)) return 'pen';
  if (/pencil/.test(name)) return 'pencil';
  if (/notebook|diary|register|exercise book|drawing book/.test(name)) return 'notebook';
  if (/fruit|apple|banana|mango|orange|grape/.test(name)) return 'fruit';
  if (/vegetable|potato|onion|tomato|carrot/.test(name)) return 'vegetable';
  if (product.packagingType === 'bottle') return 'bottle';
  if (product.packagingType === 'jar') return 'jar';
  if (product.packagingType === 'cake') return 'cake';
  if (product.packagingType === 'pastry') return 'pastry';
  if (product.packagingType === 'bread') return 'bread';
  if (product.packagingType === 'notebook') return 'notebook';
  if (product.packagingType === 'pouch') return 'standup_pouch';
  if (/milk|juice|carton/.test(name)) return 'carton';
  return 'generic_pack';
}

export function normalizedProductDimensions(product: CommerceProduct, family = resolveProductVisualFamily(product)) {
  const dimensions = product.dimensions;
  if (dimensions && dimensions.widthCm > 0 && dimensions.heightCm > 0 && dimensions.depthCm > 0) {
    const longest = Math.max(dimensions.widthCm, dimensions.heightCm, dimensions.depthCm);
    const ratio = Math.min(2.8, Math.max(0.3, dimensions.heightCm / longest));
    return { width: Math.max(0.12, Math.min(0.7, 0.46 * dimensions.widthCm / longest)),
      height: Math.max(0.18, Math.min(0.9, 0.82 * ratio)),
      depth: Math.max(0.08, Math.min(0.46, 0.38 * dimensions.depthCm / longest)) };
  }
  if (family === 'pen' || family === 'pencil' || family === 'ruler') return { width: 0.09, height: 0.68, depth: 0.09 };
  if (family === 'notebook' || family === 'spiral_notebook' || family === 'pencil_case') return { width: 0.42, height: 0.58, depth: 0.1 };
  if (family === 'fruit' || family === 'vegetable') return { width: 0.34, height: 0.36, depth: 0.32 };
  if (family === 'coffee_cup' || family === 'drinking_glass') return { width: 0.3, height: 0.42, depth: 0.3 };
  if (family === 'cake' || family === 'plate_meal' || family === 'bowl_meal') return { width: 0.58, height: 0.28, depth: 0.52 };
  return { width: 0.4, height: 0.52, depth: 0.26 };
}

export function resolveProductAsset(product: CommerceProduct): ResolvedProductAsset {
  const family = resolveProductVisualFamily(product);
  if (product.modelUrl && product.assetLicense && product.assetSource) {
    return { kind: 'model', url: product.modelUrl, provenance: `${product.assetSource}:${product.assetLicense}`, representative: false };
  }
  const photo = product.imageUrls?.find(Boolean) || product.primaryImageUrl || product.thumbnailUrl || product.photoUrl;
  if (photo) {
    return { kind: 'photo', url: photo, provenance: product.assetSource || 'merchant',
      representative: product.isRepresentativeImage === true, family };
  }
  return { kind: 'procedural', family, provenance: 'generated-representative', representative: true };
}
