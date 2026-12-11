# Work: Slack + Microsoft Teams

Menu → **Work: Slack & Teams**. Each person connects their own Slack workspace or Teams account.
Authentic pulls in the last 3 days of threads, puts urgent ones on top with a one-line reason, sums
each thread up and drafts a reply. Replies to other people are always clean and professional.
**Nothing is ever sent unless the person taps Send.**

## How it works
- App: `src/app/work.tsx`, `src/lib/work.ts`. Flag: `WORK_ENABLED` in `src/lib/flags.ts`
  (on for web/Android; iPhone only with `EXPO_PUBLIC_WORK_IOS=1`).
- Server: `supabase/functions/work` (deploy with `--no-verify-jwt`; the sign-in callback is a plain GET).
- Tables: `supabase/migrations/20261211_work_chat.sql`.
  - `work_connections`: sign-in tokens, AES-GCM encrypted, server-only (no RLS policies).
  - `work_oauth_states`: 15-minute sign-in requests, server-only.
  - `work_threads`: the person's threads, verdicts and drafts (RLS: own rows).
- Slack: user token (posts as the person). Reads with `search.messages` (one call covers every channel
  and DM) because `conversations.history` is throttled to 1/minute for apps outside the Slack Marketplace.
- Teams: Microsoft Graph, 1:1 and group chats (`Chat.ReadWrite`, `ChatMessage.Send`, no admin consent).
  Team channels would need `ChannelMessage.Read.All`, which needs an IT admin, so they're left out.
  Personal (non-work) Microsoft accounts can't use the Teams chat API.
- Brain: Groq (free) first, Claude Haiku only as a paid backup. Never Gemini (work messages are private).

## One-time setup (owner)
Redirect URL for both: `https://fnjxtrlnvdahcpeqvxcg.supabase.co/functions/v1/work`

### Slack
1. Open https://api.slack.com/apps?new_app=1 → **From a manifest** → pick your workspace → Next.
2. Switch to **JSON**, paste everything in `docs/slack-app-manifest.json`, Next → **Create**.
3. On **Basic Information**, copy **Client ID** and **Client Secret**.
4. Optional, so anyone's workspace can connect: **Manage Distribution** → tick the checklist → **Activate Public Distribution**.

### Microsoft Teams (needs a Microsoft work or school account)
1. Open https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade → **New registration**.
2. Name: Authentic. Supported accounts: **Accounts in any organizational directory (multitenant)**.
   Redirect URI: platform **Web**, the URL above. **Register**.
3. Copy the **Application (client) ID**.
4. **Certificates & secrets** → **New client secret** → 24 months → Add → copy the **Value**.
5. **API permissions** → Add → Microsoft Graph → Delegated → `Chat.ReadWrite`, `ChatMessage.Send`, `User.Read`, `offline_access` → Add.

### Secrets
https://supabase.com/dashboard/project/fnjxtrlnvdahcpeqvxcg/functions/secrets → add
`SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET`.
Until they're there, the Connect button shows "Coming soon".
