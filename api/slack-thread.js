// GET /api/slack-thread?id=CS-1946
// Header: X-Extension-Token: <one of EXTENSION_TOKENS>
// Returns only the Slack thread links for one Linear issue. Never returns the Linear key or other issue data.
//
// Env vars (set in Vercel):
//   LINEAR_API_KEY     Linear API key, ideally read-only and from a dedicated account
//   EXTENSION_TOKENS   comma-separated tokens the extension may use (one per person lets you revoke one)
//   ALLOWED_TEAM_KEYS  comma-separated Linear team keys that may be looked up (default: CS)

import { timingSafeEqual } from 'node:crypto';

const ID_RE = /^([A-Z][A-Z0-9]{1,9})-(\d{1,7})$/;
const QUERY = `query($id: String!) {
  issue(id: $id) { identifier attachments { nodes { url sourceType createdAt } } }
}`;

function tokenOk(provided) {
  if (typeof provided !== 'string' || !provided) return false;
  const p = Buffer.from(provided);
  return (process.env.EXTENSION_TOKENS || '')
    .split(',').map((s) => s.trim()).filter(Boolean)
    .some((t) => {
      const b = Buffer.from(t);
      return b.length === p.length && timingSafeEqual(b, p);
    });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' });
  if (!tokenOk(req.headers['x-extension-token'])) return res.status(401).json({ error: 'unauthorized' });
  if (req.query.ping) return res.status(200).json({ ok: true });

  const id = String(req.query.id || '').trim().toUpperCase();
  const m = id.match(ID_RE);
  if (!m) return res.status(400).json({ error: 'bad_id' });

  const allowedTeams = (process.env.ALLOWED_TEAM_KEYS || 'CS').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (!allowedTeams.includes('*') && !allowedTeams.includes(m[1])) return res.status(404).json({ error: 'not_found' });

  if (!process.env.LINEAR_API_KEY) return res.status(500).json({ error: 'server_not_configured' });

  let body;
  try {
    const r = await fetch('https://api.linear.app/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: process.env.LINEAR_API_KEY },
      body: JSON.stringify({ query: QUERY, variables: { id } }),
    });
    body = await r.json();
    if (!r.ok && !body?.data) {
      console.error('Linear error', r.status, JSON.stringify(body?.errors || body));
      return res.status(502).json({ error: 'upstream' });
    }
  } catch (e) {
    console.error('Linear fetch failed', e);
    return res.status(502).json({ error: 'upstream' });
  }

  const issue = body?.data?.issue;
  if (!issue) return res.status(404).json({ error: 'not_found' });

  const slackThreads = (issue.attachments?.nodes || [])
    .filter((a) => a.sourceType === 'slack' || /slack\.com\/archives\//.test(a.url || ''))
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
    .map((a) => a.url);

  return res.status(200).json({ id: issue.identifier, slackThreads });
}
