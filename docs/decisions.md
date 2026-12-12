# Decisions

This page lists each major choice, the options considered and why this one won. Most of them were shaped by the same constraints: a short build window, free or low-cost tools only, and personal data that must stay private.

## 1. A web app, not an App Store app

| | |
|---|---|
| **Options** | Native iPhone and Android apps, or a web app that installs to the home screen. |
| **Chosen** | A phone-first web app, built as a plain single-page app. |
| **Why** | There is no App Store review and no developer fee, one codebase works on both phone and laptop, and updates go live on every push. A plain single-page app can also be wrapped as a native app with Capacitor later, without a rewrite. |
| **Trade-off** | No offline mode and no push notifications. |

## 2. Supabase for login, database and file storage

| | |
|---|---|
| **Options** | Supabase, Firebase, AWS Cognito with DynamoDB, Appwrite or PocketBase. |
| **Chosen** | Supabase, on the Free plan. |
| **Why** | Supabase has 6-digit email codes built in, while Firebase sends sign-in links instead and needs server code on a paid plan for codes. Its access rules run inside PostgreSQL as Row Level Security, so they protect the data however it is reached. The data sits in standard tables, so it can move elsewhere later, and server functions are included free if they are ever needed. AWS needed a card and much more setup, and PocketBase needs a server we would have to run ourselves. |
| **Trade-off** | The free plan pauses after 7 days without activity and has no downloadable backups, which decisions 12 and 13 cover. |

## 3. Not AWS, for now

| | |
|---|---|
| **Options** | Build on AWS from the start, or use managed free tiers now and move later. |
| **Chosen** | Free tiers now, with a move to AWS planned once the app needs to scale. |
| **Why** | Cost, and AWS is not needed at this size. Every AWS option compared needed a card on file, while the app runs at $0 on Supabase and Cloudflare. Since the app has no server of its own and no AWS-specific code, moving later means changing where it is hosted and where the data lives, not rewriting it. |
| **Trade-off** | Two providers to manage instead of one. |

## 4. Cloudflare Pages for hosting

| | |
|---|---|
| **Options** | Cloudflare Pages, AWS Amplify Hosting or Firebase Hosting. |
| **Chosen** | Cloudflare Pages, on the free plan and a `pages.dev` address. |
| **Why** | It is free with no card on file and comes with free HTTPS. It rebuilds from GitHub on every push, so editing the rules file on GitHub updates the live site with no other step, and it was the fastest to set up. Amplify needs a card, and Firebase Hosting needs extra setup to rebuild from GitHub. |
| **Trade-off** | The security headers file (`public/_headers`) is specific to Cloudflare, so it would need moving on another host. |

## 5. Region: East US (North Virginia)

| | |
|---|---|
| **Options** | Any Supabase region. |
| **Chosen** | East US (North Virginia). |
| **Why** | The main user is based in the US. |

## 6. Email codes instead of passwords or links

| | |
|---|---|
| **Options** | Passwords, magic links (a sign-in link sent by email) or 6-digit email codes. |
| **Chosen** | 6-digit email codes, also called one-time passwords (OTP). |
| **Why** | There is no password to store, reuse or leak, and codes also work in a future native app, where links that open a browser get awkward. Sign up and log in are separate buttons, and log in refuses unknown emails instead of creating a new, empty account. |
| **Trade-off** | Sign-in depends on the email arriving, and decision 9 covers the sender. |

## 7. Access control in the database, not the app

| | |
|---|---|
| **Options** | Filter by user in the app code, put a server in front of the database, or enforce it in the database with Row Level Security. |
| **Chosen** | RLS on every table, with the rule `user_id = auth.uid()`. Logged-out callers (`anon`) have all table permissions removed, and `user_id` fills itself in from the signed-in user. |
| **Why** | The publishable key is public, so anyone can talk to the database directly, and only rules inside the database hold up against that. A filter in app code can be skipped, and a server would cost money and need patching. The app deliberately does not filter by user, so any mistake in the rules would show up rather than hide. |
| **Proof** | [evidence/access-rules.txt](evidence/access-rules.txt) and [evidence/logged-out-access.txt](evidence/logged-out-access.txt). Two signed-in accounts were also tested by hand on the live site, and each saw only its own data. |

## 8. Only the publishable key leaves Supabase

| | |
|---|---|
| **Options** | Use the secret (service role) key somewhere for convenience, or use only the publishable key outside Supabase. |
| **Chosen** | Only the publishable key, in the browser and in the keep-alive job. The secret key and database password are never copied out of the Supabase dashboard. |
| **Why** | The secret key skips RLS, so if it leaked from a browser, a repo or a CI log, every user's data would be exposed. Never using it removes that risk entirely. |
| **Proof** | [evidence/build-check.txt](evidence/build-check.txt), [evidence/secret-scan.txt](evidence/secret-scan.txt). |

## 9. Login emails through custom SMTP

