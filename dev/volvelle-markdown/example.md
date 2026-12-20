# Who needs a weekly digest?

People who follow several writers may miss an update. Before adding more notifications, check whether they’d welcome a single digest.

```volvelle map id=risks
title: Beliefs behind a weekly digest
preset: assumptions
Readers miss stories @ 30,85 :: test: Ask which ones they missed
Email is welcome @ 22,69 :: test: Offer a real signup
Weekly feels useful @ 70,50
```

## What would change the plan?

Invite 100 readers to a four-week trial. Continue if at least 20 sign up.

```volvelle paths id=trial view=ripple
title: Weekly digest pilot
today: 2027-01-11

decision demand:
  question: Do readers want a digest?
  owner: Product
  signal: Trial signups
  answer-by: 2027-02-08
  learn: Offer a four-week trial
  enough: At least 20 of 100 sign up

NOW
  Product: Offer the trial
NEXT
  Product: Schedule the first digest [if demand]
  Product: Interview readers who declined [unless demand]
```
