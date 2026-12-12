# Evidence pack

When a bigger customer asks "how do we know our data is safe with you?", this is the page that answers. It lists each control with its proof, then answers the questions a customer's security review usually asks.

**Read this first.** This is a self-assessment, not a SOC 2 audit or a certification. SOC 2 is a report that only a licensed CPA firm can issue. The references below, such as CC6.1, point to the SOC 2 criteria each control relates to, so a reviewer can find their way around, and the matching is our own.

The gaps are listed next to the strengths on purpose. Each `F-` number links to a finding in [findings.md](findings.md).

## Controls

| Control | SOC 2 area | How it was tested | Result | Proof |
|---|---|---|---|---|
| **Each user reaches only their own data.** Row Level Security (RLS) checks every row on every request, on all 5 tables. | CC6.1, CC6.3 | Automated attacks by a second user on all 5 tables, plus a check by hand on the live site with two accounts | Pass | [access-rules.txt](evidence/access-rules.txt), live rules [1](evidence/supabase-policies-1.png), [2](evidence/supabase-policies-2.png), [3](evidence/supabase-policies-3.png) |
| **Logged-out visitors get nothing.** Every table permission is removed for them. | CC6.1, CC6.6 | Live requests to read and add rows on all 5 tables | Pass | [logged-out-access.txt](evidence/logged-out-access.txt) |
| **Records cannot be linked across accounts.** An item and its city must have the same owner. | CC6.1 | The same attack before and after the fix | Pass | [f-01-cross-account-link.txt](evidence/f-01-cross-account-link.txt), [live result](evidence/supabase-004-result.png) |
| **There are no passwords.** Sign-in uses a 6-digit email code that works once and expires after 10 minutes. | CC6.1, CC6.2 | Signed in by hand on the live site, settings reviewed | Partly, see F-04 and F-09 | [Code settings](evidence/supabase-otp-expiry-after.png), [email template](evidence/supabase-email-template.png) |
| **Photos are private.** Each person can only touch their own folder, only images up to 5 MB are accepted, and view links expire after 1 hour. | CC6.1, C1.1 | Automated attacks by a second user on the folder rules | Pass in the test database, not yet tested on the live site | [access-rules.txt](evidence/access-rules.txt), [bucket settings](evidence/supabase-avatars-private.png) |
| **Photos are redrawn before upload**, which is meant to remove hidden details such as GPS location. | C1.1 | Code reviewed, not tested with a photo that has GPS data | Not yet tested | [photo.ts](../src/data/photo.ts) |
| **Demo data never reaches the live site.** Demo mode exists only in development builds. | CC8.1 | Searched the built site | Pass | [build-check.txt](evidence/build-check.txt) |
| **No secret key is in the browser or the code.** The app carries only the publishable key, which is designed to be public. | CC6.1 | Searched the built site and every commit | Pass | [build-check.txt](evidence/build-check.txt), [secret-scan.txt](evidence/secret-scan.txt) |
| **Secrets stay with the provider that uses them.** The email password is only in Supabase, while Cloudflare and GitHub hold just the project address and the publishable key. | CC6.1, CC6.3 | Settings reviewed | Pass | [SMTP](evidence/supabase-smtp.png), [Cloudflare](evidence/cloudflare-variables.png), [GitHub](evidence/github-secrets.png) |
| **Saved links can only open web pages.** | CC6.6 | Automated test, run on the code before and after the fix | Pass | [f-02-unsafe-links.txt](evidence/f-02-unsafe-links.txt) |
| **The site sends security headers**, which also keep it out of search engines. | CC6.6 | Read from the live site | Partly, see F-06 | [live-headers.png](evidence/live-headers.png) |
| **A bad change cannot go live.** The build runs 119 tests first, including the access rule attacks. | CC8.1 | Broke a visa rule and an access rule on purpose, and the build stopped both times | Pass | [rules-guard.txt](evidence/rules-guard.txt), [access-rules.txt](evidence/access-rules.txt), [build settings](evidence/cloudflare-build-settings.png) |
| **Automation has the least access it needs.** The keep-alive job has no permissions on the repo, reads no data and uses no third-party actions. | CC6.3 | Workflow reviewed, run history checked | Pass | [keep-alive.yml](../.github/workflows/keep-alive.yml), [keep-alive-runs.txt](evidence/keep-alive-runs.txt) |
| **Packages have no known vulnerabilities.** | CC7.1 | `npm audit`, run by hand | Pass on December 12, 2026 | [dependency-audit.txt](evidence/dependency-audit.txt) |
| **The database stays awake.** A job calls it twice a week, so the free plan does not pause it. | A1.2 | 8 runs checked | Pass | [github-actions-runs.png](evidence/github-actions-runs.png) |
| **Data can be restored after a loss.** | A1.2, A1.3 | Not tested | Gap, see F-05 | None |
| **Suspicious activity raises an alert.** | CC7.2 | Not in place | Gap, see F-08 | None |

