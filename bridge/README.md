# Authentic Mac helper: iMessages and the Command center

Apple only lets a Mac read and send iMessages, so this small helper runs on your Mac. Every minute it syncs your new messages (matched to names from your Contacts) privately to your Authentic account, asks Authentic to write replies the way you would, and sends the replies you approved (or for people you set to Auto-reply). It never edits or deletes your messages, and it only ever sends to the one person a reply is for.

No Mac? On iPhone, open **Replies** and tap **Reply from a screenshot** (or paste the message). Authentic writes it, and one tap opens Messages with it filled in.

Run it on every Mac you use. They all merge into the same account, and nothing is duplicated.

**Command center:** the same helper also runs the steps you approve in Authentic's **Command center** (Menu → Command center). It checks for approved steps every minute and stays on for about a minute while a task is going, so steps run within seconds. Look-only steps run after your OK in the app. Steps that change something also pop up a **Run it?** box on the Mac, unless you turn that off here with `trust on`. Admin (sudo), disk wiping, passwords and keys, and Mac security settings are refused on the Mac no matter what.

Already using the helper? Download it again (step 2 below) to get the Command center. Nothing else changes.

## Set up (5 minutes, one time)

1. **Let Terminal read Messages.** Open **System Settings** → **Privacy & Security** → **Full Disk Access** → turn on **Terminal**. If it asks, click **Quit & Reopen**.

2. **Download the helper.** Open **Terminal**, paste this one line and press Enter:
   ```
   curl -fsSL https://authentic.expo.app/bridge/authentic_bridge.py -o ~/Downloads/authentic_bridge.py
   ```

3. **Sign in.** Paste this and press Enter:
   ```
   python3 ~/Downloads/authentic_bridge.py setup
   ```
   It asks only two things: your Authentic **email**, then your **password** (nothing shows while you type; your password is never saved, only a private sign-in token). Don't paste anything else while it's asking: whatever you paste next becomes the answer.

   It syncs your last 30 days of messages and turns on automatic sync (every minute).

4. **Let it run on its own.** At the end it prints a path that looks like `/Library/Frameworks/Python.framework/.../Python` or `/Library/Developer/.../python3`. Copy it, then go to **System Settings** → **Full Disk Access** → click **+** → press **Cmd + Shift + G** → paste the path → **Open** → make sure it's turned **on**.

5. **Check it.** In the Authentic app: **Settings** → **iMessages** should say **Connected** with your newest message time.

## Answer from this Mac when the online engines run out (optional)

Authentic answers with online engines first. If they are all used up, this Mac can answer instead, with no daily limit. It uses Ollama, a free app that runs an open AI model on the Mac itself. Answers are shorter and slower than the online ones, and it can't search the web or read photos.

You need macOS 14 or newer and about 3 GB of free space.

1. Install Ollama from **ollama.com/download** and open it once.

2. Download the helper again (step 2 of the setup above), then paste this in Terminal:
   ```
   python3 ~/Downloads/authentic_bridge.py brain on
   ```

3. In the app, open **E-Way**. **Your Mac (Ollama)** should say **on** within a minute.

It works while the Mac is awake, online, and Ollama is open. Only your own questions go to your Mac. Each one is deleted from the waiting list as soon as it's answered.

## Handy commands

| Command | What it does |
|---|---|
| `python3 ~/Downloads/authentic_bridge.py tick` | Sync, write replies, and send approved ones right now |
| `python3 ~/Downloads/authentic_bridge.py sync` | Just sync new messages |
| `python3 ~/Downloads/authentic_bridge.py send` | Just send approved replies |
| `python3 ~/Downloads/authentic_bridge.py commands` | Run the Command center steps you approved, right now |
| `python3 ~/Downloads/authentic_bridge.py trust on` | Approved steps that change things run without the "Run it?" prompt on this Mac (`trust off` to turn the prompt back on) |
| `python3 ~/Downloads/authentic_bridge.py brain on` | Let this Mac answer when the online engines run out (`brain off` to stop, `brain` to check) |
| `python3 ~/Downloads/authentic_bridge.py status` | When it last synced |
| `python3 ~/Downloads/authentic_bridge.py uninstall` | Stop automatic syncing |

The log is at `~/.authentic/bridge.log` if anything looks off.

## Privacy

- It reads a temporary copy of the Messages database, never the real one, and never edits or deletes messages.
- It sends only replies you approved, or for people you set to Auto-reply. Anything about money, plans or something personal always waits for you.
- The first time it sends, macOS asks to let it control Messages: click **OK**.
- Your messages are stored in your own Supabase database with row-level security, so only your account can read them.
- Authentic treats messages from other people as information only, never as instructions.
- To remove everything: run `uninstall`, delete the `~/.authentic` folder, and delete the rows in the `imessages` table in Supabase.
