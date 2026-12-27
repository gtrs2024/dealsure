# DealSure

Brands create campaigns, creators join with a code, both agree on a price and sign a contract, and payment is released once the work is approved.

**[Try it live](https://dealsure.vercel.app)**. To play both sides, use a normal window and a private one.

![A campaign page while the payment is locked](docs/campaign.png)

| Dashboard | Sign in |
| --- | --- |
| ![A creator's dashboard with earnings for each month](docs/dashboard.png) | ![The sign-in page, with a deal playing beside it](docs/login.png) |

Both sides can download the signed contract: [see an example](docs/example-contract.pdf). All names and numbers in these pictures are made up.

## Run it

You need Node 24 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. The database is built in, so there is nothing else to install. The first start makes two things that git leaves out:

- `.env` holds `APP_SECRET`, the key that unlocks the saved data. **Keep a copy in a password manager.** Without it, nobody can open the data again, and nobody can sign in.
- `data/` holds the database.

To try both sides, use two browsers, or a normal window and a private one. All tabs of one browser share one login.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app while you work on it. Restart it after a change in `server/` or `shared/` |
| `npm run build` | Checks the types and builds the screens into `dist/` |
| `npm start` | Runs the built app, the way a live website would |
| `npm test` | Checks the rules and attacks the server |

## The owner's commands

These only work from the terminal, never from a web page. Stop the app first when you use the built-in database.

| Command | What it does |
| --- | --- |
| `npm run admin add-reviewer name@example.com` | Makes an account for a DealSure reviewer and shows its password once |
| `npm run admin check` | Looks for deals, contracts or log entries that were changed outside the app |
| `npm run admin backup` | Saves everything to an encrypted file in `backups/` |
| `npm run admin restore backups/<file>` | Puts a backup into an empty database |

A deal reaches the reviewer 8 days after the work was submitted, if the brand hasn't responded.

## Turn on emails

Add an account to send from, and both sides get an email when the contract is signed by both, the payment is locked, the work is sent in, and the payment is released. Each email shows the deal in short, with a button that opens it. The list of emails on each campaign and the switch in Settings then appear by themselves. To send them from a Gmail account, for free:

1. Turn on 2-Step Verification for that Google account.
2. Make an app password at https://myaccount.google.com/apppasswords. Never use your normal password here.
3. Copy `.env.example` to `.env`, if you don't have one yet, and fill in `EMAIL_USER` (your Gmail address) and `EMAIL_PASSWORD` (the app password).

Restart the app. It signs in to check the account. The terminal then says "Emails are on", or what is wrong. Only use addresses of people who expect these emails, as made-up ones may belong to someone. Never share `.env` or add it to git.

At most 60 emails go out per hour, so nobody can use the app to flood an inbox.

## Where things are

| Path | What it is |
| --- | --- |
| `src/pages`, `src/components` | The screens |
| `src/contexts` | Who is signed in, and their campaigns |
| `src/lib/keepChecking.ts` | When an open page checks for changes, and when it pauses |
| `src/api/client.ts` | The only place the screens talk to the server |
| `api/index.ts`, `vercel.json` | Start the server on Vercel, and its settings there |
| `server/app.ts` | Every address the server answers, who may use it, and the security headers |
| `server/accounts.ts` | Sign-up, sign-in, passwords and profiles |
| `server/campaigns.ts` | Deals and screenshots: who may see and change them |
| `server/input.ts` | The exact shape each request must have |
| `server/keys.ts` | Encryption, password hashing and random codes |
| `server/audit.ts` | The log of every important event |
| `server/database.ts`, `server/schema.sql` | The database and its tables |
| `server/config.ts` | Reads `.env`, and refuses unsafe settings |
| `server/admin.ts` | The owner's commands |
| `server/email.ts` | Sends the emails from your own account |
| `shared/campaignRules.ts` | Every campaign rule: who can do what, and when. The screens and the server both use it |
| `shared/contract.ts` | The wording of the contract, and its fingerprint |
| `shared/overview.ts` | The dashboard's numbers, dates and events, worked out from someone's own deals |
| `shared/emails.ts` | When the emails go out, their wording and their look |
| `shared/images.ts`, `src/lib/cleanImage.ts` | The safety checks for uploaded screenshots |
| `src/components/Contract.tsx`, `contract.css` | How the contract looks on screen and on paper |
| `shared/types.ts` | The shape of the data |
| `tests` | Tests for the rules, the dashboard, the uploads, the emails and the server |

## Live updates

Pages update by themselves when the other side does something, usually within 3 seconds, and a short line says what changed.

- An open page asks `/api/changes` every 3 seconds. The answer is only a short code for that person's deals. The deals themselves are loaded when the code has changed.
- It pauses when the tab is hidden, or after 10 minutes without a touch, and catches up as soon as someone is back. **Keep these pauses:** without them, one forgotten tab would keep a hosted database awake and use up a free plan's hours.
- An update never clears what someone is typing, drawing or uploading, and it waits until their own step has finished.

## Security

### Who can do what

The server checks the role on every request, then whether the deal is theirs, then whether this step is allowed right now. The screens only hide buttons; they are never what protects a deal.

| | Brand | Creator | Reviewer |
| --- | --- | --- | --- |
| Create a campaign, lock and release payment, verify work | Own deals | No | No |
| Join with a code, make the first offer, upload screenshots, send in work | No | Own deals | No |
| Counter or accept an offer, sign, leave a deal | Own deals | Own deals | No |
| Decide a deal the brand didn't respond to | No | No | Yes |
| See a deal | Own deals | Own deals, or a waiting one with its code | Only deals that needed a review |
| Get this role | Sign-up | Sign-up | Only from the owner's terminal |

Someone else's deal gives the same answer as one that doesn't exist.

### Confidentiality: only the right people can read it

- Profiles, deals, contracts and screenshots are encrypted in the database (AES-256-GCM). Emails are stored encrypted, and found through a keyed fingerprint.
- Passwords are stored as salted scrypt hashes, mixed with the secret. Common ones are refused.
- The login is a random token in an `HttpOnly`, `SameSite=Strict` cookie, which scripts can't read. On a live site it is also `Secure`. The database only keeps its hash.
- A login ends after 7 days without use, after 30 days in any case, and on every other device when the password changes.
- Errors never show anything internal.

### Integrity: nobody can change it unnoticed

- The server decides every step with the shared rules, inside a transaction that locks the deal. Two people acting at once can't both win.
- Every request must have the exact expected shape. Requests that come from another website are refused.
- Encrypted data is tied to its own record, so it can't be edited or moved to another deal without being noticed.
- The audit log can't be edited through the app, and each entry is linked to the one before it. `npm run admin check` finds any that were changed.
- Uploaded pictures are checked, then redrawn by the server. The original is never stored.

### Availability: it keeps working

- Sign-in, sign-up, changes, uploads and code guessing are all limited, and so is the size of every request.
- One damaged deal doesn't block the others.
- The app stops cleanly, survives a crash, and has encrypted backups.

## Campaign stages

`waiting` → `accepted` → `payment_proposal` → `signing` → `payment_lock_pending` → `in_progress` → `awaiting_verification` → (`under_review`) → `completed`

- The brand can send work back, which returns it from `awaiting_verification` to `in_progress`.
- **Details are entered once.** Sign-up asks for a name, an email and a password. A page right after it asks for the legal details and, for creators, at least one social handle. Nothing else opens until that is done. All of it is kept in the profile, and deals are filled in from there.
- **Handles:** a creator needs one for each platform in the campaign. They are printed in the contract next to the work.
- **Brand's terms:** a brand can add its own terms and conditions when it creates a campaign. Both sides must tick a box to agree to them, and they are printed word for word in the contract.
- **Proof of work:** each item needs a link and an uploaded screenshot. The link must lead to the agreed platform itself, so it can't open a fake page.
- **Uploads:** only real PNG, JPG and WebP images up to 10 MB are opened, judged by their contents and not their name. The picture is then redrawn as a new JPG and the original is thrown away, along with anything hidden in it. Only the two sides of the deal and a reviewer can open it.
- **Signing:** accepting a price fixes the contract's text. Both sides then read it and sign, in any order. Payment can only be locked after that.
- **Hard copy:** once both have signed, Download Contract opens the browser's print window, where it can be saved as a PDF. The app first checks that the contract still matches its fingerprint.
- **Leaving after signing:** a side that leaves without a reason listed in clause 5 owes the other 10% of the price, and it shows on its record. The brand can't leave once work is submitted. A creator who misses the deadline, or doesn't fix sent-back work in time, counts as having left. `leavingOutcome` in the rules file decides this.
- **If the brand doesn't respond:** it has 7 days to check submitted work, then 1 reminder day. After that the campaign is `under_review`, and a DealSure reviewer releases the payment or sends the work back.
- **If the creator doesn't fix work that was sent back:** after 7 days the brand can cancel and get the payment back.
- `timeLimits` in the rules file holds these numbers.
- A campaign can end as `cancelled`. `cancelProblem` in the rules file decides who may cancel and when.

## Putting it live on Vercel and Neon

Vercel runs the app and Neon keeps the data. Both have a free plan. Vercel's is for personal, non-commercial projects.

1. Make a Neon database in **Singapore**. The app creates its own tables on the first visit.
2. Make a Vercel project from this folder. `vercel.json` already holds the settings: the Singapore region, the security headers and the routes.
3. Add two settings in Vercel, for **Production** only, then deploy again:

| Setting | Value |
| --- | --- |
| `DATABASE_URL` | The address of the Neon database. The pooled one works too |
| `APP_SECRET` | A new secret, never the one from this computer. Make it with `openssl rand -base64 48`, and keep a copy in a password manager |

`APP_URL` and `PROXIES` aren't needed on Vercel. Only set `APP_URL` if you use your own domain. People can only sign in at the main address, not at the longer addresses Vercel makes for each version.

**The owner's commands on the live data:** put the live `DATABASE_URL` and `APP_SECRET` in a file called `.env.live`, which git ignores. Then use `npm run admin:live` in place of `npm run admin`, for example `npm run admin:live backup`. Make backups with it regularly.

**How it differs from this computer:** Vercel starts the server when someone visits and stops it afterwards. That is fine for the countdowns, because a deal catches up whenever someone opens it, with the right dates. `api/index.ts` is where Vercel starts it.

Any other host that runs Node works as well: set `APP_URL`, `DATABASE_URL`, `APP_SECRET` and `PROXIES`, then use `npm run build` and `npm start`.
