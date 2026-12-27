import { Types } from "mongoose";
import { z } from "zod";
import { id, review, today, amenities } from "@cro/shared";
import { expire, range } from "../calendar";
import { Property, Review, Insurance, Stay } from "../db";
import { perAccount } from "../security";
import { api, auth, Problem } from "../http";
const text = z.string().trim().max(80).optional();
const price = z.coerce.number().min(0).max(1000000).optional();
const filters = z.object({
  guests: z.coerce.number().int().positive().max(20).optional(),
  rooms: z.coerce.number().int().positive().max(20).optional(),
  sort: z.enum(["low", "high", "rating"]).default("low"),
  province: text,
  canton: text,
  district: text,
  q: text,
  features: z
    .string()
    .max(120)
    .transform((v) => v.split(","))
    .pipe(z.array(z.enum(amenities)))
    .optional(),
  start: z.iso.date().optional(),
  end: z.iso.date().optional(),
  minPrice: price,
  maxPrice: price,
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});
const fold: Record<string, string> = {
  a: "[aá]",
  e: "[eé]",
  i: "[ií]",
  o: "[oó]",
  u: "[uúü]",
  n: "[nñ]",
};
export function rated(match: Record<string, unknown>) {
  return Property.aggregate()
    .match({ ...match, published: { $ne: false } })
    .addFields({
      contactable: { $ne: [{ $ifNull: ["$ownerId", null] }, null] },
      refId: { $toString: "$_id" },
    })
    .lookup({
      from: Review.collection.name,
      localField: "refId",
      foreignField: "propertyId",
      pipeline: [
        { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } },
      ],
      as: "scores",
    })
    .addFields({
      rating: { $ifNull: [{ $first: "$scores.avg" }, null] },
      reviewCount: { $ifNull: [{ $first: "$scores.count" }, 0] },
    })
    .project({ scores: 0, refId: 0, ownerId: 0, published: 0 });
}
api.get("/properties", async (req, res) => {
  const {
    page,
    limit,
    minPrice = 0,
    maxPrice = 1000000,
    q,
    features,
    guests,
    rooms,
    sort,
    start,
    end,
    ...location
  } = filters.parse(req.query);
  if (minPrice > maxPrice || !start !== !end) throw new Problem(400, "INVALID");
  let taken: string[] = [];
  if (start && end) {
    const wanted = range(start, end);
    await expire();
    taken = await Stay.distinct("propertyId", { occupied: { $in: wanted } });
  }
  const filter = {
    ...location,
    ...(features ? { amenities: { $all: features } } : {}),
    published: { $ne: false },
    ...(taken.length
      ? { _id: { $nin: taken.map((v) => new Types.ObjectId(v)) } }
      : {}),
    ...(guests ? { capacity: { $gte: guests } } : {}),
    ...(rooms ? { rooms: { $gte: rooms } } : {}),
    price: { $gte: minPrice, $lte: maxPrice },
    ...(q
      ? {
          $or: ["name", "province", "canton", "district"].map((key) => ({
            [key]: {
              $regex: q
                .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .replace(/[aeioun]/gi, (x) => fold[x.toLowerCase()]),
              $options: "i",
            },
          })),
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    rated(filter)
      .sort(
        sort === "rating"
          ? { rating: -1, reviewCount: -1, price: 1, _id: 1 }
          : { price: sort === "high" ? -1 : 1, _id: 1 },
      )
      .skip((page - 1) * limit)
      .limit(limit),
    Property.countDocuments(filter),
  ]);
  res.json({ items, total, page });
});
api.get("/locations", async (_, res) => {
  res.json(
    await Property.aggregate([
      { $match: { published: { $ne: false } } },
      {
        $group: {
          _id: {
            province: "$province",
            canton: "$canton",
            district: "$district",
          },
        },
      },
      { $replaceRoot: { newRoot: "$_id" } },
      { $sort: { province: 1, canton: 1, district: 1 } },
    ]),
  );
});
api.get("/insurance", async (_, res) => {
  res.json(await Insurance.find().sort({ price: 1 }));
});
api.get("/properties/:id", async (req, res) => {
  const [item] = await rated({
    _id: new Types.ObjectId(id.parse(req.params.id)),
  });
  if (!item) throw new Problem(404, "NOT_FOUND");
  res.json(item);
});
api.get("/properties/:id/reviews", async (req, res) => {
  const propertyId = id.parse(req.params.id);
  if (!(await Property.exists({ _id: propertyId, published: { $ne: false } })))
    throw new Problem(404, "NOT_FOUND");
  res.json(
    await Review.find({ propertyId })
      .select("-userId")
      .sort({ updatedAt: -1 })
      .limit(50),
  );
});
api.put("/properties/:id/reviews", auth, perAccount(12), async (req, res) => {
  const propertyId = id.parse(req.params.id);
  if (
    !(await Property.exists({
      _id: propertyId,
      published: { $ne: false },
      ownerId: { $ne: res.locals.uid },
    }))
  )
    throw new Problem(404, "NOT_FOUND");
  const data = review.parse(req.body);
  const stayed = await Stay.exists({
    propertyId,
    userId: res.locals.uid,
    status: "confirmed",
    end: { $lte: today() },
  });
  if (!stayed) throw new Problem(403, "STAY_REQUIRED");
  await Review.updateOne(
    { propertyId, userId: res.locals.uid },
    { $set: { ...data, author: res.locals.user.name } },
    { upsert: true },
  );
  res.sendStatus(204);
});
