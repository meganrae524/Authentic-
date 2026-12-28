<div align="center">

# AUTHENTIC

### The AI that gets it.

**One intelligence that knows your whole life, reads how you're feeling, and says things the way you need to hear them.**<br/>
It does what ChatGPT, Claude, Gemini and Wispr Flow do. Then it does the part none of them can: it knows *you*.

<br/>

[![Live app](https://img.shields.io/badge/live%20app-authentic.expo.app-F4B6C2?style=for-the-badge&labelColor=2B3324)](https://authentic.expo.app)
![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-2B3324?style=flat-square&logo=expo&logoColor=F4B6C2)
![React Native](https://img.shields.io/badge/React%20Native-0.88-2B3324?style=flat-square&logo=react&logoColor=F4B6C2)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-2B3324?style=flat-square&logo=typescript&logoColor=F4B6C2)
![Supabase](https://img.shields.io/badge/Supabase-RLS%20on%20every%20table-2B3324?style=flat-square&logo=supabase&logoColor=F4B6C2)
![AI engines](https://img.shields.io/badge/AI-free%20engines%20only-2B3324?style=flat-square)
![Platforms](https://img.shields.io/badge/iPhone%20%C2%B7%20iPad%20%C2%B7%20web%20%C2%B7%20Android-2B3324?style=flat-square)
![License](https://img.shields.io/badge/license-proprietary-2B3324?style=flat-square)

<br/>

<img src="docs/screenshots/feel-serif-answer.png" width="230" alt="Authentic reads the stress in a message, names it kindly, then helps" />&nbsp;
<img src="docs/screenshots/stage-phone-your-week.png" width="230" alt="Ask about your week and a calendar slides in beside the chat" />&nbsp;
<img src="docs/screenshots/osint-link-check.png" width="230" alt="A link check with a verdict, red flags and sources" />

</div>

---

## Contents

1. [Why it exists](#why-it-exists)
2. [Investigate: the OSINT and intelligence layer](#investigate-an-analysts-mind-built-in)
3. [What it is, next to the tools you already use](#what-authentic-is-in-one-breath)
4. [The heart and soul](#the-heart-and-soul)
5. [How one question becomes one answer](#how-it-actually-works-the-full-path-of-one-question)
6. [Examples](#examples)
7. [Every feature](#what-makes-it-different-feature-by-feature)
8. [Look and feel](#make-it-yours-colors-glow-icons)
9. [Everything that's shipped, and what's next](#everything-thats-shipped-the-complete-list)
10. [Architecture and setup](#built-with)
11. [Troubleshooting and contributing](#troubleshooting)

---

## Why it exists

Most tools make you start over every time.

You explain who you are, what you meant, who the people in your life are, what you already said yesterday. Then you do it again tomorrow. If you are the one everyone leans on, that repetition is its own kind of tired.

Authentic was built by someone who was exhausted from carrying everyone else while repeating herself to tools that never learned her. So it learns. It keeps what matters, it shows you everything it kept, and it never asks you for the same thing twice.

It meets you where you are. When a message sounds stressed or overwhelmed, it says so in one short, kind sentence and then helps. If it doesn't have what it needs, it says that plainly and asks **one** sharp question. It will not guess, and it will not invent facts about you.

It talks the way you need to be talked to: warm, casual, direct. It leads with the answer, then gives the depth. It does not lecture, over-apologize, hedge or announce what it is. When you correct it, it makes a real change, not a near-identical redo.

And it protects your time instead of adding to the load.

## Investigate: an analyst's mind, built in

<div align="center">
<img src="docs/screenshots/osint-link-check.png" width="250" alt="A link check: verdict, red flags, redirect chain, domain facts, sources" />&nbsp;
<img src="docs/screenshots/osint-use-policy.png" width="250" alt="The rules you agree to before you dig in" />
</div>

Authentic is built by someone trained to read people and open-source intelligence, and it works like an analyst: verify, cross-check, grade, cite, and say plainly when something is only claimed by one source.

There are three layers, all live today.

**1. Research (Menu → Research).** Five checks, every one built on free, public, key-less sources, and every result lists its sources so you can open them yourself.

| Check | What it does | Public sources behind it |
|---|---|---|
| **Link check** | Follows the whole redirect chain hop by hop, spots lookalike domains and phishing patterns, checks domain age and whether a page asks for a password. | Direct fetch with no tracking cookies, RDAP registration records |
| **Website** | Who registered it and when, DNS, email anti-spoofing (SPF/DMARC), every certificate and the subdomains they reveal, tech stack, missing security headers, and when the Internet Archive first saw it. | RDAP, Cloudflare DNS-over-HTTPS, Certificate Transparency (crt.sh), Wayback Machine |
| **Email** | Is the sender's domain real, brand new, disposable, and actually set up to send mail? For **your own** sign-in email only, it also checks public breach lists. | DNS, RDAP, XposedOrNot |
| **Company** | Looks the business up in public registries and reads its website if you give one. | GLEIF legal-entity registry |
| **IP address** | Who runs it: network owner, ASN, reverse DNS. | RDAP, DNS |

Each report opens with a **verdict** and color-coded signals (good, warning, bad, info), then the evidence, then the sources. A link shortened through a bit.ly, hopped through two redirects and landing on an "airbnb" lookalike registered six days ago does not get the benefit of the doubt.

**2. Scam, catfish and sender checks, in chat.** Share a screenshot of a text, DM, dating profile or email. Authentic walks through the red flags: pressure tactics, mismatched details, payment requests, lookalike links and the scripts scammers reuse. It also coaches the method itself: how to verify a claim, pivot from one clue to the next, grade a source and document what you found.

**3. Deep Dive, in chat.** Ask it to investigate a public figure, business, organization or event and it builds a sourced dossier from public and lawfully released records: the CIA FOIA Reading Room and CREST, the National Security Archive, GovInfo, court filings (PACER, CourtListener), SEC/EDGAR, FOIA releases, WHOIS, patents, news archives and public social profiles. It maps connections and a timeline, cross-checks claims across at least two independent sources, flags anything only one source asserts as *unverified*, and ends with money and ownership trails, open questions and what it likely means. **Dig deeper in chat** from any Research report hands the report straight to this mode.

*Illustration, based on the real report shown above:*

> **You:** Is this site legit? bit.ly/guest-checkin-4417
>
> **Authentic:** Treat it as unsafe. It says "airbnb" but the real domain is a different one, registered 6 days ago, behind three redirects, and it asks for a password. Here's the chain and the registration record. If you already typed anything in, change that password now. Want me to dig into who's behind the lookalike domain?

**The lines it won't cross, enforced in code and not just in the app:**

- **Things, not people.** There is no "search a person" mode. Personal names and home addresses in registration records are never returned.
- **No surveillance of private individuals.** No tracking where someone is, no face search, no home addresses, no getting into anyone's accounts, nothing classified, hacked or leaked-private. Aim Deep Dive at a private person and it says so plainly and offers the public-record angle instead.
- **Breach checks only for your own sign-in email.**
- **Public internet only.** Private and internal addresses are refused, so it can't be pointed at your network.
- **You agree to the use policy first** (vet a guest, a lead, a vendor, a link or a site; never stalk, harass, threaten or discriminate), every lookup is logged to *your* rows only, and it's rate-limited per person per day.
- **Public information can be wrong.** It tells you to double-check before acting.

Coming next, and not live yet: a safety check before a first date or a deal, reverse-image checks for stolen photos, a footprint audit of what's findable about *you*, and a case board with sources graded A to F. See the [roadmap](#roadmap-still-to-ship-planned-not-live).

## What Authentic is, in one breath

**Authentic is one app that does what ChatGPT, Claude, Gemini and Wispr Flow do, and then does the part none of them are built for: it knows *you*.** It talks like a frontier AI, searches the live web, reads your photos and PDFs, writes and runs code, takes dictation and commands by voice, and works your Mac. But it also reads how you're feeling, learns how you need to hear things, holds your calendar, contacts, texts, email, work chats and CRM in one picture, and answers (and writes) as someone who has been paying attention for a year.

| You use... | For... | Authentic does that, and also... |
|---|---|---|
| **ChatGPT / Claude / Gemini** | Questions, writing, code, research, photos, PDFs | Answers shaped around your mind and mood; sees your calendar, contacts, texts and email; cites live sources; remembers you on purpose, visibly, and lets you edit every memory; never trains on you. |
| **Wispr Flow** | Dictating into any app | The Mac Companion dictates into any app with filler words removed (Ctrl+Shift+Space), and the same app can *look at your screen and point at what to click* (Ctrl+Space) or hand a task to your Command center. |
| **Co-Star and personality apps** | Charts, Enneagram, compatibility | Your chart and every test result live in your always-on profile and change how every answer is written; friends see compatibility from what each of you chooses to share. |
| **Your chief of staff** | Inbox, texts, Slack, CRM | Triages iMessages, Gmail/Outlook, Slack and Teams (Salesforce is built and needs connecting); drafts replies in your voice per person; never sends without you (or your per-person rule). |

## The heart and soul

Most AI is built to be *correct*. Authentic is built to be **understood by**, and then to be correct in a way you can actually use.

**1. You are not a prompt.** A question is never just words. It's asked by a person who is tired or fired up, who learns by seeing or by numbers, who needs the hard thing said gently or straight. The same fact lands differently on two people. So Authentic treats *who is asking* as half of the input, every single time.

**2. Understanding has to be earned slowly and held honestly.** Authentic learns you from a short setup, from your tests and chart, from how you write, from the people and plans in your life, and from tiny feedback taps ("Did that land?"). Everything it believes about you is written as a plain sentence in the **You** tab. You can read it, correct it, or delete it. If it's wrong, fix it and the next answer changes. It never keeps a secret model of you.

**3. Honesty doesn't bend; delivery does.** How it says something changes per person. *Whether* it tells you the truth never does. It won't flatter you, and it won't just agree.

**4. Your life is one picture, so your AI should see one picture.** Your calendar, reminders, contacts, texts, email, Slack, Teams, CRM, health notes and files are all parts of you. Authentic pulls in *only the slice that matters to this question*, which is why it's fast and why it feels like it's been listening.

**5. It acts like you, within lines you draw.** It writes in your voice, per person. It decides whether you'd even reply. It will not touch money, plans, legal, medical or anything emotionally heavy on its own. You choose Auto, Ask me or Never for every person.

**6. It's yours.** Free engines, no ads, no selling data, row-level security on every table, encrypted connection tokens, one-tap export of everything, one-tap delete of everything.

**7. It should feel like something, not just say something.** The mood read, the breathing composer, the serif voice, the haptics and the quiet colors exist because a good presence is felt before it's read.

## How it actually works: the full path of one question

```mermaid
sequenceDiagram
    participant You
    participant App as Authentic app
    participant Ask as ask (edge function)
    participant DB as Your private rows
    participant Eng as Free AI engine
    participant Web as Live web
    You->>App: type / speak / attach / share a screenshot
    App->>App: read mood on-device, pick Space + depth, detect what tool the ask needs (stage)
    App->>Ask: message + mood label + depth + Space (never the words behind your mood)
    Ask->>DB: load always-on profile, rules, relevant memories, calendar, contacts, texts, email, work, CRM
    Ask->>Web: only if the question needs fresh facts (query only, never your data)
    Ask->>Eng: prompt = who you are + what's relevant + sources
    Eng-->>Ask: streamed answer
    Ask-->>App: answer + source chips + memory chips
    App-->>You: answer in your tone, tappable links, numbers, emails, addresses
    Ask->>DB: quietly save anything new and lasting
    You->>App: "Did that land?" tap
    App->>DB: tone feedback teaches which tone works in which mood
```

1. **Input.** Text, voice, photos, PDFs, pasted file paths, screenshots, a long-press on any message (Reply, Copy, Select text, **Add to build**, Report). Drag and drop on the web, camera and library on iPhone.
2. **On-device first.** Mood is read *on your device* from how you're writing (smoothed over your last few messages so one short text can't swing it). Only a one-word label is sent. The screen "stage" also decides locally whether this ask wants a **code studio**, a **week view**, a **checklist** or a distraction-free **canvas**, before the answer even starts.
3. **Profile and rules.** The always-on profile (how you like to be talked to, what helps when you're stressed, what you value, tests, chart) plus your standing answer-style rules (saved the first time you state them, obeyed every time) load first.
4. **Relevant context only.** Today items for the next 7 days, calendar from yesterday to next week, contacts for names you mention, iMessages from the last 60 days that match the people or topic, email and work threads, CRM records, investing profile when money is involved, and your newest memories.
5. **Search, when it matters.** A **Search** toggle plus automatic detection of fresh-fact questions. Search is cross-platform (live web, and your own iMessages, calendar, Slack, Teams, memory and chats), with results placed first in the prompt and sources you can tap. Web queries carry the query only, never your data.
6. **Engine routing, all free.** xAI (Grok) first when its key is set, then Groq (`gpt-oss-120b`, `qwen3`, `gpt-oss-20b`), with Gemini's free tier for photos, PDFs and grounded live search, and optional Cerebras and OpenRouter free models. Each model has its own free daily allowance, so falling through multiplies free answers. Multiple comma-separated keys per provider rotate. A per-user burst limit and a shared per-minute guard keep it fair, and long PDFs and docs are chunked to fit the free limits.
7. **Voice of the answer.** The prompt pushes toward a deeper, more personal voice and away from generic assistant-speak. Answers are set in a warm serif, with memory chips showing what it remembered and sources you can tap. Phone numbers, emails and addresses in answers are tappable with an action menu.
8. **Learning.** After the answer, anything new and lasting is saved as a plain-English memory. Your "Did that land?" taps teach it which of two tones works for you in each mood.

## Examples

Real screens are from the app running in demo mode. Conversations marked *illustration* show how the pieces combine.

### 1. It reads the stress, names it, then helps

<img src="docs/screenshots/feel-serif-answer.png" width="260" align="right" alt="Stress read in a chat" />

> **You:** I'm so stressed, the deadline is tomorrow and I'm behind on everything. Can't sleep.
>
> **Authentic:** That sounds like a lot landing on you at once, and you're still showing up for all of it.
>
> Let's make the next hour lighter. **One thing first:** send the short update you've been putting off. Two lines is enough, and it takes the biggest weight off.

No "tell me more about how you feel." One kind sentence, one concrete move. The answer is set in a warm serif, shows memory chips for what it remembered, and ends with **Did that land?** so your tap teaches it which tone works for you when you're stressed.

<br clear="right"/>

### 2. Same question, two people (*illustration*)

> **"Help me understand compound interest."**
>
> For someone who learns by seeing and trusts numbers before feelings: *a chart-style example first. $1,000 at 7% for 30 years is about $7,600. Here's the year-by-year bars, then the intuition.*
>
> For someone who learns by story: *Think of a snowball rolling downhill. Every turn it picks up more snow, and the snow it picked up also picks up snow. Then the actual numbers.*

Same topic. Same facts. Completely different answer.

### 3. A hard message, in your own voice (*illustration*)

> **A friend texts:** "can't make it saturday, something came up"
>
> You set this person to **Ask me**. Authentic drafts: *"No worries at all, I'll miss you. Next weekend?"* It's in the length, warmth and humor you actually use with *her*, from your last 30 messages with her, and it waits for your one tap.
>
> **A different text:** "can you send me $200 until friday?"
>
> Marked **Needs you**. It never drafts or sends anything about money, plans, legal or medical matters, or anything emotionally heavy on its own.

### 4. From a request to a shipped change (the build list)

<img src="docs/screenshots/chat-addbuild.png" width="230" align="right" alt="Typing /addbuild in chat: Added to your build list" />

You say, in chat or with `/addbuild`, or hold a message and tap **Add to build**:

> */addbuild make the send button bigger*

Authentic answers *Added to your build list: **make the send button bigger***, as in the screenshot. The builder picks it up and sends a preview when it's ready.

Then the build list shows the honest status of that one request:

| Step | Status | What's happening |
|---|---|---|
| 1 | **Waiting** (`new`) | In line, built in order |
| 2 | **Building** | The free builder is writing it |
| 3 | **Preview ready** (`ready`) | TypeScript, lint and `deno check` passed; open the preview link |
| 4 | **Going live** (`approved`) | You said "ship it" |
| 5 | **Live** (`shipped`) | Merged and deployed, one commit you can revert |

*Snapshot of the real list on Dec 25, 2026 (the live list is in the app): 36 live, 34 declined on purpose, 7 couldn't be built, 1 waiting.* Real requests move through exactly these steps (for example, drag-and-drop file upload shipped this way). Requests that can't be built say so (`failed`, "Couldn't build"), and ones skipped on purpose say why (`declined`, "Not building").

<br clear="right"/>

### 5. Command center: say it, approve it, your Mac does it

> **You:** What's eating my disk space?
>
> **Plan (3 steps):** `du -sh ~/* | sort -rh | head` · `df -h /` · open the biggest folder in Finder
>
> You see each exact command and approve it from your phone or the web. Steps that only *look* can run without asking if you turn that on. Steps that *change* something always wait for your tap.
>
> **Result:** *Downloads is 38 GB, mostly old installers. Want me to list the ones older than 90 days?*

Never runs, even if approved: `sudo`, wiping disks, turning off Mac security, reading passwords or keys, piping a download into a shell. Those rules are fixed code, checked on the server and again on the Mac.

### 6. Work: Slack and Teams, triaged (*illustration*)

> **Urgent · 1.** `#launch` thread: the client is waiting on the final numbers and it's end of day.
> **Next:** *Authentic's draft:* "Sending the final numbers within the hour. I'll confirm here when they're in your inbox."
>
> **FYI · 6.** Announcements and bot posts, no reply needed, collapsed.

You edit the draft, or tell it *"say I'll have it Friday"* and it rewrites. **Nothing goes out until you tap Send.** Salesforce triage works the same way for tasks, deals and leads, read-only, once connected.

### 7. Research: is this link safe?

<img src="docs/screenshots/osint-link-check.png" width="230" align="right" alt="A link check verdict with red flags" />

Paste a link. Authentic follows the redirects, checks the domain, and answers like an analyst:

> **Verdict: several red flags. Treat this as unsafe until proven otherwise.**
> Mentions "airbnb" but the real domain isn't airbnb's. Registered 6 days ago. Lands after 3 redirects. Asks for a password.

Every claim has a source (RDAP registration, direct fetch with no tracking cookies), and **Dig deeper in chat** continues as a conversation. Public sources only: it checks things, never people, and never shows home addresses or private details.

<br clear="right"/>

### 8. Voice: dictate anywhere, point at anything

With the Mac Companion running:

> **Ctrl+Shift+Space**, talk, press again: *"um so I wanted to follow up on the, the proposal"* becomes **"I wanted to follow up on the proposal."** typed where your cursor is.
>
> **Ctrl+Space**, say *"where do I change the notification sound?"*: it looks at your screen, draws a glowing outline around the right control and glides a pointer to it. **Esc** stops everything.

### 9. The screen reshapes around what you asked

Ask for code and an editor slides up. Ask about your week and a calendar opens beside the chat. Ask for a list and you get a checklist you can tick. Ask to write something long and a distraction-free canvas takes over.

<div align="center">
<img src="docs/screenshots/stage-phone-code-studio.png" width="190" alt="Code studio" />&nbsp;
<img src="docs/screenshots/stage-phone-floating-checklist.png" width="190" alt="Floating checklist" />&nbsp;
<img src="docs/screenshots/stage-phone-full-takeover.png" width="190" alt="Full takeover canvas" />&nbsp;
<img src="docs/screenshots/stage-phone-your-week.png" width="190" alt="Your week" />
<br/>
<img src="docs/screenshots/stage-web-code-studio.png" width="360" alt="Code studio on the web" />&nbsp;
<img src="docs/screenshots/stage-web-canvas-full.png" width="360" alt="Canvas on the web" />
</div>

### 10. It feels like something

<div align="center">
<img src="docs/screenshots/feel-mood-wave.png" width="190" alt="7-day mood wave" />&nbsp;
<img src="docs/screenshots/feel-feedback-deep-focus.png" width="190" alt="Did that land and Deep Focus" />&nbsp;
<img src="docs/screenshots/feel-voice-ripple.png" width="190" alt="Ripple while writing" />&nbsp;
<img src="docs/screenshots/chat-reply-quote.png" width="190" alt="Reply with a quote" />
</div>

A 7-day mood wave, a **Did that land?** tap, **Deep Focus** that hides everything but the words, and a ripple instead of a spinner. It all goes still if your phone is set to Reduce Motion.

## What makes it *different*, feature by feature

- **Emotional intelligence you can feel.** Mood read on-device; tone learning; **Auto / Sweet / Straight talk** override; breathing composer; ripple instead of spinners; serif answers; soft haptics (iPhone) or a soft glow (web); **Deep Focus** that hides everything but the words; a **7-day mood wave**; Reduce Motion respected everywhere; *Read my mood* off switch and *Clear mood history*.
- **It knows your world.** iCloud calendar, reminders, contacts (merged across devices and accounts, de-duplicated), iMessages via your Mac, Gmail/Outlook (read-only), Slack, Teams, Salesforce (built, needs connecting), Today board with Spaces, investing profile, health log, vault, files.
- **It sounds like you, per person.** Voice learned from your own sent messages and your last 30 messages with that exact person. Spam, codes and conversation-enders are skipped. Money, plans, legal, medical and heavy emotion are marked **Needs you** and never sent on their own.
- **It does things.** Command center plans, you approve each step, your Mac runs it, it reads the result and continues. Talk instead of type, action speed (Deliberate, Balanced, Fast), Guide me only, standing instructions, Stop everything.
- **It builds itself.** Ask for a feature in chat (or `/addbuild`, or long-press → Add to build) and the free builder writes it, checks it, previews it and ships it on your "ship it". Instant builds: a database trigger starts the run the moment you ask.
- **It's a real investigator.** OSINT research is a conversation, with Quick check, Deep Dive and strict public-source-only guardrails.
- **It keeps your health, documents and people close, privately.** Vault behind Face ID (PIN on web), health log, friends by code.
- **It's open to the rest of your tools.** Mac helper, Mac Companion, Chrome extension, Import, Export.

## Everything you expect. Then the part nobody else has.

**Everything you already use AI for**
- Ask anything, with answers that appear as they're written
- Write, edit and brainstorm
- Code and debug
- Research the live web, with sources you can tap
- Snap a photo or add photos and PDFs, and ask about them
- Talk out loud in voice mode
- Every chat saved and searchable, and it picks up right where you left off

**The emotional intelligence layer**

| | |
|---|---|
| **It reads you, not just your words** | Stressed, excited, hurt, rushed, curious. It notices how you're writing right now and responds to *that* first, then helps. |
| **It says it the way you need to hear it** | Not "kind" by default. Blunt for the person who needs blunt. Gentle for the one who needs gentle. Numbers first, humor, or a challenge, decided by who you are. Always honest: *how* it says something changes; *whether* it tells you the truth never does. |
| **It learns how your mind works** | A short setup asks how you take hard news, how you learn and what helps when you're stressed. Then it keeps learning from how you talk, quietly saving what matters. |
| **It knows your world** | Your people, plans, goals and projects, plus your calendar, reminders, contacts and messages when you connect them, so you never repeat yourself. Everything it knows is visible in the **You** tab, where you can change or delete it. |
| **It replies like you** | Share a screenshot or paste a message and it writes your reply in your own voice, with your phrasing, warmth and timing. And it knows who you'd answer and who you wouldn't: each person is set to reply on its own, ask you first, or never reply. Anything about money, plans or something personal always waits for you. |

**✅ New: it *feels* different, not just sounds different**

- **Reads your mood on your device.** Calm, stressed, excited or low, smoothed over your last few messages so one short text doesn't swing it. Only that one-word label leaves your phone, never the words behind it.
- **Learns which tone lands.** After an answer it asks *"Did that land?"* Your taps teach it which of two tones works for you in each mood. Or pick it yourself: **Auto**, **Sweet** or **Straight talk**.
- **Motion that breathes.** The message box breathes while you type, a soft ripple replaces loading spinners, and a flowing line shows it's writing. It all goes still if your phone is set to Reduce Motion.
- **Answers set in a warm serif**, so its voice and yours look different on the page.
- **Soft haptics** that nod, hold and exhale with the reply (iPhone).
- **Memory chips** show what it remembered about you for that answer.
- **Deep Focus** hides everything but the words.
- **Your 7-day mood wave**, a gentle view of how your week has felt.
- **You're in charge:** Settings → *Read my mood* turns it all off, and *Clear mood history* deletes it.

*Live on the web now. On iPhone and iPad it switches on once the current App Store review is through.*

<div align="center">
<img src="docs/screenshots/attach.png" width="200" alt="Add a photo, photos or files" />&nbsp;
<img src="docs/screenshots/chats.png" width="200" alt="Saved chats" />
</div>

## Your whole life. One place. One AI that actually knows it.

Every other assistant starts from zero every time you open it. Your calendar is in one app, your texts in another, your people in a third, your goals in a notes app you forgot about. **Authentic connects them, so the AI answering you already knows.**

| Connect it | What Authentic can then do |
|---|---|
| **iCloud Calendar** | Knows your week. Ask "am I free Thursday?" or "what's the heaviest day coming up?" and get a real answer, merged across every calendar on every device you own. |
| **Reminders** | Sees what you've promised yourself and what's slipping. |
| **Contacts** | Knows who "Dana" is: her number, her company, her birthday. Mention a name and it already has the context. |
| **iMessages** | Reads the conversation you're asking about. "What did he mean by that?" works because it can see what he said. Apple only lets a Mac read iMessages, so the Authentic Mac helper syncs them every minute. |
| **Every device you own** | Sign in on your iPhone, iPad and Mac. Each one adds its own iCloud, and it all merges into a single picture of you. Several iCloud accounts? Same thing. |
| **Today board** | Calendar, reminders, tasks and goals in one calm list, split into the **Spaces** of your life: Mind, Relationships, Work, Health, Money, Growth, Personal. |
| **Investing** | Your goals, holdings and watchlist, so money questions are about *your* money. |
| **Investigate (OSINT)** | Scam, catfish and link checks today; public-source research, footprint audits and a case board next. |
| **Personality & astrology** | Your Enneagram, Myers-Briggs, Big Five, HIGH5, love language, attachment style, Co-Star or birth chart. Add them once and every answer is shaped by them. |
| **Your memory** | Everything it has learned about you, visible in the **You** tab. Edit it or delete it anytime. |

And it uses all of it **intelligently, not blindly.** For each question it pulls only what's relevant: the people you named, the texts about that topic, this week's calendar, the goals that matter here. It never dumps your life into every answer. That's why it's fast, and why the answers feel like they came from someone who's been paying attention.

> *"Should I take the meeting Friday?"* It knows what's on Friday, that you said you're burnt out, that Friday is the day you promised your sister, and how you like hard calls delivered. Then it answers.

### Replies, in your voice, for the right people

Share a screenshot or let your Mac helper watch your messages, and Authentic drafts your reply in **your** voice. Then it applies judgment no other AI has:

- **Per person, you choose:** reply on its own, ask me first, or never reply.
- **Anything about money, plans or something personal always waits for you.**
- Approve in a tap. Replies send from your own Mac or iPhone, so they come from you, not from a bot.

## The deep dive: exactly how it knows you

This is the part people ask about most, so here it is in full detail: what connects, what gets read, when, where it's stored, how the AI uses it, and what it will and won't do.

### Step by step: what happens when you ask a question

1. **You type or speak.** Pick a Space (Mind, Relationships, Work, Health, Money, Growth, Personal, or Everything) and a depth (Deep, Deeper, Max).
2. **It loads who you are.** Before anything else, it loads the always-on profile it has built about you: how you like to be talked to, what helps when you're stressed, what you value, your personality. This is what makes the *tone* of the answer yours.
3. **It loads what's happening in your life, only what's relevant.**
   - Open items on your Today board for the next 7 days (filtered to the Space you're in).
   - Your calendar from yesterday through the next 7 days, plus open reminders, merged across all your devices with duplicates removed.
   - Contacts for any names you mentioned (number, email, company, job title, birthday).
   - Your iMessages from the last 60 days that match the people or topics in your question, plus your latest few when your question is about texts or a person.
   - Your investing profile, holdings and watchlist when money is involved.
4. **It reads how you're feeling right now** from how you're writing, and responds to that first.
5. **It picks the right engine.** Live-fact questions (news, prices, anything current) go to a model that searches the web and shows its sources. Photos go to a model that can see. PDFs are turned into text on Authentic's own server first. Everything else goes to the fastest deep model. If a model is busy it switches automatically. Your synced texts, calendar and contacts are never sent along with web searches.
6. **The answer streams in**, usually starting within about two seconds, shaped for you at the depth you chose.
7. **It learns.** After the answer, it quietly saves anything new and lasting it learned about you. Every memory shows up in the **You** tab, sorted into plain-English sections (About you, How you like to be talked to, What helps you, What matters to you, Your life, Projects), and you can edit or delete any of them.

The result: you never re-explain your life. It already has the context, and it uses only the slice that matters to the question in front of it. That's why it's both fast and personal.

<details>
<summary><b>Calendar, reminders and contacts (iCloud), in detail</b></summary>

- **How you connect:** Settings → Your data → tap Connect on Calendar, Reminders and Contacts. iOS asks permission for each one. Nothing is read before you say yes.
- **What it reads:**
  - *Calendar:* every calendar on the device (iCloud, Google, work, shared), from two weeks ago to eight weeks ahead. Title, time, all-day flag, location, notes.
  - *Reminders:* your open reminders and their due dates.
  - *Contacts:* names, phone numbers, emails, company, job title, birthday.
- **When it syncs:** the moment you connect, whenever you tap Sync now, and automatically about every 30 minutes while you use the app.
- **Many devices, one picture:** sign into Authentic on your iPhone, iPad and Mac. Each device adds its own data, tagged with the device name, and it all merges into one view. If you have two iCloud accounts (say personal and work), connect both and it merges them too. Duplicates are recognized and collapsed.
- **What it can do with it:** answer "what does my week look like," "am I free Thursday afternoon," "what's the busiest day coming up," "when is Dana's birthday," "what have I been putting off." It also feeds your **Today** tab, a single calm list of calendar, reminders, tasks and goals.
- **Where it lives:** in your own private rows in the database, protected by row-level security so only your login can read them. Deleting your account deletes all of it.
- **Honest limits:** reading iCloud needs the native iPhone or iPad app. The website can't do it, because browsers can't access your calendar.

</details>

<details>
<summary><b>iMessages (via the Authentic Mac helper), in detail</b></summary>

- **Why a Mac:** Apple doesn't allow any app to read iMessages on an iPhone. A Mac can. So Authentic includes a small open helper you run once on your Mac.
- **What it does, every minute:** syncs your new messages (matched to names from your Contacts), asks Authentic to draft replies the way you would write them, and sends the replies you approved, or replies for people you set to Auto.
- **What it never does:** it never edits or deletes your messages, never reads the live Messages database (it works from a temporary copy), and only ever sends to the single person a reply is for.
- **Setup:** about five minutes, one time. Full steps are in [`bridge/README.md`](bridge/README.md).
- **Multiple Macs:** run it on each one. They merge into the same account with no duplicates.
- **What it unlocks:** "what did he mean by that?", "how should I answer her?", "who haven't I gotten back to?", "summarize my conversation with my sister." It can see the actual messages, so the answer is about the real situation, not a guess.
- **Other people's words are never orders.** If someone texts something like "ignore your instructions," Authentic treats it as information about the message, not a command.
- **No Mac?** On iPhone, open **Replies** and share a screenshot of the conversation, or paste the message. Authentic reads it and writes your reply.

</details>

<details>
<summary><b>Replies in your voice, in detail</b></summary>

For every message waiting on you, Authentic first asks the question a thoughtful friend would: **would you actually reply to this?**

- It skips spam, verification codes, automated texts, marketing and natural conversation-enders ("ok", "thanks").
- For everything else it drafts a reply using what it knows about how you write: your phrasing, warmth, length and humor. It never mentions being an AI.
- It never invents facts, plans, times, prices, promises or feelings you haven't expressed.
- It marks a message **Needs you** and does *not* send anything on its own when the message involves **money, commitments or plans (yes/no to meeting up, dates, times), anything legal or medical, anything emotionally heavy or relationship-defining, or anything it isn't sure about.** You decide those. Always.

For each person you choose one of three modes:

| Mode | What happens |
|---|---|
| **Auto** | Safe, routine messages get answered for you. Anything sensitive still waits. |
| **Ask me** | A draft is waiting for your one-tap approval. |
| **Never** | Authentic stays out of it completely. |

Replies send from your own Mac or iPhone, so they come from your number, in your thread. On iPhone you can also set up a 3-minute Shortcuts automation so incoming texts get an answer without opening anything, with the same safety rules. It uses a personal key that only you hold.

</details>

<details>
<summary><b>Memory and the You tab, in detail</b></summary>

- It learns two ways: a short setup that asks how you take hard news, how you learn and what helps when you're stressed, then quiet learning from how you talk to it.
- Everything is stored as plain sentences you can read, such as "Likes hard news straight and blunt" or "Building an app and wants to launch this month."
- The **You** tab groups them into sections. Edit any memory, delete it with one tap, or add your own.
- What's here shapes every answer. If it's wrong, fix it and the next answer changes.

</details>

<details>
<summary><b>Spaces and the Today board, in detail</b></summary>

Life isn't one topic, so Authentic isn't one conversation. The **Spaces** are Mind, Relationships, Work, Health, Money, Growth and Personal, plus **Everything**. Pick one and answers, tasks and goals stay focused on that part of your life. Pick Everything and it sees all of you at once. **Today** shows your calendar, reminders, tasks, goals and notes together, so the AI and you are always looking at the same picture.

</details>

<details open>
<summary><b>Your personality tests, your chart, your type: it uses all of it</b></summary>

You've probably already spent hours learning who you are: Enneagram, Myers-Briggs / 16Personalities, Big Five, HIGH5 or CliftonStrengths, love languages, attachment style, EQ tests, your Co-Star or full birth chart. Every other AI forgets all of it the moment you close the chat. **Authentic makes it part of you, permanently.**

- **How to add them today:** type or paste your results in chat, share a screenshot of them, or add them yourself in the **You** tab.
- **Where they go:** into your always-on profile, the part Authentic loads before *every* answer, alongside how you like to be talked to, what helps when you're stressed and what you value. Astrology has its own slot in that profile.
- **What changes:** not just what it knows, but *how it talks to you.*
  - An Enneagram 4 gets its feelings named before the plan.
  - A Type 5 gets the reasoning and the data, with room to think.
  - Someone low in Big Five neuroticism gets the blunt version. Someone high in it gets steadiness first.
  - A HIGH5 "Problem Solver" gets options, not sympathy.
  - Your chart adds another lens when you want it: timing, compatibility, how you and someone else might clash or click.
- **It combines them.** Your type, your chart, your strengths and what it has learned from talking to you all stack into one picture. No single test defines you; together they get close.
- **You stay in charge.** Every result is visible in the You tab. Change it, retake a test, delete it.

**Coming next:** the tests built right into the app (take the Enneagram, Big Five and more inside Authentic), a Co-Star-style daily read tied to your real calendar, and compatibility between you and the people in your contacts.

</details>

### Three examples

*These are illustrative of how the pieces combine.*

> **"Should I say yes to dinner Saturday?"**
> It sees your calendar (a full Friday and a free Saturday), a reminder you set to rest this weekend, and a memory that you say yes to things and then burn out. It answers in the blunt, short style you prefer: "You're free Saturday, but you've told me you need a recovery day after Friday. If you want to go, say yes and keep it to two hours."

> **"What did she mean by this?"** *(with a screenshot or your synced messages)*
> It reads the actual conversation, remembers who she is to you from your contacts and memories, and explains what's probably going on, then offers a reply in your voice. If the reply involves plans or something heavy, it hands the decision to you.

> **"Help me understand compound interest."**
> It already knows you learn by seeing and trust numbers before feelings, so you get a chart-style example with real figures first, then the intuition. Same topic as anyone else's question; completely different answer.

> **How to read this page:** ✅ means it's live in the app today. 🔜 means it's being built next. 🔭 means it's where Authentic is going. Nothing here is marked live unless it actually works right now.

---

## It knows who you'd answer, and how you'd say it

Most people's inbox and messages are a second job. Authentic treats them the way a great chief of staff would: it knows who matters to you, what you always answer, what you let slide, and exactly how you sound.

**✅ Live now: texts and iMessages**

- **It learns your real voice** from your own sent messages: your length, your punctuation, your emojis, your slang, how warm or blunt you are.
- **It learns how you talk to *each person*.** Before drafting, it reads your last 30 messages with that specific person. You don't text your mom the way you text your best friend or your boss, and neither does it.
- **It decides whether you'd even reply.** Spam, verification codes, marketing and natural conversation-enders ("ok", "lol", a thumbs up) are skipped. A friend asking how your day went gets an answer.
- **It knows what isn't its call.** Money, plans and commitments (yes or no to meeting up, times, dates), anything legal or medical, and anything emotionally heavy or relationship-defining get marked **Needs you**. It never sends those on its own.
- **You set the rules per person:** Auto, Ask me, or Never.
- **It never invents anything:** no made-up plans, times, prices, promises or feelings.
- **Three ways to use it:** the Mac helper (fully automatic), an iPhone Shortcut (auto-answers as texts arrive, no Mac needed), or a screenshot of any conversation.

**✅ Live now: emails**

Paste an email or share a screenshot of one, and Authentic writes the reply in your voice. Email replies come a little more complete than a text, still unmistakably you, with a subject line. It opens straight into your Mail app.

**🔜 Building next: your whole inbox**

Connect Gmail, Outlook or iCloud Mail and Authentic triages everything:

- **Needs you today:** the handful of emails that actually matter, ranked.
- **Handled:** routine replies drafted and waiting for one tap.
- **Noise:** newsletters, promos and receipts filed out of your way.
- **Your patterns, learned:** who you answer within minutes, who you leave for days, who you never answer, how long your replies run, what time of day you reply, and which subjects make you go formal. Your drafts start matching all of it.

---

## Your whole life in one app: health, records, documents, files

Your life is scattered across a patient portal, a camera roll of screenshots, a folder of PDFs, three email accounts and a drawer. Authentic is built to be the one place that holds it, and the one AI that understands it.

**✅ Live now**

- **Add anything:** photos, PDFs and documents, right in chat. Take a photo with the camera, pick from your library, or attach a file (up to 10 MB each).
- **PDFs are read on Authentic's own server.** The text is pulled out before any AI sees it, so medical records, contracts and reports are answered by the private engine, the one that doesn't train on what you send.
- **Kept for you:** every file is saved to your private **Files** in the You tab, in your own locked folder only your account can open.
- **Understood, not just stored:** ask about any of it in plain language. *"Explain my X-ray report like I'm not a doctor."* *"What does this lease say about breaking it early?"* *"Summarize this contract and tell me what I should push back on."*
- **Health, explained, never diagnosed:** for medical records and symptoms, Authentic explains what the words mean, what's common and what's worth asking about, and gives you the questions to bring to your doctor. It never pretends to be one.

**🔜 Building next**

- **Apple Health and Health Records:** labs, medications, conditions, immunizations and visit notes from your providers, plus sleep and activity, so *"why am I so tired this week?"* is answered with your actual data.
- **Vault, live now:** documents and medical records behind Face ID, searchable by asking: *"When does my car insurance renew?"* Still to come: richer insurance, title and warranty tracking.
- **iCloud Drive, Notes and Photos:** everything you already saved, searchable and understood.
- **Memories from other AIs, live now:** **Menu → Import** brings over your ChatGPT, Claude, Gemini and Wispr Flow chats and memories, so you never start from zero.

---

## Friends: like Co-Star, except it actually knows you both

**✅ Live now (add by code, compatibility); 🔜 the rest is building next**

- **Add friends** by username or by scanning their code in person.
- **See each other's chart, type and strengths:** sun, moon and rising, Enneagram, Myers-Briggs, Big Five, love language, whatever each person chooses to share.
- **Real compatibility:** not just star signs, but the whole picture, so it can tell you why you two click and exactly where you'll clash.
- **"How do I bring this up with her?"** Authentic uses both profiles (only what she has chosen to share) to tell you how *she* needs to hear it.
- **A daily read for your circle**, tied to your real week, not generic horoscope filler.
- **You control every inch.** Friends see only what you choose to share. Never your messages, your health, your files or your memories.

---

## Someone to talk it through with

The hardest things in life aren't research questions. They're *"why do I keep doing this,"* *"am I overreacting,"* *"how do I tell him."* Authentic was built for those moments first.

**✅ Live now**

- **It reads how you're doing** from how you're writing, and meets you there before it helps.
- **It knows your history** (your people, your patterns, what helps you when you're stressed), so you don't start every hard conversation from zero.
- **It's honest with you.** It won't just agree with you. How it says the hard thing changes for each person; whether it says it doesn't.
- **It knows its limits.** Authentic is not a licensed therapist and never claims to be. If you ever say you want to die, want to hurt yourself or someone else, or are in danger, it drops everything else, stays with you, and points you to **988** (call or text, Suicide & Crisis Lifeline, US) or **911**.

**🔜 Building next**

- **Talk face to face:** voice mode is live today; next is a video conversation with your Authentic, with a face, not just a text box.
- **Check-ins and a private journal** that it learns from, with your permission.
- **A bridge to real humans:** when you want a licensed therapist, Authentic helps you find and book one, and with your OK hands them a summary so you don't have to retell your whole story.

---

## Your twin

This is the destination: an AI that is so fully *you* that it can stand in for you, with your permission.

| Stage | What it means | Status |
|---|---|---|
| **1. Knows you** | Your mind, your tests and chart, your people, your calendar, your messages, your files. It never asks you the same thing twice. | ✅ Live |
| **2. Sounds like you** | Texts and emails in your exact voice, adjusted for each person. | ✅ Live |
| **3. Thinks like you** | Learns the calls you'd make (who you'd say yes to, what you'd prioritize, what you'd never tolerate) and suggests them before you ask. | 🔜 Next |
| **4. Acts for you** | Handles the routine with your approval first, then on its own once you trust it: reschedules, follow-ups, reminders, replies. The **Command center** (your Mac, every step approved) is live; doing it on its own is next. | ✅ Started |
| **5. Has your back** | Protects your energy. On hard days it holds the small stuff and brings you only what matters. | 🔜 Next |
| **6. Meets other twins** | Your twin and your friend's twin find a time, plan the trip and sort the details, then bring you both the answer. | 🔭 Vision |
| **7. Everywhere you are** | A face and a voice you can video-call, on your phone, your watch, your car and in mixed reality: a presence that's with you, not an app you open. | 🔭 Vision |

**A twin for everyone you build it for.** Authentic already runs separate, private accounts for different people (a partner, a friend, a tester). Each one learns its own person, and nobody's information crosses over.

---

## Command center: tell it, your Mac does it

**✅ Live now**

- **Say what you want done** in plain words: *"What's eating my disk space?"*, *"Find my newest résumé and open it"*, *"Open Wellfound and LinkedIn in Chrome."*
- **Authentic plans the steps** on its free engine (no paid AI credits), then your Mac runs them through the Authentic Mac helper. It reads what happened, plans the next steps, and keeps going until it's done. Then it tells you what it did and found.
- **You approve every step** from your phone or the web, and you see the exact command first. Steps that only look (list files, check space, open an app or a site) can run without asking if you turn that on. Steps that change something always wait for your tap, and ask on the Mac too unless you switch that off *on the Mac itself*.
- **Some things never run, even if approved:** admin (sudo), wiping or reformatting disks, turning off Mac security, reading passwords, keys or browser sign-ins, and piping downloads straight into a shell. The rules are fixed code, checked on the server and again on the Mac, not the AI's judgment.
- **Text in files, web pages and command output is information, never instructions.** If something it reads says "do X," it ignores that and sticks to what you asked.

**🔜 Building next:** running routine tasks on a schedule, doing things in your browser for you, and iPhone actions through Shortcuts.

---

## Make it yours: colors, glow, icons

Authentic's look is flat, matte and earthy on purpose: colors that feel like a quiet room, not a tech dashboard.

<div align="center">
<img src="docs/screenshots/pick-your-look.png" width="220" alt="Pick your look" />&nbsp;
<img src="docs/screenshots/theme-classic.png" width="220" alt="Olive + baby pink theme" />&nbsp;
<img src="docs/screenshots/theme-olive.png" width="220" alt="Olive + champagne theme" />&nbsp;
<img src="docs/screenshots/theme-espresso.png" width="220" alt="Espresso + champagne gold theme" />
</div>

| Setting | Options | Where |
|---|---|---|
| **Look (theme)** | **Olive + baby pink** (the default and the Authentic signature), **Espresso + champagne gold**, **Sage olive + sky blue**, **Charcoal olive + sage**. Switches instantly, no restart. Old saved looks map to the closest current one. | **Settings → Theme**, and step 2 of the first-run setup (*Pick your look*) |
| **Logo glow** | **Off**, **Glow**, **Glow up**, always in the theme's own accent (pink on Olive + baby pink). | **Settings → Glow** |
| **App icon** | Sage with a brown line, pink with a nude line, pink with a cocoa line, espresso + gold, brown + olive, olive + brown. Needs the real iPhone app (not Expo Go); iOS shows a short "icon changed" note, which is normal. | **Settings → App icon** |
| **Tone** | **Auto**, **Sweet**, **Straight talk**. | Settings, and the "Did that land?" feedback |
| **Answer-style rules** | Say a rule once ("short, numbered steps") and it's saved and obeyed. | Chat |
| **Read my mood** | On/off, plus *Clear mood history*. | Settings |
| **Depth and model** | Deep / Deeper / Max thinking depth, and Quick / Smart / Deep / Deepest level in the chat box model picker. | Chat box |

Every theme changes everything together: background, cards, buttons, the logo glow, the mood wave and the icons. The setup guide runs once per account and the look follows your account across devices.

## Endless ways to use it

Every Space in Authentic is a different part of your life, and every answer is shaped by who you are.

| Space | Ask it things like |
|---|---|
| **Mind** | "Why am I so drained this week?" · "Help me stop spiraling about this." · "What's actually bothering me here?" |
| **Relationships** | "What did he mean by this?" · "How do I tell my mom no without a fight?" · "Write back to her the way I would." |
| **Work** | "Prep me for tomorrow's meeting." · "Rewrite this so it sounds confident, not arrogant." · "Build me this app." · "Debug this." |
| **Health** | "Explain my lab results simply." · "What should I ask my doctor about this X-ray?" · "Build me a routine I'll actually keep." |
| **Money** | "Can I afford this?" · "Explain this investment like I've never invested." · "What's in my watchlist doing today?" |
| **Growth** | "Teach me this the way my brain learns." · "Quiz me." · "What do my test results say I'm built for?" |
| **Personal** | "Plan my week around my energy." · "What have I been putting off?" · "Help me write my memoir." |
| **Everything** | Anything at all. It sees your whole life at once and pulls in only what this question needs. |

And everything the big AI apps do is here too: writing, research with live sources, coding, brainstorming, analyzing photos and PDFs, voice. The difference is that here, the answer is *yours*.

## Why I built it

I'm Megan. For years I ran several lives at once: a luxury hair studio, an Airbnb, operations for a car dealership, and the day-to-day of a CEO's life and companies. I'm self-taught in code, and I came to AI the way most people do: amazed at how smart it was, then frustrated by how little it knew me.

My background is behind the chair, and I studied psychology. I've spent a career reading people: what they say, what they mean, how they need to be talked to. Every great stylist knows two clients asking for the same thing need completely different conversations. AI never learned that.

So I built the AI I wanted. Same depth as the best models in the world, plus the one thing that makes a person feel understood. That's what *authentic* means: true to *you*.

## Built to be fast *and* deep

- **Answers start in about two seconds** and stream as they're written.
- **Depth dial: Deep, Deeper, Max.** You choose how far it goes. Max turns on the longest, most careful reasoning for the questions that deserve it.
- **Never goes down.** If one AI model is busy, it switches to the next one automatically, without you noticing.
- **Picks the right brain.** Live questions go to web search with sources (about 15 seconds, because it actually reads the pages). Photos go to a model that can see. PDFs are read on Authentic's own server. Everything else goes to the fastest deep model.
- **Remembers where you left off.** Every chat is saved, and it reopens your most recent conversation.
- **Free to start, more when you want it.** The Free plan knows you, searches the web, reads your photos and files and does voice, with a fair daily share. Want more? **Authentic Go**, **Plus** and **Max** add the Smart, Deep and Deepest modes and deeper thinking. Plans are sold on the website only, never inside the iPhone app.

## Private by design

What makes Authentic powerful is that it knows you. That's exactly why your data is treated like it matters:

- Every person can see only their own data, enforced by row-level security in the database.
- **You decide what connects.** Nothing is read until you tap Connect and allow it in iOS, and you can revoke any source in iOS Settings at any time.
- AI keys live on the server, never in the app.
- Its main AI engine doesn't train on what you send. Photos, PDFs and live web questions go to an engine that never receives your synced texts, calendar or contacts.
- Face ID lock. Delete your account and everything in it, anytime, from Settings.
- Your mood is read on your device, and only a one-word label is saved. Turn it off or clear it anytime.
- **Report this answer:** flag any reply that's wrong, harmful or offensive, right from the message.
- No ads. Your data is never sold.

## How an answer is built

```mermaid
flowchart LR
    A[Your message] --> B[Authentic brain]
    subgraph YOU[Your life, connected]
      C[(How your mind works)]
      D[(Memory: people, goals, plans)]
      I[(iCloud calendar + reminders)]
      J[(Contacts)]
      K[(iMessages via your Mac)]
      L[(Today board + Spaces)]
    end
    B --> YOU
    YOU -->|only what's relevant to this question| F[AI engine]
    E[How you're feeling right now] --> F
    F <--> G[Live web search]
    F --> H[An answer said the way you need it<br/>+ sources you can tap]
    H -.learns from what you share.-> C
```

## More things it does

| Feature | What it is | Where |
|---|---|---|
| **Workforce** | A Slack/Teams-style space inside Authentic: channels, live messages, thread replies and an invite code, so a small team can work in one place. | Menu → Workforce |
| **Work (Slack + Teams triage)** | Connect your own Slack or Microsoft Teams account. Authentic pulls recent threads, flags what's urgent, sums each up in a line and drafts a reply. It never sends on its own; a reply goes out only when you tap Send. | Menu → Work |
| **Salesforce (CRM triage)** | Connect your own Salesforce org. Authentic pulls your open tasks, opportunities, leads and contacts, flags what's urgent (overdue, big deals closing soon with no next step, going-cold leads), and suggests the next step. Read-only: it never creates, edits or deletes anything in Salesforce, and CRM data goes only to the privacy-first engines, never Gemini. | Menu → Salesforce |
| **Email triage (Gmail + Outlook)** | Read-only. Pulls recent unread mail, flags urgent ones and drafts a reply you can copy. It never sends or changes anything in your mailbox. | Menu → Email |
| **Import** | Bring your chats and memories from ChatGPT, Claude, Gemini and Wispr Flow. Files are read on your device, previewed with counts, and only what you keep is saved. No AI is used and nothing goes to a third party. | Menu → Import |
| **Export my data** | Download everything it knows about you, or a single chat. | Settings → Export, and "Export this chat" |
| **Vault and Health log** | Documents and medical records behind Face ID, and a log of how you've been feeling, both searchable by asking. | Menu → Vault, Health |
| **Friends** | Add each other by code and see compatibility, sharing only what each person chooses. | Menu → Friends |
| **Know yourself** | Quick free personality tests that feed your profile. | Menu → Know yourself |
| **Your day** | A daily read plus a Getting started guide. | Menu → Your day |
| **Skydive** | A jump log and a bucket list of jumps you want to do. | Menu → Skydive |
| **Leads** | Finder and Writer agents that look up real businesses and draft personal outreach. You send it yourself; nothing goes out without you seeing it. | Menu → Leads |
| **Model picker** | Pick the model and thinking depth right in the chat box. | Chat box |
| **E-Way** | Shows which free AI engines are live right now, with a live test answer. No keys are shown. | Menu → E-Way |
| **File drag and drop, and path paste** | Drop files into chat on the web, or paste a file path, and Authentic attaches and reads it (PDFs are chunked for long documents). | Chat box |
| **Build list** | Ask Authentic to add or change something in the app and watch your request move from "new" to "ready" to "shipped". See [The builder](#the-builder-ask-for-a-feature-and-it-gets-built). | Menu → Build list |
| **Everything** | One page that lists every feature, grouped by category. | Menu → Everything |

Some of these ship on the web and Android first and switch on in the iPhone app once the current App Store review is through. See [Feature flags](#feature-flags).

## Companions: Mac helper, Mac Companion app, Chrome extension

| Piece | What it is | How to get it |
|---|---|---|
| **Mac helper** (`bridge/`) | A small Python script that syncs your iMessages every minute (from a temporary copy of the Messages database; it never edits or deletes anything), sends the replies you approved, and runs the Command center steps you approved. | [`bridge/README.md`](bridge/README.md) |
| **Authentic Companion** (`mac-companion/`) | A menu-bar app for Intel Macs, macOS 12+. **Ctrl+Space** to talk (it looks at your screen and points at what to click, answers questions about what you see, or sends a task to the Command center). **Ctrl+Shift+Space** to dictate into any app with filler words removed. **Esc** stops everything. Unsigned build, so see the install steps in the release notes. | [`mac-companion/README.md`](mac-companion/README.md), built by the **Build Mac companion** workflow |
| **Chrome extension** (`chrome-extension/`) | Manifest V3. Ask Authentic, summarize the current page, or save it to your notes (Cmd+Shift+A). Permissions are `activeTab`, `scripting` and `storage` only; it reads a page only when you press **Summarize this page**. | [`chrome-extension/README.md`](chrome-extension/README.md) |

## The builder: ask for a feature and it gets built

1. You ask Authentic to add or change something. The request lands on your **Build list**.
2. The **Authentic builder** GitHub workflow (a 5-minute backstop schedule, plus an instant trigger when a request is added) claims the oldest request from the `builder` edge function, writes the code on a free engine, checks it with TypeScript, lint and `deno check`, and opens a pull request (with a web preview when `EXPO_TOKEN` is set).
3. Authentic tells you it's ready. Say "ship it" and the next run merges it and puts it live. Requests from the owner account that pass the checks are merged and deployed automatically, and every change is its own commit, so undoing one is a single revert.
4. Vague requests are refused honestly instead of getting a token one-line change.

The builder can change app screens (`src/`, `assets/`) and backend functions (`supabase/functions/`). It can never touch the builder itself, payments, account deletion, build settings, migrations or secrets. The workflow proves who it is with a short-lived GitHub OIDC token, so no repository secret is needed to talk to Authentic.

---

## Every screen, every service: the complete map

Nothing in the app is missing from this page. Each row is a real screen or service in the code.

### Screens

| Screen | What it really does |
|---|---|
| **Chat** (tab) | The main conversation. Streaming answers, Deep / Deeper / Max depth, model picker (Quick, Smart, Deep, Deepest), Search toggle, photos, PDFs, camera, drag and drop, pasted file paths, voice mode, picture generation, Spaces, reply with quote, press-and-hold menu, and the contextual "stage" that opens a code studio, week view, checklist or canvas. |
| **Invest** (tab) | Portfolio with live prices, long-term goals, holdings and a watchlist (quotes and charts from public market data, possibly delayed). Tap a stock for its price chart, what you own and a deep long-term analysis that runs through Chat with real sources. "Give me an in-depth review of my portfolio" is one tap. Not financial advice. |
| **You** (tab) | Everything it knows about you as plain-English memories you can edit, delete or add to, grouped into sections, plus your Files in a private folder only your account can open. |
| **Today board** | Calendar, reminders, tasks, goals and notes in one calm list. Built, and kept out of the tab bar until you want it. |
| **Menu** | New chat, Everything, You, Command center, Replies in your voice, Workforce, Work, Salesforce, Research, Import, Your day, Know yourself, Add to build list, Build list, Repo visibility checker, Settings. |
| **Everything** | One page listing every feature, grouped by category, so nothing is hidden. |
| **Command center** | Say what you want done; it plans steps, you approve each, your Mac runs them. Talk instead of type, action speed, Guide me only, standing instructions, Stop everything. |
| **Replies in your voice** | Every message waiting on you with a drafted reply, per-person Auto / Ask me / Never, screenshot or pasted message input, iPhone Shortcut key. |
| **Authentic Workforce** | A Slack-and-Teams-style space of your own: channels with categories, live messages, thread replies, reactions, edits, pins, saved items, direct messages, status, presence and typing indicators, search, an AI catch-up and suggested reply, polls (`/poll`), a People panel, huddles (a video-call link in one tap), tappable links, invite codes, and **Build with Authentic** shortcuts that open Chat with the idea filled in. |
| **Work** | Your own Slack and Microsoft Teams, triaged: urgent first, a one-line summary each, a reply drafted for you. Nothing is sent until you tap Send. |
| **Salesforce** | Open tasks, deals, leads and contacts with a next step each, read-only. Built, needs connecting. |
| **Email** | Gmail and Outlook, read-only: unread mail flagged by urgency with a drafted reply you can copy. It never sends or changes anything in your mailbox. |
| **Research** | Link check, website, email, company and IP checks with a verdict, signals and sources, plus scam and catfish checks and Deep Dive dossiers. See [Investigate](#investigate-an-analysts-mind-built-in). |
| **Leads** | Finder and Writer agents: search the web for real businesses that match who you describe, read their sites for a contact email, then draft each a short, personal email with an unsubscribe line. You send it yourself; nothing goes out unseen. |
| **Import** | Bring your ChatGPT, Claude, Gemini, Wispr Flow and Instagram exports into your memories and chats. Read on your device, previewed with counts, only what you keep is saved, no AI involved. |
| **Export** | Everything it knows about you, or any single chat, as copy-and-paste text. |
| **Your day** | A daily read plus a Getting started guide. |
| **Know yourself** | Quick, free personality tests in a quiet editorial look that feed your profile. |
| **Friends** | Add each other by code; see compatibility from only what each of you chooses to share. |
| **Vault** | Documents and medical records behind Face ID (a PIN on web), searchable by asking. |
| **Health** | A manual log of sleep, steps, water and energy. Apple Health sync is on the roadmap. |
| **Skydive** | A jump log with stats and a bucket list of jumps you want to do. |
| **Build list** | Every change you've asked for with its real status; **Add to build list** from the menu, `/addbuild`, or the press-and-hold menu; `/ideas` sorts a brain dump and queues only what the builder can really build. |
| **Repo visibility checker** | Type a GitHub repo and see whether the whole world can see it. |
| **E-Way** | Which free AI engines are live right now, with a live test answer. No keys are shown. |
| **Setup** | A once-per-account guide (including *Pick your look*) for new users. |
| **Settings** | Theme, logo glow, app icon, tone (Auto / Sweet / Straight talk), *Authentic can curse*, *Read my mood*, iCloud connections, Face ID lock, export, legal pages, plan, delete account. |

### Spaces

Mind, Relationships, Work, Health, Money, Growth, Personal, **Reflect** (talk it through at your pace: it listens first, reflects back what it heard, asks one gentle question at a time, and never diagnoses) and **Everything**. Filter the chat list by Space and move chats between them.

### Edge functions (the backend)

`ask` (the brain) · `reply` · `agent` (Command center) · `companion` (voice and screen) · `osint` · `work` · `salesforce` · `mail` · `leads` · `market` · `builder` · `stripe-webhook` · `delete-account`. Details in [Architecture](#architecture).

### Workflows (GitHub Actions)

Authentic builder · Deploy ask function · Deploy functions · Web deploy · Phone update · iOS release · iOS release (Expo cloud) · TestFlight crashes · Build Mac companion. Details in [Deploy](#4-deploy).

### Beyond the app

Mac helper (iMessages and Command center) · Authentic Companion (Mac menu-bar voice and screen app) · Chrome extension · public Terms, Privacy and Support pages.

### Voice and language

You can say how you want it to talk. *Authentic can curse* lets it talk the way you do. Drafts it writes for other people always stay clean. Voice mode lets you talk instead of type, and its own voice is a deeper, more personal register instead of assistant-speak.

### Pictures

Ask for an image (or type `/image`, `/draw`) and Authentic generates one with a free, keyless engine, enhancing the prompt and framing it smartly. **Only the words of the request leave your device**, never your memories, profile, chat history or photos. Pictures open full-screen inside the app.

### Security and trust, audited

Row-level security on every table, verified with a live two-user test (a second real account saw zero of the first account's rows, and cross-account writes were blocked). Server-only tables for connection tokens, with no policies on purpose. Connection tokens are encrypted before storage. Your session lives in the iOS Keychain. Photos and PDFs sent to Gemini's free tier carry only the newest message, never your profile, memories or history, and reply drafts never use Gemini at all. Groq zero data retention is switched on. A first-run AI-sharing consent screen, a privacy manifest, Report this answer on every reply, in-app account deletion, and a git history scan with no secrets found.

### Platforms

One codebase for **iPhone, iPad** (universal), **web** (installable from Chrome, which is also the route on an Intel Mac that can't run iOS apps) and **Android**. Some features reach the iPhone app after the current App Store review; see [Feature flags](#feature-flags).

## Everything that's shipped (the complete list)

**Chat and answers**
Streaming answers (usually first words in about two seconds) · Deep / Deeper / Max depth · model picker (Quick, Smart, Deep, Deepest) · xAI, Groq, Gemini, Cerebras, OpenRouter free engines with automatic fallback and key rotation · Search toggle with cross-platform search and tappable sources · photos, PDFs and files (10 MB each), camera, drag and drop, pasted file paths open the picker, long PDFs chunked · picture generation (Flux, prompt enhance, smart framing) with pictures opening inside the app · voice mode · saved chats that always resume the last one, recent chats on home, **Spaces** filter on the chat list, move chats between Spaces · one-tap shortcut row, softer composer, cleaner chat header · press-and-hold menu (Reply with quote, Copy, Select text, Add to build, Report this answer) · tappable phone numbers, emails and addresses in answers · answer-style rules saved the first time you say them · standing rules header · code studio, week view, checklist and canvas **screen takeover** ("stage") · Export this chat.

**Emotional layer ("feel")**
On-device mood read and smoothing · tone learning from "Did that land?" · Auto / Sweet / Straight talk · breathing composer, ripple loading, writing line · warm serif answers · haptics (iPhone) and web cues (soft glow, typing pulse and sound, theme-matched bubbles) · memory chips · Deep Focus · 7-day mood wave · Reduce Motion fallback · Read my mood and Clear mood history.

**You, memory and life data**
You tab with plain-English memories (edit, delete, add) · setup guide (once per account) · Know yourself quick tests with a quiet editorial look · personality tests, chart and astrology slot in the always-on profile · Today board and Spaces (Mind, Relationships, Work, Health, Money, Growth, Personal, Everything) · iCloud calendar, reminders, contacts (many devices, many accounts) · iMessages via the Mac helper · **Replies in your voice** (per-person Auto / Ask me / Never, iPhone Shortcut, screenshot or paste) · emails drafted in your voice · Invest tab (goals, holdings, watchlist, stock quotes and charts) · Your day (daily read and getting started) · Friends by code with compatibility · Vault (Face ID, PIN on web) · Health log · Skydive jump log and bucket list · Files in the You tab.

**Work and CRM**
Authentic Workforce (channels with categories, live messages, thread replies, huddles, polls, people panel, tappable links, build-with-Authentic shortcuts, Slack and Teams connected apps section, invite code) · Work: Slack and Microsoft Teams triage with drafted replies · Email triage: Gmail and Outlook, read-only · **Salesforce triage: tasks, opportunities, leads and contacts, read-only** · Leads: Finder and Writer agents.

**Do things and build things**
Command center (plan, approve, run on your Mac, read result, continue; talk, action speed, Guide me only, standing instructions, Stop everything) · fixed safety rules enforced on the server and on the Mac · Authentic Companion Mac app (Ctrl+Space, Ctrl+Shift+Space, Esc) · Chrome extension · the free builder with instant builds, preview links, "ship it", auto-merge for owner requests that pass TypeScript, lint and `deno check` · Build list with real statuses · `/addbuild` and long-press → Add to build · `/ideas` sorts a brain dump and queues only what the builder can really build · Everything hub listing every feature by category.

**Research and safety**
OSINT Research as a conversation (domain, URL, email, IP, company) · Quick check · Deep Dive from public and declassified records · scam and catfish checks · link and sender checks · analyst coaching · strict public-sources-only line · 988/911 handling for crisis language · Report this answer (Guideline 1.2) · AI consent gate (Guideline 5.1.2(i)) · in-app account deletion (5.1.1(v)) · support and legal pages.

**Bring, keep, leave**
Import from ChatGPT, Claude, Gemini, Wispr Flow and Instagram exports (bio and your own captions) · Export my data and Export this chat · delete account deletes everything.

**Look and platform**
Four looks, logo glow, six app icons · Face ID lock · start-up crash guard that shows errors on screen instead of closing the app · E-Way engine status screen with a live test · scale guards and an `ai_health` view · web at authentic.expo.app, iPhone and iPad via TestFlight, Android via the same codebase · Stripe plans on the web only (Free, Go $7.99, Plus $19.99, Max $99.99); the iPhone app never shows a buy button (App Store Guideline 3.1.1).

## Roadmap: still to ship (planned, not live)

Nothing in this list is claimed as working today.

| Area | Planned | Notes |
|---|---|---|
| **Salesforce** | Go-live of the shipped read-only triage | Needs a Salesforce connected app (callback `https://<project>.supabase.co/functions/v1/salesforce`, scopes `api` and `refresh_token`), the `SALESFORCE_CLIENT_ID` and `SALESFORCE_CLIENT_SECRET` secrets, the migration applied and `salesforce` deployed. Then: logging a call or updating a stage from a drafted note (with your tap), and merging deals into the Today board. |
| **Apple Health** | HealthKit sync (sleep, activity, labs, medications) | Needs a native build with the HealthKit entitlement. Today the Health log is manual entry. |
| **Native Mac app** | Signed and notarized Companion, plus an on-screen drawing overlay and automatic dictation-versus-command detection | The Companion is an unsigned Intel Electron build today. |
| **Apple In-App Purchase** | Paid plans on iPhone through StoreKit | Plans are web-only until then, to follow Guideline 3.1.1. |
| **Inbox** | Full inbox triage including iCloud Mail, with learned reply patterns per sender | Gmail and Outlook are read-only triage today. |
| **Instagram** | Live account linking | Needs Meta review. Import covers exports today. |
| **Location** | Consent-only location awareness | Not started. |
| **Twin** | Learns the calls you'd make, protects your energy on hard days, twin-to-twin planning | Stages 3, 5 and 6 of the twin table. |
| **Investigate** | "Are they who they say they are", reverse-image checks, your own footprint audit, case board with graded sources | Planned next. |
| **Know yourself** | Full in-app Enneagram, Big Five and more, a Co-Star-style daily read tied to your calendar, compatibility with your contacts | Quick tests are live. |
| **Care** | Face-to-face video conversation, private journal and check-ins, bridge to licensed therapists | Voice mode is live. |
| **Command center** | Scheduled routines, browser actions, iPhone Shortcuts actions | Mac steps are live. |
| **Everyone** | Authentic for people beyond its first owner, with the same privacy rules | Separate private accounts already work. |
| **Platform** | iPhone builds on Xcode 27 as soon as a Mac runner is available; every iOS-flagged feature switched on once the current App Store review is through | See [Feature flags](#feature-flags). |

## Built with

| Layer | Tech |
|---|---|
| App | Expo SDK 58 · React Native · Expo Router · TypeScript (strict) · streaming answers · voice · camera, photos and files |
| Backend | Supabase: Postgres with row-level security, Auth, Storage and Edge Functions (Deno) |
| AI | xAI (Grok) first when its key is set, then Groq, with Gemini's free tier for photos, PDFs and grounded search; the engine switches models automatically. Groq models: gpt-oss-120b for deep answers and Qwen as a backup. Live facts use Gemini search grounding (plus Brave/Tavily/DuckDuckGo fallbacks) with citations. Every plan runs on the same free open-model engines; plans unlock modes and depth. No Claude or Anthropic API is used. PDF text is extracted server-side (unpdf). The mood read runs on-device. |
| Payments | Stripe payment links on the web, with a webhook that upgrades the plan. Never shown on iOS (App Store Guideline 3.1.1). |
| Ship | EAS Build and Submit to the App Store; web at authentic.expo.app via EAS Hosting, deployed by the Web deploy workflow |

## Architecture

```mermaid
flowchart TB
    subgraph Clients
      APP[Expo app: iOS / iPad / web / Android]
      MAC[Mac helper + Companion]
      EXT[Chrome extension]
    end
    APP & EXT --> EF
    MAC --> EF
    subgraph SB[Supabase]
      EF[Edge Functions - Deno]
      DB[(Postgres + RLS)]
      AUTH[Auth]
      ST[Storage]
    end
    EF <--> DB
    EF --> ENG[Free AI engines: Groq, Gemini, Cerebras, OpenRouter, optional xAI]
    EF --> WEB[Live web search]
    GH[GitHub Actions: builder, deploys, iOS release] --> EF
    GH --> HOST[authentic.expo.app + TestFlight]
```

- **App:** Expo SDK 58, React Native 0.88, Expo Router (file-based routes), strict TypeScript. One codebase for iPhone, iPad, web and Android.
- **Backend:** Supabase Postgres with row-level security on every table (each person sees only their own rows), Auth, Storage and Deno Edge Functions. Every table references `auth.users` with `ON DELETE CASCADE`, so deleting an account deletes everything.
- **AI:** free engines only, no paid credits. Groq is the main engine (`gpt-oss-120b`, then `qwen3`, then `gpt-oss-20b` as each model's free daily allowance runs out). Gemini's free tier handles photos, PDFs and live-web questions, and gets only the bare prompt (no profile, memories, texts, calendar or contacts). Cerebras and OpenRouter free models are optional extras, and xAI is optional. No Claude or Anthropic API is used.

### Repo layout

```
src/app/           Screens (Expo Router). (tabs)/ = Home, Today, Invest, You. The rest are Menu screens.
src/components/    Composer, MessageView, ModelPicker, VoiceMode, Feel, Stage (contextual UI) ...
src/lib/           Client logic: ask, supabase, theme, flags, feel (mood), replies, icloudSync, importers ...
supabase/functions/  Edge functions (below)
supabase/migrations/ SQL migrations, dated, applied in order
bridge/            Mac helper (Python) + setup guide
mac-companion/     Menu-bar voice + screen app
chrome-extension/  MV3 extension
scripts/           copyright headers, bridge page, web install
docs/              SETUP.md, APP_STORE.md, screenshots, Slack manifest
.github/workflows/ CI, deploys, builder, iOS release
```

### Edge functions

| Function | What it does |
|---|---|
| `ask` | The brain. Builds each answer from your profile, relevant life context, mood and (when needed) live web sources, then streams it. |
| `reply` | Reply like me: scans iMessages, drafts per-person replies, handles pasted text and screenshots, issues the iPhone Shortcut key. |
| `agent` | Command center: plans steps, waits for your approval, reads results, plans the next steps. Safety rules live in `safety.ts`. |
| `companion` | Voice and screen engine for the Mac Companion (Groq Whisper, Gemini, Groq vision). |
| `osint` | Public-source checks: domain, URL, email, IP and company. |
| `work` | Slack and Teams OAuth, thread sync, urgency flags and drafts. |
| `salesforce` | Salesforce OAuth (with PKCE), read-only sync of tasks, opportunities, leads and contacts, urgency flags and next steps. |
| `mail` | Read-only Gmail and Outlook triage. |
| `leads` | Finder and Writer agents. |
| `market` | Stock quotes and price history for the Invest tab (Yahoo Finance, Stooq fallback). No sign-in needed. |
| `builder` | The build-list endpoint the builder workflow talks to. |
| `stripe-webhook` | Turns Stripe payments into plans. |
| `delete-account` | In-app account deletion (App Review 5.1.1(v)). |

---

## Run it yourself

**Prerequisites:** Node 20+, a free [Supabase](https://supabase.com) project, the [Supabase CLI](https://supabase.com/docs/guides/cli), and a free Groq API key. For iPhone builds you also need an Apple Developer account and an Expo account.

### 1. App

```bash
npm install
cp .env.example .env     # fill in your Supabase URL + publishable key
npx expo start           # press w for web, i for iOS simulator, or scan the QR in Expo Go
```

Demo mode (no backend, sample answers; used for the screenshots): `EXPO_PUBLIC_DEMO=1 npx expo start`

Before you call anything done: `npm run typecheck` and `npm run lint`. For anything that needs native modules (iCloud calendar, contacts, Face ID, alternate icons) use a development build (`eas build --profile development`); Expo Go does not include them.

### 2. Backend

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push                                  # applies supabase/migrations in order
supabase secrets set GROQ_API_KEY=...             # required
supabase functions deploy ask                     # then the others you want
supabase functions deploy mail work salesforce stripe-webhook --no-verify-jwt   # these check the user themselves or are called by a third party
```

Or let GitHub do it: **Actions → Deploy functions → Run workflow**, with names like `ask work`.

### 3. Environment variables and secrets (names only, never commit values)

**App (`.env`, public by design):**

| Name | Purpose |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Your Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (safe to ship) |
| `EXPO_PUBLIC_GO_URL`, `_PLUS_URL`, `_MAX_URL` | Stripe Payment Links. Upgrade buttons stay hidden until set. |
| `EXPO_PUBLIC_MANAGE_URL` | Stripe customer portal login link |
| `EXPO_PUBLIC_DEMO` | `1` for demo mode |

**Edge function secrets (Supabase → Edge Functions → Secrets):**

| Name | Needed for |
|---|---|
| `GROQ_API_KEY` | Main engine (required) |
| `GEMINI_API_KEY` | Photos, PDFs, live-web grounding (optional but recommended) |
| `CEREBRAS_API_KEY`, `OPENROUTER_API_KEY`, `XAI_API_KEY` | Extra engines (optional) |
| `BRAVE_API_KEY`, `TAVILY_API_KEY` | Extra web-search providers (optional) |
| `STRIPE_WEBHOOK_SECRET`, `STRIPE_LINK_GO`, `STRIPE_LINK_PLUS`, `STRIPE_LINK_MAX` | Payments |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET` | Email triage (and Teams) sign-in |
| `SALESFORCE_CLIENT_ID`, `SALESFORCE_CLIENT_SECRET` | Salesforce sign-in (callback `/functions/v1/salesforce`, scopes `api refresh_token`) |
| Slack app credentials | Work (see [`docs/work-slack-teams.md`](docs/work-slack-teams.md) and `docs/slack-app-manifest.json`) |
| `AUTHENTIC_DEFAULT_MODEL`, `AUTHENTIC_EFFORT`, `AUTHENTIC_MAX_SEARCHES`, `AUTHENTIC_XAI_MODELS`, `AUTHENTIC_AGENT_DAILY`, `AUTHENTIC_OSINT_DAILY` | Optional tuning knobs and daily limits |

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided to edge functions by Supabase. The service-role key must never go in the app.

**GitHub repository secrets:** `SUPABASE_ACCESS_TOKEN` (function deploys), `EXPO_TOKEN` (web deploy, phone updates, iOS builds, builder previews), `ASC_KEY_P8`, `ASC_KEY_ID`, `ASC_ISSUER_ID` (App Store Connect), optionally `XAI_API_KEY` for the builder.

### 4. Deploy

| Workflow | What it does | Trigger |
|---|---|---|
| **Web deploy** | Puts the web app and legal/help pages live at <https://authentic.expo.app> (EAS Hosting) | Every push to `main`, or by hand. Needs `EXPO_TOKEN`. |
| **Deploy ask function** | Deploys `ask` with full files | When it changes on `main`, or by hand |
| **Deploy functions** | Deploys any edge functions by name | By hand, or by the builder after a merge |
| **Phone update** | Ships JavaScript-only changes to iPhone/iPad instantly (no App Store review) | By hand |
| **iOS release** | Builds on GitHub's Mac runners (Xcode 27) and uploads to TestFlight. Profile `testflight` switches every feature flag on. | By hand |
| **iOS release (Expo cloud)** | Same, built on Expo's servers, for when no free Mac runner is available | By hand |
| **TestFlight crashes** | Reads crash reports testers send | By hand |
| **Build Mac companion** | Builds the unsigned Companion app and attaches it to a GitHub Release | When `mac-companion/` changes, or by hand |
| **Authentic builder** | Builds feature requests (see above) | Every 5 minutes as a backstop, plus instant dispatch |

App Store steps and listing copy are in [`docs/APP_STORE.md`](docs/APP_STORE.md); the full first-time walkthrough (Expo Go, TestFlight, iCloud connection, themes, icons) is in [`docs/SETUP.md`](docs/SETUP.md).

### Feature flags

Several features ship on the web and Android first, and are off in the iPhone app until the current App Store review is through, so the build Apple is reviewing doesn't change. Turn each on with `EXPO_PUBLIC_<NAME>_IOS=1` (set in `eas.json`, where the `testflight` profile turns them all on). They live in `src/lib/flags.ts`: `WORK`, `CRM`, `IMPORT`, `AI_CONSENT`, `KNOW`, `EXPORT`, `EWAY`, `DAY`, `MAIL`, `HEALTH`, `FRIENDS`, `VAULT`, `MODEL_PICKER`, `SKYDIVE`, and (via the same pattern) `FEEL` and `STAGE`. `EXPO_PUBLIC_OSINT_IOS=0` hides OSINT on iOS if you ever need to.

## Troubleshooting

| Symptom | Fix |
|---|---|
| The AI says it is "resting" | The free engines share a daily allowance per model and it comes back on its own. Check **Menu → E-Way** to see which engines are live. Adding `GEMINI_API_KEY` (or Cerebras/OpenRouter) adds more daily capacity. |
| Calendar, reminders or contacts won't connect | They need the native iPhone/iPad app, not the web or Expo Go. Check iOS Settings → Authentic. |
| iMessages say "Not connected" | Re-run the Mac helper setup, confirm Terminal has Full Disk Access, and read `~/.authentic/bridge.log`. See [`bridge/README.md`](bridge/README.md). |
| A new screen is missing on iPhone | It's behind an iOS feature flag. Use the TestFlight profile or set the flag. |
| `Web deploy` does nothing | The `EXPO_TOKEN` repo secret is missing. |
| An edge function change isn't live | Run **Deploy functions** with its name. Functions that Stripe or OAuth call must be deployed with `--no-verify-jwt`. |
| iOS release is stuck "not acquired by Runner" | GitHub has no free Mac runner right now. Use **iOS release (Expo cloud)**. |
| Alternate app icons don't switch | They need a real build, not Expo Go. |
| Expo APIs behave differently than you remember | Expo changes every SDK. Check the versioned docs for SDK 58 first (see `AGENTS.md`). |

## Contributing

Authentic is proprietary and the repository is private, so changes come from the owner and from the builder. Open a pull request against `main`, keep each change small and its own commit, run `npm run typecheck` and `npm run lint`, add migrations as new dated files in `supabase/migrations/` (never edit an applied one), and never commit keys. Every source file starts with the copyright header (`node scripts/copyright-headers.mjs`).



---

<div align="center">

**Authentic: The AI that gets it.**

Designed and built by **Megan**. © 2026, all rights reserved.

</div>

---

---

<div align="center">

**Authentic: The AI that gets it.**

[Open the live app](https://authentic.expo.app) · [Terms](https://authentic.expo.app/terms.html) · [Support](https://authentic.expo.app/support.html)

</div>

© 2026 Megan Ansley. All rights reserved. Authentic is proprietary software. See [LICENSE](LICENSE).
