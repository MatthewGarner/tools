Library   /   Service handbook

# Who should staff Saturdays?

Our branch can book extra staff or put the weekday team on a rota. We have four trial Saturdays to learn what visitors need.

## When is extra cover worth it?

The branch puts a value on the visits it could serve. Booking help costs £500. The estimated benefit is £2,000 on a busy day and £100 on a quiet one. A rota is worth £250 after costs.

```volvelle tree id=cover
title: Saturday cover
currency: £
// One Saturday at the community library
Staff the desk?
  Book help: -500
    Demand
      Busy (p=60%): 2000
      Quiet (p=rest): 100
  Rotate staff: 250
```

With a 60% chance of a busy day, extra cover is worth £740 on average. Lower that chance to 30% and the rota wins.

## What should we check first?

On the first two Saturdays, count requests for help as well as visits. A crowded room alone tells us little about the need for extra staff.

```volvelle map id=assumptions
title: Saturday service
preset: assumptions
Visitors need help @ 18,85 :: test: Tally requests each hour
Staff can swap shifts @ 64,78 :: test: Ask the team
Readers use the drop box @ 81,29
```

The positions reflect the team’s judgement. Update them after the trial and revisit the staffing decision.
