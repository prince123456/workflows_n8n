#!/usr/bin/env sh
# Copy the shared UI kit into every app's static folder (each app deploys on its own).
cd "$(dirname "$0")/.." || exit 1
for d in 0*/; do
  mkdir -p "$d/static"
  cp _shared/dworld.css _shared/dworld.js "$d/static/"
done
echo "synced UI kit into: $(ls -d 0*/ | tr '\n' ' ')"
