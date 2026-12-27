import { lastDeparture, nightList, nights, today } from "@cro/shared";
import { Stay } from "./db";
import { Problem } from "./http";
export async function expire() {
  await Stay.updateMany(
    { status: "pending" as const, expiresAt: { $lte: new Date() } },
    { $set: { status: "expired" }, $unset: { occupied: 1 } },
  );
}
export function range(start: string, end: string, max = 30) {
  const n = nights(start, end);
  if (start < today() || end > lastDeparture() || n < 1 || n > max)
    throw new Problem(400, "DATES");
  return nightList(start, end);
}