| | |
|---|---|
| **Options** | Supabase's built-in sender, a Gmail account with an app password, a company Google Workspace address, or a custom domain with Resend. |
| **Chosen** | Gmail with an app password for now, with a planned switch to a company Workspace address. |
| **Why** | Supabase's built-in sender only delivers to the project's own team members, and it locks the email templates. The company Workspace admin had not yet allowed app passwords, so Gmail was used to unblock sign-in. The app password was typed straight into Supabase and is stored nowhere else, and switching later is a settings change with no code change. |
| **Trade-off** | Copies of sent codes stay in that mailbox's Sent folder. An old copy is useless, because each code works only once and expires, but anyone who can open the mailbox could request a fresh code and use it. This is finding [F-04](findings.md#f-04-whoever-opens-the-sending-mailbox-can-read-sign-in-codes). |

## 10. Open sign-up

| | |
|---|---|
| **Options** | Close sign-up after the first account, or keep it open. |
| **Chosen** | Open, with **Sign up** and **Log in** on the start screen. |
| **Why** | The app was built for one main user, but nothing in it is tied to one person, so other people can sign up and use it too. RLS already keeps every account's data apart, so a stranger's account is harmless to everyone else. |
| **Trade-off** | Anyone can create an account, and each sign-up sends an email through the same mailbox, which has daily sending limits. This is worth revisiting if strangers start signing up. |

## 11. Private photo storage with short-lived links

| | |
|---|---|
| **Options** | A public bucket with hard-to-guess file names, or a private bucket with owner-only rules. |
| **Chosen** | A private `avatars` bucket, where each person can only touch the folder named after their own user ID. Photos are viewed through signed links that expire after 1 hour, and only images up to 5 MB are accepted. |
| **Why** | A hard-to-guess name is not access control, because once a public link leaks, it works forever. The photo is also redrawn on the device before upload, so it is small and carries no hidden details such as GPS location. |

## 12. Keep-alive job instead of a paid plan

| | |
|---|---|
| **Options** | Pay for a plan that never pauses, query a real table on a schedule, or call a function that reads nothing. |
| **Chosen** | A GitHub Actions job that runs twice a week and calls `keep_alive()`, which returns the word `"awake"`. |
| **Why** | It is free, and running twice a week leaves room for GitHub starting scheduled runs late. The function reads no data, so giving logged-out callers access to it exposes nothing. The job's GitHub token has no permissions, the job holds only the publishable key, and a failed run emails the repo owner. |
| **Proof** | [evidence/keep-alive-runs.txt](evidence/keep-alive-runs.txt). |

## 13. Export buttons instead of paid backups

| | |
|---|---|
| **Options** | A paid plan with backups, or export from inside the app. |
| **Chosen** | Two buttons under Profile → Your data, one for a readable PDF report and one for a JSON backup file. |
| **Why** | The free plan has no downloadable backups. Exports are built in the browser from data already on screen, so no extra access is needed. |
| **Trade-off** | There is no import button yet, so a JSON file cannot be loaded back in from the app. |

## 14. Visa rules as a data file with a build gate

| | |
|---|---|
| **Options** | Rules written in code, or rules in one JSON file. |
| **Chosen** | [`visa-rules.json`](../visa-rules.json), read by a strict loader, with the build running the tests before anything else. |
| **Why** | Rules change, and this way they can be edited on GitHub without touching code. A bad edit fails the build with a plain message, so it never reaches the live site. |
| **Proof** | [evidence/rules-guard.txt](evidence/rules-guard.txt). |

## 15. Day-count logic kept apart from the screens

| | |
|---|---|
| **Options** | Logic inside the screen components, or logic in plain TypeScript modules. |
| **Chosen** | Plain TypeScript in [`src/engine/`](../src/engine/), with 119 tests across the project. |
| **Why** | The 90/180 rule has edge cases that are easy to get wrong, such as entry and exit days, the rolling window and trips spanning two zones. Plain functions can be tested without a browser. |

## 16. Database changes as SQL files, applied by hand

| | |
|---|---|
| **Options** | Supabase's GitHub integration, which applies changes automatically, or SQL files kept in the repo and run in the SQL Editor. |
| **Chosen** | SQL files in [`supabase/`](../supabase/), run in order in the SQL Editor, each one safe to run again. |
| **Why** | The integration is mainly a paid feature and more machinery than this app needs. The files are a full record of how the database and its access rules were built, so they can be reviewed before running. |
| **Trade-off** | Someone must remember to run new files, which the setup guide lists. |

## 17. Personal data never enters the repo

| | |
|---|---|
| **Options** | Bundle starter data into the app, or keep it outside the repo and load it straight into the database. |
| **Chosen** | Source documents and import scripts are ignored by git, and the starter data was loaded once by the project owner in the SQL Editor. |
| **Why** | The app files are public, so anything bundled into them can be read by anyone who opens the site. |

## 18. Hidden from search engines

| | |
|---|---|
| **Options** | Default hosting with no extra headers, or a headers file. |
| **Chosen** | `public/_headers` sends `noindex, nofollow` along with basic security headers, and the site address uses a neutral name, not a person's name. |
| **Why** | A private app has no reason to appear in search results, and the extra headers are free hardening. |

## 19. Demo mode only in development

| | |
|---|---|
| **Options** | A demo account on the live site, or a local-only demo mode. |
| **Chosen** | `?demo` works only in development builds, with sample data held in memory. |
| **Why** | Screens can be tested without signing in or touching real data, while a demo account on the live site would be one more account to protect. |
| **Proof** | [evidence/build-check.txt](evidence/build-check.txt): no demo data in the production build. |
