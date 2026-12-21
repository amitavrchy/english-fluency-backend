// Creates (or updates) the admin account and default billing settings.
//
//   ADMIN_PASSWORD='a-long-secret' npx tsx prisma/seed-admin.ts
//
// Env: ADMIN_EMAIL (default admin@bolo.app), ADMIN_PASSWORD (required), ADMIN_NAME (default
// "Bolo Admin"); BKASH_NUMBER, BKASH_ACCOUNT_TYPE, MONTHLY_PRICE_BDT seed the settings only when
// they are not set yet, so values saved in the admin panel are never overwritten.
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { hashPassword } from '../src/modules/auth/password.js';

const email = (process.env.ADMIN_EMAIL || 'admin@bolo.app').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const name = (process.env.ADMIN_NAME || 'Bolo Admin').trim();

if (!password) {
  console.error('ADMIN_PASSWORD is required, e.g. ADMIN_PASSWORD=... npx tsx prisma/seed-admin.ts');
  process.exit(1);
}
if (password.length < 6) {
  console.error('ADMIN_PASSWORD must be at least 6 characters');
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const defaultSettings: Record<string, string> = {
  BKASH_NUMBER: process.env.BKASH_NUMBER || '01XXXXXXXXX',
  BKASH_ACCOUNT_TYPE: process.env.BKASH_ACCOUNT_TYPE || 'Personal',
  MONTHLY_PRICE_BDT: process.env.MONTHLY_PRICE_BDT || '100',
};

async function main(adminPassword: string) {
  const passwordHash = hashPassword(adminPassword);
  const admin = await prisma.user.upsert({
    where: { email },
    update: { name, passwordHash, role: 'ADMIN', membershipTier: 'PRO', isActive: true },
    create: { email, name, passwordHash, role: 'ADMIN', membershipTier: 'PRO' },
    select: { id: true, email: true },
  });
  console.log(`Admin ready: ${admin.email} (${admin.id})`);

  for (const [key, value] of Object.entries(defaultSettings)) {
    // update: {} keeps whatever is already stored.
    const row = await prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: {} });
    console.log(`Setting ${key} = ${row.value}`);
  }
}

main(password)
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
