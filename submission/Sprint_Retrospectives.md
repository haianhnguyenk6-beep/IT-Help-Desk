# Sprint retrospectives

Summaries from the four reviews in the team report. Each section preserves the documented observations, adjustments and proposed actions.

## Increment 1 review and improvement

### Went well

4 of 4 stories done (14 of 14 points); 8 of 8 automated tests passed The first end-to-end flow works: log in, create a ticket, see its status, agent takes it Wireframes were drawn before coding and the pages follow them

### To adjust

The back-end developer was planned at 12 of 12 hours, leaving no slack Two layout defects (BUG-01, BUG-02) were visible only in screenshots Email integration in Sprint 2 was the most uncertain task (risk R-4, score 12)

### Actions

Move the comment and outbox APIs to the front-end developer in Sprint 2 Run a two-hour email spike on the first day of Sprint 2 Review screenshots at the end of every sprint

## Increment 2 review and improvement

### Went well

3 of 3 stories done (13 of 13 points); 16 of 16 tests passed including Sprint 1 regression The email spike reduced risk R-4 from 12 to 6; routing reduced R-1 from 12 to 8 A ticket now completes its full life cycle, from submission to closure

### To adjust

Regression test TC-07 failed after US-05 because agents now see only their own team: an intended change that the old test did not reflect Two more layout defects (BUG-03, BUG-04) were found only in screenshots

### Actions

Update the test data of TC-07 and record a new risk R-7 (regression when requirements change) Run the full suite before every Sprint Review Commit 12 points in Sprint 3 to leave time for the Jira risk dashboard

## Increment 3 review and improvement

### Went well

3 of 3 stories done (12 of 12 points); 24 of 24 tests passed; the 16 older tests passed without changes A simulated clock made hours and days of SLA time testable in seconds The highest risk, R-2 (score 15), fell to 10 and became Mitigated

### To adjust

One layout defect (BUG-05) on the SLA page Escalation only runs while the server is up: a new risk R-8

### Actions

Run the overdue check at start-up so missed escalations are caught up (covered by TC-21) Commit only US-11 (8 points) in Sprint 4 to leave time for load testing, regression and the final report

## Increment 4 review and improvement

### Went well

1 of 1 story done (8 of 8 points); 31 of 31 tests and 52 of 52 browser checks passed in the final regression The load test found three performance problems before any user did; all three were fixed Six of eight risks reduced; seven of eight no longer Active

### To adjust

Performance problems only appeared with 10,000 tickets, not with demo data Four interface defects (BUG-06 to BUG-09) found in the screenshot review Security review found gaps that matter before real use (Chapter 3)

### Actions

Keep load testing with realistic volumes in the release checklist Fix the security gaps and add paging before the pilot Run a pilot with one department to measure adoption (risk R-5)

