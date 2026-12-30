import type { Language } from './bookingLanguage';

interface Recognition {
  lang: string;
  start(): void;
  abort(): void;
  onresult: (event: { results: { transcript: string }[][] }) => void;
  onend: () => void;
  onerror: (event: { error: string }) => void;
}
type Engine = new () => Recognition;
type Browser = typeof globalThis & { SpeechRecognition?: Engine; webkitSpeechRecognition?: Engine };

const errors: Record<string, string> = {
  'not-allowed': 'Microphone access blocked. Allow microphone access in your browser or type below.',
  'service-not-allowed': 'Speech recognition is disabled. Type or choose a time below.',
  'language-not-supported': 'This language is unavailable for voice input. Try another language or type.',
  'no-speech': 'No speech detected. Try again or type.',
  network: 'Speech service unavailable. Check your connection or type below.',
  'audio-capture': 'No microphone available. Connect a microphone or type below.',
};

// One active turn at a time. Invalidate it before abort(), which can dispatch
// synchronous errors or late results after a language change or dialog close.
export class BookingSpeech {
  private mic?: Recognition;
  private utterance?: SpeechSynthesisUtterance;
  private engine?: Engine;
  private browser?: Browser;
  // The browser chooses its speech processors. Never give the connected
  // booking flow access to either recognition or synthesis through this adapter.
  constructor(isDemo: boolean, browser: Browser = globalThis) {
    if (isDemo !== true) return;
    this.browser = browser;
    this.engine = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  }
  get supported() {
    return !!this.engine;
  }
  get canSpeak() {
    return !!(this.browser?.speechSynthesis && this.browser.SpeechSynthesisUtterance);
  }
  silence() {
    if (!this.utterance) return;
    this.utterance = undefined;
    this.browser?.speechSynthesis.cancel();
  }
  stop() {
    const active = this.mic;
    this.mic = undefined;
    active?.abort();
    this.silence();
  }
  listen(lang: Language, result: (text: string) => void, fail: (error: string) => void) {
    this.stop();
    if (!this.engine) return fail('Voice input unavailable. Type instead.');
    try {
      const mic = new this.engine();
      this.mic = mic;
      mic.lang = lang;
      mic.onresult = (e) => {
        if (this.mic !== mic) return;
        const text = e.results[0]?.[0]?.transcript?.trim();
        this.stop();
        if (text) result(text.slice(0, 150));
        else fail(errors['no-speech']);
      };
      mic.onerror = (e) => {
        if (this.mic !== mic) return;
        this.stop();
        fail(errors[e.error] ?? 'Voice unavailable. Try again or type below.');
      };
      mic.onend = () => {
        if (this.mic !== mic) return;
        this.mic = undefined;
        fail(errors['no-speech']);
      };
      mic.start();
    } catch {
      this.stop();
      fail('Could not start the microphone. Please type instead.');
    }
  }
  say(lang: Language, text: string, fail: (message: string) => void) {
    if (!this.browser || !this.canSpeak) return;
    this.silence();
    const fallback = 'Spoken reply unavailable. Read the response on screen.';
    try {
      const message = new this.browser.SpeechSynthesisUtterance(text);
      this.utterance = message;
      message.lang = lang;
      message.onend = () => {
        if (this.utterance === message) this.utterance = undefined;
      };
      message.onerror = () => {
        if (this.utterance !== message) return;
        this.utterance = undefined;
        fail(fallback);
      };
      this.browser.speechSynthesis.speak(message);
    } catch {
      this.utterance = undefined;
      fail(fallback);
    }
  }
}
