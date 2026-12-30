import { useJourney } from '../../context/JourneyContext';
import type { Appointment } from '../../types';
import { useOperations } from '../../context/operations';
import {
  availableSchedule,
  callbackId,
  upcomingVisits,
  visitIntent,
  type VisitIntent,
} from '../../lib/demoVisit';
import { lazy, Suspense, useEffect, useState } from 'react';
import { AudioLines, CheckCircle2, Mic, Search, Square, Volume2, VolumeX } from 'lucide-react';
import { GlassButton } from '../../components/ui/GlassButton';
import { GlassModal } from '../../components/ui/GlassModal';
import { useClinicalState } from '../../context/clinical';
import { useDoctors } from '../../context/DoctorsContext';
import { useAppointments } from '../../context/AppointmentsContext';
import { useSession } from '../../context/SessionContext';
import { useBookingVoice } from '../../hooks/useBookingVoice';
import {
  alternativeSearch,
  needsMeridiem,
  choice,
  refineSearch,
  describe,
  searchSlots,
  type Schedule,
  type Slot,
} from '../../lib/portalBooking';
import { languages, prompts, spokenSlot, normalizeCommand, type Language } from '../../lib/bookingLanguage';
import { supabase } from '../../lib/supabase';

const ElevenLabsDemo =
  import.meta.env.DEV && import.meta.env.ELEVENLABS_DEMO_READY === true
    ? lazy(() => import('./ElevenLabsDemo'))
    : null;

export function BookingAssistant({ patientId }: { patientId: string }) {
  const { workspaceId, isDemo, signInAs } = useSession();
  const { requests } = useOperations();
  const { revision } = useClinicalState();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<Slot[]>([]);
  useEffect(() => {
    if (open || !supabase || !workspaceId) return;
    let current = true;
    void supabase.rpc('portal_booking', { hospital: workspaceId }).then(({ data, error }) => {
      if (current && !error) setPending(data.pending);
    });
    return () => {
      current = false;
    };
  }, [workspaceId, revision, open]);
  return (
    <div className="glass-panel rounded-2xl p-5 space-y-3">
      <div className="flex flex-wrap gap-3 items-center">
        <div className="rounded-xl bg-primary/10 text-primary p-3">
          <AudioLines />
        </div>
        <div className="flex-1 min-w-44">
          <h2 className="section-title">Book an appointment</h2>
          <p className="text-sm text-app-muted">
            {isDemo
              ? 'Book, reschedule, cancel or ask for a receptionist in English.'
              : 'Browse in-person visits by doctor, specialty or time.'}
          </p>
        </div>
        <GlassButton variant="primary" onClick={() => setOpen(true)}>
          {isDemo ? <Mic size={17} /> : <Search size={17} />}
          Find a time
        </GlassButton>
      </div>
      {isDemo &&
        requests
          .filter((r) => r.original || r.booking === callbackId)
          .map((r) => (
            <p key={r.booking} className="text-sm text-app-muted">
              {r.request} {r.original && describe(r.original)}{' '}
              {r.replacement && ' → ' + describe(r.replacement)} · Awaiting demo reception
            </p>
          ))}
      {isDemo && requests.length > 0 && (
        <button
          className="ops-pill"
          onClick={() => {
            signInAs('receptionist');
          }}
        >
          Switch to demo reception
        </button>
      )}
      {pending.map((s) => (
        <p key={s.slotId} className="text-sm text-app-muted">
          {isDemo ? 'Demo request' : 'Awaiting review'} · {s.doctorName} · {describe(s)} ({s.timeZone})
        </p>
      ))}
      {open && (
        <Dialog patientId={patientId} pending={pending} update={setPending} close={() => setOpen(false)} />
      )}
    </div>
  );
}

