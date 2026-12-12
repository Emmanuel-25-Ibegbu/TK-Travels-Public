# Setup: from zero to deployed

These are the steps used to build the live app, in order. They have not been replayed from zero on a brand-new project, so treat the dashboard paths as a guide, since Supabase and Cloudflare move their menus around from time to time.

Placeholders used below:

| Placeholder | Meaning |
|---|---|
| `OWNER/REPO` | Your GitHub account and repository name |
| `PROJECT_REF` | Your Supabase project ID, the first part of `https://PROJECT_REF.supabase.co` |
| `PUBLISHABLE_KEY` | Your Supabase publishable key, starting `sb_publishable_` |
| `YOUR-SITE` | Your Cloudflare Pages name, as in `https://YOUR-SITE.pages.dev` |

**Secrets rule for every step:** the Supabase secret key, the database password and the email app password are never pasted into code, `.env` files, Cloudflare, GitHub or chat. The only key that leaves Supabase is the publishable key.

## What you need

- Node.js 26 and Git on your laptop.
- Accounts on GitHub, Supabase and Cloudflare. Sign up to Supabase and Cloudflare with **Continue with GitHub**, so there is one less password to manage.
- An email account that can send through SMTP with an app password. These steps use Gmail, which needs 2-step verification turned on.

All three services are used on their free plans, and no card is needed.

## 1. Get the code and run the tests

```bash
# Run in a terminal, in the folder where you keep projects.
# Copies the repo, installs packages and runs the tests.
git clone https://github.com/OWNER/REPO.git tk-travel
cd tk-travel
npm install
npm test
```

Expected result:

```text
 Test Files  14 passed (14)
      Tests  127 passed (127)
```

To look around before setting anything up, run `npm run dev` and open `http://localhost:5173/?demo`, where demo mode shows sample data held in memory.

## 2. Create the Supabase project

1. Go to supabase.com and sign in with GitHub.
2. Click **New project** and fill in:

   | Field | Value |
   |---|---|
   | Name | `tk-travel` |
   | Region | East US (North Virginia), or the region closest to your users |
   | Plan | Free |
   | Database password | Click **Generate** and save it in a password manager. The app never uses it. |

3. Wait until the project dashboard opens.

## 3. Build the database and its access rules

Run the four files in [`supabase/`](../supabase/) in order. Each one is safe to run again.

For each file, `001_trips.sql`, then `002_cities_people_profile.sql`, then `003_keep_alive.sql`, then `004_checklist_same_owner.sql`:

1. Open the file in the repo and copy all of it.
2. In Supabase, open **SQL Editor → New query**, paste it and click **Run**.
3. If Supabase warns about "destructive operations", that is expected, because the script drops and recreates its own access rules, so run it anyway.

Expected result for files 001 to 003:

```text
Success. No rows returned
```

File 004 ends with a check that returns one row, and the expected result is:

| rule_in_place | items_on_other_owners_cities |
|---|---|
| 1 | 0 |

What each file creates:

| File | Creates |
|---|---|
| `001_trips.sql` | The `trips` table with RLS on, four owner-only policies and logged-out access removed. |
| `002_cities_people_profile.sql` | The `cities`, `checklist_items`, `people` and `preferences` tables with the same owner-only rule, plus the private `avatars` photo bucket and its owner-only folder rules. |
| `003_keep_alive.sql` | The `keep_alive()` function for the twice-weekly job, which reads no data. |
| `004_checklist_same_owner.sql` | A rule that a checklist item can only belong to a city with the same owner. |

## 4. Set up sign-in by email code

### 4a. Code length and sign-up

Open **Authentication → Sign In / Providers**, scroll down to **Auth Providers** and click the **Email** row, then set:

- **Email OTP Length:** `6`, because the app shows 6 boxes and Supabase's default for new projects is 8.
- **Email OTP Expiration:** `600` seconds (10 minutes), the value used in production.
- **Allow new users to sign up:** on.

### 4b. Email sender (custom SMTP)

Supabase's built-in sender only delivers to members of your Supabase team, and it locks the email templates, so you need to set your own sender.

1. In your Google account, create an app password at myaccount.google.com/apppasswords, name it `Supabase` and copy the 16-letter password.
2. In Supabase, open **Authentication → Emails → SMTP Settings**, turn on custom SMTP and fill in:

   | Field | Value |
   |---|---|
   | Sender email | The Gmail address |
   | Sender name | `TK Travel` |
   | Host | `smtp.gmail.com` |
   | Port | `465` |
   | Username | The Gmail address |
   | Password | The app password, without spaces. Type it here and nowhere else. |

3. Click **Save**.

### 4c. Email templates

Open **Authentication → Emails** and edit **both** the **Magic link or OTP** template and the **Confirm signup** template. New users get the second one on their first sign-in, and if it has no code in it, they get a link instead and cannot sign in.

- **Subject:** `Your TK Travel sign-in code`
- **Body:** replace everything with:

```html
<h2>Your sign-in code</h2>

<p>Enter the code below in the app to sign in. This code expires shortly and can only be used once.</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:6px;margin:16px 0">{{ .Token }}</p>
```

Save each one. This is the template used in production ([screenshot](evidence/supabase-email-template.png)).

## 5. Run it locally with real sign-in

1. In Supabase, open **Project Settings → API Keys** (or the **Connect** button at the top) and copy the **Project URL** and the **publishable** key, but not the secret key.
2. Create your local settings file:

