#!/bin/zsh
set -e
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node build.cjs
open -a "Google Chrome" "file://${PWD// /%20}/runtime/admin.html#timer"
exec node server.cjs
