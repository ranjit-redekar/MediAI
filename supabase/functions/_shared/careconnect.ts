// DTOs for CareConnect's versioned clinic API. Return only public profile fields.
export type ProfileState = 'available' | 'configured' | 'changed' | 'disabled';
export type Profile = {
  profileId: string;
  provider: string;
  providerName: string;
  label: string;
  environment: 'sandbox' | 'production';
  revision: string;
  state: ProfileState;
};
export type Command =
  { action: 'list' } | { action: 'select' | 'disable' | 'check'; profileId: string; revision: string };
const validId = (v: unknown) => typeof v === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(v);
const validRevision = (v: unknown) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
export function isCommand(value: unknown): value is Command {
  if (!value || typeof value !== 'object') return false;
  const c = value as Record<string, unknown>;
  return (
    c.action === 'list' ||
    (typeof c.action === 'string' &&
      ['select', 'disable', 'check'].includes(c.action) &&
      validId(c.profileId) &&
      validRevision(c.revision))
  );
}
export function catalog(data: unknown): Profile[] {
  if (!Array.isArray(data)) throw Error('Invalid catalog');
  const seen = new Set<string>();
  return data.map((p: Profile) => {
    if (
      !p ||
      !validId(p.profileId) ||
      seen.has(p.profileId) ||
      !validRevision(p.revision) ||
      !['configured', 'available', 'disabled', 'changed'].includes(p.state) ||
      !['sandbox', 'production'].includes(p.environment) ||
      ![p.provider, p.providerName, p.label].every(
        (v) => typeof v === 'string' && v.trim() && v.length <= 150,
      )
    )
      throw Error('Invalid profile');
    seen.add(p.profileId);
    const { profileId, provider, providerName, label, environment, revision, state } = p;
    return { profileId, provider, providerName, label, environment, revision, state };
  });
}
export type Binding = { workspaceId: string; userId: string; clinicId: string; tokenEnv: string };
export function bindingFor(raw: string, workspaceId: string, userId: string): Binding | null {
  const bindings: Binding[] = JSON.parse(raw);
  const matches = bindings.filter((b) => b.workspaceId === workspaceId && b.userId === userId);
  const b = matches[0];
  if (
    matches.length !== 1 ||
    !/^CARECONNECT_TOKEN_[A-Z0-9_]+$/.test(b.tokenEnv) ||
    !/^([a-f0-9]{8})-([a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(b.clinicId)
  )
    return null;
  return b;
}

export async function requestProfiles(
  origin: string,
  binding: Binding,
  token: string,
  command: Command,
  send: typeof fetch = fetch,
) {
  const api = new URL(origin);
  if (
    api.protocol !== 'https:' ||
    api.username ||
    api.password ||
    api.pathname !== '/' ||
    api.search ||
    api.hash ||
    !token
  )
    throw Error('Invalid configuration');
  const base = api.origin + '/v1/clinics/' + binding.clinicId + '/ehr-connections';
  async function call(path: string, method: string, body?: object) {
    const response = await send(base + path, {
      method,
      signal: AbortSignal.timeout(11000),
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) throw Error('CareConnect unavailable');
    return response.json();
  }
  const list = async () => catalog(await call('', 'GET'));
  const profiles = await list();
  if (command.action === 'list') return { profiles };
  const current = profiles.find((p) => p.profileId === command.profileId);
  if (!current || current.revision !== command.revision) return { profiles, stale: true };
  const path = '/' + current.profileId;
  if (command.action === 'check') {
    if (current.state !== 'configured') return { profiles, stale: true };
    const result = await call(path + '/check', 'POST');
    if (typeof result?.compatible !== 'boolean') throw Error('Invalid metadata result');
    return { profiles, compatible: result.compatible };
  }
  const selected = command.action === 'select';
  const result = await call(path, 'PUT', { revision: command.revision, selected });
  if (result?.selected !== selected) throw Error('Selection not confirmed');
  return { profiles: await list() };
}
