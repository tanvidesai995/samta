/**
 * src/middleware/requireAdmin.js
 *
 * Guards admin-only routes. Must be applied after the authenticate middleware.
 * Returns 403 if the authenticated user is not an active admin in the database.
 */

const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function requireAdmin(req, res, next) {
  if (!req.user?.id) {
    return res.status(403).json({ success: false, message: 'Admin access required' });
  }

  try {
    const currentUser = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, role: true },
    });

    if (!currentUser || currentUser.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required' });
    }

    next();
  } catch (error) {
    next(error);
  }
}

module.exports = requireAdmin;
