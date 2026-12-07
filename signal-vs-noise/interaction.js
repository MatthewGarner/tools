/* A phase transition has one focus destination and one live announcement. The
   app applies this only after user-driven transitions; resize/theme paints do
   not steal focus or repeat announcements. */
export function transitionCue(phase, turn, quarters, callCount){
  if(phase === 'play') return {
    target: 'stage',
    announcement: 'Quarter ' + Math.min(turn + 1, quarters) + ' ready. Choose who needs an investigation.',
  };
  if(phase === 'reveal') return {
    target: 'reveal',
    announcement: 'Quarter ' + Math.min(turn + 2, quarters) + ' results are ready. Read how your investigations went.',
  };
  if(phase === 'done') return {
    target: 'again',
    announcement: 'Run complete. ' + callCount + ' investigation' + (callCount === 1 ? '' : 's') +
      ' opened. The verdict is ready.',
  };
  return null;
}
