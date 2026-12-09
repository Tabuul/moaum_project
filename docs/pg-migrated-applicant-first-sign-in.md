# A migrated postgraduate applicant signs in on either number first (V709)

The University's word of 30 October 2026, with the sign-in page refusing an old-portal number (`S00220260204082731`, "Wrong
username or password"): "pg admitted programme cant login from the migrated lagacy data". Asked what a migrated applicant's first
password should be, the University chose **either number**: the old portal's or this portal's `PG/YY/NNNNNN`.

## Why they could not sign in

- **The sign-in page sent the number to the wrong door.** It reads the number typed to choose a door: `PG/YY/NNNNNN` goes to the
  postgraduate applicant's door, but a number of no shape it knows went to the staff door alone. The postgraduate door finds a
  migrated applicant by the old portal's number (V675), but was never asked.
- **Nobody knew the password.** V675 opens a migrated applicant's sign-in sealed: a cost-12 hash of a secret nobody holds. The
  applicant was to use "Forgot password" on their email, which many do not have or did not read.
- **The student portal was sealed too.** An applicant the old portal had screened is admitted to the register by the migration,
  and the student account copies the applicant's (sealed) password.

## What changed

- **The sign-in page.** A number of no known shape that the staff door refuses is tried at the postgraduate door. The hint under the
  username says "A member of staff on the staff number, or a postgraduate or JUPEB student on the old portal's number" (the
  JUPEB words since V718), and names a
  `PG/YY/NNNNNN` number as a postgraduate applicant's.
- **Either number is the first password.** An applicant the migration creates is to choose their own password
  (`pg_applicant.must_change_password`, the flag V706's reset uses). While it holds, the postgraduate door opens the account on the
  old number or the new one, however its letters and spaces are typed, and the portal opens nothing but "Choose your own password"
  until they do. Either number is accepted as the current password there; neither is accepted as the new one. Once they choose
  their own, the numbers open nothing.
- **The student portal on the admission number.** When an application gains its student while the applicant is still on a number,
  the student account is flagged to change too, so the student door's first password is the admission number (as for every
  student's first sign-in). The password the applicant chooses on the applicant portal, or by the reset link, is carried to the
  student account, so what the application page tells the student about signing in to the student portal holds. V709 carried it
  only to an account that still held the applicant's earlier password and had never been signed into; since V817 it is carried
  to that account too, and to every account still on its first password whatever it holds and whether or not it was signed into,
  but never a password that is the student's own admission or matriculation number (section "V817 (9 December 2026)" below).
- **The notice.** The migration's email and SMS say to sign in with the old number, the new number or the email, and that either
  number is the first password; the admitted are told the admission number is their first password. An applicant who had applied
  on this portal and was linked by the migration keeps their own password and is told as before.
- **Those already migrated.** V709 puts every applicant the migration created, who has never signed in and never had a reset
  (by the School or by the link), on either number, and their student accounts never signed into on the admission number. The
  migration's notice in the deploy log gives both counts. They were told to use "Forgot password"; that still works too.
- No number is hashed into the accounts: hashing thousands at cost 12 would hold a deploy and an import for minutes. The numbers
  are compared at the door while the flag holds.

## Checked

- check.sql V709: an applicant written while the migration runs is to choose their own, one from the public form is not; on the
  register the first's student account opens on the admission number and the second's does not; the chosen password is carried to
  the student account never signed into, and a later change on the applicant portal, once the student has signed in on the
  password the account took, is not carried (V709's property, which V817 leaves true: the account the first carry opened is no
  longer on its first password, and V817 widens only which accounts take a first choice); no migrated applicant is left that
  nobody can open.
- V709 on applicants migrated the V675 way: an offer and an admitted applicant put on either number (the student account on the
  admission number); one already signed in, and one who applied here and was linked, left as they were.
- `PgMigrationIT.aMigratedApplicantSignsInOnEitherNumberFirstAndChoosesTheirOwn`: three applicants migrated through the API with
  old-portal numbers of the University's shape. The old number opens as the first password, however typed, and so does the new;
  nothing else opens; the portal asks for the change first; neither number is accepted as the new password; afterwards only the
  chosen password opens. The admitted one signs in to the student portal on the admission number; for another, the password chosen
  on the applicant portal opens the student portal and the admission number no longer does. The notices say how to sign in.

## V817 (9 December 2026)

The owner's word of 9 December 2026, with a screenshot of the application page of a postgraduate applicant the University's old
portal had admitted and V712 had put on the register (admission number `MOAUM/ADM/25/000011`): "pdg admitted student cant login
nor change password". The screenshot shows the application page's green box for an admitted applicant: the admission number alone
(no matriculation number has been issued, so the admission number is the number the student signs in on), the **Go to the Student
Sign-in** button, and a sentence telling the student to sign in to the student portal with the admission number and the password
chosen on the applicant portal. That page opens only to an applicant who has already chosen a password of their own, because the
applicant portal holds a migrated applicant, or one the University has reset, at its change-password page until they do. Nobody
could read the live record, so which of the states below this student was in is not established; each was reproduced on made-up
applicants, and V817 mends all three causes.

### Why the student could neither sign in nor change the password

1. **The carry's old rule.** The password an applicant chooses on the applicant portal (or by the reset link) is copied to the
   student account (`admissions.pg_applicant_password_carried`, V709). V709 copied it only when the student account still held the
   applicant's earlier password and had never been signed into. Two ordinary events broke that: the School or ICT Support put the
   applicant's password back to the application number before the applicant chose one (a reset changes the applicant's password
   only, V706, V710, V714), or the student signed in once on the admission number and left the forced change page without choosing.
   The page still told the student to use "the password you chose here"; the student door refused it as a wrong password, five
   wrong tries locked the account for fifteen minutes (the admission number too), and the only change-password page the student
   could reach was the applicant portal's, which changes the applicant's password and never reached the student account. A
   student who cannot sign in has no session, so the student portal's own change-password page could not be reached either.
