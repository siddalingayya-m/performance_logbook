#!/bin/sh
# Runs the off-line tests with the Mac's built-in JavaScript (no installs needed).
cd "$(dirname "$0")/.." || exit 1
T="${TMPDIR:-/tmp}"
PRIV=""; [ -f tests/private_banned_words.js ] && PRIV=tests/private_banned_words.js
cat $PRIV apps_script/Config.gs apps_script/Logic.gs apps_script/Data.gs tests/tests.js > "$T/logbook_tests.js"
osascript -l JavaScript "$T/logbook_tests.js"
echo
echo "----- dry run of the sheet code with a fake Google Sheets -----"
cat apps_script/Config.gs apps_script/Logic.gs apps_script/Data.gs apps_script/Setup.gs apps_script/Bot.gs apps_script/Board.gs tests/dry_run_boards.js > "$T/logbook_dry.js"
osascript -l JavaScript "$T/logbook_dry.js"
echo
echo "----- demo page (site.js) -----"
sed -n '1,/^\/\/SITE\/\/$/p' tests/page_check.js | sed '$d' > "$T/logbook_page.js"
cat apps_script/Config.gs apps_script/Logic.gs apps_script/Data.gs site.js >> "$T/logbook_page.js"
sed -n '/^\/\/SITE\/\/$/,$p' tests/page_check.js | sed '1d' >> "$T/logbook_page.js"
osascript -l JavaScript "$T/logbook_page.js"
