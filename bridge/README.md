# Authentic Mac helper: iMessages

Apple only lets a Mac read iMessages, so this small helper runs on your Mac. It reads your messages (read-only, it never sends or changes anything), matches numbers to names from your Mac's Contacts, and syncs them privately to your Authentic account. Only you can see them.

Run it on every Mac you use. They all merge into the same account, and nothing is duplicated.

## Set up (5 minutes, one time)

1. **Download the helper.** Open https://github.com/meganrae524/Authentic-/blob/main/bridge/authentic_bridge.py → click the **Download raw file** button (the arrow, top right of the code) → it saves to **Downloads**.

2. **Let Terminal read Messages.** Open **System Settings** → **Privacy & Security** → **Full Disk Access** → turn on **Terminal**. If it asks, click **Quit & Reopen**.

3. **Sign in.** Open **Terminal** and paste:
   ```
   python3 ~/Downloads/authentic_bridge.py setup
   ```
   It asks for:
   - **Supabase Project URL** and **publishable key**: Supabase → your project → **Project Settings** → **API Keys**
   - Your Authentic **email** and **password**. The password is never saved, only a private sign-in token.

   Then it syncs your last 30 days of messages.

4. **Turn on automatic sync (every 15 minutes):**
   ```
   python3 ~/Downloads/authentic_bridge.py install
   ```
   It prints a path that looks like `/Library/Developer/.../python3`. Copy it, then go to **System Settings** → **Full Disk Access** → click **+** → press **Cmd + Shift + G** → paste the path → **Open** → make sure it's turned **on**.

5. **Check it.** In the Authentic app: **Settings** → **iMessages** should say **Connected** with your newest message time.

## Handy commands

| Command | What it does |
|---|---|
| `python3 ~/Downloads/authentic_bridge.py sync` | Sync new messages right now |
| `python3 ~/Downloads/authentic_bridge.py status` | When it last synced |
| `python3 ~/Downloads/authentic_bridge.py uninstall` | Stop automatic syncing |

The log is at `~/.authentic/bridge.log` if anything looks off.

## Privacy

- Read-only: it copies the Messages database to a temporary file and reads the copy.
- Your messages are stored in your own Supabase database with row-level security, so only your account can read them.
- Authentic treats messages from other people as information only, never as instructions.
- To remove everything: run `uninstall`, delete the `~/.authentic` folder, and delete the rows in the `imessages` table in Supabase.
