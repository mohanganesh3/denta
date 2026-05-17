# ADR 0002: CDT 2026 Source Gap

## Status
Blocked

## Context
Goal 3 requires a deterministic dental seed with procedure rows and claims coded only from
`data/cdt-2026.csv`. The checked-in CSV currently contains only the header row.

The CDT code set is not a normal public fixture. Google Books describes the ADA's CDT 2026 book as
the source that includes "every code with its full descriptor" and identifies the ADA as the
official CDT source:
https://books.google.com/books/about/CDT_2026_Book_and_App.html?id=Yx-KEQAAQBAJ

Open Dental's public manual says its ADA CDT license permits distribution in defined United States
locations only and requires a compliance form for United States customers:
https://www.opendental.com/manual/cdt.html

Open Dental also documents that its tools can add missing ADA CDT codes and set descriptions to
defaults, but that the codes are available for distribution in the United States:
https://www.opendental.com/manual/procedurecodetools.html

## Decision
Do not synthesize `data/cdt-2026.csv` from remembered codes, previous demo data, public snippets, or
partial payer update PDFs. Goal 3 stays blocked until an authoritative CDT 2026 CSV is placed at
`data/cdt-2026.csv`.

## Consequences
The seed generator must keep failing loudly when the CSV has no rows. Goals that require seeded
procedures, claims, ledger, KPIs, and agent numerical correctness cannot be marked green until this
source file is supplied.
