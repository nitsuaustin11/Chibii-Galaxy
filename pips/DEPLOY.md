# Putting pips online (click by click)

pips runs on **Netlify** (the website and the small server functions), uses **Firebase** for sign-in and
the database, **Stripe** for payments, **Claude** for the replies and **Euler Stream** for TikTok LIVE chat.
Every secret goes into Netlify's **Environment variables** page. Never paste a secret into a file, into the site's
code, or into a chat.

You only do this once. It takes about 45 minutes.

---

## 1. Netlify: the website

1. Go to **app.netlify.com** and sign in (GitHub sign-in is easiest).
2. Click **Add new site → Import an existing project → GitHub**, and pick the **Chibii-Galaxy** repository.
3. On the settings screen:
   - **Branch to deploy:** the branch that has pips (for now `claude/intelligent-heisenberg-pogd49`).
   - **Base directory:** `pips`
   - **Build command:** `npm run build` (already filled in from `netlify.toml`)
   - **Publish directory:** `pips/dist`
   - **Functions directory:** `pips/netlify/functions`
4. Click **Deploy**. The site works in a few minutes, but sign-in and payments wait for the steps below.
5. Write down your site address (like `https://pips-123.netlify.app`). You can add your own domain later
   under **Domain management**.

## 2. Firebase: sign-in and the database

1. Go to **console.firebase.google.com** → **Create a project** (name it e.g. `pips`). Analytics: off is fine.
2. **Build → Authentication → Get started.** Turn on **Google** and **Email/Password**.
3. **Authentication → Settings → Authorized domains → Add domain:** your Netlify address (without `https://`), and
   later your own domain.
4. **Build → Firestore Database → Create database** → *Production mode* → pick a region near you.
5. **Firestore → Rules:** replace everything with the contents of `pips/firestore.rules` and click
   **Publish**. (These rules block every browser from reading or writing the database. Only our server can.)
6. **Project settings (gear icon) → General → Your apps → Web (`</>`)** → register an app. Copy these 4 values
   into Netlify (step 6 below): `apiKey`, `authDomain`, `projectId`, `appId`. These are *public* (they only name
   your project; the rules above are what protect it).
7. **Project settings → Service accounts → Generate new private key.** A `.json` file downloads. This one IS
   secret. Open it in TextEdit, copy everything, and paste it as `FIREBASE_SERVICE_ACCOUNT` in Netlify.
   Then delete the downloaded file.

## 3. Stripe: payments

1. Go to **dashboard.stripe.com**. Stay in **Test mode** (toggle at the top) until everything works.
2. **Product catalog → Add product:** name `pips`, **Recurring**, price e.g. `$9.99 / month`. Save, then
   open the price and copy its **Price ID** (starts with `price_`) → `STRIPE_PRICE_ID`.
3. **Developers → API keys:** copy the **Secret key** (starts with `sk_test_`) → `STRIPE_SECRET_KEY`.
4. **Developers → Webhooks → Add endpoint:**
   - URL: `https://<your-site>/api/stripe-webhook`
   - Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`,
     `customer.subscription.deleted`
   - Save, then **Reveal** the **Signing secret** (starts with `whsec_`) → `STRIPE_WEBHOOK_SECRET`.
5. **Settings → Billing → Customer portal:** click **Activate** so customers can cancel or change their card.
6. When you're ready for real money, switch to **Live mode** and repeat steps 2-4 with the live values.

## 4. Claude: the replies

1. Go to **console.anthropic.com** → **API Keys → Create Key**. Copy it → `ANTHROPIC_API_KEY`.
2. **Billing:** add credit. Every reply costs a fraction of a cent; with many customers this adds up (see
   "Costs" in `README.md`).

## 5. Euler Stream: TikTok LIVE chat

1. Sign in at **eulerstream.com** → your dashboard. Copy your **API key** → `EULER_API_KEY` and your
   **account ID** (a number) → `EULER_ACCOUNT_ID`.
2. Your Euler plan must allow **JWT** keys and enough WebSocket connections for your customers (one per live
   customer). Our server makes a short-lived pass for each customer, locked to their own TikTok username, so the
   real key never reaches a browser.

## 6. Netlify: add the variables

**Site configuration → Environment variables → Add a variable** for each of these, then **Deploys → Trigger
deploy** so they take effect:

| Name | Secret? | Where from |
| --- | --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | **yes** | step 2.7 (the whole JSON) |
| `ANTHROPIC_API_KEY` | **yes** | step 4 |
| `STRIPE_SECRET_KEY` | **yes** | step 3.3 |
| `STRIPE_WEBHOOK_SECRET` | **yes** | step 3.4 |
| `STRIPE_PRICE_ID` | no | step 3.2 |
| `EULER_API_KEY` | **yes** | step 5 |
| `EULER_ACCOUNT_ID` | no | step 5 |
| `PUBLIC_FIREBASE_API_KEY` | no (public) | step 2.6 |
| `PUBLIC_FIREBASE_AUTH_DOMAIN` | no (public) | step 2.6 |
| `PUBLIC_FIREBASE_PROJECT_ID` | no (public) | step 2.6 |
| `PUBLIC_FIREBASE_APP_ID` | no (public) | step 2.6 |
| `PUBLIC_PRICE_LABEL` | no | e.g. `$9.99 / month` |
| `SITE_URL` | no | your site address, e.g. `https://pips-123.netlify.app` |
| `ADMIN_EMAILS` | no | who may use the character studio (`/studio`), comma separated, e.g. `you@gmail.com`. Sign in with Google (or a verified email) using that address. |
| `CLAUDE_MODEL` | no | optional; leave empty for the default |

For each secret, tick **Contains secret values** so Netlify hides it.

## 7. Test it

1. Open your site → **Get started** → sign in with Google.
2. Pick a buddy, shape the screen, click **Save**.
3. Click **Buy** and pay with Stripe's test card `4242 4242 4242 4242` (any future date, any CVC).
4. Back on the dashboard the plan shows **Active**. Click **Open overlay window**, add `&demo=1` to the end of its
   address to see pretend chat, then try a real LIVE.

## Running it on a computer (no keys needed)

```bash
cd pips && npm install && npm run dev
```

Then open `http://localhost:8888`. Sign-in, payments and replies are pretend versions there; nothing is charged.
