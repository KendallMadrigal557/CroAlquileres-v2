import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import { config } from "./config";
import { Property, Stay, User } from "./db";
import { failure, info } from "./log";
import { dayMs, today } from "@cro/shared";
type Mail = { to: string; subject: string; text: string };
export const mailer = (url: string, production: boolean) =>
  nodemailer.createTransport(
    {
      url,
      connectionTimeout: 10000,
      socketTimeout: 15000,
      // Password links must never travel in plain text.
      requireTLS: production,
    },
    { from: config.MAIL_FROM },
  );
const smtp = config.SMTP_URL
  ? mailer(config.SMTP_URL, config.NODE_ENV === "production")
  : null;
// Filled only by the test suite.
export const outbox: Mail[] = [];
async function deliver(kind: string, mail: Mail) {
  if (config.NODE_ENV === "test") outbox.push(mail);
  else if (smtp && !mail.to.toLowerCase().endsWith("@demo.test"))
    await smtp.sendMail(mail);
  else if (config.NODE_ENV === "development") {
    // Without SMTP, development mail can be read from this ignored folder.
    await mkdir(".local/secure/mail", { recursive: true });
    await writeFile(
      ".local/secure/mail/" +
        Date.now() +
        "-" +
        kind +
        "-" +
        randomUUID() +
        ".txt",
      `Para: ${mail.to}\nAsunto: ${mail.subject}\n\n${mail.text}\n`,
    );
  } else {
    info("mail_not_configured", { kind });
    return;
  }
  info("mail_sent", { kind });
}
// Mail must never make a booking or a sign-in fail.
export const background = (kind: string, work: () => Promise<unknown>) => {
  work().catch((err) => failure("mail_failed", err, { kind }));
};
const page = (path: string) => config.PUBLIC_URL.replace(/\/+$/, "") + path;
const demo = "\n\nProyecto de demostración. No se hizo ningún cobro.";
type Booked = {
  userId: string;
  propertyId: string;
  name: string;
  start: string;
  end: string;
  total?: number | null;
};
const summary = (s: Booked) =>
  `${s.name}\nEntrada: ${s.start}\nSalida: ${s.end}\nTotal: USD ${s.total}`;
export async function notifyBooking(
  stay: Booked,
  event: "confirmed" | "cancelled",
) {
  const [guest, home] = await Promise.all([
    User.findById(stay.userId),
    Property.findById(stay.propertyId),
  ]);
  const owner = home?.ownerId && (await User.findById(home.ownerId));
  const done = event === "confirmed" ? "confirmada" : "cancelada";
  await Promise.all([
    guest &&
      deliver("booking_" + event, {
        to: guest.email,
        subject: "Reserva " + done + ": " + stay.name,
        text: `Hola, ${guest.name}:\n\nTu reserva fue ${done}.\n\n${summary(stay)}\n\nTus viajes: ${page("/viajes")}${demo}`,
      }),
    owner &&
      deliver("host_" + event, {
        to: owner.email,
        subject: "Reserva " + done + " en " + stay.name,
        text: `Hola, ${owner.name}:\n\nUna reserva en tu alojamiento fue ${done}.\n\n${summary(stay)}\n\nTu calendario: ${page("/anfitrion/" + stay.propertyId)}${demo}`,
      }),
  ]);
}
export async function sendReset(
  user: { name: string; email: string },
  token: string,
) {
  // The token travels after # so servers and proxies never log it.
  await deliver("password_reset", {
    to: user.email,
    subject: "Restablecé tu contraseña de CroAlquileres",
    text: `Hola, ${user.name}:\n\nUsá este enlace para elegir una contraseña nueva. Vence en 30 minutos.\n\n${page("/restablecer#" + token)}\n\nSi no lo pediste, ignorá este mensaje.`,
  });
}
// Sends one reminder the day before arrival.
export async function remind() {
  const tomorrow = new Date(Date.parse(today()) + dayMs)
    .toISOString()
    .slice(0, 10);
  for (;;) {
    // Claiming each stay first prevents duplicate reminders.
    const stay = await Stay.findOneAndUpdate(
      { status: "confirmed", start: tomorrow, reminded: { $ne: true } },
      { $set: { reminded: true } },
    );
    if (!stay) return;
    try {
      const [guest, home] = await Promise.all([
        User.findById(stay.userId),
        Property.findById(stay.propertyId),
      ]);
      if (guest)
        await deliver("reminder", {
          to: guest.email,
          subject: "Mañana llegás a " + stay.name,
          text: `Hola, ${guest.name}:\n\nTu estadía empieza mañana.\n\n${summary(stay)}\nHora de entrada: ${home?.checkIn ?? "consultar"}\n\nTus viajes: ${page("/viajes")}${demo}`,
        });
    } catch (err) {
      failure("reminder_failed", err);
    }
  }
}
