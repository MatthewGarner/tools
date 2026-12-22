# Fictional access planning review

Crowded corners, near-identical evidence and a long unbroken label.

```volvelle map
title: Which access arrangements must we check before the late service leaves?
preset: assumptions
Station lifts run throughout the evening @ 2,98
The interchange stays open at weekends @ 3,97
OvernightReplacementCoachAvailability @ 4,99
Wheelchair spaces can be reserved at short notice @ 98,97
An accessible route connects both platforms @ 98,2
Staff handovers include mobility requirements @ 1,2
```

Nested losses, a tiny chance and a follow-up choice.

```volvelle tree
title: When should we dispatch a reserve coach for the return journey?
currency: £
verdict: auto
Dispatch before the final train arrives?
  Reserve a coach: -12500
    Last train
      Cancelled after departure (p=0.5%): 12345678
      Service arrives (p=rest)
        Release the spare coach: 300
        Keep the connecting service running: -24480
  Wait for the station team to confirm demand: 0
```

Simultaneous tasks with mixed status, diacritics and long lane titles.

```volvelle roadmap
title: Preparing for the final service of the winter timetable
headline: Protect every remaining connection at the interchange.
style: grid
date: 2027-01-05

NOW
Infrastructure: Reopen the accessible entrance [doing]
Infrastructure: Update the station’s public address system [blocked]
Passenger information: Verify the café and waiting room opening hours
NEXT
Infrastructure: Replace temporary signs along the interchange route
Passenger information: Confirm which stations can offer step-free transfers
LATER
Infrastructure: Restore the second lift
```
