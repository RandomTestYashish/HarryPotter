#!/usr/bin/env bash
# Push the current commit to main and publish its build to gh-pages, then check that the live files match.
set -euo pipefail
cd "$(dirname "$0")/.."; SITE=https://randomtestyashish.github.io/HarryPotter
[ -z "$(git status --porcelain)" ] || { echo "Commit your changes first."; exit 1; }
git fetch -q origin main gh-pages
npx vite build --base ./ >/dev/null; touch dist/.nojekyll
IDX=$(mktemp -u); GIT_INDEX_FILE=$IDX git --work-tree=dist add -A -f .; TREE=$(GIT_INDEX_FILE=$IDX git write-tree); rm -f "$IDX"
C=$(git commit-tree "$TREE" -p origin/gh-pages -m "Deploy built site from $(git rev-parse --short HEAD)${TRAILER:+

$TRAILER}")
git push -q origin HEAD:refs/heads/main; git push -q origin "$C:refs/heads/gh-pages"; echo "pushed $(git rev-parse --short HEAD)"
JS=$(basename dist/assets/index-*.js)
for _ in $(seq 30); do curl -s -m 8 "$SITE/?v=$C" | grep -q "$JS" && break; sleep 3; done
bad=0; while read -r f; do cmp -s <(curl -s -m 30 "$SITE/$f?v=$C") "dist/$f" || { echo "not live yet: $f"; bad=1; }; done < <(cd dist && find . -type f ! -name .nojekyll | sed 's#^\./##')
[ $bad = 0 ] && echo "live and verified: $SITE/"; exit $bad
