/**
 * src/scripts/seed.admin.js
 *
 * Creates the initial admin user for the SAMTA backend.
 * Safe to run multiple times — uses upsert.
 *
 * Usage: npm run seed:admin
 * IMPORTANT: Change the default password immediately after first deploy.
 */

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('changeme123', 12);

  const admin = await prisma.user.upsert({
    where: { uid: 'SAMTA-ADMIN' },
    update: {}, // Don't overwrite if already exists (preserves changed password)
    create: {
      uid: 'SAMTA-ADMIN',
      name: 'Admin',
      passwordHash,
      role: 'admin',
    },
  });

  console.log(`✅ Admin seeded: uid=${admin.uid}`);
  console.log('⚠️  Default password: changeme123 — change this after deploy!');
}

main()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
