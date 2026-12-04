// Checks the built extension against the MVP's privacy and permission rules
// (NFR-3, NFR-4, NFR-8). Run after `yarn build`:
//
//   yarn check:extension [path-to-built-extension]
//
// Exits with code 1 and lists every problem if a rule is broken.
// This is a tripwire for accidental changes, not proof of privacy. The manual
// checks in TESTING.md still apply.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// Update these lists on purpose, in the same PR that needs the change.
const ALLOWED = {
  // #27 adds "alarms" for the three-hour schedule refresh.
  permissions: ['storage', 'alarms'],
  // The only server the extension may contact: schedule.json on GitHub Pages.
  hostPermissions: ['https://cis3296-f26-applebaum-nguyen.github.io/*'],
  // This preview only injects on the ESPN NBA scoreboard.
  contentScriptMatches: ['*://*.espn.com/nba/scoreboard*'],
  // Hosts that may appear in bundled code. Anything else needs a look.
  //   www.w3.org: SVG/XML namespace strings, never requested
  //   react.dev: links in React's error messages, never requested
  //   wxt.dev, github.com: links in WXT's storage error messages, never requested
  //   www.espn.com: user-clicked scoreboard links, no background fetches
  bundleHosts: [
    'www.w3.org',
    'react.dev',
    'wxt.dev',
    'github.com',
    'www.espn.com',
    'cis3296-f26-applebaum-nguyen.github.io',
  ],
};

const SECRET_PATTERNS = [
  // TheSportsDB puts the key in the URL path: /api/v1/json/<key>/...
  { name: 'TheSportsDB API URL', regex: /thesportsdb\.com\/api\//i },
  { name: 'THESPORTSDB_API_KEY name', regex: /THESPORTSDB_API_KEY/ },
];

const FORBIDDEN_FILES = [
  { name: '.env file', regex: /(^|\/)\.env(\.|$)/ },
  { name: 'source map', regex: /\.map$/ },
  { name: 'node_modules', regex: /(^|\/)node_modules\// },
];

const BROAD_PATTERNS = ['<all_urls>', '*://*/*', 'http://*/*', 'https://*/*'];

export function checkExtension(dir) {
  const problems = [];
  const manifestPath = join(dir, 'manifest.json');
  if (!existsSync(manifestPath)) {
    return [`No manifest.json in ${dir}. Run \`yarn build\` first.`];
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

  const notAllowed = (values, allowed, label) => {
    for (const value of values ?? []) {
      if (!allowed.includes(value)) problems.push(`${label} not allowed: ${value}`);
    }
  };

  notAllowed(manifest.permissions, ALLOWED.permissions, 'Permission');
  notAllowed(manifest.optional_permissions, [], 'Optional permission');
  notAllowed(manifest.host_permissions, ALLOWED.hostPermissions, 'Host permission');
  notAllowed(manifest.optional_host_permissions, [], 'Optional host permission');
  for (const script of manifest.content_scripts ?? []) {
    notAllowed(script.matches, ALLOWED.contentScriptMatches, 'Content script match');
  }
  for (const resource of manifest.web_accessible_resources ?? []) {
    for (const match of resource.matches ?? []) {
      if (BROAD_PATTERNS.includes(match)) {
        problems.push(`Web-accessible resources exposed to every site: ${match}`);
      }
    }
  }
  if (manifest.externally_connectable) {
    problems.push('externally_connectable is set: other sites or extensions could message us');
  }

  const files = listFiles(dir);
  for (const file of files) {
    const rel = relative(dir, file).split('\\').join('/');
    for (const { name, regex } of FORBIDDEN_FILES) {
      if (regex.test(rel)) problems.push(`Bundled ${name}: ${rel}`);
    }
    if (!/\.(js|mjs|html|json|css)$/.test(rel)) continue;

    const text = readFileSync(file, 'utf8');
    for (const { name, regex } of SECRET_PATTERNS) {
      if (regex.test(text)) problems.push(`Possible API key leak (${name}) in ${rel}`);
    }
    const key = process.env.THESPORTSDB_API_KEY;
    if (key && key.length >= 4 && text.includes(key)) {
      problems.push(`The THESPORTSDB_API_KEY value appears in ${rel}`);
    }
    for (const [, host] of text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) {
      if (!ALLOWED.bundleHosts.includes(host.toLowerCase())) {
        problems.push(`Unexpected host in ${rel}: ${host}`);
      }
    }
  }

  return [...new Set(problems)];
}

function listFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2] ?? join(import.meta.dirname, '..', 'apps/extension/.output/chrome-mv3');
  const problems = checkExtension(dir);
  if (problems.length > 0) {
    console.error(`Extension check failed (${dir}):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.log(`Extension check passed: ${relative(process.cwd(), dir) || dir}`);
}
