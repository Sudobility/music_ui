/// <reference types="node" />
/**
 * One source: the library is written once and has one entry.
 *
 * - `package.json` exports the root only: no `./web`, no `./native`;
 * - there is no `src/web` and no `src/native` barrel, and nothing imports
 *   either folder;
 * - no file takes a platform suffix;
 * - `src/platform` holds no live file: there are no platform leaves.
 *
 * A new pair, a platform file or a subpath fails this until it is written
 * once (or, for a leaf that truly cannot be, added to `LEAVES` here and to
 * a table in `CLAUDE.md` with its reason and the contract addition that
 * would remove it).
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');

/** The platform leaves that remain: none. */
const LEAVES: string[] = [];

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const rel = (path: string) => relative(ROOT, path).split('\\').join('/');
const files = walk(SRC).map(rel);
const live = files;
const SUFFIX = /\.(web|native|ios|android|windows|macos)\.tsx?$/;

describe('one source', () => {
  it('exports the package root only', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    expect(Object.keys(pkg.exports).sort()).toEqual(['.', './package.json']);
  });

  it('has no src/web and no src/native', () => {
    expect(
      live.filter(
        file => file.startsWith('src/web/') || file.startsWith('src/native/')
      )
    ).toEqual([]);
  });

  it('has no platform-suffixed file outside src/platform', () => {
    expect(
      live.filter(
        file => SUFFIX.test(file) && !file.startsWith('src/platform/')
      )
    ).toEqual([]);
  });

  it('keeps only the listed leaves in src/platform, each a complete pair', () => {
    const expected = LEAVES.flatMap(name => [
      `src/platform/${name}.native.tsx`,
      `src/platform/${name}.tsx`,
      `src/platform/${name}.types.ts`,
    ])
      .concat(LEAVES.length > 0 ? ['src/platform/nativewind-env.d.ts'] : [])
      .sort();
    expect(
      live.filter(file => file.startsWith('src/platform/')).sort()
    ).toEqual(expected);
  });

  it('imports no platform folder', () => {
    const offenders: string[] = [];
    for (const file of live) {
      const text = readFileSync(join(ROOT, file), 'utf8');
      for (const match of text.matchAll(/from\s+'([^']+)'/g)) {
        const specifier = match[1]!;
        if (!specifier.startsWith('.')) continue;
        if (/(^|\/)(web|native|platform)(\/|$)/.test(specifier))
          offenders.push(`${file}: ${specifier}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('exports every area from the root', () => {
    const index = readFileSync(join(SRC, 'index.ts'), 'utf8');
    for (const area of [
      './host',
      './texts',
      './icons',
      './services',
      './layout',
      './score',
    ])
      expect(index).toContain(`'${area}'`);
  });
});
