import { useEffect, useRef, useState } from 'react';
import type { Language } from '../lib/bookingLanguage';
import { isDemo } from '../lib/supabase';
import { BookingSpeech } from '../lib/bookingSpeech';

export function useBookingVoice(lang: Language, onCommand: (text: string) => void) {
  const [speech] = useState(() => new BookingSpeech(isDemo));
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const [spoken, setSpoken] = useState(true);
  const engaged = useRef(false);
  useEffect(
    () => () => {
      engaged.current = false;
      speech.stop();
    },
    [speech],
  );
  function stop() {
    speech.stop();
    setListening(false);
    setError('');
  }
  function listen() {
    stop();
    if (listening) return;
    engaged.current = true;
    setListening(true);
    speech.listen(
      lang,
      (text) => {
        setListening(false);
        onCommand(text);
      },
      (message) => {
        setListening(false);
        setError(message);
      },
    );
  }
  function say(text: string) {
    if (engaged.current && spoken) speech.say(lang, text, setError);
  }
  function toggleReplies() {
    if (spoken) speech.silence();
    engaged.current = true;
    setSpoken(!spoken);
  }
  return {
    supported: speech.supported,
    canSpeak: speech.canSpeak,
    listen,
    stop,
    listening,
    error,
    say,
    spoken,
    toggleReplies,
  };
}
