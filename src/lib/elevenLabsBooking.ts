import { Conversation, type PartialOptions } from '@elevenlabs/client';
import type { VisitIntent } from './demoVisit';
import { doctors } from '../data/doctors';
import { needsMeridiem, searchSlots, type Schedule, type Slot } from './portalBooking';

// Only expose the original demo directory, never edited records, patient
// identifiers, free text, existing appointments, or internal slot IDs.
const directory = new Map(doctors.map((d) => [d.id, { name: d.name, specialty: d.specialty }]));

export function bookingTools(
  schedule: Schedule,
  display: (slots: Slot[]) => void,
  review: (s: Slot) => void,
  manage?: (action: VisitIntent) => void,
) {
  const safe: Schedule = {
    ...schedule,
    options: schedule.options.filter((s) => {
      const d = directory.get(s.doctorId);
      return (
        d &&
        d.name === s.doctorName &&
        d.specialty === s.specialty &&
        /^\d{4}-\d\d-\d\d$/.test(s.date) &&
        /^\d\d:\d\d$/.test(s.time)
      );
    }),
  };
  let matches: Slot[] = [];
  let page: Slot[] = [];
  let offset = 0;
  return (name: string, raw: string) => {
    const invalid = { error: 'Invalid request. Ask the user to clarify.' };
    if (typeof raw !== 'string' || raw.length > 600) return invalid;
    let args;
    try {
      args = JSON.parse(raw);
    } catch {
      return invalid;
    }
    if (!args || typeof args !== 'object' || Array.isArray(args)) return invalid;
    if (name === 'manage_visit') {
      if (
        !manage ||
        Object.keys(args).length !== 1 ||
        !['cancel', 'reschedule', 'receptionist'].includes(args.action)
      )
        return invalid;
      manage(args.action);
      return { status: 'manual review only' };
    }
    if (name === 'review_time') {
      if (Object.keys(args).length !== 1 || !Number.isInteger(args.option) || !page[args.option - 1])
        return invalid;
      review(page[args.option - 1]);
      return { status: 'manual review only' };
    }
    if (
      name !== 'find_times' ||
      Object.keys(args).some((k) => !['query', 'date', 'next'].includes(k)) ||
      typeof args.query !== 'string' ||
      args.query.length > 120 ||
      (args.next !== undefined && typeof args.next !== 'boolean') ||
      (args.date !== undefined && (typeof args.date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(args.date)))
    )
      return invalid;
    if (args.next) {
      if (offset + 3 >= matches.length) return { error: 'No more times for this search.' };
      offset += 3;
    } else {
      if (needsMeridiem(args.query)) {
        matches = [];
        page = [];
        offset = 0;
        display([]);
        return { error: 'Ask whether the user means AM or PM before searching again.' };
      }
      matches = searchSlots(safe, args.query).filter((s) => !args.date || args.date === s.date);
      offset = 0;
    }
    page = matches.slice(offset, offset + 3);
    display(page);
    return {
      more: offset + 3 < matches.length,
      options: page.map(({ doctorName, specialty, date, time }, i) => ({
        option: i + 1,
        doctorName,
        specialty,
        date,
        time,
      })),
    };
  };
}

export type CallPhase = 'Connecting' | 'Listening' | 'Speaking' | 'Thinking';
interface CallHandlers {
  phase: (phase: CallPhase) => void;
  end: (reason: string) => void;
  tool: ReturnType<typeof bookingTools>;
}

type Session = Pick<Conversation, 'endSession' | 'setMicMuted'>;
type Start = (options: PartialOptions) => Promise<Session>;

export function startElevenLabs(
  handlers: CallHandlers,
  start: Start = (options) => Conversation.startSession(options),
) {
  const abort = new AbortController();
  let session: Session | undefined;
  let closed = false;
  let spokeAfterSearch = false;
  const failed = 'ElevenLabs call failed. Check microphone access or use typed search.';
  const timer = setTimeout(() => end('Voice session ended after five minutes.'), 300000);
  const connecting = setTimeout(() => end('Voice connection timed out. Try typed search.'), 30000);

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    clearTimeout(connecting);
    abort.abort();
    void session?.endSession().catch(() => {});
  }
  function end(reason: string) {
    if (closed) return;
    close();
    handlers.end(reason);
  }
  function tool(name: string, args: unknown) {
    if (closed) return 'Session ended.';
    if (name === 'find_times') spokeAfterSearch = false;
    if (name === 'review_time' && !spokeAfterSearch)
      return 'Read the choices and wait for the user to pick one.';
    return JSON.stringify(handlers.tool(name, JSON.stringify(args)));
  }
  async function connect() {
    try {
      const response = await fetch('/api/demo/elevenlabs/token', {
        method: 'POST',
        headers: { 'X-MediAI-Demo': 'synthetic-only' },
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        signal: abort.signal,
      });
      if (!response.ok)
        return end(response.status === 429 ? 'Too many calls. Wait a minute and try again.' : failed);
      const { token } = await response.json();
      if (closed) return;
      if (typeof token !== 'string' || !token) return end(failed);
      session = await start({
        conversationToken: token,
        connectionType: 'webrtc',
        clientTools: {
          find_times: (args) => tool('find_times', args),
          review_time: (args) => tool('review_time', args),
          manage_visit: (args) => tool('manage_visit', args),
        },
        onMessage: ({ role }) => {
          if (closed || role !== 'user') return;
          spokeAfterSearch = true;
          handlers.phase('Thinking');
        },
        onModeChange: ({ mode }) => {
          if (!closed) handlers.phase(mode === 'speaking' ? 'Speaking' : 'Listening');
        },
        onError: () => end(failed),
        onDisconnect: () => end('Voice session ended. You can continue with typed search.'),
      });
      // An SDK connection can finish after the dialog closes or the tab hides.
      if (closed) return await session.endSession();
      clearTimeout(connecting);
      handlers.phase('Listening');
    } catch {
      end(failed);
    }
  }
  void connect();
  return {
    close,
    mute: (value: boolean) => {
      if (!closed) session?.setMicMuted(value);
    },
  };
}
