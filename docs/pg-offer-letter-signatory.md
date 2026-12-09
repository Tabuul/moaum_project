# The postgraduate offer letter's signatory and signature (V800)

The University's request of 6 December 2026, sent with a scan of the Secretary's signature: "Ajuma Isaac Ugbabe, Secretary,
Postgraduate School — add pg secretary signature to the postgraduate admission letter; give me a settings to configure their signature
and name".

## What changed

A postgraduate applicant prints the **Confirmation of offer of admission** once the acceptance fee is confirmed. The applicant opens it
at `/pg/offer/pdf`, and a PG student opens it at `/student/pg-offer/pdf`. Until V800 the letter printed "Ajuma Isaac Ugbabe /
Secretary, Postgraduate School" from the code, with no signature. Since V800:

- **The signature** printed above the name is the one uploaded for that signatory (V759's store, `credentials.signatory_signature`). It
  keeps its own proportions within a 140 × 48 point space. It starts where the name starts and stands 12 points over the name's
  baseline, clear of the notes and the QR. With no signature uploaded, the space is left for a hand signature.
- **The name and title** come from the letter's own document template, `PG_ADMISSION_LETTER`. Version 1, stated by V800, prints exactly
  what the letter printed before: the Secretary, the title "CONFIRMATION OF OFFER OF ADMISSION:", "{session} ACADEMIC SESSION" and the
  six notes.
- **When the settings apply.** The letter is drawn with the template in force whenever it is opened. A change of signatory or signature
  therefore reaches the letters of applicants who accepted earlier too.
- **Long notes.** Notes or a signatory's block that would run into the foot of the page go on to a second page.

## Where it is set

**Postgraduate admissions → Admissions → Offer Letter Signatory** (`/admissions/postgraduate/offer-letter`), in the menus of the Dean
and the Secretary of the Postgraduate School:

| Panel | What it does | Who |
|---|---|---|
| **Signatory**: **Change the signatory** (Name, Title) | Puts in force a new version of the letter's template naming them. The wording is carried over; the same name and title change nothing. | pgschool, pgsecretary, registrar, dregistrar, academic, super |
| **Signature**: **Upload a signature** / **Replace the signature** / **Remove the signature** | A PNG or JPEG of at most 1 MB, cropped close to the ink (a transparent PNG prints best). Replacing it makes a new version; removing it keeps the row and the audit trail. | the same |
| Reading the page | The signatory, the template version in force, the signature as the letter prints it, and who uploaded it and when | also records, dvc, vc, bursar, ict, admin, audit (the offices that read Document settings) |

The letter's notes are changed on **Document settings** (`/credentials/documents/settings`, **New template version** → Document
"Postgraduate offer of admission"). Only the Registry and the Academic Office change them there. A new version put in force there may also
name another signatory.

## The rules the database holds

- `credentials.signature_office_for(office, key)` decides who may upload, replace or remove a signature.
  - **The Registry.** The offices that keep the document templates (V759) may do so for any signatory.
  - **The Postgraduate School** (pgschool, pgsecretary) may do so for a signatory their own letter names, in any version, provided
    no other document's template names them in any version. Those signatures are the Registry's, so the School cannot borrow one by
    typing its owner's name.
  - `credentials.set_signatory_signature` and `credentials.remove_signatory_signature` read this rule in place of
    `credentials.signature_office`.
- `credentials.set_pg_letter_signatory(name, title)` puts a new version of the template in force. It refuses with these codes:
  - `PG_LETTER_SIGNATORY_OFFICE`: any other office.
  - `PG_LETTER_SIGNATORY_NAME`, `PG_LETTER_SIGNATORY_TITLE`: a blank name or title.
  - `PG_LETTER_SIGNATORY_TOO_LONG`: over 120 characters.
  - `PG_LETTER_SIGNATORY_TAKEN`: a School office naming a signatory another document names. The Registry may do this, and the one
    signature then prints on both letters.
- `credentials.pg_letter_template()` is the version in force, as the letter reads it.
- `credentials.letter_signature_of(name, kind)` is what a letter prints above its signatory. A signature the Postgraduate School
  uploaded prints on the postgraduate letter only. The School may upload for a name no other document names *yet*. Should the
  Registry later name that person on the admission letter, that letter prints nothing above the name until the Registry uploads
  the signature itself. Document settings marks the signature **Not printed** and says why.
- **Retitling.** The School may retitle the signatory in force (or save them spelt otherwise), even one the Registry placed there
  whom another document names. `PG_LETTER_SIGNATORY_TAKEN` refuses only a new signatory another document names.
- `credentials.require_signature_office(name)` refuses as the upload would (403 `SIGNATORY_SIGNATURE_OFFICE`). Both doors ask it
  before an upload's images are stored, so a refused upload leaves nothing in the file store.
- The upload at the School's door names the signatory the screen showed. If the letter has meanwhile been given to someone else, the
  upload is refused with `PG_LETTER_SIGNATORY_CHANGED` rather than stored over the wrong person.

## API

| Method | Path | Who |
|---|---|---|
| GET | `/api/v1/pg/offer-letter` | the School and the offices that read the templates |
| PUT | `/api/v1/pg/offer-letter/signatory` `{name, title}` | the School, registrar, dregistrar, academic, super |
| PUT | `/api/v1/pg/offer-letter/signature` `{name, filename, contentBase64}` | the same |
| DELETE | `/api/v1/pg/offer-letter/signature?name=` | the same |
| GET | `/api/v1/pg/offer-letter/signature/image?name=` | the readers (the JPEG the letter prints, of the signatory in force only) |
| GET | `/api/v1/pg/me/offer-letter` | the applicant, once the acceptance fee is confirmed (else 422 `PG_OFFER_NOT_YET`; the PDF route still answers 409 "Offer letter not available yet") |
| GET | `/api/v1/pg/student/offer-letter` | the PG student, from the application that became their record |

The signature is never public. The offices above read it, and an applicant or a student receives it only inside their own letter.

## Also in V800

- **Document settings.** The Postgraduate School's signatory is not listed under "Other signatures held"; the page names them and links
  to the School's page instead. Where a signature was uploaded by the Postgraduate School and the admission letter now names that
  signatory, the Admission letter signature panel says so and asks the Registry to check it or replace it. Each signature's line names
  the office it was uploaded from.
- **The letter's layout.**
  - A long name or title is set smaller, down to 8 points, then wrapped, so it never runs under the QR.
  - The template's title and session line are set within the margins.
  - The template's footer is printed over the verification line.
  - A letter WinAnsi cannot print is folded to its base letter (a Yoruba dotted O as O) rather than printed as "?". A note that
  would run into the foot of the page starts the next page. The line "name · number · generated", which ran into the letter's standard
  footer, is gone: that footer already carries the application number and the date.
- **The COURSE line (9 December 2026).** It prints the programme's name alone, as the catalogue states it ("M.Sc. Clinical Psychology"); the award's code that
  followed it in brackets ("(MSC)") is no longer printed, on any programme's letter, the applicant's and the student's alike (the owner's word:
  "remove (MSC) from admission letter for all programme"). Nothing is stored differently: the programme's award is still kept and shown on the desks.
- **Students' requests.** A student's **Request a document** wizard offers only the kinds a student may request. Before V800 it also
  listed the admission letter and the screening forms, which the API refused.
