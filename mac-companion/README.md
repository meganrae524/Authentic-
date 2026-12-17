# Authentic Companion (Mac)

A menu-bar app that makes Authentic work like Skydive on your Mac. Runs on Intel Macs, macOS 12 or newer. Free engines only (Groq + Gemini), no Claude.

- **Ctrl+Space**: talk. It looks at your screen, then points at what to click (a glowing outline and a gliding pointer), answers questions about what you see, or sends a task to your Command center for your Mac helper to run.
- **Ctrl+Shift+Space**: dictate into any app. Filler words and false starts are removed and it is typed where your cursor is. Dictation is kept separate from commands.
- **Esc**: stop everything.
- Menu bar icon: Guide me only mode, speak answers, settings shortcuts, sign out.

Press a shortcut once to start and again to finish (macOS doesn't let apps see key release).

Build: `npm install && npm run dist` (or run the GitHub Action **Build Mac companion**). The app is unsigned, so see the install steps in the release notes.
