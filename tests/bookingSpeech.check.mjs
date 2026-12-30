import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  server: { middlewareMode: true, ws: false, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
  logLevel: 'error',
});
try {
  const { BookingSpeech } = await server.ssrLoadModule('/src/lib/bookingSpeech.ts');
  const { normalizeCommand, prompts, spokenSlot } = await server.ssrLoadModule('/src/lib/bookingLanguage.ts');
  const { refineSearch, choice, searchSlots } = await server.ssrLoadModule('/src/lib/portalBooking.ts');
  const microphones = [],
    replies = [],
    heard = [],
    errors = [];
  class Microphone {
    start() {
      microphones.push(this);
    }
    abort() {
      this.onerror({ error: 'aborted' });
      this.onend();
    }
    emit(transcript) {
      this.onresult({ results: [[{ transcript }]] });
    }
  }
  const browser = {
    webkitSpeechRecognition: Microphone,
    SpeechSynthesisUtterance: class {
      constructor(text) {
        this.text = text;
      }
    },
    speechSynthesis: { speak: (m) => replies.push(m), cancel: () => replies.at(-1)?.onerror() },
  };
  const connected = new BookingSpeech(false, browser);
  assert.equal(connected.supported, false);
  assert.equal(connected.canSpeak, false);
  connected.listen('en-US', assert.fail, (message) => assert.match(message, /unavailable/));
  connected.say('en-US', 'Synthetic visit', assert.fail);
  assert.deepEqual(microphones, []);
  assert.deepEqual(replies, []);
  const speech = new BookingSpeech(true, browser);
  const fail = (msg) => errors.push(msg);
  const listen = (lang) => {
    speech.listen(lang, (t) => heard.push(t), fail);
    return microphones.at(-1);
  };
  const first = listen('hi-IN');
  assert.equal(first.lang, 'hi-IN');
  const second = listen('mr-IN');
  first.emit('option one');
  second.emit(' दुसरा पर्याय ');
  second.emit('option one');
  second.onend();
  assert.deepEqual(heard, ['दुसरा पर्याय']);
  assert.equal(choice(normalizeCommand(heard[0])), 1);
  assert.equal(choice(normalizeCommand('विकल्प ३।')), 2);
  assert.equal(choice(normalizeCommand('पहला विकल्प')), 0);
  assert.equal(normalizeCommand('आणखी वेळा दाखवा'), 'more');
  const slot = { date: '2026-12-22', time: '16:00', doctorName: 'Dr. Smith', specialty: 'Cardiology' };
  const schedule = {
    today: '2026-12-21',
    options: [slot, { ...slot, specialty: 'Dermatology' }, { ...slot, date: '2026-12-23' }],
    pending: [],
  };
  for (const lang of Object.keys(prompts)) {
    const q = refineSearch('', normalizeCommand(prompts[lang].example));
    assert.deepEqual(searchSlots(schedule, q), [slot]);
    speech.say(lang, spokenSlot(slot, lang), fail);
    assert.equal(replies.at(-1).lang, lang);
    assert.match(replies.at(-1).text, /Dr. Smith/);
  }
  const q = refineSearch('', normalizeCommand('मुझे कल हृदय रोग विशेषज्ञ की अपॉइंटमेंट चाहिए'));
  assert.deepEqual(searchSlots(schedule, refineSearch(q, normalizeCommand('दोपहर चार बजे'))), [slot]);
  assert.deepEqual(
    searchSlots(schedule, refineSearch('cardiology', normalizeCommand('उद्या दुपारी ४ वाजता'))),
    [slot],
  );
  speech.stop();
  assert.deepEqual(errors, []);
  listen('en-US').onerror({ error: 'not-allowed' });
  assert.match(errors.pop(), /blocked/);
  listen('en-US').onend();
  assert.match(errors.pop(), /No speech/);
  listen('en-US').emit(' ');
  assert.match(errors.pop(), /No speech/);
  const closed = listen('mr-IN');
  speech.stop();
  closed.emit('option two');
  assert.equal(heard.length, 1);
  speech.say('mr-IN', 'नमस्कार', fail);
  replies.at(-1).onerror();
  assert.match(errors.pop(), /Spoken reply unavailable/);
  assert.equal(new BookingSpeech(true, {}).supported, false);
  assert.equal(new BookingSpeech(true, {}).canSpeak, false);
  assert.deepEqual(errors, []);
  console.log('Multilingual commands and simulated browser speech checks passed');
} finally {
  await server.close();
}
