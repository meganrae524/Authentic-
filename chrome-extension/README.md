# Authentic for Chrome

Ask Authentic, summarize the current page, or save it to your notes. Signs in with your normal Authentic account. No paid services, no new keys.

## Install (Chrome on Mac)
1. Unzip `authentic-chrome-extension.zip` somewhere permanent (e.g. Documents). Chrome reads the folder in place, so don't delete it.
2. Open Chrome and go to chrome://extensions
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick the unzipped `chrome-extension` folder.
5. Click the puzzle-piece icon in Chrome's toolbar, then the pin next to Authentic.
6. Click the Authentic icon (or press Cmd+Shift+A), sign in, done.

Change the shortcut at chrome://extensions/shortcuts.

## Privacy
- Permissions: `activeTab`, `scripting`, `storage` only. It reads a page only when you press **Summarize this page**, and only that tab.
- Summarize sends the page's text (or your selected text), up to 12,000 characters, to your own Authentic `ask` function. Ask sends only what you type. Save to notes stores just the title and link.
- Nothing goes anywhere else. Your session is kept in this browser profile's extension storage.
