/**
 * prisma/seed.js
 *
 * Seeds the database with the 10 PSS-10 (Perceived Stress Scale) questions
 * in both English and Hindi (validated translations).
 *
 * Reverse-scored items: Q4, Q5, Q7, Q8 — isReversed = true
 * These require inverted scoring: score = 4 - rawScore (Milestone 3).
 *
 * Run with: npm run seed
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// PSS-10 questions with validated Hindi translations
// Source: Cohen, S., Kamarck, T., & Mermelstein, R. (1983)
// Hindi translations validated for Indian populations
const PSS10_QUESTIONS = [
  {
    orderIndex: 1,
    textEn:
      'In the last month, how often have you been upset because of something that happened unexpectedly?',
    textHi:
      'पिछले महीने में, आप कितनी बार किसी अप्रत्याशित घटना के कारण परेशान हुए हैं?',
    isReversed: false,
  },
  {
    orderIndex: 2,
    textEn:
      'In the last month, how often have you felt that you were unable to control the important things in your life?',
    textHi:
      'पिछले महीने में, आपको कितनी बार ऐसा लगा कि आप अपने जीवन की महत्वपूर्ण चीज़ों को नियंत्रित करने में असमर्थ हैं?',
    isReversed: false,
  },
  {
    orderIndex: 3,
    textEn: 'In the last month, how often have you felt nervous and stressed?',
    textHi:
      'पिछले महीने में, आप कितनी बार घबराहट और तनाव महसूस करते रहे हैं?',
    isReversed: false,
  },
  {
    // Reverse scored — positive coping item
    orderIndex: 4,
    textEn:
      'In the last month, how often have you felt confident about your ability to handle your personal problems?',
    textHi:
      'पिछले महीने में, आपको कितनी बार अपनी व्यक्तिगत समस्याओं को संभालने की अपनी क्षमता पर विश्वास रहा है?',
    isReversed: true,
  },
  {
    // Reverse scored — positive coping item
    orderIndex: 5,
    textEn:
      'In the last month, how often have you felt that things were going your way?',
    textHi:
      'पिछले महीने में, आपको कितनी बार ऐसा लगा कि चीज़ें आपकी इच्छानुसार हो रही हैं?',
    isReversed: true,
  },
  {
    orderIndex: 6,
    textEn:
      'In the last month, how often have you found that you could not cope with all the things that you had to do?',
    textHi:
      'पिछले महीने में, आपको कितनी बार ऐसा लगा कि आप उन सभी कामों को नहीं कर पा रहे जो आपको करने थे?',
    isReversed: false,
  },
  {
    // Reverse scored — positive coping item
    orderIndex: 7,
    textEn:
      'In the last month, how often have you been able to control irritations in your life?',
    textHi:
      'पिछले महीने में, आप कितनी बार अपने जीवन में चिड़चिड़ाहट को नियंत्रित कर पाए हैं?',
    isReversed: true,
  },
  {
    // Reverse scored — positive coping item
    orderIndex: 8,
    textEn:
      'In the last month, how often have you felt that you were on top of things?',
    textHi:
      'पिछले महीने में, आपको कितनी बार ऐसा लगा कि आप परिस्थितियों पर काबू में हैं?',
    isReversed: true,
  },
  {
    orderIndex: 9,
    textEn:
      'In the last month, how often have you been angered because of things that happened that were outside of your control?',
    textHi:
      'पिछले महीने में, आप कितनी बार उन बातों से क्रोधित हुए जो आपके नियंत्रण से बाहर थीं?',
    isReversed: false,
  },
  {
    orderIndex: 10,
    textEn:
      'In the last month, how often have you felt difficulties were piling up so high that you could not overcome them?',
    textHi:
      'पिछले महीने में, आपको कितनी बार ऐसा लगा कि कठिनाइयाँ इतनी अधिक हो गई हैं कि आप उन पर काबू नहीं पा सकते?',
    isReversed: false,
  },
];

async function main() {
  console.log('🌱 Seeding PSS-10 questions...');

  // Upsert so re-running seed is idempotent
  for (const question of PSS10_QUESTIONS) {
    await prisma.question.upsert({
      where: { orderIndex: question.orderIndex },
      update: {
        textEn: question.textEn,
        textHi: question.textHi,
        isReversed: question.isReversed,
      },
      create: question,
    });
    console.log(`  ✅ Q${question.orderIndex} seeded`);
  }

  console.log('✅ Seeding complete. 10 PSS-10 questions are ready.');
}

main()
  .catch((error) => {
    console.error('❌ Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
