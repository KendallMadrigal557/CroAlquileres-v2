import mongoose, { Types } from "mongoose";
import bcrypt from "bcryptjs";
import { today, dayMs, listing, quote, nightList } from "@cro/shared";
import { demoPassword } from "./localDemo";
import { connect, User, Property, Stay, Review, Insurance } from "./db";

const password = demoPassword();
const towns = [
  ["San José", "Escazú", "San Rafael", 9.93, -84.16, 2],
  ["San José", "Dota", "Santa María", 9.65, -83.97, 1],
  ["San José", "Pérez Zeledón", "San Isidro de El General", 9.37, -83.7, 1],
  ["Alajuela", "San Carlos", "La Fortuna", 10.47, -84.64, 1],
  ["Alajuela", "Atenas", "Atenas", 9.98, -84.38, 2],
  ["Alajuela", "Grecia", "Grecia", 10.07, -84.31, 2],
  ["Cartago", "Paraíso", "Orosí", 9.8, -83.85, 1],
  ["Cartago", "Turrialba", "Turrialba", 9.9, -83.68, 1],
  ["Cartago", "El Guarco", "El Tejar", 9.85, -83.94, 2],
  ["Heredia", "Barva", "San José de la Montaña", 10.06, -84.12, 1],
  ["Heredia", "Sarapiquí", "Puerto Viejo", 10.45, -84.01, 1],
  ["Heredia", "Heredia", "Heredia", 10, -84.12, 2],
  ["Guanacaste", "Santa Cruz", "Tamarindo", 10.3, -85.84, 0],
  ["Guanacaste", "Nicoya", "Sámara", 9.88, -85.53, 0],
  ["Guanacaste", "Carrillo", "Sardinal", 10.52, -85.65, 0],
  ["Puntarenas", "Garabito", "Jacó", 9.61, -84.63, 0],
  ["Puntarenas", "Quepos", "Quepos", 9.43, -84.16, 0],
  ["Puntarenas", "Monteverde", "Monteverde", 10.31, -84.82, 1],
  ["Limón", "Talamanca", "Cahuita", 9.74, -82.84, 0],
  ["Limón", "Limón", "Limón", 9.99, -83.04, 0],
  ["Limón", "Pococí", "Guápiles", 10.22, -83.79, 1],
] as const;
const labels = [
  "Ceiba",
  "Amanecer",
  "Luna",
  "Guaria",
  "Yigüirro",
  "Azahar",
  "Jade",
  "Colibrí",
  "Guayacán",
  "Bambú",
  "Lucero",
  "Quetzal",
  "Ámbar",
  "Malinche",
  "Estrella",
  "Cocora",
  "Cedral",
  "Rocío",
  "Mariposa",
  "Almendro",
  "Horizonte",
];
const galleries = [
  ["Casa Arena", "Casa Brisa", "Casa Coral"],
  ["Bosque Alto", "Refugio Niebla", "Cabaña Cedro"],
  ["Villa Palma", "Mirador Sur", "Villa Sol"],
];
const first =
  "Camila Diego Sofía Mateo Valeria Daniel Lucía Gabriel Paula David Fernanda Adrián".split(
    " ",
  );
const last =
  "Rojas Vargas Campos Jiménez Salas Mora León Castro Solís Ramírez".split(" ");
const notes = [
  [
    "El lugar fue cómodo, aunque se escuchaba ruido temprano.",
    "Hay espacio suficiente. Nos habría gustado una guía para llegar.",
    "La estadía estuvo bien. Mejoraría las instrucciones de entrada.",
  ],
  [
    "Todo estaba muy limpio y pudimos descansar.",
    "La ubicación nos sirvió para recorrer la zona.",
    "Buena comunicación y una llegada muy sencilla.",
    "Las habitaciones fueron cómodas y el lugar es tranquilo.",
  ],
  [
    "Nos encantó despertar aquí. Volveríamos sin pensarlo.",
    "Una excelente base para explorar los alrededores.",
    "Todo coincidía con la descripción. Muy buena atención.",
    "Disfrutamos mucho los desayunos en familia.",
    "El alojamiento estaba impecable y nos recibieron muy bien.",
  ],
];
const oid = (kind: number, n: number) =>
  new Types.ObjectId(
    "c207a1" +
      kind.toString(16).padStart(2, "0") +
      n.toString(16).padStart(16, "0"),
  );
