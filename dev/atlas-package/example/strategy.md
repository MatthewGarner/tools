# Can a waitlist fill empty seats?

Oak Lane runs weekend pottery classes. Cancellations leave a few wheels empty, even when the next class is sold out.

## A two-week trial

The front desk will offer cancelled places to people who opted in. We’ll keep the process manual until we know how often someone can step in at short notice.

```atlas paths id=waitlist view=ripple
title: Pottery workshop pilot
today: 2027-03-01

decision refill:
  question: Can we refill cancelled places?
  owner: Product
  learn: Call the next person in line
  signal: Places filled
  enough: At least 6 out of 10
  answer-by: 2027-03-15

NOW
  Studio: Try a manual waitlist
NEXT
  Studio: Automate the offers [if refill]
  Studio: Test earlier reminders [unless refill]
```

Review the results with the front desk on 15 March.
