# HandoverLens — SBAR handover readiness for Jira

**Atlassian Codegeist 2026 · Apps for Specialized Industries**

Shift handover is where specialised teams lose patients, cases and context.
HandoverLens turns the context already in Jira into a safe handover:

- **Issue panel** — every issue gets a 0–100 handover-readiness score from nine
  context checks (named owner, one-line situation, background, severity, due /
  review date, freshness, linked context, tags, discussion on record), explicit
  risk flags (unassigned, overdue, high-priority-but-stale, blocked-by), an
  SBAR checklist (Situation · Background · Assessment · Recommendation · Watch
  items · Next review) persisted per issue in Forge storage, and a one-click
  **Post SBAR handover note** button that writes the note to the issue record
  as a comment.
- **Handover Board** (global page) — all open issues scored and ranked by
  handover risk, with ward-level counts (unsafe / needs context / ready /
  unassigned / overdue), so the incoming shift works the dangerous end first.

Built entirely on Atlassian Forge (UI Kit + Forge functions + Forge storage)
integrating Jira Cloud via the Jira REST API (`read:jira-work`,
`write:jira-work`, `storage:app`). No external servers, no patient data leaves
Atlassian Cloud, no AI/LLM calls — deterministic, auditable scoring a clinical
governance board can inspect.

## Install (judges)

1. Open the installation link provided in the Devpost submission and choose
   your Jira Cloud site (site admin required). Approve the three scopes above.
2. Create or open any Jira issue → open the **HandoverLens — SBAR readiness**
   panel on the issue. You should see the readiness score, context checks and
   SBAR checklist immediately. Tick checklist items (they persist), then click
   **Post SBAR handover note as comment** and check the issue comments.
3. Open **Apps → HandoverLens Board** for the risk-ranked board of all open
   issues. To see flags fire, create an unassigned, overdue, high-priority
   issue with no description — it will rank at the top as "Unsafe to hand over".

## Develop

```bash
npm install
npm test                 # scoring unit tests (pure logic, no Atlassian needed)
forge login              # Atlassian account + API token
forge register           # first time only; writes the app id into manifest.yml
forge deploy -e production
forge install -e production --site <your-site>.atlassian.net --product jira
```

## Support

See [SUPPORT.md](SUPPORT.md). Privacy: [PRIVACY.md](PRIVACY.md).
Terms: [TERMS.md](TERMS.md).
