import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Brain, Sparkles, Moon, Sun, Building2, Mail, Lock, User, ArrowRight,
  AlertCircle, Globe, MailCheck,
} from 'lucide-react';
import { GlassButton } from '../components/ui/GlassButton';
import { GlassInput } from '../components/ui/GlassInput';
import { GlassSelect } from '../components/ui/GlassSelect';
import { useTheme } from '../context/ThemeContext';
import { useSession } from '../context/SessionContext';
import { FACILITY_TYPES, slugify } from '../data/workspace';

export const Register: React.FC = () => {
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const { signUp } = useSession();

  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Set when the backend wants the email confirmed before first sign-in. */
  const [sentTo, setSentTo] = useState<string | null>(null);

  const [org, setOrg] = useState('');
  const [facility, setFacility] = useState(FACILITY_TYPES[0].value);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const slug = slugify(org) || 'your-hospital';

  // Plan and invites aren't asked here: plans can't change until billing is
  // connected, and the team is invited from the Team page once you're in.
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirm) {
      setError('Those two passwords don’t match.');
      return;
    }
    setError(null);
    setCreating(true);
    const result = await signUp({
      workspaceName: org.trim(),
      slug,
      facilityType: facility,
      fullName: name.trim(),
      email: email.trim(),
      password,
    });
    setCreating(false);

    if (result.error) {
      setError(result.error);
    } else if (result.needsConfirmation) {
      setSentTo(email.trim());
    } else {
      // Whoever signs the hospital up owns it — they land as the administrator.
      navigate('/', { replace: true });
    }
  };

  return (
    <div
      className="relative min-h-screen flex items-center justify-center p-4 sm:p-6 overflow-hidden"
      style={{ background: 'var(--app-bg)' }}
    >
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <div className="auth-orb w-[38rem] h-[38rem] -top-40 -left-40 bg-primary/25" />
        <div className="auth-orb w-[30rem] h-[30rem] -bottom-32 -right-24 bg-accent/20" style={{ animationDelay: '-8s' }} />
      </div>

      <GlassButton
        type="button"
        variant="ghost"
        size="sm"
        onClick={toggleTheme}
        className="absolute top-5 right-5 w-9 px-0 z-10"
        aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      >
        {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </GlassButton>

      <div className="relative w-full max-w-lg reveal">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-accent flex items-center justify-center flex-shrink-0">
            <Brain className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-app flex items-center gap-1.5">
              MediAI <Sparkles className="w-3.5 h-3.5 text-violet-400" />
            </h1>
            <p className="text-app-muted text-sm">Set your hospital up in a minute</p>
          </div>
        </div>

        {sentTo ? (
          <div className="reveal text-center py-6">
            <MailCheck className="w-10 h-10 mx-auto text-primary mb-4" />
            <h2 className="text-lg font-semibold text-app mb-2">Confirm your email</h2>
            <p className="text-sm text-app-muted leading-relaxed">
              We sent a link to <strong className="text-app">{sentTo}</strong>. Open it to finish creating {org.trim()}, then sign in.
            </p>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
              <GlassInput
                label="Hospital or clinic name"
                value={org}
                onChange={e => setOrg(e.target.value)}
                placeholder="St. Mary's Medical Centre"
                icon={<Building2 className="w-4 h-4" />}
                autoFocus
                required
              />
              <p className="flex items-center gap-1.5 text-xs text-app-subtle -mt-1">
                <Globe className="w-3 h-3" /> Your workspace: <span className="text-app-muted font-medium">{slug}.mediai.app</span>
              </p>
              <GlassSelect
                label="Facility type"
                options={FACILITY_TYPES}
                value={facility}
                onChange={e => setFacility(e.target.value)}
              />
              <GlassInput
                label="Your full name"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Dr. Ananya Rao"
                icon={<User className="w-4 h-4" />}
                autoComplete="name"
                required
              />
              <GlassInput
                label="Work email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder={`you@${slug}.com`}
                icon={<Mail className="w-4 h-4" />}
                autoComplete="email"
                required
              />
              <GlassInput
                label="Password"
                type="password"
                value={password}
                onChange={e => { setPassword(e.target.value); setError(null); }}
                icon={<Lock className="w-4 h-4" />}
                autoComplete="new-password"
                minLength={8}
                required
              />
              <GlassInput
                label="Confirm password"
                type="password"
                value={confirm}
                onChange={e => { setConfirm(e.target.value); setError(null); }}
                icon={<Lock className="w-4 h-4" />}
                autoComplete="new-password"
                minLength={8}
                required
              />
              <p className="text-xs text-app-subtle">
                This account becomes the workspace administrator. You invite everyone else from Team. 14 days free, no card needed.
              </p>


          {error && (
            <p role="alert" className="hint-in flex items-start gap-1.5 text-sm text-[color:var(--danger)]">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-px" /> {error}
            </p>
          )}

          <GlassButton type="submit" variant="primary" size="lg" className="w-full" disabled={creating}>
            {creating
              ? <><span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> Creating workspace…</>
              : <>Start free trial <ArrowRight className="w-4 h-4" /></>}
          </GlassButton>
        </form>
        )}

        <p className="mt-5 text-center text-xs text-app-muted">
          Already have a workspace?{' '}
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="font-semibold text-app hover:underline focus-ring rounded"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
};
