# AUTHENTIC

**The AI that gets it.**

Authentic is a personal intelligence built by one person, for one person first. It stops her from carrying everyone else, and from repeating herself to tools that never learn her.

It runs on web, iPhone and iPad. [Open the live app](https://authentic.expo.app).

---

## Why it exists

Every AI tool starts from zero.

You explain your life, your tone, your people, your plans. Then you do it again tomorrow.

Authentic exists so that stops. So there is one place that already knows you, and uses that to give you independence, room to move, and more income on your terms.

It is the anti-generic tool: deep, specific, protective, and built so you can keep improving it through itself.

## What it does differently

It reads you before it reads your question.

If a message sounds stressed or overwhelmed, it names that briefly and kindly, then helps. It does not make you explain it again.

If data is missing, it says so and asks one sharp question. It never guesses and never invents facts about you.

Your mood is read on your device. Only a one-word label leaves it, never the words behind it.

## How it talks

These are rules, not suggestions. They are enforced in the prompt.

- Warm, casual, direct. Cut to the chase.
- No lecturing. No over-apologizing.
- Lead with the answer, then the depth.
- Short paragraphs with blank lines between.
- Bold only the key words.
- No emoji bullets. No "as an AI". No hedging.
- Hard news: numbers and facts first.
- Teaching: visuals, concrete step-by-step deliverables.
- Never make you repeat data it already has.

You can say a style rule once and it is saved and obeyed from then on.

## What it knows

Only what you connect, and you can see all of it.

- **Memories.** Plain sentences in the You tab. Edit or delete any of them.
- **Calendar, reminders, contacts.** From iCloud, merged across your devices.
- **iMessages.** Synced by a small helper on your Mac, because Apple only lets a Mac read them.
- **Email.** Gmail and Outlook, read-only.
- **Work.** Slack and Microsoft Teams, triaged, with replies drafted for you.
- **Salesforce.** Open tasks, deals, leads and contacts, read-only, with a next step for each. The code is merged. It goes live once the Salesforce connected app and its two secrets are set up.
- **Files.** Photos, PDFs and documents, with a vault behind Face ID.

For each question it pulls only the slice that matters. That is why it is fast, and why it feels like it was paying attention.

## It writes as you

Replies are drafted in your voice, learned from your own sent messages and your recent thread with that exact person.

For every person you pick **Auto**, **Ask me** or **Never**.

Money, plans, legal, medical and anything emotionally heavy always wait for you.

## The build list

Ask for a change in chat, with `/addbuild`, or by long-pressing any message and choosing **Add to build**.

A free builder on GitHub Actions writes it, runs TypeScript, lint and `deno check`, opens a pull request and previews it. You say "ship it" and it goes live.

Every request shows its real status.

| Status | Meaning |
|---|---|
| Waiting (`new`) | In line, built in order |
| Building | Being built right now |
| Preview ready (`ready`) | Open the preview, then say "ship it" |
| Going live (`approved`) | Approved, goes out on the next release |
| Live (`shipped`) | Built and in the app |
| Couldn't build (`failed`) | Needs another try |
| Not building (`declined`) | Skipped on purpose, with a note |

The builder can change screens and backend functions. It can never touch payments, account deletion, migrations or secrets.

## The app

Bottom tabs: **Chat**, **Invest**, **You**. The Today board is built but hidden from the tab bar.

The Menu holds:

- New chat
- Everything (every feature, by category)
- You (memories and files)
- Command center
- Replies in your voice
- Authentic Workforce
- Work (Slack and Teams)
- Salesforce
- Research (OSINT)
- Import
- Your day
- Know yourself
- Add to build list
- Build list
- Repo visibility checker
- Settings

Pictures open full-screen inside the app. Press and hold any message for Reply, Copy, Select text, Add to build or Report.

**Command center** plans steps in plain words, you approve each one, and your Mac runs it. Some things never run, such as sudo, disk wiping or reading passwords.

**Research** is public sources only: domains, links, emails, companies, scam checks. It never tracks private people.

## How it feels

Flat and matte, on purpose. The default look is olive with baby pink. Three other looks are in Settings, plus a logo glow you can turn off and several app icons.

Answers are set in a warm serif. Motion goes still if your phone is set to Reduce Motion.

## How an answer is built

1. Your message arrives with a mood label, a depth and a Space.
2. Authentic loads your profile and style rules, then only the relevant memories, calendar, contacts, texts, email and work threads.
3. Fresh-fact questions go to live search. The query carries nothing about you.
4. A free engine answers, with automatic fallback: xAI first when its key is set, then Groq, with Gemini for photos, PDFs and grounded search.
5. The answer streams in with sources you can tap.
6. Anything new and lasting is saved as a memory you can edit.
7. Your "Did that land?" taps teach it which tone works for you in each mood.

## Built with

- **App:** Expo SDK 58, React Native, Expo Router, strict TypeScript. One codebase for iPhone, iPad, web and Android.
- **Backend:** Supabase Postgres with row-level security on every table, Auth, Storage and Deno edge functions.
- **AI:** free engines only. No Claude or Anthropic API.
- **Ship:** web on EAS Hosting through the Web deploy workflow, iOS through TestFlight, JavaScript-only updates over the air.

Connection tokens are encrypted on the server. Export everything or delete everything from Settings.

## Set it up

You need Node 20+, a free [Supabase](https://supabase.com) project, the Supabase CLI and a free Groq API key.

```bash
npm install
cp .env.example .env          # add your Supabase URL and publishable key
npx expo start                # press w for web
```

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
supabase secrets set GROQ_API_KEY=...
supabase functions deploy ask
```

Before calling anything done: `npm run typecheck` and `npm run lint`.

Secrets are set by name, never committed. The full list, every workflow, the repo layout, feature flags and troubleshooting are in [docs/REFERENCE.md](docs/REFERENCE.md). First-time iPhone and App Store steps are in [docs/SETUP.md](docs/SETUP.md).

Live app: **https://authentic.expo.app**

---

© 2026 Megan Ansley. All rights reserved. Authentic is proprietary software. See [LICENSE](LICENSE).
