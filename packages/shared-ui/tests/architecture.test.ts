import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function findRepoRoot(start: string): string {
  let current = resolve(start);
  for (;;) {
    if (existsSync(join(current, 'pnpm-workspace.yaml'))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      return resolve(start, '..', '..');
    }
    current = parent;
  }
}

const repoRoot = findRepoRoot(process.cwd());
const sharedUiRoot = join(repoRoot, 'packages', 'shared-ui');

function collectSourceFiles(dir: string): string[] {
  try {
    const entries = readdirSync(dir);
    const files: string[] = [];
    for (const entry of entries) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        files.push(...collectSourceFiles(full));
      } else if (/\.(ts|tsx|js|mjs|vue)$/.test(entry)) {
        files.push(full);
      }
    }
    return files;
  } catch {
    return [];
  }
}

function readJson(path: string): Record<string, any> {
  return JSON.parse(readFileSync(path, 'utf-8')) as Record<string, any>;
}

describe('frontend architecture gates', () => {
  it('shared-ui never depends on apps or datamid-admin', () => {
    const pkg = readJson(join(sharedUiRoot, 'package.json'));
    const deps = Object.keys({
      ...(pkg.dependencies ?? {}),
      ...(pkg.peerDependencies ?? {}),
      ...(pkg.devDependencies ?? {}),
    });
    expect(deps).not.toContain('@risk-platform/datamid-admin');
    expect(deps).not.toContain('@risk-platform/risk-portal');
    expect(deps).not.toContain('axios');

    const files = collectSourceFiles(join(sharedUiRoot, 'src'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const content = readFileSync(file, 'utf-8');
      expect(content, file).not.toMatch(/from\s+['"]@risk-platform\/datamid-admin['"]/);
      expect(content, file).not.toMatch(/from\s+['"]@risk-platform\/risk-portal['"]/);
      expect(content, file).not.toMatch(/from\s+['"][^'"]*apps\/[^'"]*['"]/);
    }
  });

  it('denies bare axios imports and full echarts imports in all source files', () => {
    const files = [
      ...collectSourceFiles(join(sharedUiRoot, 'src')),
      ...collectSourceFiles(join(repoRoot, 'packages', 'datamid-admin', 'src')),
      ...collectSourceFiles(join(repoRoot, 'apps', 'risk-portal', 'src')),
    ];
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const content = readFileSync(file, 'utf-8');
      expect(content, `${file} must not import axios`).not.toMatch(
        /(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"]axios(?:\/[^'"]*)?['"]/,
      );
      expect(content, `${file} must not import full echarts`).not.toMatch(
        /(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"]echarts['"]/,
      );
    }
  });

  it('root eslint config enforces no-restricted-imports for axios and echarts', () => {
    const config = readFileSync(join(repoRoot, 'eslint.config.js'), 'utf-8');
    expect(config).toContain('no-restricted-imports');
    expect(config).toContain("name: 'axios'");
    expect(config).toContain("name: 'echarts'");
    expect(config).toContain('echarts/core');
  });

  it('datamid-admin does not depend on apps/risk-portal', () => {
    const pkg = readJson(join(repoRoot, 'packages', 'datamid-admin', 'package.json'));
    const deps = Object.keys({
      ...(pkg.dependencies ?? {}),
      ...(pkg.peerDependencies ?? {}),
      ...(pkg.devDependencies ?? {}),
    });
    expect(deps).not.toContain('@risk-platform/risk-portal');
  });
});
