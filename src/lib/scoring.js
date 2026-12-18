// HandoverLens scoring: pure, dependency-free, unit-tested.
// Turns a Jira issue's fields into an SBAR handover-readiness score,
// explicit risk flags, and a ready-to-post handover note.
// Designed for clinical / specialised-industry shift handovers where
// the dangerous failure is missing context, not missing effort.

export const SBAR_CHECKLIST = [
  { id: 'situation', label: 'S — Situation: what is happening right now, in one line' },
  { id: 'background', label: 'B — Background: relevant history and what led here' },
  { id: 'assessment', label: 'A — Assessment: current judgement and severity' },
  { id: 'recommendation', label: 'R — Recommendation: what the next owner should do first' },
  { id: 'watch', label: 'Watch items: risks, red flags and escalation triggers' },
  { id: 'review', label: 'Next review time agreed and recorded' },
];

const DAY = 24 * 60 * 60 * 1000;

function adfText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  let out = node.text || '';
  for (const child of node.content || []) out += ' ' + adfText(child);
  return out;
}

export function descriptionText(issue) {
  return adfText(issue?.fields?.description).replace(/\s+/g, ' ').trim();
}

export function scoreIssue(issue, now = Date.now()) {
  const f = issue?.fields || {};
  const checks = [];
  const flags = [];
  const add = (id, label, ok, weight, hint) =>
    checks.push({ id, label, ok: !!ok, weight, hint: ok ? '' : hint });

  const assignee = f.assignee?.displayName || null;
  const priority = f.priority?.name || null;
  const status = f.status?.name || 'Unknown';
  const statusCategory = f.status?.statusCategory?.key || '';
  const done = statusCategory === 'done';
  const updated = f.updated ? Date.parse(f.updated) : null;
  const created = f.created ? Date.parse(f.created) : null;
  const due = f.duedate ? Date.parse(f.duedate) : null;
  const desc = descriptionText(issue);
  const labels = f.labels || [];
  const links = f.issuelinks || [];
  const subtasks = f.subtasks || [];
  const commentCount = f.comment?.total ?? (f.comment?.comments?.length || 0);
  const ageDays = created ? Math.floor((now - created) / DAY) : null;
  const staleDays = updated ? Math.floor((now - updated) / DAY) : null;
  const overdue = !done && due !== null && due < now;
  const highPriority = /highest|high|critical|blocker/i.test(priority || '');

  add('assignee', 'Named owner for the next shift', !!assignee, 20,
    'Assign an owner — unassigned work is invisible at handover.');
  add('summary', 'One-line situation in the summary', (f.summary || '').trim().length >= 12, 10,
    'Expand the summary so the next owner grasps the situation without opening the issue.');
  add('background', 'Background recorded in the description', desc.length >= 80, 20,
    'Add background (history, findings, what changed) to the description.');
  add('priority', 'Severity / priority set', !!priority, 10,
    'Set a priority so the board can rank this against other work.');
  add('due', 'Due date or next review date set', !!due, 10,
    'Set a due date so review timing survives the shift change.');
  add('fresh', 'Updated within the last 48 hours', staleDays !== null && staleDays <= 2, 15,
    'Add a progress comment — stale issues hide deterioration.');
  add('links', 'Related work linked (context graph)', links.length > 0 || subtasks.length > 0, 5,
    'Link related issues or add subtasks so context travels with the work.');
  add('labels', 'Tagged for filtering (ward / service / type)', labels.length > 0, 5,
    'Add labels so the handover board can filter by ward or service.');
  add('discussion', 'Handover discussion on record', commentCount > 0, 5,
    'Post the SBAR handover note as a comment for the record.');

  if (!done && !assignee) flags.push({ level: 'critical', text: 'No owner — nobody is accountable next shift.' });
  if (overdue) flags.push({ level: 'critical', text: `Overdue since ${f.duedate}.` });
  if (!done && highPriority && staleDays !== null && staleDays >= 2)
    flags.push({ level: 'critical', text: `${priority} priority but untouched for ${staleDays} day(s).` });
  if (!done && desc.length < 20)
    flags.push({ level: 'warning', text: 'Almost no background recorded — high context-loss risk.' });
  if (!done && staleDays !== null && staleDays >= 5)
    flags.push({ level: 'warning', text: `No update for ${staleDays} days.` });
  const blockedBy = links.filter(
    (l) => l.inwardIssue && /block/i.test(l.type?.inward || l.type?.name || '')
  );
  if (!done && blockedBy.length)
    flags.push({
      level: 'warning',
      text: `Blocked by ${blockedBy.map((l) => l.inwardIssue.key).join(', ')}.`,
    });

  const totalWeight = checks.reduce((s, c) => s + c.weight, 0);
  const earned = checks.filter((c) => c.ok).reduce((s, c) => s + c.weight, 0);
  const score = done ? 100 : Math.round((earned / totalWeight) * 100);
  const grade = done ? 'Closed' : score >= 85 ? 'Handover-ready' : score >= 60 ? 'Needs context' : 'Unsafe to hand over';

  // Risk ranking for the board: flags first, then low score, then priority.
  const risk =
    flags.filter((x) => x.level === 'critical').length * 100 +
    flags.filter((x) => x.level === 'warning').length * 25 +
    (100 - score) +
    (highPriority ? 20 : 0);

  return {
    key: issue?.key || '',
    summary: f.summary || '',
    status, assignee, priority, labels,
    dueDate: f.duedate || null,
    ageDays, staleDays, overdue, done,
    commentCount,
    subtaskCount: subtasks.length,
    linkCount: links.length,
    score, grade, risk, checks, flags,
    nextActions: checks.filter((c) => !c.ok).map((c) => c.hint),
  };
}

export function buildHandoverNote(scored, checklistState = {}, author = '') {
  const lines = [];
  lines.push(`SBAR HANDOVER — ${scored.key}: ${scored.summary}`);
  lines.push(`Readiness ${scored.score}/100 (${scored.grade}) · Status: ${scored.status}` +
    ` · Owner: ${scored.assignee || 'UNASSIGNED'} · Priority: ${scored.priority || 'not set'}` +
    (scored.dueDate ? ` · Due: ${scored.dueDate}` : ''));
  if (scored.flags.length) {
    lines.push('Risk flags:');
    for (const flag of scored.flags) lines.push(`- [${flag.level.toUpperCase()}] ${flag.text}`);
  }
  lines.push('SBAR checklist:');
  for (const item of SBAR_CHECKLIST) {
    lines.push(`- [${checklistState[item.id] ? 'x' : ' '}] ${item.label}`);
  }
  if (scored.nextActions.length) {
    lines.push('Missing context to fill before / during handover:');
    for (const a of scored.nextActions) lines.push(`- ${a}`);
  }
  lines.push(`Recorded with HandoverLens${author ? ` by ${author}` : ''}.`);
  return lines.join('\n');
}

export function noteToAdf(text) {
  return {
    type: 'doc',
    version: 1,
    content: text.split('\n').map((line) => ({
      type: 'paragraph',
      content: line ? [{ type: 'text', text: line }] : [],
    })),
  };
}
