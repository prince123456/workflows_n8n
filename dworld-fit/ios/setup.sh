#!/bin/bash
# Run once on a Mac: makes the shared rules, gets the body tracking model, and creates DworldFit.xcodeproj
set -e
cd "$(dirname "$0")"
(cd .. && npm ci && npm run mobile)
cp ../android/app/src/main/assets/fit.js Res/fit.js
[ -f Res/pose_landmarker_lite.task ] || curl -fsSL -o Res/pose_landmarker_lite.task https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task
command -v xcodegen >/dev/null || brew install xcodegen
xcodegen
