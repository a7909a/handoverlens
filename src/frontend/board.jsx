import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Stack, Inline, Heading, Text, Lozenge, Button, SectionMessage, Spinner, Badge,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const gradeAppearance = (grade) =>
  grade === 'Handover-ready' ? 'success' : grade === 'Needs context' ? 'inprogress' : 'removed';

const Board = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = () => {
    setData(null); setError('');
    invoke('getBoard').then(setData).catch((e) => setError(String(e?.message || e)));
  };
  useEffect(load, []);

  if (error) return (
    <Stack space="space.200">
      <SectionMessage appearance="error" title="Board could not load"><Text>{error}</Text></SectionMessage>
      <Button onClick={load}>Retry</Button>
    </Stack>
  );
  if (!data) return <Inline space="space.100"><Spinner /><Text>Building the handover board…</Text></Inline>;

  const { rows, summary } = data;
  return (
    <Stack space="space.300">
      <Heading size="large">HandoverLens Board — shift handover, ranked by risk</Heading>
      <Text>
        Every open issue scored for handover readiness. Work the top of the list first:
        that is where context loss would hurt most.
      </Text>
      <Inline space="space.200">
        <Text>Open: <Badge>{summary.total}</Badge></Text>
        <Text>Unsafe to hand over: <Badge>{summary.unsafe}</Badge></Text>
        <Text>Needs context: <Badge>{summary.needsContext}</Badge></Text>
        <Text>Ready: <Badge>{summary.ready}</Badge></Text>
        <Text>Unassigned: <Badge>{summary.unassigned}</Badge></Text>
        <Text>Overdue: <Badge>{summary.overdue}</Badge></Text>
      </Inline>
      <Button onClick={load}>Refresh board</Button>

      {rows.length === 0 && (
        <SectionMessage appearance="info" title="No open issues">
          <Text>Create a Jira issue, then reopen this board — it will be scored and ranked here.</Text>
        </SectionMessage>
      )}

      <Stack space="space.200">
        {rows.map((r) => (
          <Stack key={r.key} space="space.050">
            <Inline space="space.100" alignBlock="center">
              <Lozenge appearance={gradeAppearance(r.grade)}>{r.score}/100</Lozenge>
              <Heading size="small">{r.key} — {r.summary}</Heading>
            </Inline>
            <Text>
              {r.grade} · Owner: {r.assignee || 'UNASSIGNED'} · Priority: {r.priority || 'not set'} ·
              Status: {r.status}{r.dueDate ? ` · Due: ${r.dueDate}` : ''}
              {r.staleDays !== null ? ` · Stale ${r.staleDays}d` : ''}
              {r.labels.length ? ` · Labels: ${r.labels.join(', ')}` : ''}
            </Text>
            {r.flags.map((flag, i) => (
              <Text key={i}>{flag.level === 'critical' ? '🔴' : '🟠'} {flag.text}</Text>
            ))}
            {r.nextActions.length > 0 && <Text>Next: {r.nextActions[0]}</Text>}
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
};

ForgeReconciler.render(<Board />);
