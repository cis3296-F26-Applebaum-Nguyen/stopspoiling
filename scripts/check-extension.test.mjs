import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const checker = join(import.meta.dirname, 'check-extension.mjs');

function fixture(t, { manifest = {}, bundle = '' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'extension check '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest));
  writeFileSync(join(dir, 'popup.js'), bundle);
  return dir;
}

function run(dir, { executable = checker, key = '' } = {}) {
  const result = spawnSync(process.execPath, [executable, dir], {
    encoding: 'utf8',
    env: { ...process.env, THESPORTSDB_API_KEY: key },
  });
  assert.ifError(result.error);
  return result;
}

test('runs through a script symlink and reports a forbidden permission', (t) => {
  const dir = fixture(t, { manifest: { permissions: ['history'] } });
  const linkedScripts = join(dir, 'linked scripts');
  symlinkSync(import.meta.dirname, linkedScripts, 'junction');

  const result = run(dir, { executable: join(linkedScripts, 'check-extension.mjs') });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Permission not allowed: history/);
});

test('accepts allowed hosts followed by punctuation and ignores short key collisions', (t) => {
  const dir = fixture(t, { bundle: 'const test = "See https://react.dev."; ' });
  const result = run(dir, { key: 'test' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Extension check passed/);
});

test('still rejects unexpected hosts followed by punctuation', (t) => {
  const dir = fixture(t, { bundle: 'const message = "See https://example.org."; ' });
  const result = run(dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unexpected host .*example\.org/);
});

test('flags long key values and provider URLs with short keys', (t) => {
  const result = run(fixture(t, {
    bundle: 'const key = "fixture-only-key"; const url = "https://www.thesportsdb.com/api/v1/json/123/";',
  }), { key: 'fixture-only-key' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /THESPORTSDB_API_KEY value/);
  assert.match(result.stderr, /TheSportsDB API URL/);
});

test('rejects resources exposed to sites or other extensions', (t) => {
  for (const target of [{ matches: ['https://example.org/*'] }, { extension_ids: ['*'] }]) {
    const dir = fixture(t, {
      manifest: { web_accessible_resources: [{ resources: ['popup.js'], ...target }] },
    });
    const result = run(dir);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /web_accessible_resources is set/);
  }
});
