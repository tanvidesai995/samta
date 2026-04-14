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
const { assertWavBuffer } = require('../utils/audioValidation');

const prisma = new PrismaClient();

const TOTAL_QUESTIONS = 10;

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

    // Fetch all 10 questions (needed for both new and resumed sessions)
    const questions = await prisma.question.findMany({
      orderBy: { orderIndex: 'asc' },
    });

    if (questions.length === 0) {
      return next(new Error('No questions found in database'));
    }

    const allQuestions = questions.map((q) => ({
      questionIndex: q.orderIndex - 1, // 0-based
      questionText: language === 'hi' ? q.textHi : q.textEn,
    }));

    // Resume any existing PAUSED session for this user (same or any language)
    const paused = await prisma.session.findFirst({
      where: { userId: req.user.id, status: 'PAUSED' },
      orderBy: { startedAt: 'desc' },
    });
    if (paused) {
      await prisma.session.update({
        where: { id: paused.id },
        data: { status: 'IN_PROGRESS' },
      });
      return res.status(200).json({
        success: true,
        sessionId: paused.id,
        currentQuestionIndex: paused.currentQuestionIndex,
        totalQuestions: TOTAL_QUESTIONS,
        allQuestions,
        isResuming: true,
      });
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

    return res.status(201).json({
      success: true,
      sessionId: session.id,
      currentQuestionIndex: 0,
      totalQuestions: TOTAL_QUESTIONS,
      allQuestions,
      isResuming: false,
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
      // Only enforce WAV signature for files that claim to be WAV.
      // Browsers like Chrome record in webm and we allow that as a fallback.
      const mimeType = req.file.mimetype || '';
      if (mimeType.includes('wav')) {
        assertWavBuffer(req.file.buffer);
      }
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

    // Run orchestrator — determines tier, score, audioKey
    const { tier, score: rawScore, audioKey, isScored } = orchestrator.classifyTurn({
      transcript,
      language,
      question,
      retryCount,
    });

    let finalScore = rawScore;
    let newQuestionIndex = session.currentQuestionIndex;
    let isComplete = false;
    let totalScore = null;
    let audioSequence = [];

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

        // ack → completion jingle (complete.wav plays on CompletePage)
        audioSequence = [audioKey];
      } else {
        await prisma.session.update({
          where: { id },
          data: { currentQuestionIndex: newQuestionIndex },
        });

        // ack → next question
        audioSequence = [audioKey, `question_${newQuestionIndex + 1}`];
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

      // retry or scale_reminder, then re-ask the same question
      audioSequence = [audioKey, `question_${session.currentQuestionIndex + 1}`];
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
      audioSequence,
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

// ─── pauseSession ─────────────────────────────────────────────────────────────

/**
 * PATCH /api/sessions/:id/pause
 * Marks an in-progress session as PAUSED so it can be resumed later.
 */
async function pauseSession(req, res, next) {
  try {
    const { id } = req.params;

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

    await prisma.session.update({
      where: { id },
      data: { status: 'PAUSED' },
    });

    return res.status(200).json({ success: true, message: 'Session paused' });
  } catch (err) {
    next(err);
  }
}

module.exports = { createSession, submitTurn, getSession, abandonSession, pauseSession };
