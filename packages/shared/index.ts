import { z } from "zod";
// Control characters and direction marks can disguise text or add lines to an email.
const hidden = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;
// Invisible characters let a copy look identical to another name.
const invisible = /[\u00ad\u200b-\u200f\u2060-\u2064\ufeff]/;
// Mail apps turn domains and IP addresses into links, also with full-width dots.
const link = /:\/\/|www[.。．｡]|[\p{L}\p{N}-][.。．｡]\p{L}{2,}|\d+(\.\d+){3}/iu;
// Short texts are repeated in emails to other people, so they cannot carry links.
const line = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((s) => !hidden.test(s) && !invisible.test(s) && !link.test(s));
const paragraph = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((s) => !hidden.test(s.replace(/[\n\r\t]/g, "")));
export const id = z.string().regex(/^[a-f0-9]{24}$/);
export const password = z
  .string()
  .min(10)
  .max(64)
  .refine((s) => new TextEncoder().encode(s).length <= 72);
export const credentials = z.object({
  email: z.email().max(200).toLowerCase(),
  password,
});
export const registration = credentials.extend({
  name: line(2, 60).regex(/^[\p{L}\p{M}][\p{L}\p{M}\p{Zs}'’.-]*$/u),
});
export const dates = z.object({ start: z.iso.date(), end: z.iso.date() });
export const booking = dates
  .extend({
    propertyId: id,
    insuranceId: id.optional(),
    guests: z.number().int().min(1).max(20),
  })
  .strict();
export const review = z.object({
  rating: z.number().int().min(1).max(5),
  comment: paragraph(2, 600),
});
export const provinces = [
  "San José",
  "Alajuela",
  "Cartago",
  "Heredia",
  "Guanacaste",
  "Puntarenas",
  "Limón",
] as const;
export const amenities = [
  "wifi",
  "kitchen",
  "parking",
  "air",
  "terrace",
  "pool",
  "pets",
] as const;
export type Amenity = (typeof amenities)[number];
// Nights from start up to, but not including, end.
export const season = z
  .object({
    name: line(2, 40),
    start: z.iso.date(),
    end: z.iso.date(),
    price: z.number().int().min(1).max(10000),
  })
  .refine((s) => s.start < s.end);
export type Season = z.infer<typeof season>;
const place = line(2, 60);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
// About one kilometer. The exact position is never stored.
const approximate = (v: number) => Math.round(v * 100) / 100;
export const listing = z
  .object({
    name: line(3, 60),
    description: paragraph(20, 2000),
    province: z.enum(provinces),
    canton: place,
    district: place,
    price: z.number().int().min(1).max(10000),
    capacity: z.number().int().min(1).max(20),
    rooms: z.number().int().min(1).max(20),
    baths: z.number().int().min(1).max(20),
    amenities: z
      .array(z.enum(amenities))
      .max(amenities.length)
      .refine((list) => new Set(list).size === list.length),
    checkIn: time,
    checkOut: time,
    rules: paragraph(0, 1000),
    location: z
      .object({
        lat: z.number().min(5).max(11.5).overwrite(approximate),
        lng: z.number().min(-87.5).max(-82.5).overwrite(approximate),
      })
      .nullable(),
    seasons: z
      .array(season)
      .max(12)
      .refine((list) =>
        [...list]
          .sort((a, b) => a.start.localeCompare(b.start))
          .every((s, i, all) => !i || all[i - 1].end <= s.start),
      ),
    weeklyDiscount: z.number().int().min(0).max(50),
    published: z.boolean(),
  })
  .strict();
export type Listing = z.infer<typeof listing>;
export const MAX_PHOTOS = 8;
export const dayMs = 86400000;
export const today = () =>
  new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 10);
export const lastDeparture = () =>
  new Date(Date.parse(today()) + 365 * dayMs).toISOString().slice(0, 10);
export function nights(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / dayMs;
}
export const nightList = (start: string, end: string) =>
  Array.from({ length: Math.max(0, nights(start, end) || 0) }, (_, i) =>
    new Date(Date.parse(start) + dayMs * i).toISOString().slice(0, 10),
  );
export function quote(
  home: { price: number; seasons?: Season[]; weeklyDiscount?: number },
  start: string,
  end: string,
) {
  const list = nightList(start, end);
  const subtotal = list.reduce(
    (sum, d) =>
      sum +
      (home.seasons?.find((s) => s.start <= d && d < s.end)?.price ??
        home.price),
    0,
  );
  const discount =
    list.length >= 7
      ? Math.round((subtotal * (home.weeklyDiscount ?? 0)) / 100)
      : 0;
  return {
    nights: list.length,
    subtotal,
    discount,
    total: subtotal - discount,
  };
}
export type Property = {
  _id: string;
  name: string;
  province: string;
  canton: string;
  district: string;
  price: number;
  capacity: number;
  rooms: number;
  description: string;
  scene?: number;
  baths?: number;
  amenities?: Amenity[];
  checkIn?: string;
  checkOut?: string;
  rules?: string;
  location?: { lat: number; lng: number } | null;
  seasons?: Season[];
  weeklyDiscount?: number;
  photos?: string[];
  gallery?: string;
  contactable?: boolean;
  rating: number | null;
  reviewCount: number;
};
export type HostProperty = Omit<Property, "rating" | "reviewCount"> & {
  published: boolean;
};
export type HostStay = {
  _id: string;
  start: string;
  end: string;
  guests?: number;
  total?: number;
  status: "pending" | "confirmed" | "blocked";
  guest?: string;
};
export type Exchange = { rate: number | null; date: string | null };
export type Policy = {
  _id: string;
  name: string;
  price: number;
  description: string;
};
export type Stay = {
  preview?: {
    cover?: string;
    gallery?: string;
    district?: string;
    province?: string;
  };
  _id: string;
  propertyId: string;
  name: string;
  start: string;
  end: string;
  guests: number;
  total: number;
  status: "pending" | "confirmed" | "cancelled" | "expired";
  expiresAt: string;
};
export type Review = {
  _id: string;
  author: string;
  rating: number;
  comment: string;
};
export type User = { name: string; email: string };
export type Location = Pick<Property, "province" | "canton" | "district">;

export type HostMonth = {
  propertyId: string;
  booked: number;
  blocked: number;
  available: number;
  revenue: number;
  arrivals: number;
};

export const messageBody = z.object({ body: paragraph(1, 1000) }).strict();
export type Conversation = {
  _id: string;
  propertyId: string;
  name: string;
  other: string;
  last: string;
  unread: number;
};
export type ChatLine = {
  _id: string;
  mine: boolean;
  body: string;
  time: string;
};
export type Inbox = {
  threads: Conversation[];
  alerts: {
    id: string;
    name: string;
    status: Stay["status"];
    start: string;
    time: string;
    seen: boolean;
    host: boolean;
    propertyId: string;
  }[];
};
