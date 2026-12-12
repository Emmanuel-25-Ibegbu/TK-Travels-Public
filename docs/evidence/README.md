# Evidence

This folder holds the saved proof behind the [evidence pack](../evidence-pack.md) and the [findings report](../findings.md). The text files are outputs of commands run between 2026-12-11 and 2026-12-13, with the date inside each file, and the screenshots were taken on 2026-12-11, with the new code expiry added on 2026-12-12, from the production Supabase, Cloudflare and GitHub settings and from the live site. Email addresses, the project address and variable values are hidden or cropped out.

## Command outputs

| File | What it proves |
|---|---|
| [access-rules.txt](access-rules.txt) | 34 checks on the access rules pass. A second user and a logged-out visitor are refused, the owner still gets in, and a weakened rule stops the build. |
| [f-01-cross-account-link.txt](f-01-cross-account-link.txt) | Before the fix, a user could attach an item to another user's city. After it, the database refuses. |
| [f-02-unsafe-links.txt](f-02-unsafe-links.txt) | Before the fix, the PDF report kept a `javascript:` link. After it, the link is dropped. |
| [logged-out-access.txt](logged-out-access.txt) | With only the public key, every table refuses reading and writing, and the photo bucket lists nothing. |
| [build-check.txt](build-check.txt) | The built site holds no secret key and no demo data. |
| [secret-scan.txt](secret-scan.txt) | No key, token or password appears in any commit, and a control check confirms the scan itself works. |
| [tests.txt](tests.txt) | All 127 automated tests pass. |
| [rules-guard.txt](rules-guard.txt) | A broken edit to `visa-rules.json` stops the build before anything is deployed. |
| [dependency-audit.txt](dependency-audit.txt) | `npm audit` finds 0 known vulnerabilities. |
| [keep-alive-runs.txt](keep-alive-runs.txt) | The keep-alive job succeeded on all 8 runs from Nov 17 to Dec 11, 2026, never more than about 4 days apart. |

## Screenshots

| File | What it shows |
|---|---|
| [supabase-policies-1.png](supabase-policies-1.png), [2](supabase-policies-2.png), [3](supabase-policies-3.png) | RLS is enabled on all 5 tables. `checklist_items`, `cities`, `people` and `preferences` each have one "Own rows only" policy, while `trips` has four, one per action, and all of them apply to signed-in users only. |
| [supabase-004-result.png](supabase-004-result.png) | The same-owner rule for checklist items is in place (`rule_in_place` = 1), and no existing item broke it (`items_on_other_owners_cities` = 0). |
| [supabase-avatars-private.png](supabase-avatars-private.png) | The photo bucket is not public and accepts only JPEG, PNG and WebP files up to 5 MB. |
| [supabase-otp-length.png](supabase-otp-length.png) | Before the F-07 fix: email codes are 6 digits and expire after 3600 seconds (1 hour). |
| [supabase-otp-expiry-after.png](supabase-otp-expiry-after.png) | After the F-07 fix: email codes are 6 digits and expire after 600 seconds (10 minutes). |
| [supabase-email-template.png](supabase-email-template.png) | The sign-in email carries the code (`{{ .Token }}`), not a link. |
| [supabase-smtp.png](supabase-smtp.png) | Login emails go out through Gmail's SMTP server on port 465, and the credentials stay in Supabase. |
| [cloudflare-build-settings.png](cloudflare-build-settings.png) | Cloudflare builds from the `main` branch with `npm run build`, which runs the tests, the type check and then the bundle. |
| [cloudflare-variables.png](cloudflare-variables.png) | The only build variables are the project address and the publishable key, with their values hidden. |
| [github-secrets.png](github-secrets.png) | GitHub holds only those same two values for the keep-alive job. |
| [github-actions-runs.png](github-actions-runs.png) | The 8 keep-alive runs, all green. |
| [live-headers.png](live-headers.png) | The live site sends `X-Robots-Tag: noindex, nofollow`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`. |
