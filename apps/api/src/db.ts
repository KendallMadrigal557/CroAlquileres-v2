import mongoose, { Schema, model } from "mongoose";
import { config, databaseOptions } from "./config";
const req = { type: String, required: true } as const;
export const Property = model(
  "Property",
  new Schema({
    name: { ...req, unique: true },
    price: Number,
    capacity: Number,
    rooms: Number,
    ownerId: String,
    published: { type: Boolean, default: true },
    description: String,
    province: String,
    canton: String,
    district: String,
    scene: Number,
    gallery: String,
    baths: Number,
    amenities: [String],
    checkIn: String,
    checkOut: String,
    rules: String,
    location: {
      type: new Schema({ lat: Number, lng: Number }, { _id: false }),
      default: null,
    },
    seasons: [
      new Schema(
        { name: String, start: String, end: String, price: Number },
        { _id: false },
      ),
    ],
    weeklyDiscount: { type: Number, default: 0 },
    photos: [String],
  })
    .index({ ownerId: 1 })
    .index({ province: 1, canton: 1, district: 1, price: 1 })
    .index({ price: 1, _id: 1 }),
);
export const Insurance = model(
  "Insurance",
  new Schema({
    name: { ...req, unique: true },
    description: String,
    price: Number,
  }),
);
export const User = model(
  "User",
  new Schema({
    name: req,
    email: { ...req, unique: true },
    hash: req,
    authVersion: { type: Number, default: 0 },
    alertsRead: Date,
    favorites: [String],
  }),
);
export const Session = model(
  "Session",
  new Schema({
    digest: { ...req, unique: true },
    authVersion: { type: Number, default: 0 },
    userId: req,
    expiresAt: { type: Date, expires: 0 },
  }),
);
export const Reset = model(
  "Reset",
  new Schema({
    digest: { ...req, unique: true },
    authVersion: { type: Number, default: 0 },
    userId: req,
    expiresAt: { type: Date, expires: 0 },
  }),
);
export const Photo = model(
  "Photo",
  new Schema({
    propertyId: req,
    data: { type: Buffer, required: true },
  }).index({ propertyId: 1 }),
);
export const Review = model(
  "Review",
  new Schema(
    {
      userId: req,
      propertyId: req,
      author: req,
      rating: Number,
      comment: String,
    },
    { timestamps: true },
  ).index({ propertyId: 1, userId: 1 }, { unique: true }),
);
// Each active night owns one index entry. Removing the array releases the entire booking atomically.
export const Stay = model(
  "Stay",
  new Schema(
    {
      userId: req,
      propertyId: req,
      name: req,
      start: req,
      end: req,
      guests: Number,
      insuranceId: String,
      insurancePrice: Number,
      total: Number,
      status: {
        type: String,
        enum: ["pending", "confirmed", "expired", "cancelled", "blocked"],
        required: true,
      },
      expiresAt: Date,
      reminded: Boolean,
      occupied: { type: [String], default: undefined },
    },
    { timestamps: true },
  )
    .index(
      { propertyId: 1, occupied: 1 },
      {
        unique: true,
        partialFilterExpression: { occupied: { $exists: true } },
      },
    )
    .index({ userId: 1, createdAt: -1 })
    .index({ status: 1, expiresAt: 1 })
    .index({ status: 1, start: 1 }),
);
export const Conversation = model(
  "Conversation",
  new Schema({ propertyId: req, host: req, guest: req }, { timestamps: true })
    .index({ propertyId: 1, guest: 1, host: 1 }, { unique: true })
    .index({ host: 1 })
    .index({ guest: 1 }),
);
export const Message = model(
  "Message",
  new Schema(
    {
      thread: req,
      sender: req,
      recipient: req,
      body: req,
      seen: { type: Boolean, default: false },
    },
    { timestamps: true },
  )
    .index({ thread: 1, createdAt: -1 })
    .index({ recipient: 1, seen: 1 }),
);
// Demo identities must never be served outside local development.
export async function rejectDemoAccounts() {
  if (await User.exists({ email: /@demo\.test$/ }))
    throw new Error("Remove the demo accounts before running in production");
}
export async function connect(url = config.MONGO_URL) {
  const isolatedTest =
    config.NODE_ENV === "test" &&
    /^mongodb:\/\/127\.0\.0\.1:27029\/cro_test_[a-f0-9]+$/.test(url);
  if (!isolatedTest && url !== config.MONGO_URL)
    throw Error("Unexpected MongoDB target");
  await mongoose.connect(url, {
    serverSelectionTimeoutMS: 6000,
    ...(isolatedTest ? {} : databaseOptions()),
    autoCreate: false,
    autoIndex: false,
  });
  if (!isolatedTest) {
    const db = mongoose.connection.db!;
    const { authInfo } = await db.command({ connectionStatus: 1 });
    if (
      authInfo.authenticatedUserRoles.length !== 1 ||
      !authInfo.authenticatedUsers.some(
        (u: { user: string; db: string }) =>
          u.db === db.databaseName && u.user === "cro_api",
      ) ||
      authInfo.authenticatedUserRoles.some(
        (r: { role: string; db: string }) =>
          r.db !== db.databaseName || r.role !== "cro_runtime",
      )
    )
      throw Error("Expected a database-scoped cro_api account");
  }
  await Promise.all(
    [
      Property,
      Insurance,
      User,
      Session,
      Reset,
      Photo,
      Review,
      Stay,
      Conversation,
      Message,
    ].map(async (m) => {
      await m.createCollection();
      await m.createIndexes();
    }),
  );
}
