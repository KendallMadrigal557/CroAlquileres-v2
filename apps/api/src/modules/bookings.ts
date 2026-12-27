import { booking, dates, id, dayMs, nights, quote, today } from "@cro/shared";
import { expire, range } from "../calendar";
import { background, notifyBooking } from "../mail";
import { perAccount } from "../security";
import { config, localDemo } from "../config";
import { Stay, Insurance, Property } from "../db";
import { api, auth, Problem } from "../http";
const MAX_PENDING = 3;
const MAX_UNPAID_PER_DAY = 10;
async function checkHolds(userId: string, adding = 0) {
  const [pending, unpaid] = await Promise.all([
    Stay.countDocuments({ userId, status: "pending" }),
    Stay.countDocuments({
      userId,
      status: { $nin: ["confirmed", "blocked"] },
      createdAt: { $gt: new Date(Date.now() - dayMs) },
    }),
  ]);
  if (pending + adding > MAX_PENDING || unpaid + adding > MAX_UNPAID_PER_DAY)
    throw new Problem(429, "HOLDS");
}
api.get("/properties/:id/availability", async (req, res) => {
  const propertyId = id.parse(req.params.id);
  const { start, end } = dates.parse(req.query);
  const occupied = range(start, end);
  if (!(await Property.exists({ _id: propertyId, published: { $ne: false } })))
    throw new Problem(404, "NOT_FOUND");
  await expire();
  res.json({
    available: !(await Stay.exists({
      propertyId,
      occupied: { $in: occupied },
    })),
  });
});
api.get("/reservations", auth, async (_, res) => {
  await expire();
  const trips = await Stay.find({
    userId: res.locals.uid,
    status: { $ne: "blocked" },
  })
    .select("_id propertyId name start end guests total status expiresAt")
    .sort({ createdAt: -1 })
    .lean();
  const homes = await Property.find({
    _id: { $in: trips.map((s) => s.propertyId) },
    published: { $ne: false },
  }).select("photos gallery district province");
  const preview = new Map(
    homes.map((h) => [
      h.id,
      {
        cover: h.photos?.[0],
        gallery: h.gallery,
        district: h.district,
        province: h.province,
      },
    ]),
  );
  res.json(trips.map((s) => ({ ...s, preview: preview.get(s.propertyId) })));
});
api.post("/reservations", auth, perAccount(12), async (req, res) => {
  if (!localDemo && config.NODE_ENV !== "test")
    throw new Problem(403, "DEMO_DISABLED");
  const data = booking.parse(req.body);
  const occupied = range(data.start, data.end);
  const property = await Property.findById(data.propertyId);
  if (!property || property.published === false)
    throw new Problem(404, "NOT_FOUND");
  if (property.ownerId === res.locals.uid) throw new Problem(403, "OWN_HOME");
  if (data.guests > property.capacity!) throw new Problem(400, "GUESTS");
  const policy = data.insuranceId
    ? await Insurance.findById(data.insuranceId)
    : null;
  if (data.insuranceId && !policy) throw new Problem(400, "INVALID");
  const total =
    quote(
      property.toObject() as Parameters<typeof quote>[0],
      data.start,
      data.end,
    ).total + (policy?.price ?? 0);
  await expire();
  await checkHolds(res.locals.uid, 1);
  const stay = await Stay.create({
    ...data,
    insurancePrice: policy?.price ?? 0,
    occupied,
    name: property.name,
    userId: res.locals.uid,
    status: "pending",
    total,
    expiresAt: new Date(Date.now() + 15 * 60000),
  });
  // Checked again after inserting so parallel requests cannot exceed the limit.
  try {
    await checkHolds(res.locals.uid);
  } catch (err) {
    await Stay.deleteOne({ _id: stay._id });
    throw err;
  }
  res.status(201).json(publicStay(stay));
});
for (const action of ["confirm", "cancel"]) {
  api.post(
    "/reservations/:id/" + action,
    auth,
    perAccount(24),
    async (req, res) => {
      if (
        req.body != null &&
        (Array.isArray(req.body) || Object.keys(req.body).length)
      )
        throw new Problem(400, "INVALID");
      const filter = { _id: id.parse(req.params.id), userId: res.locals.uid };
      await expire();
      const confirm = action === "confirm";
      // Demo only. No external payment or card data.
      if (confirm && !localDemo && config.NODE_ENV !== "test")
        throw new Problem(403, "DEMO_DISABLED");
      const guard = confirm
        ? { status: "pending" as const, expiresAt: { $gt: new Date() } }
        : {
            status: { $in: ["pending" as const, "confirmed" as const] },
            start: { $gte: today() },
          };
      const update = confirm
        ? { $set: { status: "confirmed" as const } }
        : { $set: { status: "cancelled" as const }, $unset: { occupied: 1 } };
      const stay = await Stay.findOneAndUpdate(
        { ...filter, ...guard },
        update,
        {
          returnDocument: "after",
        },
      );
      if (!stay) throw new Problem(409, "STATE");
      background("booking", () =>
        notifyBooking(stay, confirm ? "confirmed" : "cancelled"),
      );
      res.json(publicStay(stay));
    },
  );
}
api.get("/properties/:id/calendar", async (req, res) => {
  const propertyId = id.parse(req.params.id);
  const { start, end } = dates.parse(req.query);
  if (nights(start, end) < 1 || nights(start, end) > 93)
    throw new Problem(400, "DATES");
  if (!(await Property.exists({ _id: propertyId, published: { $ne: false } })))
    throw new Problem(404, "NOT_FOUND");
  await expire();
  const nightsHeld = await Stay.distinct("occupied", {
    propertyId,
    start: { $lt: end },
    end: { $gt: start },
    status: { $in: ["confirmed", "pending", "blocked"] },
  });
  res.json(nightsHeld.filter((d) => d >= start && d < end));
});

function publicStay(s: InstanceType<typeof Stay>) {
  const {
    _id,
    propertyId,
    name,
    start,
    end,
    guests,
    total,
    status,
    expiresAt,
  } = s;
  return {
    _id,
    propertyId,
    name,
    start,
    end,
    guests,
    total,
    status,
    expiresAt,
  };
}
