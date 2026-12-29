/* Entirely invented activity. No student identity, Cambridge content or network fetch. */
export const demoLearners = ['Demo learner A', 'Demo learner B', 'Demo learner C'];
export function demoResults() {
  return Array.from({length:72}, (_, i) => {
    const self = i % 4 === 0, applicationId = i % 3 === 0 ? 'igcse-science' : 'as-physics';
    return {schemaVersion:1, id:'demo-'+String(i).padStart(3,'0'), applicationId,
      questionId:'demo-'+(self?'structured':'mcq')+'-'+(i%11+1), sessionId:'demo-session-'+Math.floor(i/12),
      recordedAt:new Date(Date.UTC(2026,11,1+Math.floor(i/6),9,i%60)).toISOString(),
      assessmentKind:self?'self-assessed':'auto-mcq', score:self?i%6:(i%5>1?1:0),
      maxScore:self?5:1, chapters:[i%5+1], review:i%5<=1, learner:demoLearners[i%3]};
  });
}
