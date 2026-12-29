import {BrowserStorageAdapter, JsonStateStore, LocalResultStore, VERSION} from './core.mjs';

// Keys and IndexedDB are separate from the classroom app. No legacy progress is imported.
const storage = new BrowserStorageAdapter({
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  key: i => localStorage.key(i),
  get length() { return localStorage.length; }
});
export const pilotState = new JsonStateStore(storage, 'mms:pilot:v1:as-state');
export const resultStore = new LocalResultStore(storage);
export function recordPilotResult(question, session, kind, score, maxScore, review = false) {
  try {
    const result = resultStore.append({schemaVersion:VERSION, id:crypto.randomUUID(),
      applicationId:'as-physics', questionId:question.id, sessionId:session?.startedAt || 'standalone',
      recordedAt:new Date().toISOString(), assessmentKind:kind, score, maxScore,
      chapters:String(question.chapters || '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0), review});
    document.dispatchEvent(new CustomEvent('pilot-result', {detail:result}));
    return true;
  } catch (error) {
    const note = document.getElementById('pilotStatus');
    if (note) note.textContent = 'Pilot result log could not be saved. Export a backup before closing.';
    console.warn('Pilot result log unavailable', error);
    return false;
  }
}
export function installPilotUI() {
  const banner = document.createElement('section');
  banner.className = 'pilot-banner';
  banner.setAttribute('aria-label', 'Pilot environment');
  banner.innerHTML = '<div><strong>MMS pilot · Local practice</strong><p id="pilotStatus" role="status">School login and sync are not enabled. Progress is saved on this browser only.</p></div><nav><a href="dashboard.html">Dashboard preview</a><button type="button" id="pilotExport">Export pilot results</button><a href="../">Classroom version</a></nav>';
  document.getElementById('app').prepend(banner);
  document.getElementById('pilotExport').onclick = () => {
    try {
      const blob = new Blob([JSON.stringify({schemaVersion:VERSION, scope:'local-pilot-only',results:resultStore.list()}, null, 2)], {type:'application/json'});
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = 'mms-pilot-results.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { document.getElementById('pilotStatus').textContent = 'Could not export pilot results. Stored data has not been changed.'; }
  };
}
