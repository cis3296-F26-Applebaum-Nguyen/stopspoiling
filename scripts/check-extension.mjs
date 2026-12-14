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
  // The MVP only runs on ESPN.
  contentScriptMatches: ['*://*.espn.com/*'],
  // Hosts that may appear in bundled code. Anything else needs a look.
  //   www.w3.org: SVG/XML namespace strings, never requested
  //   react.dev: links in React's error messages, never requested
  //   wxt.dev, github.com: links in WXT's storage error messages, never requested
  bundleHosts: [
    'www.w3.org',
    'react.dev',
    'wxt.dev',
    'github.com',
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

function checkExtension(dir) {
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
  if (Object.hasOwn(manifest, 'web_accessible_resources')) {
    problems.push('web_accessible_resources is set: packaged files must stay private');
  }
  if (manifest.externally_connectable) {
    problems.push('externally_connectable is set: other sites or extensions could message us');
  }

  // Short values easily collide with ordinary bundled text. The provider URL
  // check still catches keys of any length in a TheSportsDB API URL.
  const key = process.env.THESPORTSDB_API_KEY?.trim();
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
    if (key && key.length >= 8 && text.includes(key)) {
      problems.push(`The THESPORTSDB_API_KEY value appears in ${rel}`);
    }
    // The popup opens this fixed ESPN page only after clicking its link.
    // Keep checking every other ESPN URL, and leave host permissions unchanged.
    const bundleText = text.replace(/(['"])https:\/\/www\.espn\.com\/nba\/scoreboard\1/g, '$1$1');
    for (const [, host] of bundleText.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) {
      if (!ALLOWED.bundleHosts.includes(host.toLowerCase().replace(/\.+$/, ''))) {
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

const dir = process.argv[2] ?? join(import.meta.dirname, '..', 'apps/extension/.output/chrome-mv3');
const problems = checkExtension(dir);
if (problems.length > 0) {
  console.error(`Extension check failed (${dir}):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(`Extension check passed: ${relative(process.cwd(), dir) || dir}`);
