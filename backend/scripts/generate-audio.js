/**
 * scripts/generate-audio.js
 *
 * One-time script that pre-generates all TTS audio files for SAMTA.
 * Saves WAV files to frontend/public/audio/{en,hi}/.
 *
 * Run from the backend/ directory:
 *   node scripts/generate-audio.js
 *
 * Requires SARVAM_TTS_API_KEY in backend/.env
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const fs = require('fs');
const path = require('path');

const TTS_API_KEY = process.env.SARVAM_TTS_API_KEY;
if (!TTS_API_KEY) {
  console.error('❌ SARVAM_TTS_API_KEY not set in .env');
  process.exit(1);
}

const OUT = {
  en: path.join(__dirname, '../../frontend/public/audio/en'),
  hi: path.join(__dirname, '../../frontend/public/audio/hi'),
};

const SPEAKERS = { en: 'shubh', hi: 'ritu' };
const LANG_CODES = { en: 'en-IN', hi: 'hi-IN' };

// ─── All audio entries ────────────────────────────────────────────────────────

const ENTRIES = [
  // ── Intro ──────────────────────────────────────────────────────────────────
  {
    key: 'intro',
    en: "Welcome to the stress assessment. I will ask you 10 questions. For each question, please respond with a number from 0 to 4, where 0 means Never and 4 means Very Often. Let's begin.",
    hi: 'स्ट्रेस असेसमेंट में आपका स्वागत है। मैं आपसे 10 सवाल पूछूँगा। हर सवाल के लिए, कृपया 0 से 4 के बीच एक नंबर बोलें, जहाँ 0 का मतलब है कभी नहीं और 4 का मतलब है हमेशा। चलिए शुरू करते हैं।',
  },

  // ── Questions (PSS-10, exact text from seed.js) ────────────────────────────
  {
    key: 'question_1',
    en: 'In the last month, how often have you been upset because of something that happened unexpectedly?',
    hi: 'पिछले महीने में, आप कितनी बार किसी अप्रत्याशित घटना के कारण परेशान हुए हैं?',
  },
  {
    key: 'question_2',
    en: 'In the last month, how often have you felt that you were unable to control the important things in your life?',
    hi: 'पिछले महीने में, आपको कितनी बार ऐसा लगा कि आप अपने जीवन की महत्वपूर्ण चीज़ों को नियंत्रित करने में असमर्थ हैं?',
  },
  {
    key: 'question_3',
    en: 'In the last month, how often have you felt nervous and stressed?',
    hi: 'पिछले महीने में, आप कितनी बार घबराहट और तनाव महसूस करते रहे हैं?',
  },
  {
    key: 'question_4',
    en: 'In the last month, how often have you felt confident about your ability to handle your personal problems?',
    hi: 'पिछले महीने में, आपको कितनी बार अपनी व्यक्तिगत समस्याओं को संभालने की अपनी क्षमता पर विश्वास रहा है?',
  },
  {
    key: 'question_5',
    en: 'In the last month, how often have you felt that things were going your way?',
    hi: 'पिछले महीने में, आपको कितनी बार ऐसा लगा कि चीज़ें आपकी इच्छानुसार हो रही हैं?',
  },
  {
    key: 'question_6',
    en: 'In the last month, how often have you found that you could not cope with all the things that you had to do?',
    hi: 'पिछले महीने में, आपको कितनी बार ऐसा लगा कि आप उन सभी कामों को नहीं कर पा रहे जो आपको करने थे?',
  },
  {
    key: 'question_7',
    en: 'In the last month, how often have you been able to control irritations in your life?',
    hi: 'पिछले महीने में, आप कितनी बार अपने जीवन में चिड़चिड़ाहट को नियंत्रित कर पाए हैं?',
  },
  {
    key: 'question_8',
    en: 'In the last month, how often have you felt that you were on top of things?',
    hi: 'पिछले महीने में, आपको कितनी बार ऐसा लगा कि आप परिस्थितियों पर काबू में हैं?',
  },
  {
    key: 'question_9',
    en: 'In the last month, how often have you been angered because of things that happened that were outside of your control?',
    hi: 'पिछले महीने में, आप कितनी बार उन बातों से क्रोधित हुए जो आपके नियंत्रण से बाहर थीं?',
  },
  {
    key: 'question_10',
    en: 'In the last month, how often have you felt difficulties were piling up so high that you could not overcome them?',
    hi: 'पिछले महीने में, आपको कितनी बार ऐसा लगा कि कठिनाइयाँ इतनी अधिक हो गई हैं कि आप उन पर काबू नहीं पा सकते?',
  },

  // ── Acknowledgements ───────────────────────────────────────────────────────
  { key: 'ack_1', en: 'Got it.',       hi: 'Theek hai.'    },
  { key: 'ack_2', en: 'I see.',        hi: 'Samajh gaya.'  },
  { key: 'ack_3', en: 'Thank you.',    hi: 'Dhanyawad.'    },
  { key: 'ack_4', en: 'Understood.',   hi: 'Achha.'        },
  { key: 'ack_5', en: 'Alright.',      hi: 'Bilkul.'       },
  { key: 'ack_6', en: 'Okay.',         hi: null            }, // EN-only; backend never picks ack_6 for Hindi

  // ── Retry prompts (3 variations each) ─────────────────────────────────────
  {
    key: 'retry_1',
    en: "I didn't catch that. Please say a number from 0 to 4.",
    hi: 'मुझे समझ नहीं आया। कृपया 0 से 4 तक का नंबर बोलें।',
  },
  {
    key: 'retry_2',
    en: "Sorry, I didn't get that. Could you say a number between 0 and 4?",
    hi: 'माफ कीजिए, समझ नहीं आया। क्या आप 0 से 4 के बीच एक नंबर बोल सकते हैं?',
  },
  {
    key: 'retry_3',
    en: 'Could you please repeat that as a number from 0 to 4?',
    hi: 'कृपया एक बार फिर बोलें, 0 से 4 के बीच का नंबर।',
  },

  // ── Scale reminder (shown after 4 retries) ────────────────────────────────
  {
    key: 'scale_reminder',
    en: 'Please say a number from 0 to 4. 0 means Never, 1 is Almost Never, 2 is Sometimes, 3 is Fairly Often, and 4 means Very Often.',
    hi: 'कृपया 0 से 4 तक का एक नंबर बोलें। 0 का मतलब है कभी नहीं, 1 का मतलब है लगभग कभी नहीं, 2 का मतलब है कभी-कभी, 3 का मतलब है अक्सर, और 4 का मतलब है हमेशा।',
  },

  // ── Completion ─────────────────────────────────────────────────────────────
  {
    key: 'complete',
    en: 'Thank you for completing the assessment. Your responses have been recorded.',
    hi: 'असेसमेंट पूरा करने के लिए धन्यवाद। आपके जवाब दर्ज कर लिए गए हैं।',
  },
];

// ─── TTS helper ───────────────────────────────────────────────────────────────

async function generateAudio(text, language) {
  const response = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-subscription-key': TTS_API_KEY,
    },
    body: JSON.stringify({
      inputs: [text],
      target_language_code: LANG_CODES[language],
      speaker: SPEAKERS[language],
      model: 'bulbul:v3',
      pace: 1.0,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(`TTS API error: ${data.error?.message || response.statusText}`);
  }
  if (!data.audios || data.audios.length === 0) {
    throw new Error('TTS: No audio data returned');
  }

  return Buffer.from(data.audios[0], 'base64');
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  fs.mkdirSync(OUT.en, { recursive: true });
  fs.mkdirSync(OUT.hi, { recursive: true });

  let passed = 0;
  let failed = 0;

  for (const entry of ENTRIES) {
    for (const lang of ['en', 'hi']) {
      const text = entry[lang];
      if (!text) continue; // e.g. ack_6 has no Hindi

      const outPath = path.join(OUT[lang], `${entry.key}.wav`);

      // Skip if already generated (re-run safe)
      if (fs.existsSync(outPath)) {
        console.log(`  ⏭  ${lang}/${entry.key}.wav (already exists)`);
        passed++;
        continue;
      }

      try {
        const buffer = await generateAudio(text, lang);
        fs.writeFileSync(outPath, buffer);
        console.log(`  ✅ ${lang}/${entry.key}.wav`);
        passed++;
      } catch (err) {
        console.error(`  ❌ ${lang}/${entry.key}.wav — ${err.message}`);
        failed++;
      }

      // Small delay to avoid rate-limiting
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  console.log(`\nDone. ${passed} generated, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