2. **The accounts already in that state stayed in it.** Nothing had gone back to carry the password for them.
3. **ICT Support's reset was refused for ever.** The desk's reset to the default credential (`iam.student_reset_check`, and
   `helpdesk.bulk_reset_check` for the bulk reset and the resets from tickets) refused the student with `RESET_NO_MATRIC` (no
   matriculation number yet) and `RESET_STATUS` (an admitted student's status is not one the desk's policy lists, and the
   policy cannot list it), although the student door already opens on the admission number as the first password. Only the
   one-hour link and a temporary password on a ticket were left.

### What V817 does

**The carry.** `admissions.pg_applicant_password_carried` is restated by presence-checked anchors from the live text. It still
fires when an applicant's password changes and the applicant is not asked to change it (`NOT must_change_password`), and still
sets the student account's password to the applicant's, clears the change flag (`must_change = false`), the failed-attempt count
and the lock. What it carries to changed:

```
s.temp_expires_at IS NULL
AND ((s.password_hash = OLD.password_hash AND s.last_signed_in_at IS NULL)     -- V709's rule, kept
     OR (s.must_change AND s.support_reset_at IS NULL))                         -- V817
AND NOT admissions.pg_password_is_a_student_number(NEW.password_hash, s.student_id)   -- V817
```

The third clause stands over both alternatives: whatever the account holds, a password that is the student's own number is not
carried.

