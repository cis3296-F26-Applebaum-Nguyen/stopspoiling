#!/usr/bin/env bash
# Waits for GitHub Pages to serve the schedule just published, then checks it (#35).
#
#   scripts/verify-published-schedule.sh <url> <expected-generatedAt>
#
# Pages rebuilds the site from gh-pages after each push, which usually takes 1 to 3 minutes,
# and its CDN caches files for up to 10 minutes. A cache-busting query string avoids stale copies.
set -euo pipefail

url="${1:?schedule URL}"
expected="${2:?expected generatedAt}"
deadline=$((SECONDS + 600))
body="$(mktemp)"

while (( SECONDS < deadline )); do
  status="$(curl -sS -o "$body" -w '%{http_code} %{content_type}' "$url?v=$(date +%s)" || echo "000 none")"
  code="${status%% *}"
  type="${status#* }"
  if [[ "$code" == "200" ]]; then
    got="$(node -e 'try{process.stdout.write(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).generatedAt??"")}catch{}' "$body")"
    if [[ "$got" == "$expected" ]]; then
      if [[ "$type" != application/json* ]]; then
        echo "::warning::$url is served as '$type', not application/json."
      fi
      yarn --silent workspace @stopspoiling/schedule-updater run validate-file "$body"
      echo "Live: $url (generatedAt $got)"
      exit 0
    fi
    echo "Pages still serves generatedAt '${got:-unknown}'; waiting for '$expected'..."
  else
    echo "Pages returned HTTP $code; waiting..."
  fi
  sleep 20
done

echo "::error::$url did not serve the new schedule within 10 minutes. Check the 'pages build and deployment' run."
exit 1
