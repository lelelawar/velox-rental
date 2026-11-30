require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const password = await bcrypt.hash('admin123', 12);

  await prisma.user.upsert({
    where: { email: 'admin@veloxrental.com' },
    update: { password, role: 'ADMIN' },
    create: {
      name: 'Administrator',
      email: 'admin@veloxrental.com',
      phone: '081234567890',
      password,
      role: 'ADMIN',
    },
  });

  console.log('Admin account upsert completed.');
}

main()
  .catch((error) => {
    console.error('Admin seed failed:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
