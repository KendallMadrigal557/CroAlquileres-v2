import type { Server } from "node:http";
// Stops accepting connections, waits for active requests and then releases resources.
export async function shutdown(
  server: Server,
  release: () => Promise<unknown>,
  graceMs = 8000,
) {
  const force = setTimeout(() => server.closeAllConnections(), graceMs);
  await new Promise<void>((done) => server.close(() => done()));
  clearTimeout(force);
  await release();
}
