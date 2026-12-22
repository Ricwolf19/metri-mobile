import { parseJson } from '@/lib/safe-json';

/**
 * The last real height of each `Deferred` block, so its placeholder holds
 * exactly the room the content will take and nothing jumps when it lands
 * (owner's request, 2026-12-21). A height is only good for the layout it was
 * measured in, so the key carries the window's width and the font scale: a
 * rotation or a larger font never reuses a wrong one.
 */
export type HeightMap = Record<string, number>;

/** How many heights are kept: the oldest written goes first. */
export const HEIGHT_CAP = 64;

/** A height measured this close to the stored one is the same height: no write. */
const SAME_DP = 1;

export const heightKey = (id: string, width: number, fontScale: number): string =>
  `${id}@${Math.round(width)}x${Math.round(fontScale * 100) / 100}`;

const isHeight = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

/** A stored map, read whatever an older build or a half write left: only positive heights, capped. */
export const parseHeights = (raw: string | undefined): HeightMap => {
  const parsed = parseJson<unknown>(raw, null);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const entries = Object.entries(parsed as Record<string, unknown>).filter(
    (entry): entry is [string, number] => isHeight(entry[1]),
  );
  return Object.fromEntries(entries.slice(-HEIGHT_CAP));
};

/** `map` with `key` at `height`, moved to the newest end; the oldest go past the cap. */
export const withHeight = (
  map: HeightMap,
  key: string,
  height: number,
  cap = HEIGHT_CAP,
): HeightMap => {
  const rest = Object.entries(map).filter(([k]) => k !== key);
  return Object.fromEntries([...rest, [key, Math.round(height)]].slice(-cap));
};

type Persistence = { load: () => string | undefined; save: (raw: string) => void };

/** How long a run of layouts settles before the map is written (one write, not one per layout). */
const SAVE_DELAY_MS = 500;

/**
 * The heights in memory, read once from storage on first use and written back
 * a beat after the last change.
 */
export const createHeightStore = ({ load, save }: Persistence) => {
  let map: HeightMap | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const current = (): HeightMap => (map ??= parseHeights(load()));
  return {
    get: (key: string): number | undefined => current()[key],
    set: (key: string, height: number) => {
      if (!isHeight(height)) return;
      const known = current()[key];
      if (known !== undefined && Math.abs(known - height) < SAME_DP) return;
      map = withHeight(current(), key, height);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        if (map) save(JSON.stringify(map));
      }, SAVE_DELAY_MS);
    },
  };
};
