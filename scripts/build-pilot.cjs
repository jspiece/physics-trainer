/* Generate an isolated pilot from the unchanged classroom app; fail on stale hooks. */
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
function replaceOnce(source, before, after) {
  if (source.split(before).length !== 2) throw Error('Pilot integration hook changed: ' + before.slice(0, 100));
  return source.replace(before, after);
}
let app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
app = 'import {pilotState, recordPilotResult, installPilotUI} from "./runtime.mjs";\n' + app;
app = replaceOnce(app, 'const KEY="mms_physics_web_v05";', 'const KEY="mms:pilot:v1:as-state";');
app = replaceOnce(app, 'JSON.parse(localStorage.getItem(KEY)||"{}")', 'pilotState.load()');
app = replaceOnce(app, 'localStorage.setItem(KEY,JSON.stringify(', 'pilotState.save(');
app = replaceOnce(app, 'timerEnabled}));', 'timerEnabled});');
app = replaceOnce(app, 'indexedDB.open("physics-trainer-folders",1)', 'indexedDB.open("mms-pilot-folders-v1",1)');
app = replaceOnce(app, 'fetch("./questions.json")', 'fetch("../questions.json")');
app = replaceOnce(app, 'syncClock();save();stats();refreshMcqEndButton();return true;', 'syncClock();save();recordPilotResult(q,mcqSession,"auto-mcq",choice===q.answer?1:0,1);stats();refreshMcqEndButton();return true;');
app = replaceOnce(app, 'syncClock();const persisted=save();updateProgressPanel();', 'syncClock();const persisted=save();recordPilotResult(q,structuredSession,"self-assessed",paper2Grades[q.id].score,maximum,paper2Grades[q.id].review);updateProgressPanel();');
app = replaceOnce(app, 'sidebar();installModeSwitcher();', 'installPilotUI();sidebar();installModeSwitcher();');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = replaceOnce(html, '<title>AS Physics Trainer</title>', '<title>MMS Pilot — AS Physics Trainer</title>\n<meta name="robots" content="noindex,nofollow">');
html = replaceOnce(html, 'href="style.css"', 'href="../style.css"');
html = replaceOnce(html, '<script src="config.js"></script>', '<link rel="stylesheet" href="pilot.css">\n<script>window.TRAINER_CONFIG={demoGate:false};</script>');
html = replaceOnce(html, '9702 TRAINER · WEB v1.2-dev', '9702 TRAINER · LOCAL PILOT');
fs.mkdirSync(path.join(root, 'pilot'), {recursive:true});
fs.writeFileSync(path.join(root, 'pilot/app.js'), app);
fs.writeFileSync(path.join(root, 'pilot/index.html'), html);
console.log('Generated pilot/index.html and pilot/app.js; classroom files unchanged.');
