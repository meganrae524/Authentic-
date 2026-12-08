<div align="center">

# Authentic

**A personal AI that actually knows you.**

Deep, expert-level answers shaped by your emotional profile and your own life, with facts checked against real sources.
Native app for iPhone, iPad, Mac and Android.

<img src="docs/screenshots/home.png" width="230" alt="Home screen" />&nbsp;
<img src="docs/screenshots/answer.png" width="230" alt="A personalized answer" />&nbsp;
<img src="docs/screenshots/model-picker.png" width="230" alt="Model picker" />

</div>

---

## Why I built it

I run a lot at once: a luxury hair studio, an Airbnb, operations for a car dealership, and the day-to-day of a CEO's life and companies. Every AI I used was brilliant but generic. It didn't know my businesses, my people, or how I take in information, so I kept re-explaining my life.

Authentic is the assistant I wanted: the depth of a frontier model, the emotional intelligence of someone who knows you, and the honesty to say where a fact came from.

## What it does

| | |
|---|---|
| **Deep by default** | Every answer runs on a frontier model with high-effort reasoning. No "lite" mode. |
| **Emotionally intelligent** | Reads how you feel in a message and uses your personality profile (tests, values, communication style) to decide *how* to say things. |
| **Knows your life** | Pulls in your own saved context (businesses, people, plans) so you never repeat yourself. |
| **Real sources** | Facts about the world are checked with live web search and cited. Your personal data is only ever a source for facts about *you*. |
| **Claude-style model picker** | Choose Sonnet 5.5, Opus 5.5, or Fable 5.2, and how hard it thinks (Deep, Deeper, Max). |
| **Private per person** | Each user only ever sees their own data, enforced by row-level security in the database. |
| **Themes** | One interface, three looks. Automatic default per person, switchable in Settings, synced across devices. |
| **Today board** | Today's iCloud calendar and reminders next to your tasks, Airbnb stays, salon clients and cars. |
| **Spaces** | Salon, Airbnb, Dealership, CEO, Personal. Pick one and Chat and Today focus on it. |
| **All your iCloud, merged** | Calendar, Reminders and Contacts from every iPhone, iPad and Mac you sign into, plus iMessages through a read-only Mac helper. Each device adds its own data; duplicates are skipped. |
| **Invest** | Live prices, charts, watchlist, portfolio value and your long-term plan. Deep long-term analysis of any stock or your whole portfolio, fitted to your goals, with sources. Research only; no trading. |
| **Face ID lock** | Locks when you open the app or come back after a minute. |

<div align="center">
<img src="docs/screenshots/themes.png" width="230" alt="Theme settings" />&nbsp;
<img src="docs/screenshots/amber.png" width="230" alt="Amber theme" />
</div>

## How an answer is built

```mermaid
flowchart LR
    A[Your message] --> B[ask Edge Function]
    B --> C[(Emotional profile)]
    B --> D[(Your relevant data)]
    B --> L[(Today board · iCloud calendar,<br/>reminders, contacts · iMessages)]
    B --> E[Claude model<br/>adaptive thinking]
    E <--> F[Live web search]
    E --> G[Answer + cited sources<br/>+ "Knows you · Real sources" label]
```

1. **The person.** The backend loads the user's emotional profile (always) plus memories related to the question and recent context, all scoped to that user by row-level security.
2. **Depth.** The chosen model runs with adaptive thinking at the selected effort level.
3. **Real sources.** The model searches the web for anything that changes (prices, laws, events, health, stats) and cites what it used. Long research turns are resumed automatically.
4. **Transparency.** Every answer shows what shaped it: *Deep · Knows you · Your data · Real sources*, plus tappable source links.

## Tech stack

| Layer | Tech |
|---|---|
| App | Expo SDK 58 · React Native 0.88 · Expo Router native tabs · TypeScript (strict) · expo-calendar, expo-contacts, expo-local-authentication |
| Backend | Supabase (Postgres + Auth + Edge Functions on Deno) |
| AI | Anthropic Messages API: Sonnet 5.5, Opus 5.5, Fable 5.2 · adaptive thinking · server-side web search with citations |
| Security | Row-level security on every table · publishable keys only in the app · API key kept server-side · Face ID lock |
| Ship | Expo Build + Submit to the App Store and Google Play |

## Project structure

```
src/
  app/                 screens (Expo Router)
    _layout.tsx        sign-in, Face ID lock, theme and Space providers
    (tabs)/            Today, Chat, Spaces (native iOS tab bar)
    settings.tsx       iCloud + iMessage connections, Face ID, themes
  components/          Composer, ModelPicker, MessageView, Markdown, SignIn, LockGate
  lib/                 supabase client, ask() API, iCloud sync, items, themes
supabase/
  functions/ask/       the brain: profile + life context + model + web search
  migrations/          memories, items, synced calendar/contacts, iMessages (all row-level secured)
bridge/                Mac helper that syncs iMessages (read-only, standard-library Python)
```

## Run it

```bash
npm install
cp .env.example .env        # add your Supabase URL + publishable key
npx expo start              # scan the QR code with your iPhone
```

Backend:

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
supabase secrets set ANTHROPIC_API_KEY=...
supabase functions deploy ask
```

Demo mode (no backend, sample answers, used for these screenshots):

```bash
EXPO_PUBLIC_DEMO=1 npx expo start
```

## Roadmap

- Gmail context, read-only
- Airbnb guest messaging in the owner's own writing style
- Event-aware pricing (games, concerts, holidays)
- Automatic reminders learned from messages and files
- Team mode that keeps personal data private

---

Designed and built by **Megan**. © 2026, all rights reserved.