| The student account | The password chosen on the applicant portal is |
|---|---|
| still on its first password (must change, no temporary password, no ICT Support reset), whatever hash it holds, signed into or not | carried (V817) |
| holds the applicant's earlier password and was never signed into (V709), even when it is not asked to change | carried |
| chosen by the student on the student portal (no longer asked to change, and its password is no longer the applicant's) | not carried: from then on the two are separate passwords |
| holding a temporary password ICT Support issued on a ticket | not carried |
| reset by ICT Support to the default credential and not yet changed by the student (`support_reset_at` set) | not carried |
| a password that is the student's own admission or matriculation number, in a shape the guard below sees, whatever the account holds | not carried: the account keeps what it holds. An account on its first password stays on it: the admission number opens it, and the student chooses a new password at once |

**A password that is the student's own number.** The student door refuses a person's own admission or matriculation number as soon
as it is a chosen password (V428), so a password of that kind, carried, would shut the student out for good: the first-password
way in closes when the account takes it, and the door then refuses the number. Before V817 the applicant portal accepted such a
password, so some applicants chose one. The migration's guard, `admissions.pg_password_is_a_student_number(hash, student)`, keeps
it out of the carry and out of the repair. A stored hash cannot be read back, so the guard compares the hash with the number
itself, for the admission number and for the matriculation number, in the shapes a keyboard makes:

- the number as it stands on the student record (as typed, for example `MOAUM/ADM/25/000011`);
- in capitals, in small letters, with the first letter of each part capitalised (`Moaum/Adm/25/000011`) and with only the first letter of the whole number capitalised (`Moaum/adm/25/000011`, which a keyboard that capitalises the first letter makes);
- each of these with a space before it or a space after it (one space, at one end).

What the guard cannot see: the student door ignores any amount of space (or a tab) at either end and any mixture of capitals and
small letters, so a password such as the number with a capital in the middle of a part (`MOAum/ADM/25/000011`), with a space at
both ends, or with a tab or more than one space at one end, is not recognised. It is carried, the account leaves its first password, and the student door then refuses the number for ever (it
answers that the student's own number is not the password, and tells the student to use the password chosen or Forgot password).
Such a student is put back on the first password by ICT Support's reset, which these students now have (the section "What ICT
Support does for such a student" below); the one-hour link of "Forgot password" also sets a new password when the contact on the
student record is good. A password that merely holds the number among other characters is not refused by the door and is
carried like any other.

**The repair.** `admissions.pg_repair_student_passwords()` is created and called once by the migration, and can be called again
(a second call finds none). It sets a student account to the applicant's password, with the change flag, the failed-attempt count
and the lock cleared, when the account is still on its first password (must change, no temporary password, no ICT Support reset)
and holds a different password, and the applicant has signed in and is not asked to change their password, and the password is
not the student's own number (the same guard). It answers how many it repaired; the migration does not record that count. It
touches nothing else: not an account whose student chose a password, not one with a temporary password or an ICT Support reset,
not an applicant who has never signed in or is still on a number, not a password that is the student's own number, not the
applicant's own record.

**The reset checks.** In `iam.student_reset_check` (the single reset, the Bursary's resets) and `helpdesk.bulk_reset_check` (the
bulk reset, the login-ticket reset of V582 and V594, which call it) the two refusals no longer apply to a postgraduate student
(`entry_mode` POSTGRADUATE) with an admission number, no matriculation number and the status ADMITTED. Every other student is
judged as before: a student with no matriculation number who is not such a postgraduate student is still refused
(`RESET_NO_MATRIC`), a status the policy does not list is still refused (`RESET_STATUS`), and the switched-off policy, the merged
record, the scope, the capability, the reason and the ticket and hourly rules apply to these students like any other. The list of
statuses in ICT Support Settings is not changed: the exception stands beside it.

**The applicant portal and the desk's wording (API and screens, no migration).**
- The application page's sign-in sentence says which password opens the student portal, in one of three ways. `GET /api/v1/pg/me`
  answers, in its `student` object beside the numbers and the status, two flags, and the page reads them:
  - `onFirstPassword` is true when the student account is still on its first password (must change, no temporary password): the
    number is both the username and the first password, and the student chooses their own at once. The page shows this after ICT
    Support reset the student account, or when the carry was skipped because the password chosen on the applicant portal was the
    student's own number (above). It cannot show it to an applicant who has not chosen a password of their own: the applicant
    portal holds such an applicant at its change-password page and answers every other request, `/pg/me` included, with 403
    `PASSWORD_CHANGE_REQUIRED`.
  - `passwordIsHere` is true when the student account exists, is not asked to change its password, holds no temporary password,
    and its stored password is the applicant's current one: the password chosen on the applicant portal is the one that opens the
    student portal, with the number. The comparison is of the stored hashes, which cannot be read back.
  - Both false: the student account holds some other password: one the student chose on the student portal or set with a reset
    link, a temporary password ICT Support issued, or a password chosen on the applicant portal that was not carried (a change made
    there after the student had signed in is not carried, as in V709). The page says that the student portal holds a password
    other than the one chosen on the applicant portal, and that a student who has forgotten it uses Forgot password on the
    sign-in page or asks ICT Support.

  The two flags are never both true: one needs the account to be asked to change its password, the other that it is not. A student
  who chose, on the student portal, the very same password as the applicant's holds a different stored hash and is told the third
  sentence, which names no password and stays true. The number the page names is the matriculation number once the Registry has
  issued one, the admission number before.
- The applicant portal refuses a new password that is the student's admission or matriculation number, or carries one of six
  characters or more, on the change-password page and on the reset link alike. The password chosen there is the student's too once
  the carry has copied it, and the student portal never lets a student choose their own number, or a password that holds it; a
  password that is the number itself is refused at the student door as soon as the account is off its first password, so a student
  account that took such a password could not be signed in to with it. One chosen before this refusal existed is the case the
  migration's guard keeps out of the carry and the repair (above).
- The sign-in page's "Forgot password" hint names the admission number and the postgraduate application number.
- The desk's single reset says, in its answer and its ledger entry, that a student with no matriculation number yet signs in with
  the admission number. The words the desk uses for every student (the resolution a login ticket receives, the bulk reset's
  confirmation and its result words, the screens' descriptions) speak of the number the student signs in with, not of the
  matriculation number alone.

### What the student does now

The student portal's username is the admission number until the Registry issues a matriculation number, and the matriculation
number after (the admission number then finds nothing). Typing the admission number at the sign-in page goes to the student
portal; an e-mail address, the postgraduate application number or the old portal's number goes to the applicant portal, which is
the application page again. Five wrong passwords still lock the student account for fifteen minutes, the admission number
included; the carry, the repair and ICT Support's reset with the unlock ticked clear a lock they find.

| The student account is | The student signs in to the student portal with |
|---|---|
| still on its first password, and no password has been chosen on the applicant portal (the usual state when V712 or the migration puts the applicant on the register) | the admission number as the username and as the password. The student portal opens the change-password page and nothing else until the student chooses a password of their own (eight characters or more, never the number or one that holds it); the number then opens nothing |
| still on its first password when the applicant chose a password on the applicant portal, or by the reset link (including after a School or ICT Support reset of the applicant, or a first sign-in left without choosing), and that password is not the student's own number | the admission number and that password. It opens straight into the student portal, and the admission number opens nothing any more |
| still on its first password when the password the applicant chose is the student's own admission or matriculation number, in a shape the guard sees (chosen before the applicant portal refused it) | the admission number as the username and as the password, then the forced change, as in the first row: the guard kept that password out of the account |
| on a password the student chose on the student portal | that password. A password chosen later on the applicant portal does not reach the student portal |
| holding a temporary password from ICT Support | the temporary password, once, within its time; the admission number is refused while it stands |
| reset by ICT Support to the default credential | the admission number as the username and as the password, then the forced change; a password the applicant chooses afterwards is not carried over it |

What the application page says follows the account, once the applicant has chosen a password of their own (before that the
applicant portal holds the applicant at its change-password page, and the student signs in from the sign-in page): for the second
row it says the number and the password chosen on the applicant portal (`passwordIsHere`); for the first-password states (the
third row, and the last row after ICT Support's reset) it says the number is the first password and the student chooses their own
at once (`onFirstPassword`); for a password the student chose or a temporary password it says the student portal holds some
other password, and sends a student who has forgotten it to Forgot password or ICT Support.

The student changes the password later on the student portal's own change-password page (Profile), which is reached once
signed in; the applicant portal's Change password changes the applicant's password only (and the student's too only while the
rule above carries it). "Forgot password" on the sign-in page, given the admission number or the e-mail on the student record,
sends a one-hour link to the e-mail and phone on that record (the admission copied them from the application, and the portal
counts them as confirmed) and sets the student account's password; given the postgraduate application number or the old portal's
number it sets the applicant's password, which the rule above then carries.

### What ICT Support does for such a student

- **The default reset now works.** ICT Support Desk → Student password reset (the Students Account Officer's and the Bursar's
  page is the same), the bulk reset and the reset from Login Issues tickets find the student by admission number and reset them
  to the first password: the student signs in on the admission number as the username and the password and must choose a
  password at once. The sessions the student holds end, the lock is cleared when asked, and the number is never written or shown.
  The desk's answer and its ledger entry say that the student has no matriculation number yet and signs in with the admission
  number. The reset to the admission number is for postgraduate students just admitted only: any other student with no
  matriculation number (an undergraduate, a JUPEB student, a postgraduate student whose status is not ADMITTED) is still refused
  the default reset, and goes by the one-hour link or a temporary password on a ticket. Once the student is matriculated (a
  matriculation number issued and the status changed) the ordinary rules apply, and the reset is to the matriculation number.
- **Not carried over the reset.** While the account stays on the first password the reset gave it (`support_reset_at` is set), a
  password the applicant chooses meanwhile on the applicant portal does not replace it: the student signs in on the number.
- **The one-hour link and the temporary password remain.** The link goes to the contact on the student record; the temporary
  password is issued on the student's ticket, as for every student.
- The PG Applicant Password Reset desk (V706) still resets the applicant's sign-in only; it never touches the student account.

### Tests

- check.sql V817 (made-up applicants admitted as the migration admits them; the block undoes its writes): the password the
  applicant chooses reaches the student account straight after the admission, after the School's reset of the applicant and after a
  first sign-in left without choosing, and clears a lock; it is not carried over a password the student chose, a temporary password
  or an ICT Support reset; the repair mends a diverged account, leaves the others as they are, and finds nothing the second time;
  a password that is the student's own admission number, as typed, in small letters, with the first letter of the number or of each
  part capitalised, or with a space before or after it, is neither carried nor repaired; the default reset is open to an admitted postgraduate student with no
  matriculation number and refused as before to an undergraduate, in the single check and in the bulk check.
- `PgAdmittedStudentSignInIT` (written with V817; made-up applicants admitted through the migration desk) covers: the password
  chosen after the School's reset of the applicant opens the student portal on the admission number, which then opens nothing; a
  student who signed in on the admission number first takes the password chosen afterwards, and a password the student chose on
  the student portal is kept against a later one chosen on the applicant portal; the change page refuses the admission number and
  one that holds it, and the matriculation number once issued, and writes nothing when it refuses; the reset link refuses the same
  and its password opens the student portal; `/pg/me` says, with `onFirstPassword` and `passwordIsHere`, which of the three states
  the student account is in: on the first password right after the admission, on the password chosen here once it is carried, on the
  first password again after ICT Support's reset (a password chosen afterwards is not carried), neither once the student chose
  their own and neither while a temporary password stands; a password chosen before the applicant portal refused it that is the
  admission number in a shape the guard sees (the first letter capitalised, alone or in each part) is not carried, the page says the account is on its
  first password, and the admission number opens the student door with the change forced; ICT Support's default reset, refused
  for an undergraduate with no matriculation number as before, is made for the postgraduate student, judged the same by the bulk
  check, the student signs in on the admission number, is held at the change page and chooses a password.
- `lib/pg-student-signin.test.ts` covers the sentence for each of the three states, the matriculation number named once issued, a
  blank matriculation number read as none, and plain words only.

### Left to the University

- **Migrated applicants whose old-portal e-mail and phone are dead.** "Forgot password" sends its link to the contact copied to
  the student record at the admission, which for a migrated applicant is the old portal's. If it is wrong, no link arrives; the
  student then asks ICT Support, whose default reset (now available) or a temporary password on a ticket opens the account. V817
  checks and corrects no contact.
- **The page's wording.** The application page's sign-in sentences for the three states, and the way the desk words the
  student's number, are the University's to approve; they say only what the server reads.
- **A password already chosen that is the student's own number.** The applicant portal now refuses it. A password chosen that
  way before V817 is not carried to the student account and the repair leaves it (the guard, above): the account stays as it is,
  so one on its first password stays on it, the admission number opens it, and the student chooses a new password at once.
  The guard sees the number as typed, in capitals, in small letters, with the first letter of each part capitalised and with only
  the first letter of the whole number capitalised, each with one space before or after it. It cannot see any other mixture of
  capitals and small letters (for example a capital in the middle of a part), a space at both ends, or a tab: such a password is carried, the student door refuses
  the number for ever, and the student asks ICT Support, whose reset (open to these students since V817) puts the account back
  on its first password, or uses "Forgot password" where the contact on the student record is good.
