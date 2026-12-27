import React, { useState } from "react";
import { View } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { quote, type Policy, type Property, type Stay } from "@cro/shared";
import { Calendar, fmt } from "./Calendar";
import { cache, send } from "./client";
import { Btn, Txt, Panel, Row, Feedback, useUI } from "./ui";
import { Counter, type Filter } from "./filters";
import { Empty, Fade } from "./motion";
function useHome(id: string) {
  return useQuery({
    queryKey: ["home", id],
    queryFn: () => send<Property>("/properties/" + id),
  });
}
export function BookBar({ id }: { id: string }) {
  const { book, c, t, token, money } = useUI();
  const { data: p } = useHome(id);
  if (!p) return null;
  return (
    <Row
      style={{
        width: "100%",
        maxWidth: 1074,
        alignSelf: "center",
        justifyContent: "space-between",
        backgroundColor: c.panel,
        padding: 12,
        borderRadius: 22,
      }}
    >
      <View>
        <Txt bold size={20}>
          {money(p.price)}
        </Txt>
        <Txt muted size={13}>
          {t("por noche", "per night")}
        </Txt>
      </View>
      <Btn
        icon="calendar"
        primary
        label={
          token
            ? t("Reservar", "Book")
            : t("Ingresá para reservar", "Sign in to book")
        }
        onPress={book}
      />
    </Row>
  );
}
export function Booking({ id }: { id: string }) {
  const { t, c, trips, top, notify, both } = useUI();
  // Keep the search when the guest signs in from a listing.
  const search = cache.getQueryData<Filter>(["search"]);
  const home = useHome(id);
  const p = home.data;
  const [step, go] = useState(0);
  const [start, from] = useState(search?.end ? search.start : "");
  const [end, to] = useState(search?.end ?? "");
  const [requested, count] = useState(search?.guests || 1);
  const guests = Math.min(requested, p?.capacity ?? requested);
  const [policy, select] = useState<Policy>();
  const [held, hold] = useState<Stay>();
  const [done, finish] = useState(false);
  const url = "/properties/" + id;
  const policies = useQuery({
    queryKey: ["insurance"],
    queryFn: () => send<Policy[]>("/insurance"),
  });
  const price = quote(p ?? { price: 0 }, start, end);
  const n = price.nights;
  const total = price.total + (policy?.price || 0);
  function change(i: number) {
    go(i);
    top();
  }
  const action = useMutation({
    mutationFn: async () => {
      if (step === 0) {
        const check = await send<{ available: boolean }>(
          url + "/availability",
          "GET",
          undefined,
          { start, end },
        );
        if (!check.available) {
          from("");
          to("");
          cache.invalidateQueries({ queryKey: ["calendar"] });
          notify(
            t("Esas noches ya están ocupadas", "Those nights are now booked"),
          );
          return;
        }
        change(1);
        return;
      }
      if (step === 1) {
        change(2);
        return;
      }
      const stay = await send<Stay>("/reservations", "POST", {
        propertyId: id,
        start,
        end,
        guests,
        insuranceId: policy?._id,
      });
      hold(stay);
      if (stay.total !== total) return;
      await send("/reservations/" + stay._id + "/confirm", "POST");
      finish(true);
      top();
    },
    onSettled: () => {
      if (step === 2) {
        for (const key of [
          "reservations",
          "calendar",
          "homes",
          "host",
          "inbox",
        ])
          cache.invalidateQueries({ queryKey: [key] });
      }
    },
  });
  if (!p) return <Feedback pending={home.isPending} error={home.error} />;
  if (done)
    return (
      <Empty
        icon="check-circle"
        title={t("¡Reserva confirmada!", "Booking confirmed!")}
        body={
          p.name +
          " · " +
          fmt(start) +
          " – " +
          fmt(end) +
          " · " +
          both(total) +
          " · " +
          t("Pago simulado", "Simulated payment")
        }
        label={t("Ver mis viajes", "View my trips")}
        onPress={trips}
      />
    );
  const labels = [
    t("Fechas", "Dates"),
    t("Seguro", "Insurance"),
    t("Resumen", "Review"),
  ];
  const pending = action.isPending;
  return (
    <>
      <Txt bold size={24}>
        {p.name}
      </Txt>
      <Row>
        {labels.map((l, i) => (
          <View
            key={l}
            style={{
              flex: 1,
              borderTopWidth: 4,
              borderColor: i <= step ? c.accent : c.edge,
              paddingTop: 6,
            }}
          >
            <Txt bold muted={i !== step} size={14}>
              {i + 1}. {l}
            </Txt>
          </View>
        ))}
      </Row>
      <Fade key={step}>
        {step === 0 ? (
          <Panel>
            <Calendar
              id={id}
              start={start}
              end={end}
              disabled={pending}
              onChange={(a, b) => {
                action.reset();
                from(a);
                to(b);
              }}
            />
            <Txt muted size={13}>
              {end
                ? n +
                  (n === 1
                    ? t(" noche · ", " night · ")
                    : t(" noches · ", " nights · ")) +
                  both(price.total)
                : start
                  ? t(
                      "Elegí la salida. Máximo 30 noches consecutivas disponibles.",
                      "Choose checkout. Up to 30 available nights in a row.",
                    )
                  : t(
                      "Elegí la entrada. Los días tachados no están disponibles.",
                      "Choose arrival. Crossed out dates are unavailable.",
                    )}
            </Txt>
            {requested > p.capacity && (
              <Txt muted>
                {t(
                  "Ajustamos el grupo al máximo permitido de ",
                  "Group size adjusted to this home's limit of ",
                ) +
                  p.capacity +
                  "."}
              </Txt>
            )}
            <Counter
              label={t("Huéspedes", "Guests")}
              min={1}
              value={guests}
              max={p.capacity}
              set={count}
            />
          </Panel>
        ) : step === 1 ? (
          <Panel>
            <Txt bold size={21}>
              {t("Seguro opcional", "Optional insurance")}
            </Txt>
            <Txt muted>
              {t(
                "Costo único por estadía. Coberturas de ejemplo sin validez real.",
                "One charge per stay. Illustrative coverage only.",
              )}
            </Txt>
            <Btn
              active={!policy}
              label={t("Sin seguro · $0", "No insurance · $0")}
              onPress={() => select(undefined)}
            />
            {policies.data?.map((x) => (
              <View key={x._id} style={{ gap: 6 }}>
                <Btn
                  active={policy?._id === x._id}
                  label={x.name + " · " + both(x.price)}
                  onPress={() => select(x)}
                />
                <Txt muted>
                  {x.name === "Plus"
                    ? t(
                        "Asistencia y daños accidentales",
                        "Assistance and accidental damage",
                      )
                    : t("Asistencia durante el viaje", "Travel assistance")}
                </Txt>
              </View>
            ))}
            <Feedback error={policies.error} pending={policies.isPending} />
          </Panel>
        ) : (
          <Panel>
            <Txt bold size={21}>
              {t("Revisá tu reserva", "Review your booking")}
            </Txt>
            <Txt>
              {fmt(start)} – {fmt(end)} · {guests}{" "}
              {guests === 1 ? t("huésped", "guest") : t("huéspedes", "guests")}
            </Txt>
            <Row style={{ justifyContent: "space-between" }}>
              <Txt>
                {n} {n === 1 ? t("noche", "night") : t("noches", "nights")}
                {price.subtotal === p.price * n
                  ? " × $" + p.price
                  : t(" con precio de temporada", " at seasonal prices")}
              </Txt>
              <Txt>${price.subtotal}</Txt>
            </Row>
            {price.discount > 0 && (
              <Row style={{ justifyContent: "space-between" }}>
                <Txt>
                  {t("Descuento semanal", "Weekly discount")} ·{" "}
                  {p.weeklyDiscount}%
                </Txt>
                <Txt>−${price.discount}</Txt>
              </Row>
            )}
            <Row style={{ justifyContent: "space-between" }}>
              <Txt>{policy?.name || t("Sin seguro", "No insurance")}</Txt>
              <Txt>${policy?.price || 0}</Txt>
            </Row>
            <Txt bold size={22}>
              Total · {both(total)}
            </Txt>
            <Txt muted>
              {t(
                "Pago simulado. No se hará ningún cobro.",
                "Simulated payment. You will not be charged.",
              )}
            </Txt>
          </Panel>
        )}
        <Feedback error={action.error} />
        {held && !pending ? (
          <>
            <Txt>
              {held.total !== total
                ? t("El precio cambió a ", "The price changed to ") +
                  both(held.total) +
                  t(
                    ". Revisá el nuevo total en Mis viajes antes de confirmar.",
                    ". Check the new total in My trips before confirming.",
                  )
                : t(
                    "Revisá la reserva en Mis viajes antes de volver a intentar.",
                    "Check My trips before retrying.",
                  )}
            </Txt>
            <Btn primary label={t("Mis viajes", "My trips")} onPress={trips} />
          </>
        ) : (
          <>
            <Btn
              primary
              loading={pending}
              disabled={pending || (!step && !end)}
              label={
                step === 2
                  ? t("Confirmar reserva", "Confirm booking")
                  : t("Continuar", "Continue")
              }
              onPress={() => action.mutate()}
            />
            {step > 0 && (
              <Btn
                disabled={pending}
                label={t("Anterior", "Previous")}
                onPress={() => {
                  action.reset();
                  change(step - 1);
                }}
              />
            )}
          </>
        )}
      </Fade>
    </>
  );
}
