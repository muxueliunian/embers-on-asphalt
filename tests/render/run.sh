#!/bin/bash
cd "$(dirname "$0")"; xvfb-run -a -s "-screen 0 1280x1024x24" timeout ${TMO:-170} node "$@" 2>&1 | grep -v "GL Driver\|^$" | cut -c1-1200 | head -${LINES_MAX:-50}
