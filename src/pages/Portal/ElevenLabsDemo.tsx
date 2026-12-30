import type { VisitIntent } from '../../lib/demoVisit';
import { useEffect, useRef, useState } from 'react';
import { AudioLines, Mic, MicOff, PhoneOff } from 'lucide-react';
import { GlassButton } from '../../components/ui/GlassButton';
import { bookingTools, startElevenLabs, type CallPhase } from '../../lib/elevenLabsBooking';
import { describe, type Schedule, type Slot } from '../../lib/portalBooking';
import { isDemo } from '../../lib/supabase';

const elevenLabsEnabled = isDemo && import.meta.env.DEV && import.meta.env.ELEVENLABS_DEMO_READY === true;

export default function ElevenLabsDemo({
  schedule,
  manage,
  review,
  back,
}: {
  schedule: Schedule;
  manage: (action: VisitIntent) => void;
  review: (slot: Slot) => void;
  back: () => void;
}) {
  const call = useRef<ReturnType<typeof startElevenLabs> | null>(null);
  const [phase, setPhase] = useState<CallPhase>();
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState('');
  const [options, display] = useState<Slot[]>();
  const [consent, agree] = useState(false);
  useEffect(() => {
    function release() {
      call.current?.close();
      call.current = null;
    }
    function hide() {
      if (!call.current) return;
      release();
      setPhase(undefined);
      agree(false);
      setError('Call ended because you left the tab.');
    }
    const onVisibility = () => {
      if (document.hidden) hide();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', hide);
      release();
    };
  }, []);
  function stop() {
    call.current?.close();
    call.current = null;
    setPhase(undefined);
    agree(false);
  }
  function choose(s: Slot) {
    stop();
    review(s);
  }
  function begin() {
    if (!elevenLabsEnabled || !consent || call.current) return;
    display(undefined);
    setError('');
    setMuted(false);
    setPhase('Connecting');
    call.current = startElevenLabs({
      phase: setPhase,
      tool: bookingTools(schedule, display, choose, (action) => {
        stop();
        manage(action);
      }),
      end: (reason) => {
        stop();
        setError(reason);
      },
    });
  }
  if (!elevenLabsEnabled) return null;
  return (
    <section className="space-y-4">
      <div className="flex gap-3 items-center rounded-xl bg-primary/10 p-4">
        <AudioLines className={phase === 'Speaking' ? 'animate-pulse text-primary' : 'text-primary'} />
        <div>
          <h3 className="font-semibold">English voice assistant</h3>
          <p role="status" className="text-app-muted">
            {phase ? (muted ? 'Microphone muted' : phase) : 'ElevenLabs · Synthetic demo'}
          </p>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {!phase ? (
        <>
          <p>
            ElevenLabs receives and transcribes your microphone audio. The demo provider may retain the
            conversation. Only use made-up information. Never share personal or medical details. Responses
            play aloud.
          </p>
          <label className="flex gap-2 items-start">
            <input
              className="mt-1"
              type="checkbox"
              checked={consent}
              onChange={(e) => agree(e.target.checked)}
            />
            I understand and want to start a synthetic demo.
          </label>
          <div className="flex flex-wrap gap-2">
            <GlassButton variant="primary" disabled={!consent} onClick={begin}>
              <Mic size={16} />
              Start call
            </GlassButton>
            <GlassButton onClick={back}>Back to search</GlassButton>
          </div>
        </>
      ) : (
        <>
          <p>
            Try “Can I see a cardiologist tomorrow afternoon?” You can interrupt or change your preferences.
            Ask to reschedule, cancel or speak to reception. Choosing a time or managing a visit ends the call
            for on-screen review.
          </p>
          <div className="flex gap-2 flex-wrap">
            <GlassButton
              disabled={phase === 'Connecting'}
              onClick={() => {
                call.current?.mute(!muted);
                setMuted(!muted);
              }}
              aria-pressed={muted}
            >
              {muted ? <Mic size={16} /> : <MicOff size={16} />}
              {muted ? 'Unmute' : 'Mute'}
            </GlassButton>
            <GlassButton
              onClick={() => {
                stop();
                manage('receptionist');
              }}
            >
              Receptionist
            </GlassButton>
            <GlassButton
              variant="danger"
              onClick={() => {
                stop();
                back();
              }}
            >
              <PhoneOff size={16} />
              End call
            </GlassButton>
          </div>
          {options && (
            <div className="space-y-2">
              <p className="text-app-muted">
                {options.length ? 'Choose a time to review' : 'No matching times. Try a different day.'}
              </p>
              {options.map((s, i) => (
                <button
                  key={s.slotId}
                  className="w-full text-left p-3 rounded-xl border border-[var(--border)] hover:bg-primary/10"
                  onClick={() => choose(s)}
                >
                  <strong>
                    {i + 1}. {describe(s)}
                  </strong>
                  <span className="block text-app-muted">
                    {s.doctorName} · {s.specialty}
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
