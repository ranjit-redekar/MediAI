import Anthropic from 'npm:@anthropic-ai/sdk@0.129.0';
import { createClient } from 'npm:@supabase/supabase-js@2.117.2';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const respond = (body: object, status = 200) => Response.json(body, { status, headers });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return respond({}, 405);
  const token = req.headers.get('Authorization') ?? '';
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: token } },
    auth: { persistSession: false },
  });
  const {
    data: { user },
  } = await db.auth.getUser(token.replace(/^Bearer\s+/i, ''));
  if (!user) return respond({}, 401);
  const raw = await req.text();
  if (raw.length > 500) return respond({}, 413);
  const { workspaceId, counts } =
    (await Promise.resolve()
      .then(() => JSON.parse(raw))
      .catch(() => null)) ?? {};
  if (typeof workspaceId !== 'string' || !counts || typeof counts !== 'object' || Array.isArray(counts))
    return respond({}, 400);
  const labels: Record<string, string> = {
    queue: 'At reception',
    journey: 'Active department visits',
    beds: 'Available beds',
    laboratory: 'Open lab orders due',
    billing: 'Overdue invoices',
    pharmacy: 'Stock alerts',
    approvals: 'Pending approvals',
  };
  const rows = Object.entries(counts);
  if (
    !rows.length ||
    rows.some(
      ([key, n]) =>
        !Object.hasOwn(labels, key) ||
        typeof n !== 'number' ||
        !Number.isSafeInteger(n) ||
        n < 0 ||
        n > 1000000,
    )
  )
    return respond({}, 400);
  const { data, error } = await db.rpc('reserve_report', { hospital: workspaceId });
  if (error || !data) return respond({}, 429);
  try {
    const result = await new Anthropic().messages.create({
      model: Deno.env.get('REPORT_MODEL') ?? 'claude-opus-5-5',
      max_tokens: 300,
      system:
        'Write a short operational shift handover from these counts. Mention exact counts only. No clinical advice, inferred trends, staffing recommendations or invented information.',
      messages: [{ role: 'user', content: rows.map(([key, n]) => labels[key] + ' ' + n).join('\n') }],
    });
    const report = result.content.find((block) => block.type === 'text');
    return report?.type === 'text' ? respond({ report: report.text }) : respond({}, 502);
  } catch {
    return respond({}, 502);
  }
});