```bash
# Run in the repo folder. Copies the template to a file git ignores.
cp .env.example .env.local
```

3. Open `.env.local` and fill in the two values:

```text
VITE_SUPABASE_URL=https://PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=PUBLISHABLE_KEY
```

4. Start the app:

```bash
# Run in the repo folder. Starts the app at http://localhost:5173.
npm run dev
```

5. Open `http://localhost:5173`, click **Sign up**, enter your email and type the 6-digit code from your inbox.

Expected result: the email arrives from "TK Travel" with a 6-digit code, and the app opens on Home with the tab bar at the bottom.

`.env.local` is covered by the `.env.*` line in `.gitignore`, so it is never committed.

## 6. Deploy to Cloudflare Pages

1. Push the code to your own GitHub repository, which can be private.
2. In Cloudflare, open **Workers & Pages → Create**. Cloudflare shows Workers first, so look for **Looking to deploy Pages? Get started** and use that. You are in the right place when the form has a **Build output directory** box and no **Deploy command** box.
3. Choose **Import an existing Git repository**, then GitHub.
4. When GitHub asks which repositories to allow, choose **Only select repositories** and pick this one, so Cloudflare sees nothing else in your account.
5. Pick the repository, click **Begin setup** and fill in:

   | Setting | Value |
   |---|---|
   | Project name | `YOUR-SITE` |
   | Production branch | `main` |
   | Framework preset | None |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Root directory | leave empty |

6. Add two environment variables:

   | Variable name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | `https://PROJECT_REF.supabase.co` |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | `PUBLISHABLE_KEY` |

   Put only the value in the value box, without typing `VITE_SUPABASE_URL=` in front of it.

7. Click **Save and Deploy**.

Expected result: the build log shows the tests passing, then the Vite build, then a successful deploy at `https://YOUR-SITE.pages.dev`.

Cloudflare reads `.node-version` and builds with Node 26, and every later push to `main` redeploys the site. The two variables are baked in at build time, so if you change them, start a new deploy.

## 7. Point Supabase at the live site

Set **Authentication → URL Configuration → Site URL** to `https://YOUR-SITE.pages.dev` and save, then sign in on the live site the same way as in step 5.

## 8. Turn on the keep-alive job

1. In GitHub, open the repository's **Settings → Secrets and variables → Actions → New repository secret** and add two secrets, with the same values as in Cloudflare:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | `https://PROJECT_REF.supabase.co` |
   | `SUPABASE_PUBLISHABLE_KEY` | `PUBLISHABLE_KEY` |

2. Open **Actions → Keep Supabase awake → Run workflow**.

Expected result: a green tick, with this line in the job log:

```text
Supabase answered: "awake"
```

After that, it runs by itself every Monday and Thursday, and if a run fails, GitHub emails the repository owner.

## 9. Check the security yourself

Run these from any terminal with `curl`, replacing the placeholders.

**Logged-out read is refused:**

```bash
# Tries to read one trip with only the public key, like any visitor could.
curl -s "https://PROJECT_REF.supabase.co/rest/v1/trips?select=*&limit=1" \
  -H "apikey: PUBLISHABLE_KEY"
```

Expected result:

```text
{"code":"42501","details":null,"hint":"Grant the required privileges to the current role with: GRANT SELECT ON public.trips TO anon;","message":"permission denied for table trips"}
```

The hint is Supabase's standard wording, so do not follow it, because the refusal is the point.

**The keep-alive function answers and reads nothing:**

```bash
# Calls the one function logged-out callers are allowed to use.
curl -s -X POST "https://PROJECT_REF.supabase.co/rest/v1/rpc/keep_alive" \
  -H "apikey: PUBLISHABLE_KEY" -H "Content-Type: application/json" -d '{}'
```

Expected result:

```text
"awake"
```

**Security headers are sent:**

```bash
# Shows the security headers on the home page.
curl -sI "https://YOUR-SITE.pages.dev/" | grep -i -E "x-robots|x-frame|x-content|referrer"
```

Expected result, matching [`public/_headers`](../public/_headers):

```text
x-robots-tag: noindex, nofollow
x-content-type-options: nosniff
referrer-policy: strict-origin-when-cross-origin
x-frame-options: DENY
```

Saved results of these checks are in [`evidence/`](evidence/).

## Common problems

| What you see | Likely cause | Fix |
|---|---|---|
| The code email has 8 digits | Email OTP Length is still 8 | Set it to 6 (step 4a). |
| New users get a link, not a code | The **Confirm signup** template has no `{{ .Token }}` | Edit that template too (step 4c). |
| No email arrives | The SMTP settings are wrong, or the app password was revoked | Check step 4b, and create a new app password if needed. |
| The site says "Not connected yet", or sign-in fails straight away | The Cloudflare variables are missing, or a value includes `NAME=` | Fix the values (step 6), then start a new deploy. |
| A tab says it could not load | One of the SQL files was not run | Run the missing file (step 3). |
| The keep-alive job fails | The GitHub secrets are missing, or `003_keep_alive.sql` was not run | The job log names the problem, and steps 8 and 3 cover the fix. |
| A deploy fails after editing `visa-rules.json` | The edit broke the file's format | The build log shows a line starting `visa-rules.json:` that says what is wrong, so fix it and push again. Meanwhile, the live site keeps the last good version. |

## Changing the email sender later

Change the sender email, username and password in **Authentication → Emails → SMTP Settings**, with no code change needed. Then send yourself a test code and delete the old app password in the old Google account.
