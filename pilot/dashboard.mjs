import {summarise} from './core.mjs';
import {resultStore} from './runtime.mjs';
import {demoResults} from './demo-data.mjs';
const $ = id => document.getElementById(id);
const appName = value => value === 'as-physics' ? 'AS Physics' : 'IGCSE Science';
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let rows = [];
function options(id, values, allLabel) {
  const previous = $(id).value;
  $(id).replaceChildren(new Option(allLabel, 'all'), ...values.map(v => new Option(v, v)));
  if ([...$(id).options].some(o => o.value === previous)) $(id).value = previous;
}
function load() {
  try {
    rows = $('source').value === 'demo' ? demoResults() : resultStore.list().map(r => ({...r, learner:'This browser'}));
    options('learner', [...new Set(rows.map(r => r.learner))], $('source').value === 'demo' ? 'All fictional learners' : 'This browser only');
    $('status').textContent = $('source').value === 'demo' ? 'Fictional demo class · AS and IGCSE examples · December 2026' : 'Local pilot results only. Classroom-version progress is kept separate.';
    updateChapters(); render();
  } catch {
    rows = []; render();
    $('status').textContent = 'Could not read the local pilot result log. Stored data has not been changed.';
  }
}
function updateChapters() {
  const app = $('application').value;
  options('chapter', [...new Set(rows.filter(r => app === 'all' || r.applicationId === app).flatMap(r => r.chapters))].sort((a,b) => a-b).map(String), 'All chapters');
}
function render() {
  const selected = rows.filter(r => ($('application').value === 'all' || r.applicationId === $('application').value) &&
    ($('learner').value === 'all' || r.learner === $('learner').value) &&
    ($('chapter').value === 'all' || r.chapters.includes(Number($('chapter').value))));
  const m = summarise(selected);
  $('mcqCount').textContent = m.mcqCount;
  $('mcqAccuracy').textContent = m.mcqCount ? Math.round(100*m.mcqCorrect/m.mcqCount)+'%' : '—';
  $('mcqDetail').textContent = m.mcqCorrect+' / '+m.mcqCount+' correct';
  $('selfCount').textContent = m.selfCount;
  $('selfMarks').textContent = m.selfCount ? m.selfScore+' / '+m.selfMax : '—';
  const groups = new Map();
  for (const r of selected) for (const c of r.chapters) {
    const key = r.applicationId+':'+c;
    if (!groups.has(key)) groups.set(key, {application:r.applicationId,chapter:c,results:[]});
    groups.get(key).results.push(r);
  }
  $('chapters').innerHTML = [...groups.values()].sort((a,b) => a.application.localeCompare(b.application) || a.chapter-b.chapter).map(g => {
    const s = summarise(g.results);
    return '<tr><td>'+appName(g.application)+' · Ch. '+g.chapter+'</td><td>'+s.mcqCorrect+' / '+s.mcqCount+'</td><td>'+(s.selfCount?s.selfScore+' / '+s.selfMax:'—')+'</td></tr>';
  }).join('') || '<tr><td colspan="3">No results for this selection yet.</td></tr>';
  const missed = new Map();
  for (const r of selected.filter(r => r.assessmentKind === 'auto-mcq')) {
    const key = r.applicationId+':'+r.questionId;
    if (!missed.has(key)) missed.set(key, {id:r.questionId,application:r.applicationId,count:0,wrong:0});
    const q = missed.get(key); q.count++; q.wrong += 1-r.score;
  }
  $('revisit').innerHTML = [...missed.values()].filter(q => q.wrong).sort((a,b) => b.wrong-a.wrong).slice(0,8).map(q => '<tr><td>'+esc(q.id)+'<br>'+appName(q.application)+'</td><td>'+q.wrong+' / '+q.count+'</td></tr>').join('') || '<tr><td colspan="2">No incorrect MCQ attempts in this selection.</td></tr>';
  $('activity').innerHTML = selected.slice().sort((a,b) => b.recordedAt.localeCompare(a.recordedAt)).slice(0,20).map(r => '<tr><td>'+esc(new Date(r.recordedAt).toLocaleString())+'</td><td>'+esc(r.learner)+'</td><td>'+appName(r.applicationId)+'</td><td>'+esc(r.questionId)+'</td><td>'+(r.assessmentKind==='auto-mcq'?'Auto MCQ':'Self-assessment')+'</td><td>'+r.score+' / '+r.maxScore+'</td></tr>').join('') || '<tr><td colspan="6">Practise in the AS pilot to record results here. Local PDFs are needed to display the original questions.</td></tr>';
}
$('source').onchange = load;
$('application').onchange = () => { updateChapters(); render(); };
$('learner').onchange = render; $('chapter').onchange = render;
window.addEventListener('storage', () => { if ($('source').value === 'local') load(); });
load();
