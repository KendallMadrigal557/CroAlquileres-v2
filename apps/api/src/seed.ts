import { connect, User, Property, Insurance, Stay } from "./db";
import { today } from "@cro/shared";
import { demoPassword } from "./localDemo";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
const password = demoPassword();
await connect();
const homes = [
  ["Casa Brisa", "Guanacaste", "Santa Cruz", "Tamarindo", 85, 4, 2, 0],
  ["Refugio Niebla", "Puntarenas", "Monteverde", "Monteverde", 95, 2, 1, 1],
  ["Villa Palma", "Puntarenas", "Quepos", "Quepos", 125, 6, 3, 2],
  ["Casa Arena", "Guanacaste", "Nicoya", "Sámara", 135, 4, 2, 0],
  ["Cabaña Cedro", "Alajuela", "San Carlos", "La Fortuna", 145, 5, 3, 1],
  ["Villa Sol", "Guanacaste", "Santa Cruz", "Tamarindo", 185, 8, 4, 2],
  ["Casa Coral", "Limón", "Talamanca", "Cahuita", 190, 6, 3, 0],
  ["Bosque Alto", "Cartago", "Paraíso", "Orosí", 205, 4, 2, 1],
  ["Mirador Sur", "San José", "Escazú", "San Rafael", 230, 6, 3, 2],
] as const;
for (const [
  name,
  province,
  canton,
  district,
  price,
  capacity,
  rooms,
  scene,
] of homes)
  await Property.updateOne(
    { name },
    {
      $setOnInsert: {
        name,
        province,
        canton,
        district,
        price,
        capacity,
        rooms,
        scene,
        gallery: name,
      },
    },
    { upsert: true },
  );
for (const [name, price] of [
  ["Esencial", 12],
  ["Plus", 28],
] as const)
  await Insurance.updateOne(
    { name },
    { $setOnInsert: { name, price } },
    { upsert: true },
  );
for (const name of ["Ana", "Luis"]) {
  const email = name.toLowerCase() + "@demo.test";
  await User.updateOne(
    { email },
    {
      $setOnInsert: {
        name,
        email,
        hash: await bcrypt.hash(password, 12),
      },
    },
    { upsert: true },
  );
}
// Fills the sheet of homes created before these fields existed, without touching edits.
const year =
  Number(today().slice(0, 4)) - (Number(today().slice(5, 7)) < 5 ? 1 : 0);
const high = (price: number) => [
  {
    name: "Temporada alta",
    start: year + "-12-15",
    end: year + 1 + "-05-01",
    price,
  },
];
const beach = ["wifi", "kitchen", "parking", "air"];
const forest = ["wifi", "kitchen", "parking", "terrace"];
const quiet = "Silencio de 22:00 a 6:00. No se permiten fiestas ni fumar.";
const sheets: Record<string, object> = {
  "Casa Brisa": {
    description:
      "Casa familiar a pocos minutos de la playa, con cocina completa y sala ventilada. Es cómoda para volver del mar, cocinar y descansar.",
    amenities: beach,
    baths: 1,
    location: { lat: 10.3, lng: -85.84 },
    weeklyDiscount: 10,
  },
  "Refugio Niebla": {
    description:
      "Cabaña pequeña para dos personas cerca del bosque nuboso. Tiene terraza para tomar café y ver pasar la niebla. Conviene traer abrigo.",
    amenities: forest,
    baths: 1,
    location: { lat: 10.31, lng: -84.82 },
    seasons: high(110),
  },
  "Villa Palma": {
    description:
      "Villa para grupos cerca de las playas de Quepos. Cuenta con piscina, áreas compartidas y tres habitaciones privadas.",
    amenities: [...beach, "pool"],
    baths: 2,
    location: { lat: 9.43, lng: -84.16 },
    seasons: high(155),
    weeklyDiscount: 10,
  },
  "Casa Arena": {
    description:
      "Casa sencilla y luminosa en Sámara, a distancia caminable del pueblo. Aceptamos mascotas tranquilas.",
    amenities: [...beach, "pets"],
    baths: 1,
    location: { lat: 9.88, lng: -85.53 },
    seasons: high(165),
  },
  "Cabaña Cedro": {
    description:
      "Cabaña de madera entre jardines, en la zona de La Fortuna. Su terraza es ideal para descansar después de una caminata.",
    amenities: forest,
    baths: 2,
    location: { lat: 10.47, lng: -84.64 },
    weeklyDiscount: 15,
  },
  "Villa Sol": {
    description:
      "Villa amplia con piscina para grupos de hasta ocho personas. Tiene cocina equipada y espacio para comer juntos.",
    amenities: [...beach, "pool", "terrace"],
    baths: 2,
    location: { lat: 10.3, lng: -85.84 },
    seasons: high(240),
  },
  "Casa Coral": {
    description:
      "Casa caribeña en Cahuita, rodeada de vegetación. Tres habitaciones y un corredor fresco para las tardes de lluvia.",
    amenities: [...beach, "terrace", "pets"],
    baths: 2,
    location: { lat: 9.73, lng: -82.84 },
  },
  "Bosque Alto": {
    description:
      "Casa en el valle de Orosí, con vista a las montañas y clima fresco. Un lugar tranquilo para leer y salir a caminar.",
    amenities: forest,
    baths: 1,
    location: { lat: 9.79, lng: -83.85 },
    weeklyDiscount: 10,
  },
  "Mirador Sur": {
    description:
      "Casa moderna en las afueras de San José, con vista a la ciudad. Es práctica para viajes de trabajo o una escala.",
    amenities: [...beach, "terrace"],
    baths: 2,
    location: { lat: 9.93, lng: -84.14 },
  },
};
for (const [name, sheet] of Object.entries(sheets))
  await Property.updateOne(
    { name, description: { $exists: false } },
    {
      $set: {
        checkIn: "15:00",
        checkOut: "11:00",
        rules: quiet,
        gallery: name,
        ...sheet,
      },
    },
  );
const host = await User.findOne({ email: "luis@demo.test" }).orFail();
await Property.updateMany(
  {
    name: { $in: ["Villa Palma", "Casa Arena"] },
    ownerId: { $exists: false },
  },
  { ownerId: host.id },
);
// A completed stay lets the demo account write a review.
const [guest, visited] = await Promise.all([
  User.findOne({ email: "ana@demo.test" }).orFail(),
  Property.findOne({ name: "Casa Brisa" }).orFail(),
]);
await Stay.updateOne(
  { userId: guest.id, propertyId: visited.id, start: "2026-01-10" },
  {
    $setOnInsert: {
      name: visited.name,
      end: "2026-01-12",
      guests: 2,
      total: visited.price! * 2,
      status: "confirmed",
    },
  },
  { upsert: true },
);
await mongoose.disconnect();
console.log("Demo ready");
