import { Connections } from '../components/setup/Connections';
import { Plug } from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  User, Shield, Palette, Save, Check, Sun, Moon, LogOut, Building2, Globe,
  Sparkles, Lock, RotateCcw,
} from 'lucide-react';
import { GlassCard } from '../components/ui/GlassCard';
import { GlassInput } from '../components/ui/GlassInput';
import { GlassSelect } from '../components/ui/GlassSelect';
import { GlassButton } from '../components/ui/GlassButton';
import { useTheme } from '../context/ThemeContext';
import { useSession } from '../context/SessionContext';
import { useTeamMembers } from '../hooks/useTeamMembers';
import { useToast } from '../context/ToastContext';
import { FACILITY_TYPES, getPlan, trialDaysLeft } from '../data/workspace';
import { useAIInstructions } from '../hooks/useAIInstructions';
import { BASE_RULES, MAX_INSTRUCTIONS_LENGTH, systemPromptBlocks } from '../../supabase/functions/_shared/system-prompt';
import { cn } from '../utils/cn';
import { supabase } from '../lib/supabase';

export const Settings: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const { theme, themes, setTheme } = useTheme();
  const { role, signOut } = useSession();

  const tabs = [
    // Plan, billing and invites belong to whoever runs the hospital.
    ...(role.id === 'admin' ? [
      { id: 'workspace', label: 'Workspace', icon: Building2 },
      { id: 'connections', label: 'Connections', icon: Plug },
      { id: 'ai', label: 'AI instructions', icon: Sparkles },
    ] : []),
    // Demo accounts have fixed passwords; a real account can set its own.
    ...(supabase ? [{ id: 'security', label: 'Password', icon: Shield }] : []),
    { id: 'appearance', label: 'Appearance', icon: Palette },
  ];

  // The tab lives in the URL so the header's plan badge can deep-link here.
  const requested = params.get('tab');
  const activeTab = tabs.some(t => t.id === requested) ? requested! : tabs[0].id;
  const setActiveTab = (id: string) => setParams({ tab: id }, { replace: true });

  return (
    <div className="space-y-5">
      <PageHeader department="settings" title="Settings" subtitle="Account and workspace preferences" />
      <GlassCard className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <img
            src={role.demoUser.avatar}
            alt="Profile"
            className="w-14 h-14 rounded-2xl border-2 border-[var(--border)]"
          />
          <div>
            <p className="text-lg font-semibold text-app">{role.demoUser.name}</p>
            <p className="text-sm text-app-muted">{role.name} · {role.demoUser.email}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <GlassButton variant="ghost" className="flex items-center gap-2 px-4">
            <User className="w-4 h-4" />
            View profile
          </GlassButton>
          <GlassButton
            variant="ghost"
            className="flex items-center gap-2 px-4 text-red-200 border border-red-500/30"
            onClick={signOut}
          >
            <LogOut className="w-4 h-4" />
            Logout
          </GlassButton>
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Sidebar */}
        <GlassCard className="lg:h-fit">
          <nav className="space-y-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all duration-300 ${
                  activeTab === tab.id
                    ? 'bg-gradient-to-r from-primary/20 to-accent/20 text-white border border-primary/30'
                    : 'text-white/70 hover:bg-white/10 hover:text-white'
                }`}
              >
                <tab.icon className="w-5 h-5 flex-shrink-0" />
                <span className="font-medium">{tab.label}</span>
              </button>
            ))}
          </nav>
        </GlassCard>

        {/* Content */}
        <div key={activeTab} className="lg:col-span-3 reveal">
          {activeTab === 'workspace' && <WorkspaceSettings />}
          {activeTab === 'connections' && <Connections />}
          {activeTab === 'ai' && <AIInstructionsSettings />}

          {activeTab === 'security' && <PasswordSettings />}

          {activeTab === 'appearance' && (
            <GlassCard>
              <h2 className="text-xl font-semibold text-app mb-1">Appearance</h2>
              <p className="text-sm text-app-subtle mb-6">Choose a theme — it applies instantly across the app.</p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {themes.map((t) => {
                  const active = theme === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setTheme(t.id)}
                      className={cn(
                        'relative rounded-2xl border p-3 text-left transition-all hover-lift',
                        active ? 'border-[color:var(--primary)] ring-2 ring-[color:var(--ring)]' : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                      )}
                    >
                      {/* Theme preview swatch */}
                      <div className="rounded-xl overflow-hidden border border-[var(--border)] h-20 flex" style={{ background: t.swatch[0] }}>
                        <div className="w-1/3 h-full" style={{ background: 'rgba(255,255,255,0.04)' }} />
                        <div className="flex-1 p-2 flex flex-col justify-between">
                          <div className="h-2 w-10 rounded-full" style={{ background: t.swatch[1] }} />
                          <div className="flex gap-1.5">
                            <div className="h-5 w-5 rounded-md" style={{ background: t.swatch[1] }} />
                            <div className="h-5 w-5 rounded-md" style={{ background: t.swatch[2] }} />
                            <div className="h-5 flex-1 rounded-md" style={{ background: 'rgba(255,255,255,0.06)' }} />
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between mt-2.5">
                        <span className="text-sm font-medium text-app flex items-center gap-1.5">
                          {t.isDark ? <Moon className="w-3.5 h-3.5 text-app-subtle" /> : <Sun className="w-3.5 h-3.5 text-app-subtle" />}
                          {t.name}
                        </span>
                        {active && (
                          <span className="w-5 h-5 rounded-full bg-[color:var(--primary)] flex items-center justify-center">
                            <Check className="w-3 h-3 text-white" />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 flex items-center justify-between p-4 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]">
                <div>
                  <p className="font-medium text-app">Reduced motion</p>
                  <p className="text-sm text-app-subtle">Honors your system setting automatically</p>
                </div>
                <span className="text-xs text-app-subtle px-2.5 py-1 rounded-full bg-[var(--surface-3)]">System</span>
              </div>
            </GlassCard>
          )}
        </div>
      </div>
    </div>
  );
};

const WorkspaceSettings: React.FC = () => {
  const { workspace, updateWorkspace } = useSession();
  const { members } = useTeamMembers();
  const { toast } = useToast();

  const [name, setName] = useState(workspace.name);
  const [facilityType, setFacilityType] = useState(workspace.facilityType);

  const plan = getPlan(workspace.planId);
  const daysLeft = trialDaysLeft(workspace.trialEndsAt);
  const seatsUsed = (members?.length ?? 0) + workspace.invites.length;

  const saveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const error = await updateWorkspace({ name: name.trim(), facilityType });
    toast(error ? 'Couldn’t save workspace' : 'Workspace updated', { description: error ?? undefined, variant: error ? 'error' : 'success' });
  };

  return (
    <div className="space-y-6">
      <GlassCard>
        <h2 className="text-xl font-semibold text-app mb-1">Workspace</h2>
        <p className="text-sm text-app-subtle mb-6 flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5" /> {workspace.slug}.mediai.app
        </p>
        <form onSubmit={saveDetails} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <GlassInput label="Hospital name" value={name} onChange={e => setName(e.target.value)} required />
            <GlassSelect label="Facility type" options={FACILITY_TYPES} value={facilityType} onChange={e => setFacilityType(e.target.value)} />
          </div>
          <div className="flex justify-end">
            <GlassButton type="submit" variant="primary">
              <Save className="w-4 h-4 mr-2" /> Save changes
            </GlassButton>
          </div>
        </form>
      </GlassCard>

      <GlassCard>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
          <div>
            <h2 className="text-xl font-semibold text-app mb-1">Plan</h2>
            <p className="text-sm text-app-subtle">
              {daysLeft === null
                ? `${plan.name} · ${plan.price}${plan.per}`
                : `${plan.name} trial · ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`}
            </p>
          </div>
        </div>

        {/* Seats */}
        <div className="mb-6">
          <div className="flex justify-between text-sm mb-1.5">
            <Link to="/staff" className="text-app-muted hover:text-app hover:underline">Staff seats · manage team</Link>
            <span className="font-medium text-app">
              {seatsUsed}{plan.seats ? ` / ${plan.seats}` : ' · unlimited'}
            </span>
          </div>
          {plan.seats && (
            <div className="h-2 rounded-full bg-[var(--surface-3)] overflow-hidden">
              <div
                className={cn('h-full rounded-full', seatsUsed > plan.seats ? 'bg-[color:var(--danger)]' : 'bg-primary')}
                style={{ width: `${Math.min(100, (seatsUsed / plan.seats) * 100)}%` }}
              />
            </div>
          )}
          {plan.seats && seatsUsed > plan.seats && (
            <p className="mt-1.5 text-xs text-[color:var(--danger)]">
              You're over this plan's seat limit. Contact MediAI to move up a plan.
            </p>
          )}
        </div>

      </GlassCard>

    </div>
  );
};

const AIInstructionsSettings: React.FC = () => {
  const { versions, loadError, save } = useAIInstructions();
  const { toast } = useToast();
  const current = versions?.[0];

  // Null means "untouched" — the editor shows the active version until someone types.
  const [draft, setDraft] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const text = draft ?? current?.body ?? '';
  const dirty = draft !== null && draft.trim() !== (current?.body ?? '').trim();

  const saveVersion = async (body: string, versionNote: string) => {
    setSaving(true);
    const error = await save(body.trim(), versionNote.trim());
    setSaving(false);
    if (error) {
      toast('Instructions not saved', { description: error, variant: 'error' });
      return false;
    }
    toast('Instructions saved', { description: 'The AI agents use this version from their next task.', variant: 'success' });
    return true;
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await saveVersion(text, note)) {
      setDraft(null);
      setNote('');
    }
  };

  if (loadError) {
    return <GlassCard><p className="text-sm text-[color:var(--danger)]">Couldn’t load AI instructions: {loadError}</p></GlassCard>;
  }
  if (!versions) {
    return <GlassCard><p className="text-sm text-app-muted">Loading AI instructions…</p></GlassCard>;
  }

  return (
    <div className="space-y-6">
      <GlassCard>
        <h2 className="text-xl font-semibold text-app mb-1">Your hospital’s instructions</h2>
        <p className="text-sm text-app-subtle mb-6">
          Tell the AI agents how your hospital works: preferred specialists, local protocols, the languages patients use, how handoff notes should look.
          These shape explanations and drafted actions. They never change a risk score.
        </p>

        <form onSubmit={onSave} className="space-y-4">
          <div>
            <textarea
              value={text}
              onChange={e => setDraft(e.target.value)}
              maxLength={MAX_INSTRUCTIONS_LENGTH}
              rows={9}
              aria-label="Hospital instructions for the AI agents"
              placeholder={'For example:\nSend cardiology consults to Dr. Garcia first.\nWrite patient messages in Marathi when that is the patient’s language.\nKeep handoff notes to four lines: situation, background, assessment, recommendation.'}
              className="w-full rounded-xl glass-input border px-4 py-3 text-sm text-app leading-relaxed outline-none transition-all duration-200 focus-ring focus:border-[var(--border-strong)] resize-y"
            />
            <p className="mt-1.5 text-xs text-app-subtle text-right">{text.length} / {MAX_INSTRUCTIONS_LENGTH}</p>
          </div>

          {dirty && (
            <GlassInput
              label="What changed (optional)"
              value={note}
              onChange={e => setNote(e.target.value)}
              maxLength={200}
              placeholder="e.g. Added Marathi for outreach messages"
            />
          )}

          <div className="flex flex-wrap items-center justify-end gap-3">
            {dirty && (
              <GlassButton type="button" variant="ghost" onClick={() => { setDraft(null); setNote(''); }}>
                Discard changes
              </GlassButton>
            )}
            <GlassButton type="submit" variant="primary" disabled={!dirty || saving}>
              <Save className="w-4 h-4 mr-2" />
              {saving ? 'Saving…' : `Save as version ${(current?.version ?? 0) + 1}`}
            </GlassButton>
          </div>
        </form>

        <details className="mt-6 group">
          <summary className="cursor-pointer text-sm font-medium text-app-muted hover:text-app focus-ring rounded">
            Preview exactly what the AI receives
          </summary>
          <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-[var(--surface-2)] border border-[var(--border)] p-4 text-xs text-app-muted leading-relaxed">
            {systemPromptBlocks(text).join('\n\n')}
          </pre>
        </details>
      </GlassCard>

      <GlassCard>
        <h2 className="text-xl font-semibold text-app mb-1 flex items-center gap-2">
          <Lock className="w-4 h-4 text-app-subtle" /> Built-in rules
        </h2>
        <p className="text-sm text-app-subtle mb-4">
          MediAI applies these for every hospital. Your instructions can add to them but can’t change them.
        </p>
        <ol className="space-y-2.5 list-decimal pl-5 text-sm text-app-muted leading-relaxed">
          {BASE_RULES.map(rule => <li key={rule}>{rule}</li>)}
        </ol>
      </GlassCard>

      <GlassCard>
        <h2 className="text-xl font-semibold text-app mb-1">Version history</h2>
        <p className="text-sm text-app-subtle mb-4">Every save is kept. Restoring an old version saves it again as the newest.</p>
        {versions.length === 0 ? (
          <p className="text-sm text-app-muted">No instructions saved yet. The AI agents use the built-in rules only.</p>
        ) : (
          <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
            {versions.map((v, i) => (
              <li key={v.version} className="py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-sm font-semibold text-app">v{v.version}</span>
                  {i === 0 && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">Active</span>
                  )}
                  <span className="text-xs text-app-muted">
                    {v.authorName || 'Unknown'} · {new Date(v.createdAt).toLocaleString()}
                  </span>
                  {i > 0 && (
                    <GlassButton
                      size="sm"
                      variant="ghost"
                      className="ml-auto"
                      disabled={saving}
                      onClick={() => saveVersion(v.body, `Restored version ${v.version}`).then(ok => ok && setDraft(null))}
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Restore
                    </GlassButton>
                  )}
                </div>
                {v.note && <p className="mt-1 text-sm text-app-muted">{v.note}</p>}
                <details className="mt-1">
                  <summary className="cursor-pointer text-xs text-app-subtle hover:text-app focus-ring rounded">Show text</summary>
                  <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-[var(--surface-2)] p-3 text-xs text-app-muted">
                    {v.body || '(empty — built-in rules only)'}
                  </pre>
                </details>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>
    </div>
  );
};

/** Sets a new password for the signed-in account. A reset-password link signs you in and lands here. */
const PasswordSettings: React.FC = () => {
  const { toast } = useToast();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const mismatch = confirm !== '' && confirm !== password;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || mismatch) return;
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) { toast('Password not changed', { description: error.message, variant: 'error' }); return; }
    setPassword(''); setConfirm('');
    toast('Password changed', { description: 'Use it the next time you sign in.', variant: 'success' });
  };

  return (
    <GlassCard>
      <h2 className="text-xl font-semibold text-app mb-6">Change password</h2>
      <form onSubmit={submit} className="space-y-6">
        <GlassInput label="New password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} />
        <GlassInput label="Confirm new password" type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)}
          error={mismatch ? 'The passwords don’t match.' : undefined} />
        <div className="flex justify-end">
          <GlassButton type="submit" variant="primary" disabled={saving || mismatch}>Update password</GlassButton>
        </div>
      </form>
    </GlassCard>
  );
};
