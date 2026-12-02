import { text } from 'node:stream/consumers';
import { hashPassword } from './common/crypto.js';
import { prisma } from './config/prisma.js';
import { registerRangerBodySchema } from './modules/auth/auth.schema.js';

try {
  if (!process.argv[2] || process.stdin.isTTY) {
    throw new Error('Supply the administrator email as an argument and the password on standard input.');
  }
  const credentials = registerRangerBodySchema.pick({ email: true, password: true }).safeParse({
    email: process.argv[2],
    password: (await text(process.stdin)).replace(/\r?\n$/, ''),
  });
  if (!credentials.success) throw new Error('Enter a valid email and a password of 8 to 128 characters.');
  const { email, password } = credentials.data;
  await prisma.user.create({
    data: { email, passwordHash: await hashPassword(password), role: 'HEALTH_ADMIN', status: 'ACTIVE' },
  });
  console.log('Administrator account created.');
} catch (error) {
  console.error(error.code === 'P2002' ? 'An account already uses that email.' : error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
