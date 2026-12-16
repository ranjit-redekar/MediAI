import { useState, useRef, useEffect } from 'react';
import { Mic } from 'lucide-react';

interface Recognizer {
  start(): void;
  abort(): void;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: () => void;
  onend: () => void;
}
type Engine = new () => Recognizer;
export function Voice({ fill }: { fill: (s: string) => void }) {
  const browser = globalThis as unknown as Window & {
    SpeechRecognition?: Engine;
    webkitSpeechRecognition?: Engine;
  };
  const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  const mic = useRef<Recognizer | null>(null);
  const [active, set] = useState(false);
  const [error, warn] = useState(false);
  useEffect(
    () => () => {
      mic.current?.abort();
    },
    [],
  );
  function listen() {
    if (active) {
      mic.current?.abort();
      return;
    }
    if (
      !Speech ||
      !window.confirm(
        'Your browser may send audio to its speech service. Use a generic command without patient information. Start dictation?',
      )
    )
      return;
    try {
      const recognition = new Speech();
      mic.current = recognition;
      recognition.onresult = (e) => fill(e.results[0][0].transcript.slice(0, 300));
      recognition.onend = () => set(false);
      recognition.onerror = () => {
        warn(true);
        set(false);
      };
      warn(false);
      set(true);
      recognition.start();
    } catch {
      warn(true);
      set(false);
    }
  }
  if (!Speech) return null;
  return (
    <button
      type="button"
      aria-label={active ? 'Stop listening' : 'Dictate a command'}
      title="Dictate a command"
      className="ops-pill"
      onClick={listen}
    >
      {active ? 'Stop' : error ? 'Retry mic' : <Mic size={18} />}
    </button>
  );
}
