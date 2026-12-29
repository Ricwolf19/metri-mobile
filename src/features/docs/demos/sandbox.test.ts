import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { DEMO_IDS } from './ids';

/**
 * The sandbox rule (docs/guides.md "Live examples"): a guide's live example runs
 * the app's real components on fixtures and touches nothing of the lifter's.
 * This walks every demo's import graph — each module it reaches, at any depth
 * — and fails on what could read or write their data, navigate, or go out:
 * a repo, the database, a live query, the auth context, sync, files, sharing
 * or the network. Type-only imports are erased at build time and skipped.
 */

const SRC = resolve(__dirname, '../../..');
const HERE = __dirname;

/** Modules of the app a demo may never reach. */
const FORBIDDEN_FILES: { test: RegExp; why: string }[] = [
  { test: /\.repo\.tsx?$/, why: 'a repo reads or writes the database' },
  { test: /^db\//, why: 'the database' },
  { test: /useLiveQuery/, why: 'a live query' },
  { test: /^features\/auth\//, why: 'the auth context and the account' },
  { test: /^features\/sync\//, why: 'cloud sync' },
  { test: /^features\/nutrition\/online\//, why: 'the online food search' },
  { test: /^features\/release\/useAppUpdate/, why: 'the release check' },
  { test: /^lib\/(file-transfer|share-file)\./, why: 'files in or out' },
];

/** Packages a demo may never reach. */
const FORBIDDEN_PACKAGES =
  /^(drizzle-orm|expo-sqlite|expo-file-system|expo-document-picker|expo-sharing|expo-media-library|expo-image-picker|expo-camera|expo-notifications|react-native-notify-kit)/;

/**
 * What would navigate or read a route. The shared primitives reach
 * `expo-router` for its theme (`DarkTheme`) and for focus (`useFocusEffect`,
 * `useNavigation` in the unsaved guard): they never move the lifter, so only
 * these names are refused.
 */
const ROUTER_NAMES =
  /\b(useRouter|router|Link|Redirect|useLocalSearchParams|useGlobalSearchParams|usePathname|useSegments)\b/;

const IMPORT =
  /(?:^|\n)\s*(import|export)\s+(type\s+)?([\s\S]*?)\s*from\s+['"]([^'"]+)['"]|(?:^|\n)\s*import\s+['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)/g;

const stripComments = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

/** Every specifier a value import names is a type (`import { type A, type B }`). */
const allTypes = (clause: string) => {
  const named = /^\{([\s\S]*)\}$/.exec(clause.trim());
  if (!named) return false;
  const parts = named[1]
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 && parts.every((p) => p.startsWith('type '));
};

const resolveLocal = (from: string, spec: string): string | null => {
  const base = spec.startsWith('@/')
    ? join(SRC, spec.slice(2))
    : spec.startsWith('.')
      ? resolve(dirname(from), spec)
      : null;
  if (!base) return null;
  for (const candidate of [
    `${base}.ts`,
    `${base}.tsx`,
    join(base, 'index.ts'),
    join(base, 'index.tsx'),
    base,
  ])
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  return null;
};

type Finding = { file: string; target: string; why: string };

/** The demo's whole graph, and whatever in it breaks the rule. */
const walk = (entry: string): { files: Set<string>; findings: Finding[] } => {
  const files = new Set([entry]);
  const findings: Finding[] = [];
  const queue = [entry];
  while (queue.length) {
    const file = queue.shift()!;
    const at = relative(SRC, file);
    const source = stripComments(readFileSync(file, 'utf8'));
    if (/\bfetch\(/.test(source)) findings.push({ file: at, target: 'fetch', why: 'the network' });
    for (const m of source.matchAll(IMPORT)) {
      const typeOnly = !!m[2] || (m[3] !== undefined && allTypes(m[3]));
      const spec = m[4] ?? m[5] ?? m[6];
      if (typeOnly) continue;
      const local = resolveLocal(file, spec);
      if (!local) {
        if (spec.startsWith('@/') || spec.startsWith('.')) continue; // an asset (.png, .sql)
        if (FORBIDDEN_PACKAGES.test(spec))
          findings.push({ file: at, target: spec, why: 'a package' });
        if (spec.startsWith('expo-router') && m[3] && ROUTER_NAMES.test(m[3]))
          findings.push({ file: at, target: `${spec} ${m[3].trim()}`, why: 'navigation' });
        continue;
      }
      const target = relative(SRC, local);
      const rule = FORBIDDEN_FILES.find((r) => r.test.test(target));
      if (rule) findings.push({ file: at, target, why: rule.why });
      if (!files.has(local)) {
        files.add(local);
        queue.push(local);
      }
    }
  }
  return { files, findings };
};

/** The demo modules the registry requires, read from its source so a new one is walked too. */
const registered = (): Map<string, string> => {
  const source = readFileSync(join(HERE, 'registry.ts'), 'utf8');
  const map = new Map<string, string>();
  for (const m of source.matchAll(/'?([a-z-]+)'?:\s*\(\)\s*=>\s*\{[\s\S]*?require\('\.\/(\w+)'\)/g))
    map.set(m[1], join(HERE, `${m[2]}.tsx`));
  return map;
};

describe('the demo sandbox', () => {
  const demos = registered();

  it('registers a module for every id, and only those', () => {
    expect([...demos.keys()].sort()).toEqual([...DEMO_IDS].sort());
    for (const file of demos.values()) expect(existsSync(file)).toBe(true);
  });

  for (const [id, file] of demos) {
    it(`keeps "${id}" off the lifter's data, the router, files and the network`, () => {
      const { files, findings } = walk(file);
      // The walk really followed the graph: a demo draws the app's own components.
      expect(files.size).toBeGreaterThan(5);
      expect(findings).toEqual([]);
    });
  }

  // Demos never write: not even a device setting.
  it('writes nothing from the demo folder itself', () => {
    for (const name of readdirSync(HERE)) {
      if (!/\.tsx?$/.test(name) || name.includes('.test.')) continue;
      const source = stripComments(readFileSync(join(HERE, name), 'utf8'));
      expect({ name, writes: /\b(settings|storage)\.set|useMMKV|setUnits/.test(source) }).toEqual({
        name,
        writes: false,
      });
    }
  });

  // The rule bites: the walker finds what a session screen reaches.
  it('catches a module that reaches the database', () => {
    const { findings } = walk(join(SRC, 'features/training/components/ExerciseCard.tsx'));
    expect(findings.some((f) => f.why === 'a repo reads or writes the database')).toBe(true);
  });
});
