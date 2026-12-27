# DealSure

Brands create campaigns, creators join with a code, both agree on a price and sign a contract, and payment is released once the work is approved.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. No database, account or key is needed.

To try both sides, open two tabs: register a brand in one and a creator in the other. Each tab keeps its own login. Switch back to a tab to see what the other side did.

`npm run build` type-checks the project and builds it into `dist/`. `npm test` checks the campaign rules.

To do a manual review, sign in with the reviewer account. Its test login is `demoReviewer` in `src/api/mockBackend.ts`. A deal reaches the reviewer 8 days after the work was submitted, if the brand hasn't responded.

## Turn on emails

Add an account to send from, and both sides get an email when the contract is signed by both, the payment is locked, the work is sent in, and the payment is released. Each email shows the deal in short, with a button that opens it. The list of emails on each campaign and the switch in Settings then appear by themselves. To send them from a Gmail account, for free:

1. Turn on 2-Step Verification for that Google account.
2. Make an app password at https://myaccount.google.com/apppasswords. Never use your normal password here.
3. Copy `.env.example` to `.env`, if you don't have one yet, and fill in `EMAIL_USER` (your Gmail address) and `EMAIL_PASSWORD` (the app password).

The app restarts by itself and signs in to check the account. The terminal then says "Emails are on", or what is wrong. Only use addresses of people who expect these emails, as made-up ones may belong to someone. Never share `.env` or add it to git.

Emails are sent by the local server (`npm run dev` or `npm run preview`).

## Where things are

| Path | What it is |
| --- | --- |
| `src/pages`, `src/components` | The screens |
| `src/contexts` | Who is signed in, and their campaigns |
| `src/api/client.ts` | The only place the screens talk to a backend |
| `src/api/mockBackend.ts` | The backend that runs in the browser |
| `shared/campaignRules.ts` | Every campaign rule: who can do what, and when |
| `shared/contract.ts` | The wording of the contract, and its fingerprint |
| `shared/overview.ts` | The dashboard's numbers, dates and events, worked out from someone's own deals |
| `shared/emails.ts` | When the emails go out, their wording and their look |
| `shared/images.ts`, `src/lib/cleanImage.ts` | The safety checks for uploaded screenshots |
| `server/email.ts` | Sends the emails from your own account |
| `src/components/Contract.tsx`, `contract.css` | How the contract looks on screen and on paper |
| `shared/types.ts` | The shape of the data |
| `tests` | Tests for the campaign rules, the dashboard, the uploads and the emails |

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
