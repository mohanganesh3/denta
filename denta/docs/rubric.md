# Denta v2 60-Second Look-Test Rubric

Every visual goal captures screenshots, inspects them, and records a yes/no grade for each question.
Any "no" blocks the goal.

1. Is there a single dominant color system rather than an unfocused color mix?
2. Is the page using Inter Tight, Fraunces, and Geist Mono rather than Inter, Roboto, or system-only
   typography?
3. Does every interactive element have a visible hover state and focus ring?
4. Do numbers render with tabular numerals?
5. Is the empty state specifically authored for Denta rather than a stock illustration?
6. Are there fewer than three icons per screen, and is each icon load-bearing?
7. Is the layout asymmetric and workflow-led rather than a generic three-card grid?
8. Are headings substantive, such as "Tuesday, May 19," rather than generic welcome copy?
9. Does the hierarchy still hold after a grayscale filter?
10. Would a dentist say "this is mine" rather than "this is software"?

## Evidence Format
Each goal writes:

```
docs/test-evidence/goal-N/look-test.json
docs/test-evidence/goal-N/<route-or-screen>.png
```

The JSON includes route, viewport, screenshot path, each yes/no answer, reviewer notes, and commit.

## Later-Goal References
- Goal 2: Storybook wireframes must pass questions 1-9.
- Goal 3: Auth screens must pass questions 2-4 and 8.
- Goal 4: Integration cache pages must expose source freshness, satisfying question 10.
- Goal 5: QuickBooks setup/review surfaces must pass questions 3-4 and 10.
- Goal 6: Payroll preview must pass honest-preview language and questions 5 and 10.
- Goal 7: Marketing, Huddle View, and Ops Cockpit must pass all questions.
- Goal 8: AnswerPanel citations must support questions 4 and 10.
- Goal 9: Scheduling HITL surfaces must pass questions 3, 4, and 10.
- Goal 10: FinancialPost and PDF preview must pass questions 3, 4, and 10.
- Goal 11: Voice surfaces must pass questions 3, 8, and 10.
- Goal 12: Honest previews must pass questions 5 and 10.
- Goal 13: Demo film must pass all questions on every captured frame.
