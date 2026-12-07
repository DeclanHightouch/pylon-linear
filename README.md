# pylon-slack-api

Tiny Vercel API used by the "Pylon: Slack thread link" extension. It holds the Linear key so the
extension doesn't have to. A leaked extension token can only fetch Slack thread links for issues in
ALLOWED_TEAM_KEYS — nothing else.

## Deploy
1. `npm i -g vercel` then, in this folder, `vercel` (creates the project) and `vercel --prod`.
2. Create tokens for the extension, one per person if you want to revoke individually:
   `openssl rand -hex 32`
3. Set env vars (Production), then redeploy with `vercel --prod`:
   - `vercel env add LINEAR_API_KEY`     (read-only key, ideally from a dedicated Linear account)
   - `vercel env add EXTENSION_TOKENS`   (comma-separated tokens from step 2)
   - `vercel env add ALLOWED_TEAM_KEYS`  (e.g. `CS`)
4. Test:
   `curl -H "X-Extension-Token: <token>" "https://<your-app>.vercel.app/api/slack-thread?id=CS-1946"`
   → `{"id":"CS-1946","slackThreads":["https://….slack.com/archives/…"]}`

## Revoking
Remove the token from EXTENSION_TOKENS and redeploy. To rotate the Linear key, change LINEAR_API_KEY.

## Optional hardening
Add a rate-limit rule for /api/slack-thread in the Vercel Firewall.
