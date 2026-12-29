import type { ProgressMediaKind, ProgressPhoto, ProgressPose } from '@/db/schema';

import type { CheckinEntry } from './checkins';

/**
 * Every progress photo and clip out to a folder the lifter owns, laid out to
 * be read without metri (owner): one folder per check-in date, each file named for
 * what it shows, and a manifest (JSON + CSV) of the dates, poses, notes and
 * that day's body weight. Pure: the plan and the manifest. The writing is
 * `media-export-writer.ts` (a folder on Android, a zip on iOS).
 */

/** One file in the export. */
type ExportFile = {
  /** The media row's id: the Metrics timeline export names each item's path in its zip by it. */
  id: string;
  /** The stored path (`mediaUri` resolves it). */
  src: string;
  /** "front.jpg", "photo-1.jpg", "clip-2.mp4". */
  name: string;
  kind: ProgressMediaKind;
  pose: ProgressPose | null;
  takenAt: Date;
  durationMs: number | null;
  /** On the phone, file and thumbnail (`byteSize`); null until measured. */
  bytes: number | null;
};

export type ExportCheckin = {
  /** "2026-11-03", and "2026-11-03-2" for a second check-in that day. */
  folder: string;
  date: string;
  note: string | null;
  /** That day's weigh-in, when there is one (kg, a machine number). */
  bodyWeightKg: number | null;
  files: ExportFile[];
};

export type MediaExportPlan = {
  /** The folder (or the zip's top folder) everything goes in: "metri-progress-2026-12-10". */
  root: string;
  checkins: ExportCheckin[];
  /** Every file, check-in by check-in. */
  fileCount: number;
};

const extensionOf = (stored: string, kind: ProgressMediaKind): string => {
  const name = stored.slice(stored.lastIndexOf('/') + 1);
  const ext = /\.(\w{2,4})$/.exec(name)?.[1]?.toLowerCase();
  return ext ?? (kind === 'video' ? 'mp4' : 'jpg');
};

const byTaken = (a: ProgressPhoto, b: ProgressPhoto) => a.takenAt.getTime() - b.takenAt.getTime();

/** A check-in's files: a posed photo by its pose, the others numbered, clips numbered in order. */
const filesOf = (entry: CheckinEntry): ExportFile[] => {
  const file = (m: ProgressPhoto, stem: string): ExportFile => ({
    id: m.id,
    src: m.uri,
    name: `${stem}.${extensionOf(m.uri, m.kind)}`,
    kind: m.kind,
    pose: m.pose,
    takenAt: m.takenAt,
    durationMs: m.durationMs,
    bytes: m.byteSize,
  });
  const posed = entry.photos.filter((p) => p.pose);
  const loose = entry.photos.filter((p) => !p.pose).sort(byTaken);
  const clips = [...entry.videos].sort(byTaken);
  return [
    ...posed.map((p) => file(p, p.pose ?? 'photo')),
    ...loose.map((p, i) => file(p, `photo-${i + 1}`)),
    ...clips.map((c, i) => file(c, `clip-${i + 1}`)),
  ];
};

/**
 * The export of `entries` (newest first, as `useProgressLog` gives them),
 * oldest check-in first. `weightOn` is the body log's weigh-in of a day.
 */
export const planMediaExport = (
  entries: readonly CheckinEntry[],
  weightOn: ReadonlyMap<string, number>,
  today: string,
): MediaExportPlan => {
  const seen = new Map<string, number>();
  const checkins: ExportCheckin[] = [];
  for (const entry of [...entries].reverse()) {
    const files = filesOf(entry);
    if (!files.length) continue;
    const { date, note } = entry.checkin;
    const n = (seen.get(date) ?? 0) + 1;
    seen.set(date, n);
    checkins.push({
      folder: n === 1 ? date : `${date}-${n}`,
      date,
      note: note ?? null,
      bodyWeightKg: weightOn.get(date) ?? null,
      files,
    });
  }
  return {
    root: `metri-progress-${today}`,
    checkins,
    fileCount: checkins.reduce((sum, c) => sum + c.files.length, 0),
  };
};

/** The manifest as JSON: what each file is, check-in by check-in. Machine numbers, ISO times. */
export const manifestJson = (plan: MediaExportPlan, exportedAt: Date): string =>
  JSON.stringify(
    {
      app: 'metri',
      kind: 'progress-media',
      version: 1,
      exportedAt: exportedAt.toISOString(),
      checkins: plan.checkins.map((c) => ({
        date: c.date,
        folder: c.folder,
        note: c.note,
        bodyWeightKg: c.bodyWeightKg,
        files: c.files.map((f) => ({
          file: f.name,
          kind: f.kind,
          pose: f.pose,
          takenAt: f.takenAt.toISOString(),
          durationMs: f.durationMs,
          bytes: f.bytes,
        })),
      })),
    },
    null,
    2,
  );

type Cell = string | number | null;

/** `;` too: Excel in a Spanish locale splits on it even in a comma file. */
const NEEDS_QUOTES = /[",;\r\n]/;

const cell = (value: Cell): string => {
  const text = value == null ? '' : String(value);
  return NEEDS_QUOTES.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The columns, in English like every export's header. */
const CSV_COLUMNS = [
  'date',
  'folder',
  'file',
  'kind',
  'pose',
  'note',
  'body_weight_kg',
  'taken_at',
  'duration_s',
  'bytes',
] as const;

/** The manifest as CSV: one row per file, a byte-order mark so a spreadsheet reads it as UTF-8. */
export const manifestCsv = (plan: MediaExportPlan): string => {
  const rows: Cell[][] = [[...CSV_COLUMNS]];
  for (const c of plan.checkins) {
    for (const f of c.files) {
      rows.push([
        c.date,
        c.folder,
        `${c.folder}/${f.name}`,
        f.kind,
        f.pose,
        c.note,
        c.bodyWeightKg,
        f.takenAt.toISOString(),
        f.durationMs == null ? null : Math.round(f.durationMs / 100) / 10,
        f.bytes,
      ]);
    }
  }
  return `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
};

/**
 * The plan cut into zips of at most `maxBytes` each, whole check-ins only (a
 * zip without ZIP64 stops at 4 GB; iOS hands each to the share sheet in turn).
 * A check-in larger than the budget still goes whole, in a zip of its own.
 */
export const splitPlan = (plan: MediaExportPlan, maxBytes: number): ExportCheckin[][] => {
  const parts: ExportCheckin[][] = [];
  let part: ExportCheckin[] = [];
  let size = 0;
  for (const c of plan.checkins) {
    const bytes = c.files.reduce((sum, f) => sum + (f.bytes ?? 0), 0);
    if (part.length && size + bytes > maxBytes) {
      parts.push(part);
      part = [];
      size = 0;
    }
    part.push(c);
    size += bytes;
  }
  if (part.length) parts.push(part);
  return parts;
};
