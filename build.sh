#!/bin/sh
# Cloudflare Pages build: copy the public site into _site, leaving out
# server code (coach-api) and repo-only files.
set -e
rm -rf _site
mkdir _site
for f in * .nojekyll; do
  case "$f" in
    _site|coach-api|functions|build.sh|README.md) ;;
    *) cp -R "$f" _site/ ;;
  esac
done
echo "Built _site: $(find _site -type f | wc -l) files"
