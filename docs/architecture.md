# Architecture

This page shows how the parts fit together and walks through each flow. For why each part was chosen, see [decisions.md](decisions.md).

## Diagram

```mermaid
flowchart TB
  subgraph Public["Public: anyone can see these"]
    U["Browser on phone or laptop"]
    S["Cloudflare Pages: app files, security headers, publishable key"]
  end
  subgraph Supa["Supabase project, East US"]
    A["Auth: email codes, sessions"]
    D[("PostgreSQL: 5 tables, RLS on all")]
    ST["Storage: private avatars bucket"]
  end
  subgraph Ops["Build and operations"]
    G["GitHub repo, main branch"]
    B["Cloudflare build: tests, type check, bundle"]
    GA["GitHub Actions: keep-alive, Mon and Thu"]
  end
  M["SMTP sender: login emails"]

  G --> B --> S
  U -->|"load the app"| S
  U -->|"request code, verify code"| A
  A -->|"send code"| M
  M -->|"email"| U
  U -->|"read and write rows, with session token"| D
  U -->|"upload and view own photo"| ST
  GA -->|"call keep_alive"| D
```

There is no application server. The browser calls Supabase directly, and the database decides what each caller may see.

## What is public and what is secret

| Item | Where it lives | Who can see it | Why that is safe |
|---|---|---|---|
| App code and visa rules | Cloudflare Pages and this repo | Anyone | They hold no data and no secrets. |
| Supabase project address and publishable key | Built into the app files, and also stored as GitHub repository secrets for the keep-alive job | Anyone who opens the site | They are designed to be public, and a caller with only these gets "permission denied" on every table ([evidence](evidence/logged-out-access.txt)). |
| A signed-in person's session token | That person's browser storage | That person | It identifies one account, and RLS limits it to that account's rows. |
| Supabase secret key | Supabase dashboard only | The project owner | The app never uses it, and it is not in the code, the build or any CI secret ([evidence](evidence/build-check.txt)). |
| Database password | Supabase dashboard only | The project owner | Neither the app nor any automation uses it. |
| SMTP app password | Supabase Auth settings only | The project owner | It was typed straight into Supabase and has never been in code, chat or CI. |
| Users' data | Supabase PostgreSQL and Storage | Each user sees only their own, while the project owner can see all of it in the dashboard | RLS on every table, plus owner-only storage rules. |

## Flow 1: Opening the app

1. The browser loads the app from Cloudflare Pages over HTTPS.
2. Cloudflare adds the headers from [`public/_headers`](../public/_headers): `X-Robots-Tag: noindex, nofollow` keeps search engines away, `X-Content-Type-Options: nosniff` stops file type guessing, `X-Frame-Options: DENY` stops other sites from framing the app, and `Referrer-Policy: strict-origin-when-cross-origin` limits what leaks in links.
3. If the browser already holds a valid session, the app opens on Home, and if not, it shows the start screen with **Sign up** and **Log in**.

## Flow 2: Signing up and logging in

The app uses a one-time password (OTP), which is a 6-digit code sent by email, so there are no passwords to store, reuse or leak.

1. The person enters their email.
   - **Sign up** calls `signInWithOtp` with `shouldCreateUser: true`, and Supabase creates the account if it does not exist.
   - **Log in** calls it with `shouldCreateUser: false`. If there is no account, Supabase refuses and the app offers **Sign up instead**, which stops a typo from creating a new, empty account.
2. Supabase Auth sends the code through the custom SMTP sender, and both email templates (sign-up and log-in) show the code, not a link ([settings](evidence/supabase-otp-expiry-after.png), [template](evidence/supabase-email-template.png)).
3. The person types the code within 10 minutes, the expiry set in Supabase, and the app calls `verifyOtp`. On success, Supabase returns a session made of a short-lived access token and a refresh token.
4. The Supabase client keeps the session in the browser and refreshes it automatically.

Code: [`src/auth/SignIn.tsx`](../src/auth/SignIn.tsx), [`src/lib/supabase.ts`](../src/lib/supabase.ts).

## Flow 3: Reading and writing data

1. The app sends a request to Supabase's REST API with the publishable key and the person's access token.
2. Supabase runs the query as the database role `authenticated`, with `auth.uid()` set to the person's user ID.
3. RLS applies the policy on that table:
   - **Read and delete:** only rows where `user_id = auth.uid()`.
   - **Add:** `user_id` defaults to `auth.uid()`, and the policy refuses any row whose `user_id` is someone else.
   - **Change:** the row must belong to the person both before and after the change, so nobody can hand a row to another user.
4. Requests without a sign-in run as the role `anon`, which has no permission on any table, so the database refuses them before RLS even runs.

The app asks for every row and never adds its own user filter ([`src/data/trips.ts`](../src/data/trips.ts) line 43, [`src/data/table.ts`](../src/data/table.ts) line 41). So when two accounts each see only their own data, it is the database doing the filtering, not the app, and automated tests attack those rules on every build ([evidence](evidence/access-rules.txt)).

### Data model

Every table has a `user_id` column, which links to the Supabase user and is deleted along with them (`on delete cascade`).

