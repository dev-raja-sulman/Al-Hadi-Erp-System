const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const hash = await bcrypt.hash('password123', 10);
  await prisma.user.updateMany({
    data: { passwordHash: hash, isFirstLogin: false }
  });
  console.log('Updated passwords for all users to password123');
}

main().finally(() => prisma.$disconnect());
