// Jest `setupFilesAfterEnv`: runs in every test file once the framework exists.
import { prisma } from '../../src/lib/prisma';

// Each test file gets its own module registry, and with it its own connection
// pool. Closing it lets Jest exit cleanly instead of hanging on open sockets.
afterAll(async () => {
  await prisma.$disconnect();
});
