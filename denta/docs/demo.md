# 90-Second Demo Script

Run the script with:

```sh
make demo
```

`make demo` creates a fresh seed in a temporary database, signs in as the seeded owner, runs five
agent questions, pauses and approves one claim-posting action, then exercises the voice transcript
path with the same agent thread contract. Evidence lands in `docs/test-evidence/goal-12/demo-run.json`.

## Talk Track

**0:00-0:10** Open `/` and say: "Denta pulls accounting, payroll, and clinical operations into one
practice command center."

**0:10-0:22** Sign in at `/login` with the seeded owner and open `/dashboard`. Show net production,
collection rate, AR aging, and provider scorecards sourced from the deterministic seed.

**0:22-0:42** Open `/chat` and ask: "Show me my top-producing hygienist last quarter." Expand the
SQL tool card and click the citation chip so the row-level grounding is visible.

**0:42-0:58** Ask: "Which claims older than 60 days are unpaid?" Show the answer, SQL event, and
claim citation.

**0:58-1:12** Ask: "Plot weekly new patients for last 6 months." Point out that chart data comes
from the same seeded operational rows as the KPIs.

**1:12-1:26** Ask to post a ready claim. Show the LangGraph interrupt, the before/after approval
diff, then approve it. Confirm the audit row and submitted status.

**1:26-1:30** Open `/voice`, run the recorded transcript "show me unpaid claims older than 60 days
for Dr. Patel", and show first-audio and barge-in budgets under the Goal 10 thresholds.
