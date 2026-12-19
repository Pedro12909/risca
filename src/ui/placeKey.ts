import type { TodoPlace } from '../domain/records';

/** A stable key for a column: its date, or its list id. */
export function placeKey(place: TodoPlace): string {
  return place.kind === 'day' ? `day:${place.date}` : `list:${place.listId}`;
}
