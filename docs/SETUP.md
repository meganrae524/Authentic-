# Authentic: setup, iPhone, and App Store

## A. Backend (done)

The app is connected to your **Authentic** Supabase project (`fnjxtrlnvdahcpeqvxcg`):
- Tables: memories, items, synced_events, synced_contacts, imessages (each person sees only their own rows)
- AI brain: the `ask` Edge Function, running on free engines (Groq, with Gemini as backup); keys live in the Supabase vault, no paid AI account needed
- Your earlier web-version memories and profiles were copied into `memories`
- Accounts from the web version sign straight into the app

If the AI ever says it is resting: the free engines (Groq, Gemini) share a daily allowance; it comes back on its own. Keys live in the Supabase vault (`GROQ_API_KEY`, `GEMINI_API_KEY`).

## B. Try it on your iPhone (5 min)

1. On your iPhone, install **Expo Go** from the App Store.
2. In Terminal: `npx expo start`
3. Open the iPhone **Camera**, point it at the QR code in Terminal, tap the banner.

## B3. Share with a tester (they can be anywhere)

1. Your tester installs **Expo Go** from the App Store (iPhone) or Google Play (Android).
2. On your Mac, in the Authentic folder, run:
   ```
   npm install
   npm run test-share
   ```
3. Screenshot the QR code in Terminal and text it to your tester. They point their **Camera** at it (iPhone) or scan it inside **Expo Go** (Android).
4. Keep your Mac on and Terminal open while they test.

Testers sign in with their Authentic account, or tap **Create account** on the sign-in screen.

## C. Connect your iCloud data (in the app)

1. Open Authentic → **☰** (top right) → **Your data · iCloud**.
2. Tap **Connect** next to **Calendar**, **Reminders** and **Contacts** → tap **Allow** on each iPhone prompt.
3. Tap **Sync now**. After that it syncs on its own every 30 minutes while you use the app.
4. Do the same on your iPad and any other iPhone. Each one adds its iCloud, so everything merges into one account.
5. For iMessages, follow **bridge/README.md** on your Mac (5 minutes, one time).

## D. Put it on the App Store (TestFlight first)

You need an Apple Developer account ($99/year): https://developer.apple.com/programs/enroll/ → **Start Your Enrollment**. Approval is often same-day but can take 1–2 days.

1. On your Mac, in the Authentic folder:
   ```
   npx eas-cli@latest login
   npx eas-cli@latest build --platform ios --profile production --auto-submit
   ```
   Make a free Expo account if asked. When it asks about your Apple account, sign in with your Apple ID and say **yes** to letting it create the certificates and the app in App Store Connect. The build runs in the cloud (about 15–25 min) and is sent to Apple automatically.
2. Apple processes it (about 10–30 min) and emails you.
3. https://appstoreconnect.apple.com → **Apps** → **Authentic** → **TestFlight** → **Internal Testing** → **+** → add yourself and your tester (they must be added under **Users and Access** first). Install the **TestFlight** app on your iPhone → open the invite → **Install**.
4. For the public App Store: **App Store** tab → paste everything from `docs/APP_STORE.md` → add screenshots → pick the build → **Add for Review** → **Submit to App Review**. Review usually takes 1–2 days.

## E. Setting someone's theme

Automatic: women (and anyone with no gender set) get olive + baby pink; men get olive + amber orange. Anyone can switch in **Settings**.

To set the automatic default for a person:
1. https://supabase.com/dashboard → your project → **Authentication** → **Users**
2. Click their row → **Edit user** → **User metadata** → add `{ "gender": "male" }` → **Save**

To change option 2 (now Espresso + champagne gold): open `src/lib/theme.tsx`, find `const PICK`, change `base` and `accent` to any names listed above it.

## F. App icons

- **Main:** pink letters, nude line (everyone starts with this)
- **Second pink:** pink letters, cocoa line
- **Guys:** amber letters, caramel line. It switches on its own when someone picks the amber theme.

Anyone can change it in **Settings → App icon**. iPhone shows a short "icon changed" note, which is normal.
Icon switching needs the real app (built with `npx eas-cli@latest build`). In Expo Go the App icon section is hidden.

## G. Emotional profile

The brain always loads memories tagged `personality`, `emotional`, `values`, `communication`, or `astrology`. Save each person's test results and traits with one of those categories, for example:
- `personality` → "INFJ-A, Enneagram 4/5"
- `communication` → "Visual learner; likes short answers with exact steps"
