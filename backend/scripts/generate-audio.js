/**
 * scripts/generate-audio.js
 *
 * One-time script that pre-generates all TTS audio files for SAMTA.
 * Saves WAV files to frontend/public/audio/{en,hi}/.
 *
 * Run from the backend/ directory:
 *   node scripts/generate-audio.js
 *   node scripts/generate-audio.js --lang en --keys question_1,retry_1
 *
 * Requires SARVAM_TTS_API_KEY in backend/.env
 */

const fs = require('fs');
const path = require('path');

try {
  require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
} catch (err) {
  if (err.code !== 'MODULE_NOT_FOUND') {
    throw err;
  }
}

const TTS_API_KEY = process.env.SARVAM_TTS_API_KEY;

function parseArgs(argv) {
  const args = { lang: null, keys: new Set(), help: false };

  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i];

    if (token === '--help' || token === '-h') {
      args.help = true;
      continue;
    }

    if (token === '--lang') {
      args.lang = argv[i + 1] || null;
      i += 1;
      continue;
    }

    if (token === '--keys') {
      const raw = argv[i + 1] || '';
      raw
        .split(',')
        .map((key) => key.trim())
        .filter(Boolean)
        .forEach((key) => args.keys.add(key));
      i += 1;
    }
  }

  return args;
}

const cli = parseArgs(process.argv);

if (cli.help) {
  console.log([
    'Usage: node scripts/generate-audio.js [--lang en|hi] [--keys key1,key2]',
    '',
    'Examples:',
    '  node scripts/generate-audio.js',
    '  node scripts/generate-audio.js --lang en --keys question_1,retry_1',
  ].join('\n'));
  process.exit(0);
}

const OUT = {
  en: path.join(__dirname, '../../frontend/public/audio/en'),
  hi: path.join(__dirname, '../../frontend/public/audio/hi'),
};

const SPEAKERS = { en: 'shubh', hi: 'ritu' };
const LANG_CODES = { en: 'en-IN', hi: 'hi-IN' };
const QUESTION_SILENCE_MS = 300;

function prependSilenceToWav(buffer, silenceMs) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 44) {
    throw new Error('Expected a standard WAV buffer');
  }

  if (
    buffer.toString('ascii', 0, 4) !== 'RIFF' ||
    buffer.toString('ascii', 8, 12) !== 'WAVE' ||
    buffer.toString('ascii', 12, 16) !== 'fmt ' ||
    buffer.toString('ascii', 36, 40) !== 'data'
  ) {
    throw new Error('Expected a standard PCM WAV layout');
  }

  const blockAlign = buffer.readUInt16LE(32);
  const sampleRate = buffer.readUInt32LE(24);
  const riffSize = buffer.readUInt32LE(4);
  const dataSize = buffer.readUInt32LE(40);
  const silenceFrames = Math.max(1, Math.round((sampleRate * silenceMs) / 1000));
  const silenceBytes = silenceFrames * blockAlign;

  const output = Buffer.alloc(buffer.length + silenceBytes);

  // Insert digital silence before the spoken question so playback pauses
  // without changing the displayed text or relying on TTS punctuation quirks.
  buffer.copy(output, 0, 0, 44);
  Buffer.alloc(silenceBytes).copy(output, 44);
  buffer.copy(output, 44 + silenceBytes, 44);

  output.writeUInt32LE(riffSize + silenceBytes, 4);
  output.writeUInt32LE(dataSize + silenceBytes, 40);

  return output;
}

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
    en: "I didn't catch that. Please say a number from 0 to 4, with 0 being the lowest and 4 being the highest.",
    hi: 'मुझे समझ नहीं आया। कृपया 0 से 4 तक एक नंबर बोलें, जिसमें 0 सबसे कम और 4 सबसे अधिक हो।',
  },
  {
    key: 'retry_2',
    en: "Sorry, I didn't get that. Could you say a number between 0 and 4, with 0 being the lowest and 4 being the highest?",
    hi: 'माफ कीजिए, समझ नहीं आया। क्या आप 0 से 4 के बीच एक नंबर बोल सकते हैं, जिसमें 0 सबसे कम और 4 सबसे अधिक हो?',
  },
  {
    key: 'retry_3',
    en: 'Could you please repeat that as a number from 0 to 4, with 0 being the lowest and 4 being the highest?',
    hi: 'कृपया इसे 0 से 4 के बीच एक नंबर के रूप में फिर से बोलें, जिसमें 0 सबसे कम और 4 सबसे अधिक हो।',
  },

  // ── Scale reminder (shown after 4 retries) ────────────────────────────────
  {
    key: 'scale_reminder',
    en: 'Please say a number from 0 to 4, where 0 is the lowest and 4 is the highest. 0 means Never, 1 is Almost Never, 2 is Sometimes, 3 is Fairly Often, and 4 means Very Often.',
    hi: 'कृपया 0 से 4 तक एक नंबर बोलें, जहाँ 0 सबसे कम और 4 सबसे अधिक है। 0 का मतलब है कभी नहीं, 1 का मतलब है लगभग कभी नहीं, 2 का मतलब है कभी-कभी, 3 का मतलब है अक्सर, और 4 का मतलब है हमेशा।',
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

  const hasMatchingWork = ENTRIES.some((entry) => {
    if (cli.keys.size > 0 && !cli.keys.has(entry.key)) {
      return false;
    }

    return ['en', 'hi'].some((lang) => {
      if (cli.lang && lang !== cli.lang) {
        return false;
      }

      return Boolean(entry[lang]);
    });
  });

  if (!hasMatchingWork) {
    console.log('\nDone. 0 generated, 0 failed.');
    return;
  }

  if (!TTS_API_KEY) {
    console.error('❌ SARVAM_TTS_API_KEY not set in .env');
    process.exit(1);
  }

  let passed = 0;
  let failed = 0;

  for (const entry of ENTRIES) {
    for (const lang of ['en', 'hi']) {
      if (cli.lang && lang !== cli.lang) {
        continue;
      }

      if (cli.keys.size > 0 && !cli.keys.has(entry.key)) {
        continue;
      }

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
        const outputBuffer = entry.key.startsWith('question_')
          ? prependSilenceToWav(buffer, QUESTION_SILENCE_MS)
          : buffer;
        fs.writeFileSync(outPath, outputBuffer);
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
