# Install or update the Performance Logbook (about 5 minutes, nothing to install on the Mac)

The whole script is in one file: **PASTE_INTO_APPS_SCRIPT.txt** (in this folder).

## First time
1. Signed in to your **personal** Google account, open <https://sheets.new> and name it **Performance Logbook (demo)**.
2. Open **PASTE_INTO_APPS_SCRIPT.txt**, press **Cmd+A**, then **Cmd+C**.
3. In the sheet: **Extensions → Apps Script**. Click inside the code, press **Cmd+A**, then **Cmd+V**, then **Cmd+S**.
4. In the box next to **▶ Run**, pick **setupLogbook** and click **▶ Run**. Allow the permissions the first time: **Review permissions → your account → Advanced → Go to … (unsafe) → Allow**.
5. When it says "Execution completed", go back to the sheet and reload the page. Use the **📒 Logbook** menu.

## Updating to a new version
Do steps 2–4 again: copy the new file, paste it over the old code, save, run **setupLogbook**, then reload the sheet. Google may ask for permissions again. The sample data is rebuilt fresh.

## Optional: Discord
In your own test server: channel ⚙️ → **Integrations → Webhooks → New Webhook → Copy Webhook URL**. Then go to **📒 Logbook → 🔗 Connect chat** and paste it.
