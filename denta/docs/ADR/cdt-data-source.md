# ADR: Curated CDT 2026 Common-Code Subset

## Status
Accepted for the private portfolio demo

## Context
Goal 3 was blocked because `data/cdt-2026.csv` contained only a header. The mission forbids
invented CDT rows and requires the seed to use only that CSV. The operator has now authorized a
curated CDT 2026 common-code subset for the demo, with uncertain descriptors marked as
`descriptor_source = "public_billing_reference"`.

## Decision
Use a 100-row common-code subset across all ten CDT service families, with every descriptor sourced
from public ADA category/crosswalk material or public dental billing and payer fee references. The
CSV stores only code, descriptor, category, seed fee, effective year, and descriptor source. It is
large enough to produce credible seeded procedures, claims, plans, and KPI math without bundling the
full CDT manual.

## Why a Curated Subset
The complete CDT data set is copyrighted and licensed by the ADA. The ADA describes CDT 2026 as the
official source for current dental procedure coding and says the codes took effect on January 1,
2026. The ADA store lists the CDT 2026 book/app at $144.95 retail and separately directs commercial
users to license CDT content. Open Dental's manual also documents that CDT distribution is tied to
its ADA license. A private demo does not need the complete code system, and bundling a full code set
would be a licensing risk. A narrow common-code subset is honest for portfolio scope.

## Production Path
For production, buy the full CDT 2026 book/app or a commercial CDT license from the ADA and replace
`data/cdt-2026.csv` with a licensed full export. The current demo subset is not a replacement for an
ADA license.

## Descriptor References
Retrieval date: 2026-05-17.

- ADA CDT 2026 store page: `https://www.ada.org/publications/ada-store-products/cdt-books-and-more`
  documents CDT 2026, its January 1, 2026 effective date, and the book/app pricing.
- ADA CDT page: `https://www.ada.org/publications/cdt` documents CDT maintenance and coding
  support for current-manual purchasers.
- ADA Appendix 2 CDT-to-ICD crosswalk:
  `https://www.ada.org/-/media/project/ada-organization/ada/ada-org/files/publications/cdt/appendix-2_cdt-code-to-icd-diagnosis-code-cro.pdf`
  provides public descriptors for diagnostic, preventive, adjunctive, and other common codes used in
  the subset.
- CMS ADA Exhibit 3:
  `https://www.cms.gov/Outreach-and-Education/Medicare-Learning-Network-MLN/MLNEdWebGuide/Downloads/ADA-Exhibit-3.pdf`
  provides public diagnostic code nomenclature and fee-schedule examples.
- Stedi dental STC reference:
  `https://www.stedi.com/docs/providers/providers-stc-procedure-codes` documents CDT range
  categories: D0 diagnostic, D1 preventive, D2 restorative, D3 endodontics, D4 periodontics,
  D5/D6 prosthodontics, D7 oral surgery, D8 orthodontics, and D9 adjunctive services.
- Delaware adult dental code descriptions:
  `https://dhss.delaware.gov/wp-content/uploads/sites/9/dmma/pdf/adult_dental_codes_descriptions.pdf`
  provides public descriptors for oral surgery and adjunctive codes including D7140, D7210, D7240,
  D9110, D9230, and D9248.
- Public billing-code references used for common restorative and prosthodontic descriptors:
  `https://dentalbillingassist.com/blog/posts/dental-cdt-codes-guide`,
  `https://www.adcaonline.org/resin-composite-billing-and-coding-guide/`,
  `https://www.envolvedental.com/content/dam/centene/envolve-benefit-options/dental/pdfs/policies/CP.DP.16-Dental-Restoration-Definitions.pdf`.

## Fee References
Retrieval date: 2026-05-17.

- North Dakota Medicaid adult dental fee schedule:
  `https://www.hhs.nd.gov/sites/www/files/documents/adult-dental-fee-schedule.pdf`
  provides public benchmark fees across diagnostic, preventive, restorative, prosthodontic, oral
  surgery, and adjunctive services.
- Northeast Delta Dental adult Medicaid schedule:
  `https://www.nedelta.com/content/dam/member-companies/nedd/downloads/Adult%20Medicaid%20Fee%20Schedule%20OS.pdf`
  provides public code descriptions and fees for comparison.
- PlainDentalCost procedure table:
  `https://plaindentalcost.com/procedures` publishes national average cost comparisons and Medicaid
  spreads for common restorative procedures.

The `default_fee_cents` values are seed defaults, not reimbursement advice. They are intentionally
closer to private-pay national averages than Medicaid rates so the synthetic practice's production,
claims, and AR numbers resemble a US commercial practice. Where a public source is a Medicaid
schedule, it is used as a floor reference, then adjusted upward for the demo's private-practice
economics.

## Consequences
The seed can now run without fabricating unsupported codes. The subset is legally defensible because
it is narrow, attributed, demo-scoped, and plainly documented as a substitute only until a production
operator licenses CDT 2026 from the ADA.
