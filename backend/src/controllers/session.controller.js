/**
 * src/controllers/session.controller.js
 *
 * Handles all session lifecycle endpoints.
 * Implements the turn loop: STT (or text) → Orchestrator → TTS → response.
 *
 * Error codes follow API_CONTRACT.md exactly.
 * All errors go through next(error) per the project rule.
 */

const { PrismaClient } = require('@prisma/client');
const sarvamService = require('../services/sarvam.service');
const orchestrator = require('../services/orchestrator.service');
const { applyReverseScore } = require('../services/scoring.service');

const prisma = new PrismaClient();

const TOTAL_QUESTIONS = 10;

const COMPLETION_MESSAGES = {
  en: "That's all 10 questions. Thank you for completing the assessment.",
  hi: 'Yeh the 10 sawaal. Mulyankan poora karne ke liye dhanyawad.',
};

// Scale instruction appended to each question for TTS (guides user to say a number)
const SCALE_INSTRUCTION = {
  en: 'Please answer with a number from 0 to 4, where 0 means Never and 4 means Very Often.',
  hi: 'Kripya 0 se 4 tak ka number bolein, jahan 0 ka matlab Kabhi Nahi aur 4 ka matlab Hamesha hai.',
};

// Retry prompt used for preloading at session start
const PRELOAD_RETRY_PROMPT = {
  en: "I didn't catch that. Please say a number from 0 to 4.",
  hi: 'Mujhe samajh nahi aaya. Kripya 0 se 4 tak ka number bolein.',
};

// ─── createSession ────────────────────────────────────────────────────────────

/**
 * POST /api/sessions
 * Creates a new assessment session, pre-generates TTS for all 10 questions
 * and the retry prompt, and returns them for client-side caching.
 *
 * Any existing IN_PROGRESS session is automatically abandoned.
 */
async function createSession(req, res, next) {
  try {
    const { language } = req.body;

    if (!language || !['en', 'hi'].includes(language)) {
      return res.status(422).json({ success: false, message: "language must be 'en' or 'hi'" });
    }

    // Auto-abandon any existing IN_PROGRESS session (prevents stale session lockout)
    const existing = await prisma.session.findFirst({
      where: { userId: req.user.id, status: 'IN_PROGRESS' },
    });
    if (existing) {
      await prisma.session.update({
        where: { id: existing.id },
        data: { status: 'ABANDONED' },
      });
    }

    // Create new session
    const session = await prisma.session.create({
      data: {
        userId: req.user.id,
        language,
        status: 'IN_PROGRESS',
        currentQuestionIndex: 0,
      },
    });

    // Fetch all 10 questions
    const questions = await prisma.question.findMany({
      orderBy: { orderIndex: 'asc' },
    });

    if (questions.length === 0) {
      return next(new Error('No questions found in database'));
    }

    const scaleInstruction = SCALE_INSTRUCTION[language] || SCALE_INSTRUCTION.en;
    const retryPrompt = PRELOAD_RETRY_PROMPT[language] || PRELOAD_RETRY_PROMPT.en;

    // Pre-generate TTS for all questions and retry prompt in parallel
    const [allQuestionAudios, retryAudioBuffer] = await Promise.all([
      Promise.all(
        questions.map(async (q) => {
          const questionText = language === 'hi' ? q.textHi : q.textEn;
          const ttsText = `${questionText} ${scaleInstruction}`;
          const audioBuffer = await sarvamService.textToSpeech(ttsText, language);
          return {
            questionIndex: q.orderIndex - 1, // 0-based
            questionText,
            audioBase64: audioBuffer.toString('base64'),
          };
        })
      ),
      sarvamService.textToSpeech(retryPrompt, language),
    ]);

    return res.status(201).json({
      success: true,
      sessionId: session.id,
      currentQuestionIndex: 0,
      totalQuestions: TOTAL_QUESTIONS,
      allQuestions: allQuestionAudios,
      retryAudioBase64: retryAudioBuffer.toString('base64'),
    });
  } catch (err) {
    next(err);
  }
}

// ─── submitTurn ───────────────────────────────────────────────────────────────

/**
 * POST /api/sessions/:id/turn
 * Accepts either an audio blob (multipart) OR a text field (JSON/form).
 * Runs STT (if audio) or uses text directly, then Orchestrator → TTS → response.
 *
 * For tier 2 (retry), TTS is skipped — the client uses preloaded retry audio.
 */
