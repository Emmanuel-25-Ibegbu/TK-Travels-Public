# Security findings

This is a security self-assessment of TK Travel, done in three steps: **find** the gap, **fix** it, in code wherever possible, and **prove** it is closed. It was carried out by the person who built the app, so it is not an independent audit.

## Scope

| | |
|---|---|
| **Reviewed** | The app code, the database and its access rules, photo storage, sign-in, the deploy pipeline, the keep-alive job, and the Supabase, Cloudflare and GitHub settings behind them. |
| **Not reviewed** | The inner workings of Supabase, Cloudflare, GitHub and Gmail. No penetration test was done. |
| **Dates** | December 11 and 12, 2026 |
| **Method** | Code and settings review, live requests as a logged-out visitor, and automated attacks on the access rules with two made-up users. |

**Severity** is a judgement based on how bad the result would be and how easy it is to reach. **Medium** means another person's account or data could be lost or reached if something else goes wrong first. **Low** means the harm is small or hard to cause. **Info** means the protection worked, but the proof was too thin.

## Summary

| ID | Finding | Severity | Status |
|---|---|---|---|
| [F-01](#f-01-a-user-could-attach-an-item-to-another-users-city) | A user could attach an item to another user's city | Low | **Fixed** |
| [F-02](#f-02-the-pdf-report-did-not-check-saved-links) | The PDF report did not check saved links | Low | **Fixed** |
| [F-03](#f-03-two-claims-were-wider-than-their-proof) | Two claims were wider than their proof | Info | **Fixed** |
| [F-04](#f-04-whoever-opens-the-sending-mailbox-can-read-sign-in-codes) | Whoever opens the sending mailbox can read sign-in codes | Medium | Open |
| [F-05](#f-05-there-is-no-tested-way-to-restore-data) | There is no tested way to restore data | Medium | Open |
| [F-06](#f-06-there-is-no-content-security-policy) | There is no Content-Security-Policy | Low | Open |
| [F-07](#f-07-sign-in-codes-stayed-valid-for-an-hour) | Sign-in codes stayed valid for an hour | Low | **Fixed** |
| [F-08](#f-08-nothing-alerts-on-suspicious-activity) | Nothing alerts on suspicious activity | Low | Open |
| [F-09](#f-09-open-sign-up-has-no-bot-check) | Open sign-up has no bot check | Low | Open |
| [F-10](#f-10-the-project-owner-can-read-all-data) | The project owner can read all data | Low | Accepted |

## Fixed, with before and after proof

### F-01: A user could attach an item to another user's city

**Find.** Every table had Row Level Security (RLS), the database rule that limits each person to their own rows. However, the database check behind a link between two tables ignores RLS, so a signed-in user who knew the random ID of someone else's city could attach their own checklist item to it.

**Why it matters.** The attacker still could not read that city, and the ID is hard to guess, which keeps the severity low. It did break the rule that accounts never touch each other, and that kind of gap grows as an app does.

**Fix.** [`004_checklist_same_owner.sql`](../supabase/004_checklist_same_owner.sql) makes the link use the city and its owner together, so the database refuses an item whose owner does not match.

**Prove.**

| | The same request, as another user |
|---|---|
| Before | Accepted, 1 row added |
| After | Refused, error 23503 |

Both answers are in [f-01-cross-account-link.txt](evidence/f-01-cross-account-link.txt). The [live result](evidence/supabase-004-result.png) shows the rule in place in production, with no existing item breaking it.

### F-02: The PDF report did not check saved links

**Find.** The Cities screen kept only normal web links, but the PDF report printed saved links without the same check.

**Why it matters.** A saved link starting with `javascript:` would run code instead of opening a page. Each person only sees links from their own account, so the severity is low.

**Fix.** The report now uses the same check as the Cities screen ([`src/data/report.ts`](../src/data/report.ts), [`src/lib/links.ts`](../src/lib/links.ts)).

**Prove.**

| | A saved link of `javascript:alert(1)` |
|---|---|
| Before | Passed straight into the report |
| After | Dropped |

Both test runs are in [f-02-unsafe-links.txt](evidence/f-02-unsafe-links.txt).

### F-03: Two claims were wider than their proof

**Find.** The documents said one user cannot see another's data, but that had only been checked by hand with nothing saved. They also said logged-out writing is refused on all 5 tables, while the saved proof covered one.

**Why it matters.** The protection was working, but a claim nobody can check is worth little to a reviewer.

**Fix.** [`supabase/access-rules.test.ts`](../supabase/access-rules.test.ts) now attacks the rules with two users and a logged-out visitor, on all 5 tables and the photo folder. It runs on every build, so a weakened rule stops the release.

**Prove.**

| | Before | After |
|---|---|---|
| One user reaching another's data | Checked by hand, nothing saved | 34 automated checks in [access-rules.txt](evidence/access-rules.txt) |
| Logged-out writing | Proof for 1 of 5 tables | Proof for all 5 in [logged-out-access.txt](evidence/logged-out-access.txt) |
| A weakened rule | Nothing would have caught it | The build stops, shown in [access-rules.txt](evidence/access-rules.txt) |

### F-07: Sign-in codes stayed valid for an hour

**Find.** Codes work once, but an unused one lasted 3600 seconds, which is longer than anyone needs to type 6 digits.

**Why it matters.** Anyone who saw the email had a full hour to use the code before its owner did.

**Fix.** The expiry in Supabase was lowered to 600 seconds, which is 10 minutes. No code change was needed.

**Prove.**

| | Email OTP expiration in the live project |
|---|---|
| Before | [3600 seconds](evidence/supabase-otp-length.png) |
| After | [600 seconds](evidence/supabase-otp-expiry-after.png) |

## Open, with the planned fix

### F-04: Whoever opens the sending mailbox can read sign-in codes

Sign-in codes are sent from a personal Gmail account, which keeps a copy of each email in its Sent folder. Anyone with access to that mailbox could request a code for a known email address, read it there and sign in as that person while the code is still valid. The mailbox does have two-step verification, which Google requires before it allows the app password used here.

**Planned fix:** send codes from a dedicated account that nobody uses day to day, with access limited to one person. Codes now last 10 minutes instead of an hour (F-07), which already narrows the window.

### F-05: There is no tested way to restore data

People can export their data, but an export cannot be loaded back in, and the free database plan has no downloadable backups. A serious mistake or a lost project could mean lost data.

**Planned fix:** build an import, or move to a plan with backups, then run a restore and save the result.

### F-06: There is no Content-Security-Policy

A Content-Security-Policy tells the browser which scripts may run. The app shows no raw HTML from users, so there is no known way to inject a script, but this header would limit the damage if one were ever found.

**Planned fix:** add the header in [`public/_headers`](../public/_headers), test it on a preview deploy, then save the headers before and after.

### F-08: Nothing alerts on suspicious activity

GitHub emails the owner if the keep-alive job fails, but nobody is told about repeated failed sign-ins or a sudden jump in sign-ups.

**Planned fix:** review the Supabase sign-in logs on a schedule, and add alerts when the app moves to AWS.

### F-09: Open sign-up has no bot check

Anyone can create an account, and each request sends an email through one mailbox with a daily limit. Someone flooding the form could use up that limit and stop real users from receiving their codes. Their data would not be exposed.

**Planned fix:** add a bot check to the sign-up form, or close sign-up if it is no longer needed.

## Accepted

### F-10: The project owner can read all data

RLS protects users from each other, not from the person who runs the Supabase project. That is normal for a hosted database, and it is accepted because that access belongs to the project owner alone and the app has no fields for passwords, passport numbers or payment details.

## Still to be tested

- A sign-in code being refused once its 10 minutes have passed. The proof for F-07 is the live setting.
- One signed-in user trying to open another's photo on the live site. The rules pass in the test database, but Supabase's own storage service was not part of that test.
- Removal of GPS data from an uploaded photo.
- The email GitHub sends when the keep-alive job fails.
