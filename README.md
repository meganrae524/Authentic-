<div align="center">

# AUTHENTIC

### AI that understands *you*, not just your question.

Everything you use ChatGPT and Claude for, with something none of them have:<br/>
**emotional intelligence that learns how your mind works and meets you there.**

Free on iPhone, iPad and the web.

<br/>

<img src="docs/screenshots/home.png" width="200" alt="Authentic home screen" />&nbsp;
<img src="docs/screenshots/answer.png" width="200" alt="An answer shaped around the person" />&nbsp;
<img src="docs/screenshots/you.png" width="200" alt="What Authentic knows about you" />

</div>

---

## The problem nobody solved

AI got brilliant. It never got personal.

Ask the smartest assistant in the world a question and you get the same answer as everyone else: the same tone, the same structure, the same polite distance. It doesn't know that you shut down when things are sugar-coated. It doesn't know you learn by seeing, or that you need the numbers before you'll trust the feeling. It doesn't know who in your life you'd drop everything for, and who you've quietly stopped answering.

So you translate yourself, every single time. You re-explain your life, rephrase what you meant, and dig through a generic answer for the part that actually fits you.

People don't learn that way. People don't communicate that way. And the best people in your life never talk to you that way.

## The mission

**Authentic is built to understand people the way the people who love them do.**

Not a chatbot with a friendly voice. An AI that learns how *your* brain works: how you take in information, what matters to you, how you need to hear hard things, what lights you up and what drains you. Then every answer is shaped around that, at the full depth of a frontier AI.

> Ask it anything, and it helps you understand it the way *you* deserve to understand it, just as you are.

That changes more than answers. It changes how people **learn** (explained the way their mind actually works), how they **communicate** (replies that sound like them, to the people they'd actually answer), and how they **decide** (honest input from something that knows what they value).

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
| **It knows your world** | Your people, plans, goals and projects, so you never repeat yourself. Everything it knows is visible in the **You** tab, where you can change or delete it. |
| **It replies like you** | Share a screenshot or paste a message and it writes your reply in your own voice, with your phrasing, warmth and timing. And it knows who you'd answer and who you wouldn't: each person is set to reply on its own, ask you first, or never reply. Anything about money, plans or something personal always waits for you. |

<div align="center">
<img src="docs/screenshots/attach.png" width="200" alt="Add a photo, photos or files" />&nbsp;
<img src="docs/screenshots/chats.png" width="200" alt="Saved chats" />
</div>

## Where it's going: your AI twin

Authentic grows with you in stages:

1. **Knows you.** Your mind, your people, your world. It never asks you the same thing twice.
2. **Sounds like you.** Every text and email in your exact voice.
3. **Thinks like you.** It learns the calls you'd make and starts suggesting them.
4. **Acts for you.** Handles the routine things, with your approval first and on its own once you trust it.
5. **Has your back.** It protects your energy: it holds the small stuff on hard days and brings you only what matters.

Coming next: personality tests built in (Enneagram, Big Five and more) to deepen what it learns, astrology profiles, bringing over your memories from other AI apps, email, and a twin for everyone you build it for.

## Why I built it

I'm Megan. For years I ran several lives at once: a luxury hair studio, an Airbnb, operations for a car dealership, and the day-to-day of a CEO's life and companies. I'm self-taught in code, and I came to AI the way most people do: amazed at how smart it was, then frustrated by how little it knew me.

My background is behind the chair, and I studied psychology. I've spent a career reading people: what they say, what they mean, how they need to be talked to. Every great stylist knows two clients asking for the same thing need completely different conversations. AI never learned that.

So I built the AI I wanted. Same depth as the best models in the world, plus the one thing that makes a person feel understood. That's what *authentic* means: true to *you*.

## Private by design

What makes Authentic powerful is that it knows you. That's exactly why your data is treated like it matters:

- Every person can see only their own data, enforced by row-level security in the database.
- AI keys live on the server, never in the app.
- Its main AI engine doesn't train on what you send. Photos, PDFs and live web questions go to an engine that never receives your synced texts, calendar or contacts.
- Face ID lock. Delete your account and everything in it, anytime, from Settings.
- No ads. Your data is never sold.

## How an answer is built

```mermaid
flowchart LR
    A[Your message] --> B[Authentic brain]
    B --> C[(How your mind works)]
    B --> D[(What matters in your life)]
    B --> E[How you're feeling right now]
    C & D & E --> F[AI engine]
    F <--> G[Live web search]
    F --> H[An answer said the way you need it<br/>+ sources you can tap]
    H -.learns from what you share.-> C
```

## Built with

| Layer | Tech |
|---|---|
| App | Expo SDK 58 · React Native · Expo Router · TypeScript (strict) · streaming answers · voice · camera, photos and files |
| Backend | Supabase: Postgres with row-level security, Auth, Storage and Edge Functions (Deno) |
| AI | A free AI engine that switches models automatically: Groq for fast, private answers; Google Gemini for photos, PDFs and live web search with citations. Claude is supported for future paid plans. |
| Ship | EAS Build and Submit to the App Store; web on EAS Hosting |

<details>
<summary><b>Run it yourself</b></summary>

```bash
npm install
cp .env.example .env              # your Supabase URL + publishable key
npx expo start
```

Backend:

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
supabase secrets set GROQ_API_KEY=... GEMINI_API_KEY=...
supabase functions deploy ask
```

Demo mode (no backend, sample answers; used for these screenshots): `EXPO_PUBLIC_DEMO=1 npx expo start`

</details>

---

<div align="center">

**Authentic: AI built around how you think.**

Designed and built by **Megan**. © 2026, all rights reserved.

</div>
