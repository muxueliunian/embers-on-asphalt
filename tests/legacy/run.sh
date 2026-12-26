#!/bin/bash
cd "$(dirname "$0")"; xvfb-run -a -s "-screen 0 1280x1024x24" node "$@" 2>&1 | cut -c1-900 | head -${LINES_MAX:-60}
