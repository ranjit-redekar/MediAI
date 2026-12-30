import type { Slot } from './portalBooking';
import { fromDateKey } from '../utils/date';

export const languages = { 'en-US': 'English', 'hi-IN': 'हिन्दी', 'mr-IN': 'मराठी' };
export type Language = keyof typeof languages;

export const prompts = {
  'en-US': {
    example: 'Cardiology tomorrow',
    ready: 'Choose a specialty or search by doctor, day or time.',
    option: 'Option',
    pick: 'Select a time to review your visit.',
    choose: 'Choose a time or say “option one” to review the first visit.',
    empty: 'No matching times. Try another search or call the clinic.',
    invalid: 'Choose a number from the displayed times.',
    end: 'No more times in these results.',
    demoReview: 'Check the visit details. Confirming saves this demo request only in this preview.',
    review: 'Check the visit details. Tap Confirm request to send it for staff review.',
    confirm: 'Confirm request',
    back: 'Back',
    speak: 'Speak',
    stop: 'Stop listening',
    demo: 'Demo request saved for this preview only.',
    pending: 'Request sent for staff review. Your appointment is not yet confirmed.',
    privacy:
      'Tap Speak for each turn. Your browser may send audio to its speech service. Use only scheduling terms and fictional data. Replies may play aloud.',
  },
  'hi-IN': {
    example: 'कल हृदय रोग विशेषज्ञ',
    ready: 'विभाग चुनें या डॉक्टर, दिन या समय बताएं।',
    option: 'विकल्प',
    pick: 'विवरण देखने के लिए समय चुनें।',
    choose: 'समय चुनें या पहली नियुक्ति का विवरण देखने के लिए “पहला विकल्प” कहें।',
    empty: 'कोई समय नहीं मिला। दोबारा खोजें या क्लिनिक को फ़ोन करें।',
    invalid: 'दिखाए गए विकल्पों में से एक नंबर चुनें।',
    end: 'इस खोज में और समय उपलब्ध नहीं हैं।',
    demoReview: 'विवरण जाँचें। पुष्टि करने पर अनुरोध केवल इस डेमो में सहेजा जाएगा।',
    review: 'विवरण जाँचें। स्टाफ़ को अनुरोध भेजने के लिए “अनुरोध भेजें” दबाएं।',
    confirm: 'अनुरोध भेजें',
    back: 'वापस',
    speak: 'बोलें',
    stop: 'सुनना बंद करें',
    demo: 'यह अनुरोध केवल डेमो के लिए सहेजा गया है।',
    pending: 'अनुरोध स्टाफ़ को भेज दिया गया है। अपॉइंटमेंट की पुष्टि अभी बाकी है।',
    privacy:
      'हर बार बोलने के लिए “बोलें” दबाएं। ब्राउज़र आपकी आवाज़ अपनी सेवा को भेज सकता है। केवल काल्पनिक जानकारी दें। जवाब सुनाई दे सकते हैं।',
  },
  'mr-IN': {
    example: 'उद्या हृदयरोग तज्ज्ञ',
    ready: 'विभाग निवडा किंवा डॉक्टर, दिवस किंवा वेळ सांगा.',
    option: 'पर्याय',
    pick: 'तपशील पाहण्यासाठी वेळ निवडा.',
    choose: 'वेळ निवडा किंवा पहिल्या भेटीचा तपशील पाहण्यासाठी “पहिला पर्याय” म्हणा.',
    empty: 'वेळ सापडली नाही. पुन्हा शोधा किंवा क्लिनिकला फोन करा.',
    invalid: 'दाखवलेल्या पर्यायांमधून क्रमांक निवडा.',
    end: 'या शोधात आणखी वेळा उपलब्ध नाहीत.',
    demoReview: 'तपशील तपासा. पुष्टी केल्यावर विनंती फक्त या डेमोमध्ये जतन होईल.',
    review: 'तपशील तपासा. कर्मचाऱ्यांना विनंती पाठवण्यासाठी “विनंती पाठवा” दाबा.',
    confirm: 'विनंती पाठवा',
    back: 'मागे',
    speak: 'बोला',
    stop: 'ऐकणे थांबवा',
    demo: 'ही विनंती फक्त डेमोसाठी जतन केली आहे.',
    pending: 'विनंती कर्मचाऱ्यांकडे पाठवली आहे. भेटीची पुष्टी अद्याप झालेली नाही.',
    privacy:
      'प्रत्येक वेळी “बोला” दाबा. ब्राउझर तुमचा आवाज त्याच्या सेवेकडे पाठवू शकतो. फक्त काल्पनिक माहिती वापरा. उत्तरे मोठ्याने ऐकू येऊ शकतात.',
  },
};

