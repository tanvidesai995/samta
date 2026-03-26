/**
 * src/controllers/admin.controller.js
 *
 * Admin-only endpoints for session monitoring and CSV export.
 * No participant names are ever returned — UID only (anonymization policy).
 */

const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const PAGE_SIZE = 20;

// ─── listSessions ──────────────────────────────────────────────────────────────

/**
 * GET /api/admin/sessions?page=1
 * Paginates all sessions with user UID. Never returns name.
 */
async function listSessions(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const MAX_PAGE_SIZE = 100;
    const parsedLimit = parseInt(req.query.limit, 10) || PAGE_SIZE;
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, parsedLimit));
    const skip = (page - 1) * limit;

    const [sessions, total] = await Promise.all([
      prisma.session.findMany({
        skip,
        take: limit,
        orderBy: { startedAt: 'desc' },
        include: {
          user: { select: { uid: true } }, // uid only — name excluded
        },
      }),
      prisma.session.count(),
    ]);

    const formatted = sessions.map((s) => ({
      sessionId: s.id,
      uid: s.user.uid,
      language: s.language,
      status: s.status,
      totalScore: s.totalScore,
      startedAt: s.startedAt,
      completedAt: s.completedAt,
    }));

    return res.status(200).json({
      success: true,
      sessions: formatted,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    next(err);
  }
}

// ─── getSessionDetail ─────────────────────────────────────────────────────────

/**
 * GET /api/admin/sessions/:id
 * Returns session detail with all responses and per-question transcriptions.
 */
async function getSessionDetail(req, res, next) {
  try {
    const { id } = req.params;

    const session = await prisma.session.findUnique({
      where: { id },
      include: {
        user: { select: { uid: true } },
        responses: {
          include: {
            question: { select: { orderIndex: true, textEn: true } },
          },
          orderBy: { question: { orderIndex: 'asc' } },
        },
      },
    });

    if (!session) {
      return res.status(404).json({ success: false, message: 'Session not found' });
    }

    const formattedResponses = session.responses.map((r) => ({
      orderIndex: r.question.orderIndex,
      questionTextEn: r.question.textEn,
      transcription: r.transcription,
      rawScore: r.rawScore,
      turnType: r.turnType,
      retryCount: r.retryCount,
      language: r.language,
    }));

    return res.status(200).json({
      success: true,
      session: {
        sessionId: session.id,
        uid: session.user.uid,
        language: session.language,
        status: session.status,
        totalScore: session.totalScore,
        startedAt: session.startedAt,
        completedAt: session.completedAt,
      },
      responses: formattedResponses,
    });
  } catch (err) {
    next(err);
  }
}

// ─── exportCsv ────────────────────────────────────────────────────────────────

/**
 * GET /api/admin/export
 * Streams a CSV file of all COMPLETED sessions.
 * No name column — UID only (anonymization policy).
 */
async function exportCsv(req, res, next) {
  try {
    const sessions = await prisma.session.findMany({
      where: { status: 'COMPLETED' },
      include: { user: { select: { uid: true } } },
      orderBy: { completedAt: 'asc' },
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=samta-export.csv');

    // Header row
    res.write('uid,language,status,totalScore,startedAt,completedAt\n');

    // Data rows — no name column
    for (const s of sessions) {
      const row = [
        s.user.uid,
        s.language,
        s.status,
        s.totalScore ?? '',
        s.startedAt?.toISOString() ?? '',
        s.completedAt?.toISOString() ?? '',
      ]
        .map((v) => `${v}`)
        .join(',');

      res.write(row + '\n');
    }

    res.end();
  } catch (err) {
    next(err);
  }
}

module.exports = { listSessions, getSessionDetail, exportCsv };