| Table | Holds | Access rule |
|---|---|---|
| `trips` | Country, city, entry date, exit date (empty means "still there") and a note | Four policies (read, add, change, delete), own rows only ([001_trips.sql](../supabase/001_trips.sql)) |
| `cities` | City plans, with or without dates | One policy for all actions, own rows only ([002](../supabase/002_cities_people_profile.sql)) |
| `checklist_items` | Items per city: category, title, notes, map and website links, and whether it is done | The same, plus a link rule that an item can only belong to a city with the same owner ([004](../supabase/004_checklist_same_owner.sql)) |
| `people` | Contacts and organisations by city | The same |
| `preferences` | One row per person: display name, preferences, checklist categories and photo path | The same |

The database also checks basic shape, so country codes must be two capital letters and an exit date cannot come before its entry date.

**Why the link rule matters.** Foreign key checks (the database confirming that a linked row exists) ignore RLS. Before step 004, a signed-in user who knew the random ID of someone else's city could have attached their own checklist item to it. They could never see that city, but if its owner deleted it, the stranger's item would have been deleted too. Step 004 makes the link use the city ID and the owner together, so the database refuses any item whose owner differs from its city's owner ([evidence](evidence/supabase-004-result.png)).

## Flow 4: Profile photo

1. The person picks a photo, and the app redraws it on the device at no more than 512 pixels on the longest side and saves it as a new JPEG. The redrawn copy carries no hidden details such as GPS location ([`src/data/photo.ts`](../src/data/photo.ts) lines 20 to 26).
2. The app uploads it to the private `avatars` bucket at `<user id>/...`.
3. Storage rules allow reading, adding, changing and deleting only when the first folder in the path equals the person's own user ID, and the bucket accepts only JPEG, PNG and WebP files up to 5 MB.
4. To show the photo, the app asks for a signed link that expires after 1 hour, since the bucket has no public links.

## Flow 5: Counting days

All counting runs in the browser, in [`src/engine/`](../src/engine/), using the rules from [`visa-rules.json`](../visa-rules.json), which is bundled at build time.

- **Schengen:** at most 90 days in any 180-day window, where the window ends on the day being checked. A day spent on 3 October drops out of the window 180 days later, on 1 April.
- **Entry and exit days both count** as full days, and a day spent partly in two zones counts for both.
- **UK:** each continuous stretch is one visit, allowed up to 6 months (Standard Visitor rules, still to be verified). To stay on the safe side, the last allowed day is the day before the same date 6 months after entry. Days in the last 12 months are shown as information only.
- **Ireland:** up to 90 days per visit.
- **A trip with no exit date** counts up to today.
- **Quick check** answers OK or over by N days and also gives the latest exit that fits and the earliest arrival on which the whole stay fits. It warns, too, if a new stay would push an already planned trip over the limit.

The rules loader is strict, so a country name instead of a two-letter code, or one country placed in two zones, throws an error with a plain message.

## Flow 6: Build and deploy

1. A commit lands on `main` in GitHub.
2. Cloudflare Pages runs `npm run build`, which runs three steps in order:
   1. `vitest run`: 119 tests, including the visa rules loader and the attacks on the access rules.
   2. `tsc -b`: the TypeScript type check.
   3. `vite build`: the production bundle in `dist/`.
3. If any step fails, the build stops and Cloudflare keeps serving the last good version ([evidence](evidence/rules-guard.txt)).
4. If all of them pass, Cloudflare publishes `dist/` with the headers file.

The Supabase address and publishable key reach the build as Cloudflare environment variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`). Demo mode and its sample data only exist when `import.meta.env.DEV` is true, which is never the case in a production build ([evidence](evidence/build-check.txt)).

## Flow 7: Keep-alive

Supabase's free plan pauses a project after 7 days with no activity, so a small scheduled job keeps it awake.

1. GitHub Actions runs [`.github/workflows/keep-alive.yml`](../.github/workflows/keep-alive.yml) every Monday and Thursday at 09:17 UTC, and it can also be started by hand.
2. The job's GitHub token has no permissions (`permissions: {}`).
3. It sends `POST /rest/v1/rpc/keep_alive` with only the publishable key.
4. The `keep_alive` function returns the fixed word `"awake"`. It reads no tables, runs with the caller's rights (`security invoker`) and uses an empty search path, so it cannot be tricked into running someone else's function ([`supabase/003_keep_alive.sql`](../supabase/003_keep_alive.sql)).
5. Any other answer fails the job, and GitHub then emails the repo owner.

Run history: [evidence/keep-alive-runs.txt](evidence/keep-alive-runs.txt).

## Flow 8: Export

The free plan has no downloadable backups, so the app offers two exports under **Profile → Your data**. Both are built in the browser from data that is already loaded, and nothing extra is sent to any server.

- **Export as PDF** opens the device's print screen with a report of trips, city checklists, people and preferences, and the person then chooses **Save as PDF**.
- **Export as JSON** downloads one file with the same data, without internal IDs or the photo.

Links in the PDF report pass the same check as the Cities screen, which keeps only `http` and `https` web links, so a stored `javascript:` or `data:` link never becomes clickable ([`src/lib/links.ts`](../src/lib/links.ts), tested in [`src/data/report.test.ts`](../src/data/report.test.ts)).

Both buttons stay disabled until every table has loaded, so a partial export cannot happen silently.

## Known gaps

Every open gap, with its severity and planned fix, is in [findings.md](findings.md). These two come from the design itself:

- **No Content-Security-Policy header.** The session token lives in browser storage, so an injected script could read it. The app renders no user-supplied HTML, but a CSP would add a second layer of protection.
- **The project owner can read everything** in the Supabase dashboard, because RLS does not apply to the owner.
