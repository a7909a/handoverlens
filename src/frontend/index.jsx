import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Stack, Inline, Heading, Text, Lozenge, ProgressBar, Checkbox,
  Button, SectionMessage, Spinner,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const gradeAppearance = (grade) =>
  grade === 'Handover-ready' ? 'success' : grade === 'Needs context' ? 'inprogress' : 'removed';

const App = () => {
  const [data, setData] = useState(null);
  const [checklist, setChecklist] = useState({});
  const [error, setError] = useState('');
  const [posting, setPosting] = useState(false);
  const [posted, setPosted] = useState(false);

  useEffect(() => {
    invoke('getHandover')
      .then((res) => { setData(res); setChecklist(res.checklist || {}); })
      .catch((e) => setError(String(e?.message || e)));
  }, []);

  if (error) return <SectionMessage appearance="error" title="HandoverLens could not load"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Inline space="space.100"><Spinner /><Text>Reading handover context…</Text></Inline>;

  const { scored, checklistItems } = data;
  const doneCount = checklistItems.filter((i) => checklist[i.id]).length;

  const toggle = async (id, checked) => {
    const next = { ...checklist, [id]: checked };
    setChecklist(next);
    try { await invoke('saveChecklist', { checklist: next }); } catch (e) { setError(String(e?.message || e)); }
  };

  const postNote = async () => {
    setPosting(true);
    try { await invoke('postHandoverNote'); setPosted(true); }
    catch (e) { setError(String(e?.message || e)); }
    setPosting(false);
  };

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        <Heading size="medium">Readiness {scored.score}/100</Heading>
        <Lozenge appearance={gradeAppearance(scored.grade)}>{scored.grade}</Lozenge>
      </Inline>
      <ProgressBar value={scored.score / 100} ariaLabel="Handover readiness score" />
      <Text>
        Owner: {scored.assignee || 'UNASSIGNED'} · Priority: {scored.priority || 'not set'} ·
        Status: {scored.status}{scored.dueDate ? ` · Due: ${scored.dueDate}` : ''}
        {scored.staleDays !== null ? ` · Last update ${scored.staleDays}d ago` : ''}
      </Text>

      {scored.flags.map((flag, i) => (
        <SectionMessage key={i} appearance={flag.level === 'critical' ? 'error' : 'warning'}>
          <Text>{flag.text}</Text>
        </SectionMessage>
      ))}

      <Heading size="small">Context checks</Heading>
      <Stack space="space.050">
        {scored.checks.map((c) => (
          <Inline key={c.id} space="space.100" alignBlock="center">
            <Lozenge appearance={c.ok ? 'success' : 'removed'}>{c.ok ? 'OK' : 'MISSING'}</Lozenge>
            <Text>{c.label}{c.ok ? '' : ` — ${c.hint}`}</Text>
          </Inline>
        ))}
      </Stack>

      <Heading size="small">SBAR handover checklist ({doneCount}/{checklistItems.length})</Heading>
      <Stack space="space.050">
        {checklistItems.map((item) => (
          <Checkbox
            key={item.id}
            label={item.label}
            isChecked={!!checklist[item.id]}
            onChange={(e) => toggle(item.id, e.target.checked)}
          />
        ))}
      </Stack>

      <Button appearance="primary" onClick={postNote} isDisabled={posting}>
        {posting ? 'Posting…' : 'Post SBAR handover note as comment'}
      </Button>
      {posted && (
        <SectionMessage appearance="success" title="Handover note posted">
          <Text>The SBAR note is now on the issue record for the next owner.</Text>
        </SectionMessage>
      )}
      <Text>HandoverLens turns Jira context into a safe shift handover: score, flags, checklist, record.</Text>
    </Stack>
  );
};

ForgeReconciler.render(<App />);
