# Accounts and synced progress on AWS (design, 2026-12-23)

**Status:** server code written and tested on the Mac with a pretend database. The Terraform config is valid and passes its tests against a pretend AWS (`terraform -chdir=infra test`); it has not been planned or applied on a real account. No AWS account exists for this yet and nothing is live. The app side (sign-in, syncing, delete my account, privacy page) is built and tested against a stand-in, and switched off: `ACCOUNTS` in `js/config.js` is `null`, so none of it shows.

**Owner's decisions (2026-12-23):** Helm and Milah stay on Supabase. Wayword goes on AWS, through Terraform, at no cost, with a budget alert.

## What the person gets
- Wayword works as it does now, offline and with no account. Signing in is optional.
- Email and password. Progress then follows them to other devices and survives removing the app.

## Pieces
| Part | Where | Why |
|---|---|---|
| Accounts | Cognito, Lite tier | 10,000 people a month free, with no expiry |
| Database | DynamoDB, fixed capacity | 25 GB in the free allowance. Too much traffic is refused, not billed |
| Sync | One Lambda function (`server/`) | 1 million requests a month in the free allowance |
| Hosting description | `infra/main.tf` | Terraform makes all of it, and the alerts |
| Merge rules on the phone | `js/sync.js`, `js/store.js` | The phone stays the main copy. Each change is stamped, and unsent ones are remembered |
| Sign-in and sending | `js/account.js` | Calls Cognito directly, so there's no library to load |
| Screens | `js/account-ui.js` | All in the bottom sheet |
| Try it with no AWS | `npm run dev:accounts` | Stand-in Cognito and in-memory database around the real server rules. The code is always 123456 |

Not used: RDS Postgres (credits for six months, then paid) and emailed sign-in codes (need Amazon SES, which charges).

## Cost protection
1. The database can't scale past its fixed size.
2. More than 1,000 requests in 5 minutes switches syncing off. The app keeps working on every phone.
3. The budget emails at 1 cent, and at $1 also switches syncing off. AWS cost figures can lag by 12 hours or more, which is why 2 exists.

These limit a surprise; they are not a guarantee of $0. The only hard guarantee is AWS's own Free plan, which can't bill.

**AWS Free plan:** ends after six months or when the credits run out, and then the account closes and the data is deleted after 90 days. Moving to the Paid plan before then keeps everything, and the monthly free allowances still apply. Put the date in the calendar on the day the account is made.

## Rules
- Phrases: the newest change wins, phrase by phrase. A star has its own clock.
- Levels, badges, scores and history are only added together. Session totals take the larger device's number, so sessions done on two devices while both are offline can be undercounted.
- Trip, theme, speed and similar follow the device that changed one last. Microphone, voice and sound settings stay on each device.
- The server takes only progress, stars and settings. A purchase record will be written by the server alone.

## Rehearsal on the Mac (2026-12-24)
`scripts/rehearse/run.sh` builds the real `infra/main.tf` on Floci 2.7.0, a free stand-in for AWS, runs the app's own account code against it, and takes everything down. About a minute and a half; downloads about 240 MB each time.

**Passed:** all 19 pieces build, a second plan changes nothing, and deletion is refused. 13 account and sync checks and 4 off-switch checks. By hand, not in the script: removing the save or stop permission breaks exactly that step, and the flood alarm switches syncing off (43 seconds) once it's given the request count.

**Found and fixed:** while syncing is off, the app told people to check their connection. It now says syncing is paused.

**Only the real AWS can show:** budget and alert emails arriving; AWS counting requests for the flood alarm by itself (Floci doesn't); whether a new account may set the off switch to 0; whether browsers can read AWS's "too many requests" answer (if not, the old connection message shows); speed, limits and cost.

## Still to do
1. Owner: make the AWS account with the new sign-up (guide: `~/My Agents/visuals/guides/guide-open-aws-account.html`). It has no root password or admin user to manage; Terraform signs in with `aws login` (AWS CLI 2.32 or newer), through a `credential_process` profile if the provider can't read that login directly. AWS picks the region from the contact address and it can't be changed; `var.region` must match. Also set a spend limit in AWS Settings if the Free plan offers it.
2. Put the alert email in `infra/terraform.tfvars`; `terraform plan`; explain the plan; apply on his yes. Click the alert confirmation email.
3. After applying, prove it: signed out is refused, two test accounts can't see each other, the off switch works (send a test alarm), and syncing comes back with `terraform apply`. Not certain yet: whether a brand-new account lets the off switch set the allowance to 0, since new accounts have lower limits.
4. Turn it on: put the three outputs in `js/config.js`, bump `VERSION` in `sw.js`, and check sign-up, a second device, password reset and delete against real AWS.
5. Before launch: add a way to contact you to `privacy.html`, and have its wording checked. The free email sender allows 50 emails a day, which caps new sign-ups.

## Known limits
- After an account is deleted, another device still signed in to it can keep saving for up to an hour, until its sign-in runs out. Anything it saves in that hour stays stored with no account attached.
- Each sync reads everything a person has stored. That's fine for a small number of people; reading only what's new is the first thing to change if the database gets busy.
- Someone who can run code in the browser could take the saved sign-in (it's in localStorage, for up to 180 days). Signing out cancels it.
