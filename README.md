# TK Travel

A phone-first travel app that counts days in the Schengen Area, the UK and Ireland, and keeps city plans, contacts and preferences in one place.

The app itself is simple. The engineering focus is security: the website and its key are public, yet each person's data stays locked to them inside the database, and no secret key sits in the browser, the code or the git history.

> **Note:** It has run in production with real data since November 2026. It was built for one main user, but sign-up is open, so other people can use it too, and each account sees only its own data. This repo is a cleaned public copy of the private production repo, with personal data removed and the history starting from a single commit.

<p>
  <img src="docs/images/sign-in.png" width="190" alt="Sign-in screen">
  <img src="docs/images/home.png" width="190" alt="Home screen with Schengen days left">
  <img src="docs/images/quick-check.png" width="190" alt="Quick check showing a trip over the limit by 3 days">
  <img src="docs/images/export.png" width="190" alt="Export as PDF or JSON">
</p>

*Screens from demo mode, with sample data.*

> Day counts are estimates. Confirm entry rules with official sources before travel.

## The problem

A US passport holder can spend at most 90 days in any 180-day period in the Schengen Area, while the UK and Ireland each set their own separate limits. Because the window rolls forward every day, counting by hand is slow and easy to get wrong.

The data behind those counts is also personal, since it shows where someone was, when, who they met and where they stay. That gave the app two requirements:

1. Answer "can I take this trip?" in seconds, on a phone.
2. Make sure nobody but the owner can ever read that data, even though the site is public and anyone can create an account.

## Find, fix, prove

Security you can prove beats security you promise, so the app was reviewed against its own second requirement. Each gap was found, fixed, and checked before and after the fix.

| Gap found | Before | After | Proof |
|---|---|---|---|
| A user could attach an item to another user's city | Database accepted it | Database refuses it | [Before and after](docs/evidence/f-01-cross-account-link.txt) |
| The PDF report did not check saved links | A `javascript:` link passed through | The link is dropped | [Before and after](docs/evidence/f-02-unsafe-links.txt) |
| User separation was only checked by hand | No saved proof | 34 automated checks on every build, including attacks by a second user, and a weakened rule stops the release | [Test output](docs/evidence/access-rules.txt) |
| Sign-in codes stayed valid for an hour | 3600 seconds | 600 seconds | [Before](docs/evidence/supabase-otp-length.png), [after](docs/evidence/supabase-otp-expiry-after.png) |

Five more findings are still open and one is accepted, each with its reason and planned fix, in the **[findings report](docs/findings.md)**.

The **[evidence pack](docs/evidence-pack.md)** lists every control with its proof, and answers the questions a customer's security review usually asks, including the ones where the answer is no.

This is a self-assessment by the person who built the app, not an independent audit.

## How the data is protected

- **Each user reaches only their own rows.** Row Level Security (RLS) is a database rule that checks every row on every request, and it is on for all 5 tables.
- **Logged-out visitors get nothing.** Reading and adding rows are refused on every table.
- **There are no passwords to steal.** Sign-in uses a 6-digit email code that works once and expires after 10 minutes.
- **Photos are private.** Each person can only touch their own folder, and view links expire after 1 hour.
- **No secret key is in the browser, the code or the git history.** The app carries only the publishable key, which is designed to be public.
- **A bad change cannot go live.** The tests run before every release, and a failure keeps the last good version online.

## Architecture

```mermaid
flowchart LR
  U["Phone or laptop browser"]
  subgraph CF["Cloudflare Pages"]
    S["App files and security headers"]
  end
  subgraph SB["Supabase, East US"]
    A["Auth: 6-digit email codes"]
    D[("PostgreSQL: RLS on every table")]
    ST["Storage: private photo bucket"]
  end
  M["SMTP email sender"]
  G["GitHub repo"]
  GA["GitHub Actions: keep-alive"]
  G -- "push to main: test, build, deploy" --> S
  U -- "loads the app" --> S
  U -- "asks for a code, then signs in" --> A
  A -- "sends the code" --> M
  U -- "reads and writes own rows only" --> D
  U -- "uploads own photo only" --> ST
  GA -- "twice a week: are you awake?" --> D
```

The browser talks to Supabase directly, so there is no server of our own to patch and all access control lives in the database. See [docs/architecture.md](docs/architecture.md) for each flow, step by step.

## Tech stack

| Layer | Tool | Why |
|---|---|---|
| App | React 19, TypeScript, Vite, Tailwind CSS 4, date-fns | A plain single-page app (one web page that changes screens without reloading), which can be wrapped as a phone app later. |
| Login, database, files | Supabase (Auth, PostgreSQL, Storage), free plan | Email codes are built in, and access rules run inside the database. |
| Hosting | Cloudflare Pages, free plan | A free HTTPS address that rebuilds on every push to `main`. |
| Login emails | Custom SMTP set in Supabase | Supabase's built-in sender only reaches its own team members. |
| Automation | GitHub Actions | Keeps the free database from pausing. |
| Quality gates | Vitest (127 tests), PGlite, TypeScript type check, oxlint, npm audit | The build stops if any test or type check fails. PGlite is a small in-memory Postgres, used to attack the access rules without touching live data. |

