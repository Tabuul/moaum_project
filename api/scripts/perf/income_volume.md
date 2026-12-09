# The income per line item report on generated volume (V815)

There is no live-shaped copy to measure the income report on, so its cost is measured on **generated** volume. Every figure taken
from this folder's income scripts says so: it is generated, not live.

## Running it

1. A scratch database of its own on a PostgreSQL server nothing else is using, migrated to V815 (`db/migrate.sh`, one database at a
   time). Never the shared server's databases, never a live copy: the generator writes some 600,000 rows.
2. As a superuser: `psql -v ON_ERROR_STOP=1 -d <scratch> -f api/scripts/perf/income_volume.sql`. The load runs without triggers and
   foreign-key checks (`session_replication_role = replica`) and finishes with `finance.refresh_category_memo()` and `ANALYZE`
   (without the memo every row would fall back to `finance.categorise()`, a cost the live ledger does not pay).
3. `psql -d <scratch> -f api/scripts/perf/income_volume_measure.sql > measure.txt`. Each statement runs three times on one
   connection (read the third, the warm one) with `jit = off`, as the portal runs them; the whole script rolls back.

## What the volume holds

60,000 students over the register's undergraduate programmes; five sessions (2022/2023 to 2026/2027, the last current); 400,000
payment references (83% confirmed; about 4% of the confirmed ones part-refunded; 0.3% reversed through PAYDirect; 2% carried; 3%
settled from NELFUND's wallet; 12 portal purposes and 40 old-portal descriptions), the time **peaked** (30% of a session's payments
in its first two months, the rest over ten; the current session's all in its first 70 days); about 38,000 old-portal wallet rows
(top-ups and fees paid from the wallet) for 1,800 students; 70,000 applicants' fees (1% reversed by the Bursary); 6,000
postgraduate, 4,000 JUPEB and 800 inter-university transfer fees; refunds that name no payment and funders' credits.

## What it found (V815)

- `finance.income_apart` (the refunds that name no payment and the funders' credits) first read the students in scope as V813's
  `enquiry_summary` does (`rf.student_id IN (SELECT scope_st.id FROM scope_st)`): PostgreSQL took the scope to be one row and read
  the whole refund table once for each of 60,000 students — more than two minutes for one day. It now hands the scope over as one
  array (`= ANY (ARRAY(SELECT ...))`): half a second. **V813's own `enquiry_summary` has the same text and, University-wide on this
  volume, did not finish in 100 seconds**: see the report of V815 (left as it is: not V815's to change).
- The costs of the other readings are in `docs/income-report.md`, "Measured".