const words: Record<string, string> = {
  आज: 'today',
  कल: 'tomorrow',
  उद्या: 'tomorrow',
  सुबह: 'morning',
  सकाळी: 'morning',
  दोपहर: 'afternoon',
  दुपारी: 'afternoon',
  शाम: 'evening',
  संध्याकाळी: 'evening',
  सोमवार: 'monday',
  मंगलवार: 'tuesday',
  मंगळवार: 'tuesday',
  बुधवार: 'wednesday',
  गुरुवार: 'thursday',
  शुक्रवार: 'friday',
  शनिवार: 'saturday',
  रविवार: 'sunday',
  पहला: 'first',
  पहिला: 'first',
  दूसरा: 'second',
  दुसरा: 'second',
  तीसरा: 'third',
  तिसरा: 'third',
  पर्याय: 'option',
  विकल्प: 'option',
  ऑप्शन: 'option',
  नंबर: 'number',
  क्रमांक: 'number',
  एक: 'one',
  दो: 'two',
  दोन: 'two',
  तीन: 'three',
  चार: 'four',
  पाँच: 'five',
  पांच: 'five',
  पाच: 'five',
  छह: 'six',
  सहा: 'six',
  सात: 'seven',
  आठ: 'eight',
  नौ: 'nine',
  नऊ: 'nine',
  दस: 'ten',
  दहा: 'ten',
  ग्यारह: 'eleven',
  अकरा: 'eleven',
  बारह: 'twelve',
  बारा: 'twelve',
  कार्डियोलॉजी: 'cardiology',
  कार्डिओलॉजी: 'cardiology',
  कार्डियोलॉजिस्ट: 'cardiology',
  हृदयरोग: 'cardiology',
  हृदयरोगतज्ज्ञ: 'cardiology',
  त्वचारोग: 'dermatology',
  बालरोग: 'pediatrics',
  स्त्रीरोग: 'gynecology',
  न्यूरोलॉजी: 'neurology',
  ऑर्थोपेडिक्स: 'orthopedics',
  एंडोक्राइनोलॉजी: 'endocrinology',
  डॉक्टर: 'doctor',
  अपॉइंटमेंट: 'appointment',
  अपॉइंटमेंटची: 'appointment',
  भेट: 'visit',
  बुक: 'book',
};
const fillers = new Set(
  'मुझे मला चाहिए हवी हवा आहे को का की के लिए से साथ बुकिंग वेळ समय द्या करा करें दिखाएं दाखवा बजे वाजता कृपया तज्ज्ञ तज्ञ विशेषज्ञ'.split(
    ' ',
  ),
);

export function normalizeCommand(input: string) {
  const text = input
    .trim()
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .replace(/[।,!?]/g, ' ')
    .replace(/हृदय रोग/g, 'हृदयरोग')
    .replace(/त्वचा रोग/g, 'त्वचारोग')
    .replace(/बाल रोग/g, 'बालरोग')
    .replace(/(सोम|मंगळ|बुध|गुरु|शुक्र|शनि|रवि)वारी/g, '$1वार')
    .trim();
  if (!/[\u0900-\u097f]/.test(text)) return text;
  if (/^(और|आणखी|अजून|पुढे|अगला)( समय| वेळा)?( दिखाएं| दाखवा)?$/.test(text)) return 'more';
  const mapped = text
    .split(/\s+/)
    .filter((w) => !fillers.has(w))
    .map((w) => (Object.hasOwn(words, w) ? words[w] : w))
    .join(' ');
  // Filler-only input must never be treated as a request to list all times.
  return mapped || input;
}

export function spokenSlot(s: Slot, lang: Language) {
  const day = fromDateKey(s.date);
  const [hour, minute] = s.time.split(':').map(Number);
  const local = new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute));
  return (
    s.doctorName +
    ', ' +
    local.toLocaleString(lang, { dateStyle: 'full', timeStyle: 'short', timeZone: 'UTC' })
  );
}
