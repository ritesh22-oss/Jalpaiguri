export interface CatalogRecordId { id: string }

export function pageOrderedRecords<T extends CatalogRecordId>(records: readonly T[], pageSize: number) {
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new RangeError('pageSize must be from 1 to 100');
  const hasMore = records.length > pageSize;
  const items = records.slice(0, pageSize);
  return { items, nextCursor: hasMore ? items.at(-1)?.id ?? null : null };
}
