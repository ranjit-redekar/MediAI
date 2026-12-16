import { createClient } from 'npm:@supabase/supabase-js@2.117.2';
import { bindingFor, isCommand, requestProfiles } from '../_shared/careconnect.ts';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const reply = (data: object, status = 200) => Response.json(data, { status, headers });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return reply({}, 405);
  const auth = req.headers.get('Authorization') ?? '';
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const {
    data: { user },
  } = await db.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
  if (!user) return reply({}, 401);
  const raw = await req.text();
  if (raw.length > 1024) return reply({}, 413);
  const body = await Promise.resolve()
    .then(() => JSON.parse(raw))
    .catch(() => null);
  if (typeof body?.workspaceId !== 'string' || !isCommand(body.command)) return reply({}, 400);
  const { workspaceId, command } = body;
  const { data: member } = await db
    .from('workspace_members')
    .select('role')
    .eq('user_id', user.id)
    .eq('workspace_id', workspaceId)
    .maybeSingle();
  if (member?.role !== 'admin') return reply({}, 403);
  const { data: prefs } = await db.rpc('ehr_settings', { hospital: workspaceId });
  if (!prefs?.external && command.action !== 'list' && command.action !== 'disable') return reply({}, 403);
  try {
    const binding = bindingFor(Deno.env.get('CARECONNECT_BINDINGS') ?? '[]', workspaceId, user.id);
    if (!binding) return reply({ unbound: true, profiles: [] });
    const result = await requestProfiles(
      Deno.env.get('CARECONNECT_ORIGIN') ?? '',
      binding,
      Deno.env.get(binding.tokenEnv) ?? '',
      command,
    );
    return reply(result);
  } catch {
    return reply({ error: 'Refresh the catalog or check the CareConnect configuration.' }, 502);
  }
});
