export interface IdentifiedQueueItem {
  id: string;
}

/** Append an item without changing the order or duplicating an already queued ID. */
export function appendUniqueQueueItem<T extends IdentifiedQueueItem>(
  queue: readonly T[],
  item: T
): T[] {
  return queue.some((current) => current.id === item.id) ? [...queue] : [...queue, item];
}

/** Remove only the active head item; all later items retain their order. */
export function removeQueueHead<T>(queue: readonly T[]): T[] {
  return queue.length > 0 ? queue.slice(1) : [];
}
