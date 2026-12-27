/**
 * Pure logic for the speaker-history tab: filtering past speeches, accent-insensitive
 * search, and grouping by date / collection / speaker. No React Native deps, so it is
 * testable without rendering.
 */
import type { Speech } from '../types/database';

export type SpeakerHistoryGroupMode = 'date' | 'collection' | 'speaker';

export interface SpeakerHistorySection {
  key: string;
  /** Raw header value: ISO date for date mode, collection name for collection mode, speaker name for speaker mode. */
  title: string;
  count: number;
  items: Speech[];
}

const HISTORY_POSITIONS: ReadonlySet<number> = new Set([1, 2, 3]);
const EXCLUDED_STATUSES: ReadonlySet<string> = new Set(['not_assigned', 'gave_up']);

/** Case-, accent- and whitespace-insensitive form. Same NFD pattern used across the app. */
export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();
}

/**
 * Display name for a speech. The app renders the `speaker_name` snapshot everywhere
 * (SundayCard, UnifiedSundayCard); the informal snapshot is only an editing aid, so
 * it is a fallback for rows whose formal name was never stored.
 */
export function getSpeakerDisplayName(
  speech: Pick<Speech, 'speaker_name' | 'speaker_informal_name'>
): string {
  const name = speech.speaker_name?.trim();
  if (name) return name;
  return speech.speaker_informal_name?.trim() ?? '';
}

/** A speech counts for the history only when it actually happened in the past. */
export function isHistorySpeech(speech: Speech, todayISO: string): boolean {
  if (!HISTORY_POSITIONS.has(speech.position)) return false;
  if (!getSpeakerDisplayName(speech)) return false;
  if (EXCLUDED_STATUSES.has(speech.status)) return false;
  // ISO dates compare lexicographically; strictly before today.
  return speech.sunday_date < todayISO;
}

export function filterHistorySpeeches(speeches: Speech[], todayISO: string): Speech[] {
  return speeches.filter((s) => isHistorySpeech(s, todayISO));
}

/** Search matches the speaker display name (and informal snapshot) or the topic title. */
export function matchesHistorySearch(speech: Speech, query: string): boolean {
  const needle = normalizeSearchText(query);
  if (!needle) return true;
  const name = normalizeSearchText(getSpeakerDisplayName(speech));
  const informal = normalizeSearchText(speech.speaker_informal_name ?? '');
  const topic = normalizeSearchText(speech.topic_title ?? '');
  return name.includes(needle) || informal.includes(needle) || topic.includes(needle);
}

export function filterBySearch(speeches: Speech[], query: string): Speech[] {
  if (!normalizeSearchText(query)) return [...speeches];
  return speeches.filter((s) => matchesHistorySearch(s, query));
}

function byDateDescThenPosition(a: Speech, b: Speech): number {
  const byDate = b.sunday_date.localeCompare(a.sunday_date);
  if (byDate !== 0) return byDate;
  return a.position - b.position;
}

function groupByDate(items: Speech[]): SpeakerHistorySection[] {
  const map = new Map<string, Speech[]>();
  for (const item of items) {
    const arr = map.get(item.sunday_date) ?? [];
    arr.push(item);
    map.set(item.sunday_date, arr);
  }
  return [...map.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, group]) => ({
      key: `date:${date}`,
      title: date,
      count: group.length,
      items: [...group].sort((a, b) => a.position - b.position),
    }));
}

function groupByCollection(
  items: Speech[],
  noCollectionLabel: string
): SpeakerHistorySection[] {
  const map = new Map<string, Speech[]>();
  let noCollection: Speech[] = [];
  for (const item of items) {
    const collection = item.topic_collection?.trim();
    if (!collection) {
      noCollection.push(item);
      continue;
    }
    const arr = map.get(collection) ?? [];
    arr.push(item);
    map.set(collection, arr);
  }
  const sections: SpeakerHistorySection[] = [...map.entries()]
    .sort(([a], [b]) =>
      normalizeSearchText(a).localeCompare(normalizeSearchText(b))
    )
    .map(([collection, group]) => ({
      key: `collection:${collection}`,
      title: collection,
      count: group.length,
      items: [...group].sort(byDateDescThenPosition),
    }));
  if (noCollection.length > 0) {
    sections.push({
      key: 'collection:__none__',
      title: noCollectionLabel,
      count: noCollection.length,
      items: [...noCollection].sort(byDateDescThenPosition),
    });
  }
  return sections;
}

function groupBySpeaker(items: Speech[]): SpeakerHistorySection[] {
  const map = new Map<string, { display: string; items: Speech[] }>();
  for (const item of items) {
    const display = getSpeakerDisplayName(item);
    const key = normalizeSearchText(display);
    const existing = map.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      map.set(key, { display, items: [item] });
    }
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, group]) => ({
      key: `speaker:${key}`,
      title: group.display,
      count: group.items.length,
      items: [...group.items].sort(byDateDescThenPosition),
    }));
}

export function groupHistorySpeeches(
  items: Speech[],
  mode: SpeakerHistoryGroupMode,
  noCollectionLabel: string
): SpeakerHistorySection[] {
  switch (mode) {
    case 'collection':
      return groupByCollection(items, noCollectionLabel);
    case 'speaker':
      return groupBySpeaker(items);
    case 'date':
    default:
      return groupByDate(items);
  }
}

/** Full pipeline used by the screen: past-only filter, search, then grouping. */
export function buildHistorySections(
  speeches: Speech[],
  options: {
    mode: SpeakerHistoryGroupMode;
    search: string;
    todayISO: string;
    noCollectionLabel: string;
  }
): SpeakerHistorySection[] {
  const past = filterHistorySpeeches(speeches, options.todayISO);
  const searched = filterBySearch(past, options.search);
  return groupHistorySpeeches(searched, options.mode, options.noCollectionLabel);
}
