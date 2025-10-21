// scripts/reset-swipes.js
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const [s1, s2, s3] = await prisma.$transaction([
    prisma.seen.deleteMany({}),
    prisma.swipe.deleteMany({}),
    prisma.like.deleteMany({}),
  ]);
  console.log('✔ seen eliminados:', s1.count);
  console.log('✔ swipes eliminados:', s2.count);
  console.log('✔ likes eliminados:', s3.count);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
