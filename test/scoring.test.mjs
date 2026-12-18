import assert from 'node:assert';
import { scoreIssue, buildHandoverNote, noteToAdf, SBAR_CHECKLIST } from '../src/lib/scoring.js';

const now = Date.parse('2026-12-17T10:00:00Z');
const rich = {
  key: 'WARD-1',
  fields: {
    summary: 'Bed 12 post-op day 2, drain output rising',
    description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'L4/5 fusion on Monday. Drain 320ml overnight, up from 120ml. Hb stable, wound dry, neuro intact. Watch for epidural haematoma signs.' }] }] },
    assignee: { displayName: 'Dr Night' },
    priority: { name: 'High' },
    status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
    created: '2026-12-15T08:00:00Z', updated: '2026-12-17T08:00:00Z',
    duedate: '2026-12-18', labels: ['spine', 'ward-3'],
    issuelinks: [{ type: { inward: 'is blocked by' }, inwardIssue: { key: 'LAB-9' } }],
    subtasks: [], comment: { total: 3 },
  },
};
const s1 = scoreIssue(rich, now);
assert.equal(s1.score, 100, `rich issue scores 100, got ${s1.score}`);
assert.equal(s1.grade, 'Handover-ready');
assert.ok(s1.flags.some((f) => f.text.includes('LAB-9')), 'blocked flag present');

const bare = {
  key: 'WARD-2',
  fields: {
    summary: 'Check patient', description: null, assignee: null,
    priority: { name: 'Highest' },
    status: { name: 'To Do', statusCategory: { key: 'new' } },
    created: '2026-12-01T08:00:00Z', updated: '2026-12-05T08:00:00Z',
    duedate: '2026-12-10', labels: [], issuelinks: [], subtasks: [], comment: { total: 0 },
  },
};
const s2 = scoreIssue(bare, now);
assert.ok(s2.score < 40, `bare issue low score, got ${s2.score}`);
assert.equal(s2.grade, 'Unsafe to hand over');
assert.ok(s2.flags.filter((f) => f.level === 'critical').length >= 3, 'critical flags: unassigned/overdue/stale-high');
assert.ok(s2.risk > s1.risk, 'bare issue ranks riskier');

const note = buildHandoverNote(s2, { situation: true }, 'Dr Day');
assert.ok(note.includes('SBAR HANDOVER — WARD-2'));
assert.ok(note.includes('[x] S — Situation'));
assert.ok(note.includes('UNASSIGNED'));
const adf = noteToAdf(note);
assert.equal(adf.type, 'doc');
assert.ok(adf.content.length > 5);
assert.equal(SBAR_CHECKLIST.length, 6);
console.log('All HandoverLens scoring tests passed.');
