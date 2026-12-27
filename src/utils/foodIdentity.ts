const FOOD_TYPES = new Set([
  'restaurant', 'cafe', 'coffee_shop', 'bakery', 'fast_food_restaurant', 'food_court',
  'dessert_shop', 'ice_cream_shop', 'tea_house', 'confectionery', 'candy_store',
  'meal_takeaway', 'meal_delivery', 'deli', 'donut_shop', 'juice_shop', 'sandwich_shop',
]);

export function hasProviderFoodType(primaryType?: string, types: readonly string[] = []): boolean {
  const isFood = (type: string) => FOOD_TYPES.has(type) || /^[a-z_]+_restaurant$/.test(type);
  if (primaryType && !['food', 'establishment', 'point_of_interest', 'store'].includes(primaryType)) return isFood(primaryType);
  return types.some(isFood);
}
