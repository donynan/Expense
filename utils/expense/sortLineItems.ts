import type { LineItem } from '@/types';

export type LineItemSortField = 'date' | 'cost' | 'id';
export type SortDirection = 'asc' | 'desc';

export function sortLineItems(lineItems: LineItem[]): LineItem[] {
  return [...lineItems].sort((left, right) => {
    const dateDifference = left.date.localeCompare(right.date);
    if (dateDifference) return dateDifference;

    const patternDifference =
      (left.linePatternId ?? Number.MAX_SAFE_INTEGER) -
      (right.linePatternId ?? Number.MAX_SAFE_INTEGER);
    if (patternDifference) return patternDifference;

    const costDifference = left.cost - right.cost;
    return costDifference || left.id.localeCompare(right.id);
  });
}

export function sortLineItemsByPattern(lineItems: LineItem[]): LineItem[] {
  return [...lineItems].sort((left, right) => {
    const patternDifference =
      (left.linePatternId ?? Number.MAX_SAFE_INTEGER) -
      (right.linePatternId ?? Number.MAX_SAFE_INTEGER);
    return patternDifference || left.id.localeCompare(right.id);
  });
}

export function sortLineItemsBy(
  lineItems: LineItem[],
  field: LineItemSortField,
  direction: SortDirection
): LineItem[] {
  const multiplier = direction === 'asc' ? 1 : -1;

  return [...lineItems].sort((left, right) => {
    let comparison = 0;
    if (field === 'date') {
      comparison = left.date.localeCompare(right.date);
    } else if (field === 'cost') {
      comparison = left.cost - right.cost;
    } else {
      comparison = left.id.localeCompare(right.id);
    }

    return comparison * multiplier || left.id.localeCompare(right.id);
  });
}

export function normalizeLinePatternIds(lineItems: LineItem[]): LineItem[] {
  return sortLineItemsByPattern(lineItems).map((lineItem, index) => ({
    ...lineItem,
    linePatternId: index + 1,
  }));
}