Every service runs on its free plan.

## Key features

- **Day counter:** Schengen 90 days in any 180, UK up to 6 months per visit and Ireland up to 90 days per visit, with entry and exit days both counted.
- **Quick check:** pick a country and dates, and the app answers OK or over by N days, along with the latest exit that fits and the earliest arrival on which the whole stay fits.
- **Dashboard and calendar:** days used and left per zone, the next day that frees up, and a month view coloured by zone.
- **Trip log, city checklists, people by city, preferences and a profile photo.**
- **Export as PDF or JSON:** a readable report and a machine-readable backup, both built in the browser.
- **Editable visa rules:** one JSON file, [`visa-rules.json`](visa-rules.json), checked strictly at build time.
- **Installable** to the phone home screen.

## Quick start

This runs the app on a laptop in demo mode, with sample data and no accounts needed. It needs Node.js 26, the version pinned in `.node-version`.

```bash
# Run in the repo folder. Installs packages, runs the tests, then starts the app.
npm install
npm test
npm run dev
```

Expected test result:

```text
 Test Files  14 passed (14)
      Tests  127 passed (127)
```

Then open `http://localhost:5173/?demo` in a browser. Without `?demo`, the app shows "Not connected yet" until Supabase is set up.

To deploy your own copy with real sign-in, follow [docs/setup.md](docs/setup.md).

## Repo layout

| Path | What it is |
|---|---|
| `src/engine/` | The day counter, written in plain TypeScript with no screens and tested on its own. |
| `src/screens/`, `src/components/` | The app screens and shared parts. |
| `src/auth/` | Sign up and log in with email codes. |
| `src/data/` | Reading and writing Supabase tables, photo upload and export. |
| `visa-rules.json` | The visa rules as plain data. |
| `supabase/` | The SQL that builds the database, its access rules and the photo bucket, run in order from 001 to 004, plus the tests that attack those rules. |
| `public/_headers` | Security headers sent by Cloudflare Pages. |
| `.github/workflows/keep-alive.yml` | The twice-weekly keep-alive job. |
| `docs/` | Findings, evidence pack, architecture, decisions, setup, screenshots and saved proof. |

## Results

- In production since November 2026 at a free `pages.dev` address.
- 127 automated tests pass, 34 of them on the access rules, TypeScript and lint checks are clean, and `npm audit` finds 0 vulnerabilities.
- Logged-out requests are refused on every table, for reading and writing.
- The keep-alive job succeeded on all 8 runs from November 17 to December 11, 2026, and the longest gap between runs was about 4 days, well inside the 7-day pause limit.
- Export tested on an Android phone.

## Limits

- **Day counts are estimates.** Six visa rules are still waiting to be checked against official sources and are listed under `toVerify` in [`visa-rules.json`](visa-rules.json). The UK visa type is not yet confirmed, so Standard Visitor rules are assumed.
- **The Supabase account owner can read the raw tables** in the Supabase dashboard, because RLS protects users from each other, not from whoever runs the project.
- **Sign-up is open.** Anyone can create an account and sees only their own data, but each sign-up sends an email through the same mailbox, which has daily sending limits.
- **Login codes are sent from a personal Gmail account for now**, so anyone who can open that mailbox could read a fresh code and use it. This is one of the two most serious open findings, and the fix is planned ([F-04](docs/findings.md#f-04-whoever-opens-the-sending-mailbox-can-read-sign-in-codes)).
- **No Content-Security-Policy header yet.** A CSP tells the browser which scripts may run, which limits the damage an injected script can do.
- **No restore button.** Exports can be downloaded but not loaded back into the app, and the free plan has no downloadable backups.
- **No offline mode.**
- **Not yet tested:** home-screen install, export on iPhone, one signed-in user opening another user's photo on the live site, removal of GPS data from a photo, the setup guide followed from zero on a new project, and the email GitHub sends when the keep-alive fails.

## More

- [docs/findings.md](docs/findings.md): what was found, fixed and left open.
- [docs/evidence-pack.md](docs/evidence-pack.md): controls, proof and security questionnaire answers.
- [docs/architecture.md](docs/architecture.md): every flow, step by step.
- [docs/decisions.md](docs/decisions.md): each major choice, the options and why.
- [docs/setup.md](docs/setup.md): from zero to deployed, with expected output.
- [docs/evidence/](docs/evidence/): saved proof.

Built, secured and maintained by [Emmanuel Ibegbu](https://github.com/Emmanuel-25-Ibegbu), Cloud Security and DevOps Engineer.