async function submitTurn(req, res, next) {
  try {
    const { id } = req.params;
    const { language } = req.body;

    // Require either audio file or text input
    if (!req.file && !req.body.text) {
      return res.status(422).json({ success: false, message: 'Audio file or text input required' });
    }

    // Validate language
    if (!language || !['en', 'hi'].includes(language)) {
      return res.status(422).json({ success: false, message: "language must be 'en' or 'hi'" });
    }

    // Fetch and validate session
    const session = await prisma.session.findUnique({ where: { id } });
    if (!session) {
      return res.status(404).json({ success: false, message: 'Session not found' });
    }
    if (session.userId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    if (session.status !== 'IN_PROGRESS') {
      return res.status(409).json({ success: false, message: 'Session is not in progress' });
    }

    // Get transcript: from STT (audio) or directly from text input
    let transcript;
    if (req.file) {
      const { transcript: sttTranscript } = await sarvamService.speechToText(req.file.buffer, language);
      transcript = sttTranscript || '';
    } else {
      transcript = String(req.body.text).trim().slice(0, 500);
    }

    // Guard: reject implausibly long transcripts
    if (transcript.length > 500) {
      return res.status(422).json({
        success: false,
        message: 'Response too long — please keep your answer brief',
      });
    }

    // Fetch the current question (1-based orderIndex = currentQuestionIndex + 1)
    const currentOrderIndex = session.currentQuestionIndex + 1;
    const question = await prisma.question.findUnique({
      where: { orderIndex: currentOrderIndex },
    });

    if (!question) {
      return next(new Error(`Question at orderIndex ${currentOrderIndex} not found`));
    }

    // Find existing Response row for this session+question (for retryCount)
    const existingResponse = await prisma.response.findUnique({
      where: { sessionId_questionId: { sessionId: id, questionId: question.id } },
    });
    const retryCount = existingResponse?.retryCount ?? 0;

    // Run orchestrator — determines tier, score, responseText
    const { tier, score: rawScore, responseText: tierText, isScored } = await orchestrator.classifyTurn({
      transcript,
      language,
      question,
      retryCount,
    });

    let responseText = tierText;
    let finalScore = rawScore;
    let newQuestionIndex = session.currentQuestionIndex;
    let isComplete = false;
    let totalScore = null;

    if (isScored) {
      // Apply reverse scoring if question is reversed
      finalScore = question.isReversed ? applyReverseScore(rawScore) : rawScore;

      // Upsert Response with final scored state
      await prisma.response.upsert({
        where: { sessionId_questionId: { sessionId: id, questionId: question.id } },
        update: {
          transcription: transcript,
          rawScore: finalScore,
          language,
          turnType: 'answer',
          retryCount,
        },
        create: {
          sessionId: id,
          questionId: question.id,
          transcription: transcript,
          rawScore: finalScore,
          language,
          turnType: 'answer',
          retryCount,
        },
      });

      // Advance question index
      newQuestionIndex = session.currentQuestionIndex + 1;

      if (newQuestionIndex === TOTAL_QUESTIONS) {
        // All questions answered — complete session
        isComplete = true;

        const allResponses = await prisma.response.findMany({
          where: { sessionId: id },
          select: { rawScore: true },
        });
        totalScore = allResponses.reduce((sum, r) => sum + (r.rawScore ?? 0), 0);

        await prisma.session.update({
          where: { id },
          data: {
            status: 'COMPLETED',
            completedAt: new Date(),
            totalScore,
            currentQuestionIndex: newQuestionIndex,
          },
        });

        // Completion message: ack + completion text (TTS generated below)
        responseText = `${tierText} ${COMPLETION_MESSAGES[language]}`;
      } else {
        // Non-final scored turn: responseText is ack only (next question comes from client cache)
        responseText = tierText;

        await prisma.session.update({
          where: { id },
          data: { currentQuestionIndex: newQuestionIndex },
        });
      }
    } else {
      // Not scored — Tier 2 (retry) or Tier 3 (scale reminder)
      const newTurnType = tier === 2 ? 'retry' : 'clarification';
      const newClarificationUsed = tier === 3;
      const newRetryCount = retryCount + 1;

      await prisma.response.upsert({
        where: { sessionId_questionId: { sessionId: id, questionId: question.id } },
        update: {
          transcription: transcript,
          language,
          turnType: newTurnType,
          clarificationUsed: newClarificationUsed,
          retryCount: newRetryCount,
        },
        create: {
          sessionId: id,
          questionId: question.id,
          transcription: transcript,
          language,
          turnType: newTurnType,
          clarificationUsed: newClarificationUsed,
          retryCount: newRetryCount,
        },
      });
    }

    // Generate TTS for the response.
    // Tier 2 skipped — client uses preloaded retry audio (no Sarvam TTS call needed).
    let audioBase64 = null;
    if (tier !== 2) {
      const audioBuffer = await sarvamService.textToSpeech(responseText, language);
      audioBase64 = audioBuffer.toString('base64');
    }

    return res.status(200).json({
      success: true,
      sessionId: id,
      questionIndex: newQuestionIndex,
      totalQuestions: TOTAL_QUESTIONS,
      isComplete,
      tier,
      transcript,
      score: finalScore,
      ...(isComplete && { totalScore }),
      responseText,
      audioBase64,
    });
  } catch (err) {
    next(err);
  }
}

// ─── getSession ───────────────────────────────────────────────────────────────

/**
 * GET /api/sessions/:id
 * Returns current session state + current question (for resume after refresh).
 */
async function getSession(req, res, next) {
  try {
    const { id } = req.params;

    const session = await prisma.session.findUnique({ where: { id } });
    if (!session) {
      return res.status(404).json({ success: false, message: 'Session not found' });
    }
    if (session.userId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const currentQuestion = await prisma.question.findUnique({
      where: { orderIndex: session.currentQuestionIndex + 1 },
    });

    return res.status(200).json({
      success: true,
      session: {
        id: session.id,
        language: session.language,
        status: session.status,
        currentQuestionIndex: session.currentQuestionIndex,
        totalQuestions: TOTAL_QUESTIONS,
        startedAt: session.startedAt,
      },
      currentQuestion: currentQuestion
        ? {
            orderIndex: currentQuestion.orderIndex,
            textEn: currentQuestion.textEn,
            textHi: currentQuestion.textHi,
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
}

// ─── abandonSession ───────────────────────────────────────────────────────────

/**
 * PATCH /api/sessions/:id/abandon
 * Marks a session as ABANDONED.
 */
async function abandonSession(req, res, next) {
  try {
    const { id } = req.params;

    const session = await prisma.session.findUnique({ where: { id } });
    if (!session) {
      return res.status(404).json({ success: false, message: 'Session not found' });
    }
    if (session.userId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    await prisma.session.update({
      where: { id },
      data: { status: 'ABANDONED' },
    });

    return res.status(200).json({ success: true, message: 'Session abandoned' });
  } catch (err) {
    next(err);
  }
}

module.exports = { createSession, submitTurn, getSession, abandonSession };
