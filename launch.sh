#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
cat engine.js runner-tail.js > .runner.cjs
node --max-old-space-size=4096 .runner.cjs "$@"
