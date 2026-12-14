// Fictional meeting documents. All plans, including past revisions, use the shipped DSL.
const header = `title: Lantern
headline: Make reading a daily habit.
style: grid
palette: sage
horizons: monthly from Jan 2027 x6
wip: 3`;

export const source = `${header}
Jan 2027
Platform: Sync rewrite [key: SYNC] [owner: Lea] [doing] x2
Platform: Content licensing [key: LIC] [owner: Hugo] [fixed: 2027-01-31]
Reading: Reading reminders [key: READ] [owner: Ada] [bet: habit]
Feb 2027
Platform: Offline downloads [key: OFF] [owner: Lea] [needs: SYNC] [needs: LIC] [fixed: 2027-02-28]
Growth: Gift subscriptions [key: GIFT] [owner: Mo]
Mar 2027
Reading: Library sign-in [key: LIB] [owner: Ava]
Apr 2027
Reading: Reading streaks [key: STREAK] [owner: Ada] [if habit]
Reading: Weekly digest [key: DIGEST] [unless habit]
May 2027
Growth: Family plans [key: FAMILY] [owner: Mo] [needs: GIFT]
Jun 2027
Growth: School pilot [key: SCHOOL] [owner: Ava] [needs: LIB] [needs: FAMILY]`;

const previous = source.replace('Reading: Library sign-in [key: LIB] [owner: Ava]', '')
  .replace('Feb 2027\n', 'Feb 2027\nReading: Library access [key: LIB] [owner: June]\n')
  .replace(' [doing]', '').replace('Growth: Gift subscriptions [key: GIFT] [owner: Mo]', '')
  .replace(' [needs: GIFT]', '').replace('May 2027\n','May 2027\nReading: Audio samples [key: AUDIO] [owner: Vic]\n');
const original = previous.replace('Reading: Library access [key: LIB] [owner: June]', '')
  .replace('Jan 2027\n', 'Jan 2027\nReading: Library access [key: LIB] [owner: June]\n')
  .replace('Platform: Sync rewrite [key: SYNC] [owner: Lea] x2','Platform: Sync rewrite [key: SYNC] [owner: Lee]')
  .replace('Reading: Audio samples [key: AUDIO] [owner: Vic]', 'Reading: Audio samples [key: AUDIO] [owner: Vic]\nPlatform: Search tuning [key: SEARCH]');
export const history = [
  {text:original,at:'2026-10-06',reason:'First half planning workshop'},
  {text:previous,at:'2026-11-16',reason:'Allow a second month for sync. Shift library access to February.'},
  {text:source,at:'2026-12-14',reason:'Move library sign-in to March to make room for gifting. Drop audio samples.'}
];

const fact = (why,evidence,lead,review='') => ({why,evidence,lead,review});
export const example = {
  text: source, pins: [],
  facts:{
    SYNC: fact('Keep a reader’s place across devices.','The support team reproduced lost bookmarks after switching devices.',21),
    LIC: fact('Secure the rights to offer offline titles.','Publisher agreements expire in January.',28),
    OFF: fact('Let commuters finish a chapter without a connection.','Offline access is required for the February travel campaign.',21),
    READ: fact('Help readers return to a book they started.','Test whether reminders increase second-week reading without more opt-outs.',10,'2026-12-01'),
    GIFT: fact('Let existing subscribers bring a friend to Lantern.','Checkout interviews identified demand for gift codes.',14),
    LIB: fact('Let readers use a library card instead of buying a subscription.','Two partner libraries offered to pilot in January. Access depends on their identity service.',28,'2026-12-04'),
    STREAK: fact('Reinforce reading habits if reminders work.','The reminders trial must show a sustained lift in reading.',7),
    DIGEST: fact('Offer a quieter weekly alternative if reminders fail.','',14),
    FAMILY: fact('Use shared billing for households.','Gift codes provide the account linking mechanism.',21,'2027-03-31'),
    SCHOOL: fact('Test classroom access with partner schools.','Schools require library authentication and grouped billing.',30,'2027-04-01')
  }
};

export const proposals = [
  {author:'Ava Reed',note:'Open sign-in for the two libraries in January. Let reminders wait until March.',targets:{LIB:0,READ:2,OFF:1}},
  {author:'Mo Ellis',note:'Protect the February gift campaign. Keep the original sign-in window.',targets:{LIB:2,GIFT:1,OFF:1}},
  {author:'Lea Chen',note:'Keep offline delivery in February and reserve May for the family rollout.',targets:{OFF:1,FAMILY:4}}
];
