/**
 * src/controllers/session.controller.js
 *
 * Handles all session lifecycle endpoints.
 * Implements the turn loop: STT → Orchestrator → TTS → response.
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

// ─── createSession ────────────────────────────────────────────────────────────

/**
 * POST /api/sessions
 * Creates a new assessment session, fetches Q1, generates TTS audio.
 */
async function createSession(req, res, next) {
  try {
    const { language } = req.body;

    if (!language || !['en', 'hi'].includes(language)) {
      return res.status(422).json({ success: false, message: "language must be 'en' or 'hi'" });
    }

    // Check for existing IN_PROGRESS session
    const existing = await prisma.session.findFirst({
      where: { userId: req.user.id, status: 'IN_PROGRESS' },
    });
    if (existing) {
      return res.status(422).json({
        success: false,
        code: 'SESSION_IN_PROGRESS',
        sessionId: existing.id,
        message: 'You have an active session. Resume it or abandon it first.',
      });
    }

    // Create session
    const session = await prisma.session.create({
      data: {
        userId: req.user.id,
        language,
        status: 'IN_PROGRESS',
        currentQuestionIndex: 0,
      },
    });

    // Fetch Q1 (orderIndex = 1)
    const question = await prisma.question.findUnique({
      where: { orderIndex: 1 },
    });

    if (!question) {
      return next(new Error('No questions found in database'));
    }

    const questionText = language === 'hi' ? question.textHi : question.textEn;

    // Generate TTS audio for Q1
    const audioBuffer = await sarvamService.textToSpeech(questionText, language);
    const audioBase64 = audioBuffer.toString('base64');

    return res.status(201).json({
      success: true,
      sessionId: session.id,
      questionIndex: 0,
      totalQuestions: TOTAL_QUESTIONS,
      questionText,
      audioBase64,
    });
  } catch (err) {
    next(err);
  }
}

// ─── submitTurn ───────────────────────────────────────────────────────────────

/**
 * POST /api/sessions/:id/turn
 * Accepts audio blob, runs STT → Orchestrator → TTS, returns response audio.
 */
async function submitTurn(req, res, next) {
  try {
    const { id } = req.params;
    const { language } = req.body;

    // Validate audio file present
    if (!req.file) {
      return res.status(422).json({ success: false, message: 'Audio file required' });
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

    // Run STT
    const transcript = await sarvamService.speechToText(req.file.buffer, language);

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

        // Calculate totalScore by summing all rawScores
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

        // Build completion response text
        const ack = tierText; // ack was returned by orchestrator
        responseText = `${ack} ${COMPLETION_MESSAGES[language]}`;
      } else {
        // Fetch next question for the response text
        const nextQuestion = await prisma.question.findUnique({
          where: { orderIndex: newQuestionIndex + 1 },
        });
        const nextQuestionText =
          nextQuestion
            ? language === 'hi'
              ? nextQuestion.textHi
              : nextQuestion.textEn
            : '';

        responseText = `${tierText} ${nextQuestionText}`;

        // Update session progress
        await prisma.session.update({
          where: { id },
          data: { currentQuestionIndex: newQuestionIndex },
        });
      }
    } else {
      // Not scored — Tier 2 (retry) or Tier 3 (clarification)
      const newTurnType = tier === 2 ? 'retry' : 'clarification';
      const newClarificationUsed = tier === 3;
      const newRetryCount = retryCount + 1;

      // Upsert Response to increment retry state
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

    // Generate TTS for the response
    const audioBuffer = await sarvamService.textToSpeech(responseText, language);
    const audioBase64 = audioBuffer.toString('base64');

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

    // Fetch the current question (next to be answered)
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
