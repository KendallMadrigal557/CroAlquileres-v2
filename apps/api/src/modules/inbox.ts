import { id, messageBody } from "@cro/shared";
import { Conversation, Message, Property, User, Stay } from "../db";
import { api, auth, Problem } from "../http";
import { perAccount } from "../security";
import { expire } from "../calendar";

async function own(value: unknown, uid: string) {
  const thread = await Conversation.findOne({
    _id: id.parse(value),
    $or: [{ guest: uid }, { host: uid }],
  });
  if (!thread) throw new Problem(404, "NOT_FOUND");
  return thread;
}
api.post(
  "/properties/:id/conversation",
  auth,
  perAccount(15),
  async (req, res) => {
    const p = await Property.findOne({
      _id: id.parse(req.params.id),
      published: { $ne: false },
    });
    if (!p?.ownerId) throw new Problem(404, "NOT_FOUND");
    if (p.ownerId === res.locals.uid) throw new Problem(403, "OWN_CHAT");
    const pair = { propertyId: p.id, host: p.ownerId, guest: res.locals.uid };
    const thread = await Conversation.findOneAndUpdate(
      pair,
      { $setOnInsert: pair },
      { upsert: true, returnDocument: "after" },
    );
    res.json({ _id: thread!.id });
  },
);
api.get("/inbox", auth, async (_, res) => {
  const uid = res.locals.uid;
  await expire();
  const [threads, homes] = await Promise.all([
    Conversation.find({ $or: [{ guest: uid }, { host: uid }] }),
    Property.find({ ownerId: uid }).select("_id"),
  ]);
  const keys = threads.map((t) => t.id);
  const [messages, people, places, trips] = await Promise.all([
    Message.aggregate([
      { $match: { thread: { $in: keys } } },
      { $sort: { createdAt: -1, _id: -1 } },
      {
        $group: {
          _id: "$thread",
          last: { $first: "$body" },
          time: { $first: "$createdAt" },
          unread: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$recipient", uid] },
                    { $eq: ["$seen", false] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
      { $sort: { time: -1 } },
    ]),
    User.find({
      _id: { $in: threads.flatMap((t) => [t.host, t.guest]) },
    }).select("name"),
    Property.find({ _id: { $in: threads.map((t) => t.propertyId) } }).select(
      "name",
    ),
    Stay.find({
      $or: [
        { userId: uid, status: { $ne: "blocked" } },
        {
          propertyId: { $in: homes.map((h) => h.id) },
          status: { $in: ["confirmed", "cancelled"] },
        },
      ],
    })
      .sort({ updatedAt: -1 })
      .limit(30),
  ]);
  const names = new Map(people.map((p) => [p.id, p.name])),
    listings = new Map(places.map((p) => [p.id, p.name])),
    byId = new Map(threads.map((t) => [t.id, t]));
  res.json({
    threads: messages.map((m) => {
      const t = byId.get(m._id)!;
      return {
        _id: t.id,
        propertyId: t.propertyId,
        name: listings.get(t.propertyId),
        other: names.get(t.host === uid ? t.guest : t.host),
        last: m.last,
        unread: m.unread,
      };
    }),
    alerts: trips.map((s) => ({
      id: s.id,
      name: s.name,
      start: s.start,
      status: s.status,
      time: s.updatedAt,
      seen:
        s.updatedAt <=
        (res.locals.user.alertsRead ??
          res.locals.user.createdAt ??
          new Date(0)),
      host: s.userId !== uid,
      propertyId: s.propertyId,
    })),
  });
});
api.post("/inbox/read", auth, async (_, res) => {
  await User.updateOne(
    { _id: res.locals.uid },
    { $currentDate: { alertsRead: true } },
  );
  res.sendStatus(204);
});
api.get("/conversations/:id", auth, async (req, res) => {
  const uid = res.locals.uid,
    t = await own(req.params.id, uid);
  const [p, other, lines] = await Promise.all([
    Property.findById(t.propertyId).select("name"),
    User.findById(t.host === uid ? t.guest : t.host).select("name"),
    Message.find({ thread: t.id }).sort({ createdAt: -1, _id: -1 }).limit(200),
  ]);
  res.json({
    name: p?.name,
    other: other?.name,
    propertyId: t.propertyId,
    lines: lines.reverse().map((m) => ({
      _id: m.id,
      mine: m.sender === uid,
      body: m.body,
      time: m.createdAt,
    })),
  });
});
api.post("/conversations/:id/read", auth, async (req, res) => {
  const t = await own(req.params.id, res.locals.uid);
  const last = await Message.findOne({
    _id: id.parse(req.body?.last),
    thread: t.id,
  });
  if (!last) throw new Problem(404, "NOT_FOUND");
  await Message.updateMany(
    {
      thread: t.id,
      recipient: res.locals.uid,
      seen: false,
      createdAt: { $lte: last.createdAt },
    },
    { $set: { seen: true } },
  );
  res.sendStatus(204);
});
api.post("/conversations/:id", auth, perAccount(30), async (req, res) => {
  const uid = res.locals.uid,
    t = await own(req.params.id, uid);
  const { body } = messageBody.parse(req.body);
  if (!(await Property.exists({ _id: t.propertyId, ownerId: t.host })))
    throw new Problem(404, "NOT_FOUND");
  await Message.create({
    thread: t.id,
    sender: uid,
    recipient: t.guest === uid ? t.host : t.guest,
    body,
  });
  res.sendStatus(201);
});
