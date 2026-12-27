import { z } from "zod";
import type { Exchange } from "@cro/shared";
import { config } from "../config";
import { api } from "../http";
import { failure } from "../log";
const source = z.object({
  result: z.literal("success"),
  time_last_update_unix: z.number().int().positive(),
  rates: z.object({ CRC: z.number().min(50).max(5000) }),
});
let known: Exchange = { rate: null, date: null };
let nextCheck = 0;
let checking: Promise<void> | undefined;
async function refresh() {
  try {
    const res = await fetch(config.EXCHANGE_URL, {
      signal: AbortSignal.timeout(5000),
    });
    const data = source.parse(await res.json());
    known = {
      rate: data.rates.CRC,
      date: new Date(data.time_last_update_unix * 1000)
        .toISOString()
        .slice(0, 10),
    };
    nextCheck = Date.now() + 6 * 3600000;
  } catch (err) {
    // The last known rate stays visible with its date.
    failure("exchange_failed", err);
    nextCheck = Date.now() + 10 * 60000;
  }
}
api.get("/exchange", async (_, res) => {
  if (config.EXCHANGE_URL && Date.now() > nextCheck)
    await (checking ??= refresh().finally(() => (checking = undefined)));
  res.json(known);
});
