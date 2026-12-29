/* Hosting-independent pilot contracts. No authentication or network side effects. */
export const VERSION = 1;
export class BrowserStorageAdapter {
  constructor(storage) { this.storage = storage; }
  get(key) { return this.storage.getItem(key); }
  set(key, value) { this.storage.setItem(key, value); }
  keys() { return Array.from({length: this.storage.length}, (_, i) => this.storage.key(i)); }
}
export class JsonStateStore {
  constructor(adapter, key) { this.adapter = adapter; this.key = key; }
  load() {
    const raw = this.adapter.get(this.key);
    if (raw === null) return {};
    const value = JSON.parse(raw);
    if (!value || Array.isArray(value) || typeof value !== 'object') throw Error('Invalid saved state');
    return value;
  }
  save(value) { this.adapter.set(this.key, JSON.stringify(value)); }
}
export function validateResult(value) {
  if (!value || value.schemaVersion !== VERSION) throw Error('Unsupported result schema');
  for (const key of ['id', 'applicationId', 'questionId', 'sessionId', 'recordedAt']) {
    if (typeof value[key] !== 'string' || !value[key].trim() || value[key].length > 256) throw Error('Invalid ' + key);
  }
  if (!['as-physics', 'igcse-science'].includes(value.applicationId)) throw Error('Invalid application');
  if (!['auto-mcq', 'self-assessed'].includes(value.assessmentKind)) throw Error('Invalid assessment kind');
  if (!Number.isFinite(Date.parse(value.recordedAt))) throw Error('Invalid date');
  if (!Number.isInteger(value.score) || !Number.isInteger(value.maxScore) || value.maxScore < 1 || value.score < 0 || value.score > value.maxScore) throw Error('Invalid score');
  if (value.assessmentKind === 'auto-mcq' && value.maxScore !== 1) throw Error('MCQ scores must be out of one');
  if (!Array.isArray(value.chapters) || value.chapters.some(c => !Number.isInteger(c) || c < 1 || c > 99)) throw Error('Invalid chapters');
  // Only the explicit pedagogical fields survive. No names, email, tokens or PDF content.
  return {
    schemaVersion: VERSION, id: value.id, applicationId: value.applicationId,
    questionId: value.questionId, sessionId: value.sessionId, recordedAt: value.recordedAt,
    assessmentKind: value.assessmentKind, score: value.score, maxScore: value.maxScore,
    chapters: [...new Set(value.chapters)], review: value.review === true
  };
}
export class LocalResultStore {
  constructor(adapter, prefix = 'mms:pilot:v1:result:') { this.adapter = adapter; this.prefix = prefix; }
  append(input) {
    const value = validateResult(input), key = this.prefix + value.id;
    const existing = this.adapter.get(key), encoded = JSON.stringify(value);
    if (existing !== null && existing !== encoded) throw Error('Conflicting result ID');
    if (existing === null) this.adapter.set(key, encoded);
    return value;
  }
  list() {
    return this.adapter.keys().filter(key => key && key.startsWith(this.prefix))
      .map(key => validateResult(JSON.parse(this.adapter.get(key))))
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id));
  }
}
export class DisabledRemoteAdapter {
  async list() { throw Error('School synchronisation is not enabled. Account permission tests are pending.'); }
  async append() { return this.list(); }
}
export function summarise(results) {
  const rows = results.map(validateResult);
  const mcq = rows.filter(r => r.assessmentKind === 'auto-mcq');
  const assessments = rows.filter(r => r.assessmentKind === 'self-assessed');
  // Revisions of the same P2 answer within one session are one assessment, latest wins.
  const latest = new Map();
  for (const row of assessments.slice().sort((a,b) => a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id))) {
    latest.set(JSON.stringify([row.applicationId, row.sessionId, row.questionId]), row);
  }
  const self = [...latest.values()];
  return {mcqCount: mcq.length, mcqCorrect: mcq.reduce((n,r) => n + r.score, 0),
    selfCount: self.length, selfScore: self.reduce((n,r) => n+r.score, 0),
    selfMax: self.reduce((n,r) => n+r.maxScore, 0)};
}