const items = (n: number) => Array.from({ length: n }, (_, i) => i);
async function run() {
  await connect();
  if (!(await User.exists({ email: "ana@demo.test" })))
    throw Error("Run npm run seed first");
  const ana = await User.findOne({ email: "ana@demo.test" }).orFail();
  const luis = await User.findOne({ email: "luis@demo.test" }).orFail();
  const policies = await Insurance.find({
    name: { $in: ["Esencial", "Plus"] },
  }).sort({ price: 1 });
  if (policies.length !== 2) throw Error("Run npm run seed first");
  // The first generated stay anchors subsequent runs to the same calendar.
  const anchor = await Stay.findById(oid(3, 0));
  const origin = anchor
    ? Date.parse(anchor.start) + 100 * dayMs
    : Date.parse(today());
  const date = (offset: number) =>
    new Date(origin + offset * dayMs).toISOString().slice(0, 10);
  const hashes: string[] = [];
  for (let i = 0; i < 108; i++) hashes.push(await bcrypt.hash(password, 12));
  await User.bulkWrite(
    items(108).map((i) => ({
      updateOne: {
        filter: { _id: oid(1, i) },
        update: {
          $setOnInsert: {
            name: first[i % 12] + " " + last[Math.floor(i / 12)],
            email:
              (i < 8 ? "anfitrion" + (i + 1) : "viajero" + (i - 7)) +
              "@demo.test",
            hash: hashes[i],
            favorites: [],
          },
        },
        upsert: true,
      },
    })),
  );
  const people = await User.find({
    _id: { $in: items(108).map((i) => oid(1, i)) },
  }).sort({ _id: 1 });
  const hosts = [luis, ...people.slice(0, 8)];
  const guests = people.slice(8);
  const created = items(84).map((i) => {
    const zone = i % 21,
      k = Math.floor(i / 21);
    const [province, canton, district, lat, lng, scene] = towns[zone];
    const rooms = 1 + ((i * 7) % 5),
      price = 48 + ((i * 47) % 264);
    const kind = [
      ["Casa", "Villa", "Bungaló", "Estudio"],
      ["Cabaña", "Refugio", "Chalet", "Lodge"],
      ["Loft", "Casa", "Apartamento", "Villa"],
    ][scene][k];
    const name = kind + " " + labels[zone] + " · " + district;
    const listingData = listing.parse({
      name,
      province,
      canton,
      district,
      price,
      rooms,
      capacity: rooms * 2,
      baths: Math.ceil(rooms / 2),
      description:
        kind +
        " en " +
        district +
        ", " +
        province +
        ". " +
        [
          "Un espacio para descansar después de un día junto al mar.",
          "Un rincón tranquilo para disfrutar del aire fresco de la montaña.",
          "Una base cómoda para recorrer la ciudad y conocer sus mercados.",
        ][scene] +
        " " +
        [
          "Tiene cocina equipada y un comedor para compartir.",
          "El dormitorio recibe luz natural por la mañana.",
          "Cuenta con una sala amplia para leer y relajarse.",
          "La cocina está equipada para preparar desayunos.",
        ][k],
      checkIn: i % 2 ? "14:00" : "15:00",
      checkOut: "11:00",
      rules:
        "Se pide respetar el descanso de los vecinos a partir de las 22:00.",
      amenities: [
        "wifi",
        "kitchen",
        ...(i % 3 ? ["parking"] : []),
        scene === 0 ? "air" : "terrace",
        ...(i % 4 === 1 ? ["pool"] : []),
        ...(i % 5 === 2 ? ["pets"] : []),
      ],
      location: { lat, lng },
      weeklyDiscount: [0, 5, 10, 15][k],
      seasons: [
        {
          name: "Temporada especial",
          start: date(14 + (i % 10)),
          end: date(45 + (i % 10)),
          price: Math.round(price * 1.2),
        },
      ],
      published: true,
    });
    return {
      ...listingData,
      _id: oid(2, i),
      gallery: galleries[scene][(zone + k) % 3],
      scene,
      ownerId: hosts[i % hosts.length].id,
    };
  });
  await Property.bulkWrite(
    created.map((p) => ({
      updateOne: {
        filter: { _id: p._id },
        update: { $setOnInsert: p },
        upsert: true,
      },
    })),
  );
  const homes = await Property.find({
    _id: { $in: created.map((h) => h._id) },
  }).sort({ _id: 1 });
  const favs = [ana, luis, ...people];
  if (!anchor)
    await User.bulkWrite(
      favs.map((u, i) => ({
        updateOne: {
          filter: { _id: u._id },
          update: {
            $addToSet: {
              favorites: {
                $each: items(5)
                  .map((j) => homes[(7 * i + 11 * j + 1) % homes.length])
                  .filter((h) => h.ownerId !== u.id)
                  .map((h) => h.id),
              },
            },
          },
        },
      })),
    );
  const stays = [],
    reviews = [];
  for (const [i, h] of homes.entries()) {
    for (const j of items(20)) {
      const key = i * 20 + j;
      const startOffset = (j - 10) * 10 + ((i * 13 + j * 7) % 4);
      const duration = 2 + ((i * 7 + j * 11) % 6);
      const start = date(startOffset),
        end = date(startOffset + duration);
      const status =
        j === 7 && i % 2
          ? "expired"
          : (j === 8 && i % 3 === 0) || j === 15
            ? "cancelled"
            : j === 13 || (j === 5 && i % 3 === 0)
              ? "blocked"
              : "confirmed";
      const guest =
        (i === 1 && j === 3) ||
        (i === 2 && j === 11) ||
        (i === 3 && j === 15) ||
        (i === 4 && j === 7)
          ? ana
          : guests[(i + 17 * j) % guests.length];
      const policy = key % 3 === 2 ? undefined : policies[key % 3];
      const insurancePrice = policy?.price ?? 0;
      const booked = status === "confirmed" || status === "blocked";
      const createdAt = new Date(
        Math.min(Date.parse(start) - 14 * dayMs, origin - 2 * dayMs),
      );
      stays.push({
        _id: oid(3, key),
        propertyId: h.id,
        name: h.name,
        userId: status === "blocked" ? h.ownerId : guest.id,
        start,
        end,
        status,
        createdAt,
        updatedAt: createdAt,
        reminded: true,
        ...(booked ? { occupied: nightList(start, end) } : {}),
        ...(status === "blocked"
          ? {}
          : {
              guests: 1 + (key % h.capacity!),
              insuranceId: policy?.id,
              insurancePrice,
              total:
                quote(
                  {
                    price: h.price!,
                    seasons: h.seasons as Parameters<
                      typeof quote
                    >[0]["seasons"],
                    weeklyDiscount: h.weeklyDiscount,
                  },
                  start,
                  end,
                ).total + insurancePrice,
            }),
      });
      if (status === "confirmed" && j < 10 && j < 5 + (i % 6) && i % 19 !== 0) {
        const rating = [5, 4, 5, 5, 3, 4, 5, 4, 5, 5, 4][(i * 7 + j * 3) % 11];
        const choices = notes[rating - 3];
        const when = new Date(Date.parse(end) + dayMs);
        reviews.push({
          _id: oid(4, key),
          userId: guest.id,
          propertyId: h.id,
          author: guest.name,
          rating,
          comment: choices[(i + j) % choices.length],
          createdAt: when,
          updatedAt: when,
        });
      }
    }
  }
  await Stay.bulkWrite(
    stays.map((s) => ({
      updateOne: {
        filter: { _id: s._id },
        update: { $setOnInsert: s },
        upsert: true,
        timestamps: false,
      },
    })),
  );
  await Review.bulkWrite(
    reviews.map((r) => ({
      updateOne: {
        filter: { userId: r.userId, propertyId: r.propertyId },
        update: { $setOnInsert: r },
        upsert: true,
        timestamps: false,
      },
    })),
  );
  console.log({
    database: mongoose.connection.name,
    port: mongoose.connection.port,
    properties: await Property.countDocuments(),
    users: await User.countDocuments(),
    stays: await Stay.countDocuments(),
    reviews: await Review.countDocuments(),
  });
}
try {
  await run();
} finally {
  await mongoose.disconnect();
}