## Security questionnaire, answered

These are the kinds of questions a customer sends before signing. Each answer is short enough to paste into a form, and says no where the answer is no.

| Question | Answer | Proof |
|---|---|---|
| Where is customer data stored? | In Supabase, in the East US (North Virginia) region. | [Decision 5](decisions.md) |
| Is data encrypted while it travels? | Yes. The site and its database are reached over HTTPS, and Supabase states that all customer data is encrypted in transit with TLS. | [Supabase security page](https://supabase.com/security) |
| Is stored data encrypted? | Yes, by the provider. Supabase states that customer data is encrypted at rest with AES-256. This is their statement, and we have not tested it. | [Supabase security page](https://supabase.com/security) |
| How do you keep one customer's data away from another's? | The database checks the owner of every row on every request, so a mistake in the app cannot expose another account. | [access-rules.txt](evidence/access-rules.txt) |
| How do people sign in, and is there multi-factor authentication? | With a one-time code sent to their email. There is no password and no second factor, so the safety of an account depends on the safety of that person's mailbox. | [SignIn.tsx](../src/auth/SignIn.tsx) |
| Who on your side can see customer data? | Only the owner of the Supabase project. See F-10. | None |
| Is two-step verification on for your admin accounts? | Not yet confirmed for Supabase, Cloudflare and GitHub. | None |
| How are passwords and keys stored? | Each one stays with the provider that uses it, and none is in the code or its history. | [secret-scan.txt](evidence/secret-scan.txt) |
| How are changes tested and released? | Every push runs 119 tests and a type check, and a failure stops the release. One person writes and releases the code, so there is no second reviewer. | [tests.txt](evidence/tests.txt) |
| Do you scan for vulnerabilities? | Packages are checked by hand with `npm audit`, with 0 found. The check is not scheduled, and no penetration test has been done. | [dependency-audit.txt](evidence/dependency-audit.txt) |
| Do you have backups, and have you tested a restore? | No. People can export their own data, but restoring it has not been built or tested. See F-05. | None |
| Do you monitor for security events? | Not yet, apart from an email from GitHub if the keep-alive job fails. See F-08. | None |
| Do you have an incident response plan? | There is no written plan yet. | None |
| Can a customer export or delete their data? | They can export everything as a PDF or JSON file and delete their records in the app. Deleting the whole account has to be done by the project owner, which also deletes that person's rows, while their photo file has to be removed separately. | [Data model](architecture.md#data-model) |
| Which outside companies are involved? | Supabase holds the data, Cloudflare serves the site, Gmail sends the sign-in codes, and GitHub holds the code but no customer data. Fonts load from Fontshare and Google, which can see a visitor's IP address. | [Architecture](architecture.md) |
| Are you SOC 2 certified? | No. Supabase states that it holds a SOC 2 Type 2 report, but that covers Supabase and not this app. | [Supabase security page](https://supabase.com/security) |

## How to check this yourself

Run this in the repo folder. It installs the packages, then attacks the access rules with two made-up users in a throwaway database on your own machine.

```bash
npm install
npx vitest run supabase --reporter=verbose
```

Expected result:

```text
 Test Files  1 passed (1)
      Tests  34 passed (34)
```

The live checks with `curl` are in step 9 of [setup.md](setup.md).
