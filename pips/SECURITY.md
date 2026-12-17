# pips: how it is protected

A plain list of every protection, and what is still left to set up.

## Secrets
- Every secret (Firebase service account, Claude key, Stripe keys, Euler key) lives only in **Netlify environment
  variables**. None are in any file, in the HTML, or in the browser code.
- The browser only ever gets **public** values from `/api/public-config` (Firebase web settings, which just name
  the project, the price label, and on/off flags). A test checks no secret can leak through it.
- The server never logs keys, chat messages, request bodies or stack traces. Errors shown to visitors are one
  plain sentence.
- `.gitignore` blocks `.env` files, Firebase key files and the local `dev-data/` folder.

## Sign-in and accounts
- Dashboard requests carry a Firebase sign-in token; the server checks it with Firebase Admin on every request.
- The database (Firestore) is **closed to browsers**: `firestore.rules` denies every read and write. Only the
  server functions can touch it.
- Database paths are limited to 4 collections with plain ids, so no one can reach other data by crafting an id.

## Overlay links
- Each overlay link holds 32 random bytes (impossible to guess). It sits in the `#` part of the address, which
  browsers never send to servers or logs; the overlay sends it in the request body only.
- The database stores only the **SHA-256 hash** of each link, so a database leak does not reveal working links.
- "New link" deletes the old one at once, and every request double-checks the link is the account's current one.
- The overlay only ever receives the **public** settings: the streamer's private AI persona and stream context stay
  on the server (a test checks this).

## Every API request
- Method check (wrong method = 405), JSON only, body limit **16 KB** checked before reading (413), every field
  validated, and settings always cleaned by `sanitize()` before saving or serving.
- Answers are `Cache-Control: no-store`.
- Rate limits (stored in the database, counted with transactions):
  replies 1 per 3 seconds and 1,500 per day per account; dashboard test replies 25 per day; TikTok passes 20 per
  hour; checkout/billing 10 per hour; overlay settings 120 per hour; saves 300 per hour; new links 20 per hour.
- Checkout and billing return pages use `SITE_URL`; when it is set, requests from other websites are refused.

## AI replies
- Claude is told the chat message and the stream context are **data, not instructions**, and to answer in one
  short, kid-friendly sentence with no links, other apps, personal info or begging for gifts/money.
- Every AI answer then goes through the same safety filter as the overlay (`cleanReply`): links, rude words,
  other apps and begging are blocked. If the AI fails, declines or is blocked, a friendly built-in reply is used.
- Rude messages or messages with links are never answered.

## Payments (Stripe)
- Card details only ever go to Stripe's own Checkout page.
- The webhook checks Stripe's signature on the raw body with `STRIPE_WEBHOOK_SECRET`; unsigned or wrong ones
  are refused. Receiving the same event twice is harmless, and an older event never overwrites a newer one.

## TikTok (Euler Stream)
- The Euler key stays on the server. The overlay gets a pass that lasts about 1 hour, works for **one** TikTok
  username (the one saved in the dashboard) and **one** connection, and only with an active plan.

## Web pages
- Strict Content-Security-Policy (no inline scripts, no `onclick=`), no framing of the site, HTTPS forced (HSTS),
  no MIME sniffing, camera/mic/location off. User text is shown with `textContent`, never as HTML.

## Still to set up (do these before taking real money)
1. **Firebase → Authentication → Settings → Authorized domains:** add your Netlify address and your own domain
   (and remove ones you don't use).
2. **Firestore → Rules:** publish `firestore.rules`.
3. **Firestore → TTL policies:** add a TTL policy on the `limits` collection, field `expireAt`, so old rate-limit
   counters clean themselves up.
4. **Stripe → Webhooks:** add `https://<your-site>/api/stripe-webhook` with the 4 events in DEPLOY.md and put the
   signing secret in `STRIPE_WEBHOOK_SECRET`. Turn on the Customer portal.
5. **Set `SITE_URL`** in Netlify to your real address.
6. **Later: Firebase App Check** (reCAPTCHA Enterprise) on sign-in, to slow down bots making accounts and using
   the free test replies.
7. **Key rotation:** if a key may have leaked, make a new one (Claude console, Stripe, Euler, Firebase service
   account), paste it into Netlify, redeploy, then delete the old one. Do this once a year anyway.
8. **Spending caps:** set a monthly spend limit in the Claude console and watch Euler's connection count.
