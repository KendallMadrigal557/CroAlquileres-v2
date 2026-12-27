import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { id, nights } from "@cro/shared";
import { perAccount } from "../security";
import { Stay, Insurance } from "../db";
import { api, auth, Problem } from "../http";

api.get("/reservations/:id/receipt", auth, perAccount(15), async (req, res) => {
  const stay = await Stay.findOne({
    _id: id.parse(req.params.id),
    userId: res.locals.uid,
    status: "confirmed",
  });
  if (!stay) throw new Problem(404, "NOT_FOUND");
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([540, 650]),
    regular = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const violet = rgb(0.36, 0.31, 0.78),
    dark = rgb(0.11, 0.1, 0.19),
    white = rgb(1, 1, 1);
  function draw(
    value: string,
    x: number,
    y: number,
    size = 13,
    strong = false,
    color = dark,
    width = 450,
  ) {
    const font = strong ? bold : regular;
    const clean = Array.from(value.normalize("NFC"))
      .map((ch) =>
        font.getCharacterSet().includes(ch.codePointAt(0)!) ? ch : "?",
      )
      .join("");
    page.drawText(clean, {
      x,
      y,
      font,
      size: Math.min(size, width / font.widthOfTextAtSize(clean, 1)),
      color,
    });
  }
  page.drawRectangle({ x: 0, y: 536, width: 540, height: 114, color: violet });
  draw("CroAlquileres", 40, 597, 26, true, white);
  draw("Comprobante de reserva confirmada", 40, 561, 16, false, white);
  draw(stay.name, 40, 487, 21, true);
  draw("Reserva   " + stay.id, 40, 458, 11);
  const insurance =
    stay.insurancePrice ??
    (stay.insuranceId
      ? (await Insurance.findById(stay.insuranceId))?.price
      : 0) ??
    0;
  const rows = [
    ["Huésped", res.locals.user.name],
    ["Entrada", stay.start],
    ["Salida", stay.end],
    ["Noches", String(nights(stay.start, stay.end))],
    ["Personas", String(stay.guests)],
    ["Alojamiento", "USD " + ((stay.total ?? 0) - insurance)],
    ["Seguro", "USD " + insurance],
  ];
  rows.forEach(([k, v], i) => {
    draw(k, 40, 407 - i * 36, 13, true);
    draw(v, 183, 407 - i * 36, 13, false, dark, 315);
  });
  page.drawLine({
    start: { x: 40, y: 157 },
    end: { x: 500, y: 157 },
    color: violet,
  });
  draw("Total simulado", 40, 125, 17, true, violet);
  draw("USD " + stay.total, 340, 125, 17, true, violet);
  draw("Proyecto académico. Sin cobro real ni validez fiscal.", 40, 50, 11);
  res
    .attachment("CroAlquileres-" + stay.id + ".pdf")
    .type("application/pdf")
    .send(Buffer.from(await pdf.save()));
});