function Dialog({
  patientId,
  pending,
  update,
  close,
}: {
  patientId: string;
  pending: Slot[];
  update: (p: Slot[]) => void;
  close: () => void;
}) {
  const { isDemo, workspaceId } = useSession();
  const { doctors } = useDoctors();
  const { appointments } = useAppointments();
  const { requests, submitDemo } = useOperations();
  const [intent, setIntent] = useState<VisitIntent>();
  const [original, setOriginal] = useState<Appointment>();
  const journey = useJourney();
  const visits = isDemo ? upcomingVisits(appointments, requests, journey.visits) : [];
  const callbackPending = requests.some((r) => r.booking === callbackId);
  const [schedule, setSchedule] = useState<Schedule>();
  const [inCall, setInCall] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Slot[]>([]);
  const [offset, setOffset] = useState(0);
  const [selected, select] = useState<Slot>();
  const [done, finish] = useState(false);
  const [language, setLanguage] = useState<Language>('en-US');
  const copy = prompts[language];
  const elevenLabs = isDemo && !!ElevenLabsDemo && language === 'en-US';
  const [message, setMessage] = useState<string>(copy.ready);
  const voice = useBookingVoice(language, command);
  const visible = results.slice(offset, offset + 3);
  const alternative =
    schedule && language === 'en-US' && query && !results.length ? alternativeSearch(schedule, query) : '';
  function reply(text: string) {
    setMessage(text);
    if (!elevenLabs) voice.say(text);
  }
  function show(matches: Slot[], start: number) {
    setResults(matches);
    setOffset(start);
    const page = matches.slice(start, start + 3);
    const prompt = page.length ? (voice.supported && !elevenLabs ? copy.choose : copy.pick) : copy.empty;
    setMessage(prompt);
    if (!elevenLabs)
      voice.say(
        page.map((s, i) => copy.option + ' ' + (i + 1) + '. ' + spokenSlot(s, language) + '.').join(' ') +
          prompt,
      );
  }
  function manage(action?: VisitIntent) {
    voice.stop();
    setInCall(false);
    setIntent(action);
    setOriginal(undefined);
    select(undefined);
    setSchedule(undefined);
    setQuery('');
    setInput('');
    setResults([]);
    setOffset(0);
    setError('');
    setMessage(copy.ready);
    if (action && !elevenLabs)
      voice.say(
        action === 'receptionist'
          ? 'Review the simulated callback on screen.'
          : 'Choose the visit to ' + action + ' on screen or say an option number.',
      );
  }
  function pickVisit(a: Appointment) {
    voice.stop();
    setOriginal(a);
    setInput('');
    setOffset(0);
    setError('');
    if (intent === 'reschedule') {
      const times = availableSchedule(
        doctors.filter((d) => d.id === a.doctorId),
        appointments,
        requests,
        pending,
      );
      setSchedule(times);
      show(searchSlots(times, ''), 0);
    } else if (!elevenLabs) voice.say('Review the cancellation request on screen.');
  }
  async function submitChange() {
    if (
      !isDemo ||
      !intent ||
      (intent !== 'receptionist' && !original) ||
      (intent === 'reschedule' && !selected)
    )
      return;
    voice.stop();
    setBusy(true);
    const ok = await submitDemo(original, selected);
    setBusy(false);
    if (ok) {
      setError('');
      finish(true);
    } else setError('This request is no longer available. Go back and check the latest visits.');
  }
  function review(s: Slot) {
    voice.stop();
    select(s);
    if (original)
      return reply(
        'Review your request. Your current time stays scheduled until demo reception approves the change.',
      );
    reply(spokenSlot(s, language) + '. ' + s.specialty + '. ' + (isDemo ? copy.demoReview : copy.review));
  }
  function command(raw: string) {
    voice.stop();
    setError('');
    const text = normalizeCommand(raw);
    const action = isDemo && language === 'en-US' && visitIntent(raw);
    if (action) return manage(action);
    const index = choice(text);
    if (intent && !original) {
      if (visits[offset + index] && index >= 0) pickVisit(visits[offset + index]);
      else if (/^(more|next)/i.test(text) && offset + 3 < visits.length) setOffset(offset + 3);
      else setError('Choose a listed visit by number, or ask for a receptionist.');
      return;
    }
    if (index >= 0) {
      if (visible[index]) review(visible[index]);
      else reply(copy.invalid);
      return;
    }
    if (/^(more|next|more times|next page)[.!]?$/i.test(text)) {
      if (offset + 3 < results.length) show(results, offset + 3);
      else reply(copy.end);
      return;
    }
    const next = refineSearch(query, text);
    setQuery(next);
    setInput(language === 'en-US' ? next : raw);
    if (!schedule) return;
    if (language === 'en-US' && needsMeridiem(next)) {
      setResults([]);
      setOffset(0);
      reply('Did you mean AM or PM?');
      return;
    }
    const matches = searchSlots(schedule, next);
    if (language === 'en-US' && !matches.length && alternativeSearch(schedule, next)) {
      setResults([]);
      setOffset(0);
      reply(
        'No times match those preferences. Try a different day or choose “Other times” to keep the same doctor or specialty.',
      );
      return;
    }
    show(matches, 0);
  }

  async function load(selection?: Slot) {
    voice.stop();
    setBusy(true);
    setError('');
    try {
      let data: Schedule;
      if (isDemo) {
        if (patientId !== 'P001') throw new Error();
        data = availableSchedule(doctors, appointments, requests, pending);
        if (selection) {
          if (!searchSlots(data, '').some((s) => s.slotId === selection.slotId))
            throw new Error('unavailable');
          data.pending = [...pending, selection];
        }
      } else {
        if (!workspaceId || !supabase) throw new Error();
        const response = await supabase.rpc('portal_booking', {
          hospital: workspaceId,
          selection: selection ?? null,
        });
        if (response.error) throw new Error(response.error.code === 'PT409' ? 'unavailable' : 'connection');
        data = response.data;
      }
      setSchedule(data);
      update(data.pending);
      if (selection) {
        finish(true);
        reply(isDemo ? copy.demo : copy.pending);
      } else {
        setQuery('');
        setInput('');
        setResults([]);
        setMessage(data.options.length ? copy.ready : 'No available appointments. Please call the clinic.');
      }
    } catch (e) {
      select(undefined);
      setSchedule(undefined);
      setResults([]);
      setError(
        e instanceof Error && e.message === 'unavailable'
          ? 'That time is no longer available. Refresh times to choose another.'
          : selection
            ? 'Unable to verify submission. Refresh to check pending requests.'
            : 'Could not load times. Try again or call the clinic.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassModal
      isOpen
      onClose={() => {
        if (!busy) close();
      }}
      title="Appointment assistant"
      description={
        isDemo ? 'Demo only · Use fictional information.' : 'In-person visits · Subject to staff approval'
      }
    >
      <div className="space-y-4 text-sm text-app">
        {error && <p role="alert">{error}</p>}
        {isDemo && language === 'en-US' && !done && !busy && !inCall && (
          <div className="flex flex-wrap gap-2">
            {intent ? (
              <button className="ops-pill" onClick={() => manage()}>
                Back to assistant
              </button>
            ) : (
              !selected && (
                <>
                  <button className="ops-pill" onClick={() => manage('reschedule')}>
                    Reschedule
                  </button>
                  <button className="ops-pill" onClick={() => manage('cancel')}>
                    Cancel visit
                  </button>
                </>
              )
            )}
            {intent !== 'receptionist' && (
              <button className="ops-pill" onClick={() => manage('receptionist')}>
                Receptionist
              </button>
            )}
          </div>
        )}
        {original && !inCall && (
          <div className="rounded-xl bg-primary/10 p-3">
            <strong>
              {intent === 'cancel' ? 'Visit to cancel' : 'Original visit'} · {original.doctorName}
            </strong>
            <p>
              {describe(original)} · {original.type}
            </p>
            {!done && (
              <button className="underline mt-1" onClick={() => manage(intent)}>
                Choose another visit
              </button>
            )}
          </div>
        )}
        {busy ? (
          <p role="status">{selected || intent ? 'Sending request…' : 'Checking availability…'}</p>
        ) : intent && done ? (
          <>
            <p role="status">
              {intent === 'receptionist'
                ? 'Callback queued for demo reception. No call will be placed.'
                : 'Request sent to demo reception. Your appointment stays in place until staff approve the change.'}
            </p>
            {selected && <p>Requested time · {describe(selected)}</p>}
            <GlassButton variant="primary" onClick={close}>
              Done
            </GlassButton>
          </>
        ) : intent === 'receptionist' ? (
          <>
            <h3 className="font-semibold">Receptionist callback</h3>
            <p>
              {callbackPending
                ? 'A callback is already waiting for demo reception.'
                : 'Add a callback request for your demo profile to the reception queue. No call will be placed and no conversation will be shared.'}
            </p>
            {callbackPending ? (
              <GlassButton onClick={close}>Done</GlassButton>
            ) : (
              <GlassButton variant="primary" onClick={submitChange}>
                Request demo callback
              </GlassButton>
            )}
          </>
        ) : intent && !original ? (
          <>
            <h3 className="font-semibold">Choose a visit to {intent}</h3>
            <p className="text-app-muted">
              {visits.length
                ? 'Upcoming appointments without a pending request.'
                : 'No upcoming visits are available to change. You can ask for a receptionist.'}
            </p>
            {visits.slice(offset, offset + 3).map((a, i) => (
              <button
                className="block w-full text-left rounded-xl border border-[var(--border)] p-3 hover:bg-primary/10"
                key={a.id}
                onClick={() => pickVisit(a)}
              >
                <strong>
                  {i + 1}. {a.doctorName}
                </strong>
                <span className="block">
                  {describe(a)} · {a.type}
                </span>
              </button>
            ))}
            <div className="flex gap-2 flex-wrap">
              {offset > 0 && (
                <button
                  className="ops-pill"
                  onClick={() => {
                    voice.stop();
                    setOffset(offset - 3);
                  }}
                >
                  Previous
                </button>
              )}
              {visits.length > offset + 3 && (
                <button
                  className="ops-pill"
                  onClick={() => {
                    voice.stop();
                    setOffset(offset + 3);
                  }}
                >
                  More visits
                </button>
              )}
              {visits.length > 0 && !elevenLabs && voice.supported && (
                <GlassButton onClick={voice.listen}>
                  {voice.listening ? 'Stop listening' : 'Say an option number'}
                </GlassButton>
              )}
            </div>
            {!elevenLabs && voice.supported && <p className="text-xs text-app-muted">{copy.privacy}</p>}
            {voice.error && <p role="alert">{voice.error}</p>}
          </>
        ) : intent === 'cancel' ? (
          <>
            <p>This visit stays scheduled until demo reception approves your cancellation.</p>
            <GlassButton variant="danger" onClick={submitChange}>
              Request cancellation
            </GlassButton>
          </>
        ) : !schedule ? (
          <>
            <p>
              {elevenLabs || voice.supported
                ? 'Browse clinic times or use the microphone with fictional information only.'
                : 'Browse clinic times or type a doctor, specialty or day. Leave out personal and medical details.'}{' '}
              You’ll review the visit before sending a request.
            </p>
            <GlassButton variant="primary" onClick={() => load()}>
              {error ? 'Refresh times' : 'Check availability'}
            </GlassButton>
          </>
        ) : inCall && elevenLabs && ElevenLabsDemo ? (
          <Suspense fallback={<p role="status">Loading assistant…</p>}>
            <ElevenLabsDemo
              schedule={schedule}
              manage={manage}
              back={() => setInCall(false)}
              review={(s) => {
                setInCall(false);
                review(s);
              }}
            />
          </Suspense>
        ) : (
          <>
            {original && !selected && (
              <h3 className="font-semibold">Choose a new time with the same doctor</h3>
            )}
            {!original && !selected && schedule.options.length > 0 && (
              <label className="flex gap-3 items-center">
                Assistant language
                <select
                  className="ops-input flex-1 min-w-0"
                  value={language}
                  onChange={(e) => {
                    voice.stop();
                    const lang = e.target.value as Language;
                    setLanguage(lang);
                    setInput('');
                    setQuery('');
                    setOffset(0);
                    setResults([]);
                    setMessage(prompts[lang].ready);
                  }}
                >
                  {Object.entries(languages).map(([code, name]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {voice.error && <p role="alert">{voice.error}</p>}
            <p lang={language} role="status" className="rounded-xl bg-primary/10 p-3">
              {done && <CheckCircle2 className="inline mr-2" size={18} />}
              {message}
            </p>
            {!selected && language === 'en-US' && needsMeridiem(query) && (
              <div className="flex gap-2">
                {['AM', 'PM'].map((value) => (
                  <GlassButton key={value} onClick={() => command(value)}>
                    {value}
                  </GlassButton>
                ))}
              </div>
            )}
            {!selected && alternative && (
              <GlassButton onClick={() => command('other times')}>Other times · {alternative}</GlassButton>
            )}
            {selected ? (
              <>
                <div className="space-y-1">
                  <strong>
                    {selected.doctorName} · {selected.specialty}
                  </strong>
                  <p>{describe(selected)}</p>
                  <p className="text-app-muted">
                    {original?.type ?? 'In person'} · {selected.timeZone}
                  </p>
                </div>
                {done ? (
                  <GlassButton variant="primary" onClick={close}>
                    Done
                  </GlassButton>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <GlassButton
                      onClick={() => {
                        voice.stop();
                        select(undefined);
                        setMessage(copy.ready);
                      }}
                    >
                      {copy.back}
                    </GlassButton>
                    <GlassButton
                      variant="primary"
                      onClick={() => (original ? submitChange() : load(selected))}
                    >
                      {original ? 'Request reschedule' : copy.confirm}
                    </GlassButton>
                  </div>
                )}
              </>
            ) : (
              <>
                {schedule.options.length > 0 && (
                  <>
                    {isDemo && import.meta.env.DEV && language === 'en-US' && !elevenLabs && (
                      <p className="text-xs text-app-muted">
                        ElevenLabs is not configured. The demo uses browser speech where available.
                      </p>
                    )}
                    <form
                      className="flex gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        command(input);
                      }}
                    >
                      <input
                        className="ops-input flex-1 min-w-0"
                        aria-label="Search appointments"
                        autoComplete="off"
                        spellCheck={false}
                        autoCorrect="off"
                        maxLength={150}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        lang={language}
                        placeholder={original ? 'Try Friday afternoon' : copy.example}
                        onFocus={(e) => e.currentTarget.select()}
                      />
                      <GlassButton type="submit" aria-label="Search times">
                        <Search size={17} />
                      </GlassButton>
                    </form>
                    {elevenLabs ? (
                      <GlassButton
                        variant="primary"
                        onClick={() => {
                          voice.stop();
                          setInCall(true);
                        }}
                      >
                        <AudioLines size={18} />
                        Talk with ElevenLabs
                      </GlassButton>
                    ) : voice.supported ? (
                      <>
                        <div className="flex gap-2 items-center flex-wrap">
                          <GlassButton variant="primary" onClick={voice.listen}>
                            {voice.listening ? (
                              <>
                                <Square size={16} />
                                {copy.stop}
                              </>
                            ) : (
                              <>
                                <Mic size={16} />
                                {copy.speak}
                              </>
                            )}
                          </GlassButton>
                          {voice.canSpeak && (
                            <GlassButton variant="ghost" onClick={voice.toggleReplies}>
                              {voice.spoken ? <Volume2 size={16} /> : <VolumeX size={16} />}Spoken replies{' '}
                              {voice.spoken ? 'on' : 'off'}
                            </GlassButton>
                          )}
                        </div>
                        <p className="text-xs text-app-muted">{copy.privacy}</p>
                      </>
                    ) : (
                      <p className="text-app-muted">
                        {isDemo
                          ? 'Voice input unavailable here. Type or choose below.'
                          : 'Browser speech is disabled for connected accounts. Type or choose below.'}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <button className="ops-pill" onClick={() => command('')}>
                        All times
                      </button>
                      {[...new Set(schedule.options.map((s) => s.specialty))].map((name) => (
                        <button key={name} className="ops-pill" onClick={() => command(name)}>
                          {name}
                        </button>
                      ))}
                    </div>
                    {visible.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs text-app-muted">Clinic time · {visible[0].timeZone}</p>
                        {visible.map((s, i) => (
                          <button
                            key={s.slotId}
                            className="block text-left w-full p-3 rounded-xl border border-[var(--border)] hover:bg-primary/10"
                            onClick={() => review(s)}
                          >
                            <strong>
                              {i + 1}. {describe(s)}
                            </strong>
                            <span className="block text-app-muted">
                              {s.doctorName} · {s.specialty}
                            </span>
                          </button>
                        ))}
                        <div className="flex gap-2">
                          {offset > 0 && (
                            <button
                              className="ops-pill"
                              onClick={() => {
                                voice.stop();
                                show(results, offset - 3);
                              }}
                            >
                              Previous
                            </button>
                          )}
                          {offset + 3 < results.length && (
                            <button className="ops-pill" onClick={() => command('more')}>
                              More times
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
                {!original &&
                  schedule.pending.map((s) => (
                    <p key={s.slotId}>
                      {isDemo ? 'Demo request' : 'Awaiting review'} · {s.doctorName} · {describe(s)}
                    </p>
                  ))}
              </>
            )}
          </>
        )}
      </div>
    </GlassModal>
  );
}
