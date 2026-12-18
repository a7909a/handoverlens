import ResolverModule from '@forge/resolver';
import apiModule, { route } from '@forge/api';
import { kvs as storage } from '@forge/kvs';

// @forge/resolver and @forge/api ship CommonJS with exports.default; under
// ESM/webpack interop the default import can be the namespace object
// ({ default: ... }) rather than the class/API itself, which made
// `new Resolver()` throw "out_namespaceObject is not a constructor".
const Resolver = ResolverModule?.default ?? ResolverModule;
const api = apiModule?.asUser ? apiModule : apiModule?.default ?? apiModule;
import { scoreIssue, buildHandoverNote, noteToAdf, SBAR_CHECKLIST } from './lib/scoring.js';

const resolver = new Resolver();

const ISSUE_FIELDS = [
  'summary', 'description', 'assignee', 'priority', 'status', 'created',
  'updated', 'duedate', 'labels', 'issuelinks', 'subtasks', 'comment',
];

async function fetchIssue(issueKey) {
  const res = await api.asUser().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=${ISSUE_FIELDS.join(',')}`
  );
  if (!res.ok) throw new Error(`Jira issue fetch failed (${res.status})`);
  return res.json();
}

resolver.define('getHandover', async ({ context }) => {
  const issueKey = context.extension.issue.key;
  const issue = await fetchIssue(issueKey);
  const checklist = (await storage.get(`sbar:${issueKey}`)) || {};
  return { scored: scoreIssue(issue), checklist, checklistItems: SBAR_CHECKLIST };
});

resolver.define('saveChecklist', async ({ context, payload }) => {
  const issueKey = context.extension.issue.key;
  const checklist = {};
  for (const item of SBAR_CHECKLIST) checklist[item.id] = !!payload?.checklist?.[item.id];
  await storage.set(`sbar:${issueKey}`, checklist);
  return { checklist };
});

resolver.define('postHandoverNote', async ({ context }) => {
  const issueKey = context.extension.issue.key;
  const issue = await fetchIssue(issueKey);
  const checklist = (await storage.get(`sbar:${issueKey}`)) || {};
  const note = buildHandoverNote(scoreIssue(issue), checklist);
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body: noteToAdf(note) }),
  });
  if (!res.ok) throw new Error(`Posting handover comment failed (${res.status})`);
  const comment = await res.json();
  return { commentId: comment.id, note };
});

resolver.define('getBoard', async () => {
  const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jql: 'resolution = Unresolved ORDER BY priority DESC, updated ASC',
      maxResults: 25,
      fields: ISSUE_FIELDS.filter((f) => f !== 'comment'),
    }),
  });
  if (!res.ok) throw new Error(`Jira search failed (${res.status})`);
  const data = await res.json();
  const rows = (data.issues || []).map((issue) => scoreIssue(issue));
  rows.sort((a, b) => b.risk - a.risk);
  return {
    rows,
    summary: {
      total: rows.length,
      unsafe: rows.filter((r) => r.grade === 'Unsafe to hand over').length,
      needsContext: rows.filter((r) => r.grade === 'Needs context').length,
      ready: rows.filter((r) => r.grade === 'Handover-ready').length,
      unassigned: rows.filter((r) => !r.assignee).length,
      overdue: rows.filter((r) => r.overdue).length,
    },
  };
});

export const handler = resolver.getDefinitions();
