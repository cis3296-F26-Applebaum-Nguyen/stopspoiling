// Runs `yarn test` in every workspace that has a `test` script.
// `yarn workspaces run test` fails on workspaces without one, so we skip those.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const { workspaces } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

// The root uses simple "folder/*" globs only.
const dirs = workspaces.flatMap((glob) => {
  const parent = join(root, glob.replace(/\/\*$/, ''));
  return readdirSync(parent, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(parent, entry.name));
});

const failed = [];
for (const dir of dirs) {
  const pkgPath = join(dir, 'package.json');
  if (!existsSync(pkgPath)) continue;
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  if (!pkg.scripts?.test) {
    console.log(`\n-- ${pkg.name}: no test script, skipped`);
    continue;
  }
  console.log(`\n-- ${pkg.name}: yarn test`);
  const result = spawnSync('yarn', ['test'], { cwd: dir, stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0) failed.push(pkg.name);
}

if (failed.length > 0) {
  console.error(`\nTests failed in: ${failed.join(', ')}`);
  process.exit(1);
}
console.log('\nAll workspace tests passed.');
