import React, { useEffect, useState } from "react";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import {
  Image,
  View,
  Pressable,
  Platform,
  useWindowDimensions,
} from "react-native";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  type Property,
  type Stay,
  type Review,
  nights,
  today,
} from "@cro/shared";
import { send, cache } from "./client";
import { Panel, Row, Txt, Field, Btn, Feedback, useUI } from "./ui";
import Feather from "@expo/vector-icons/Feather";
import { Receipt } from "./receipt";
import { recordView } from "./discover";
import { Empty } from "./motion";
import { fmt } from "./Calendar";
import { amenityInfo, PlaceMap, ShareBtn } from "./place";
import { Favorite, Stats } from "./catalog";
import { HomePhoto, tripPhoto } from "./HomePhoto";
function Reviews({ id }: { id: string }) {
  const { token, t, login, c, notify } = useUI();
  const [rating, rate] = useState(5);
  const [comment, type] = useState("");
  const url = "/properties/" + id + "/reviews";
  const reviews = useQuery({
    queryKey: [url],
    queryFn: () => send<Review[]>(url),
  });
  const action = useMutation({
    mutationFn: () => send(url, "PUT", { comment, rating }),
    onSuccess: () => {
      type("");
      reviews.refetch();
      notify(t("Reseña guardada", "Review saved"));
      for (const key of ["homes", "home", "saved", "my-reviews"])
        cache.invalidateQueries({ queryKey: [key] });
    },
  });
  return (
    <Panel>
      <Txt bold size={20}>
        {t("Reseñas", "Reviews")}
      </Txt>
      <Feedback
        error={reviews.error || action.error}
        pending={reviews.isPending}
      />
      {reviews.data?.map((r) => (
        <View key={r._id}>
          <Txt bold>
            {r.author} ·{" "}
            <Txt bold style={{ color: c.star }}>
              ★ {r.rating}/5
            </Txt>
          </Txt>
          <Txt muted>{r.comment}</Txt>
        </View>
      ))}
      {token ? (
        <>
          <Row style={{ gap: 0 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={n + t(" de 5 estrellas", " out of 5 stars")}
                accessibilityState={{ selected: rating === n }}
                key={n}
                onPress={() => rate(n)}
                style={{
                  width: 42,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <FontAwesome
                  name={n <= rating ? "star" : "star-o"}
                  color={n <= rating ? c.star : c.muted}
                  size={24}
                />
              </Pressable>
            ))}
          </Row>
          <Row>
            <Field
              label={t("Tu reseña", "Your review")}
              value={comment}
              maxLength={600}
              onChangeText={type}
            />
          </Row>
          <Txt muted size={13}>
            {t(
              "Disponible después de una estadía confirmada y finalizada.",
              "Available after a completed confirmed stay.",
            )}
          </Txt>
          <Btn
            label={t("Guardar reseña", "Save review")}
            disabled={comment.trim().length < 2 || action.isPending}
            onPress={() => action.mutate()}
          />
        </>
      ) : (
        <Btn
          label={t("Ingresar para opinar", "Sign in to review")}
          onPress={login}
        />
      )}
    </Panel>
  );
}
export function Details({ id }: { id: string }) {
  const { t, c, both, push } = useUI();
  const wide = useWindowDimensions().width > 870;
  const item = useQuery({
    queryKey: ["home", id],
    queryFn: () => send<Property>("/properties/" + id),
  });
  const p = item.data;
  useEffect(() => {
    if (p) recordView(p._id);
    if (p && Platform.OS === "web")
      document.title = p.name + " · CroAlquileres";
  }, [p]);
  if (!p) return <Feedback pending={item.isPending} error={item.error} />;
  const features = (p.amenities ?? []).map((key) => amenityInfo[key]);
  const illustrative = !p.photos?.length;
  const baths = p.baths ?? Math.ceil(p.rooms / 2);
  return (
    <>
      <View style={{ flexDirection: wide ? "row" : "column", gap: 18 }}>
        <View style={wide ? { flex: 1.22 } : undefined}>
          <HomePhoto item={p} large>
            <Favorite id={id} />
          </HomePhoto>
        </View>
        <View style={{ flex: wide ? 1 : undefined, gap: 12 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Txt bold size={27}>
              {p.name}
            </Txt>
            <Stats item={p} />
          </Row>
          <Row>
            <Feather name="map-pin" size={17} color={c.accent} />
            <Txt>
              {[...new Set([p.district, p.canton, p.province])].join(", ")}
            </Txt>
          </Row>
          <Txt muted>
            {p.capacity} {t("huéspedes", "guests")} · {p.rooms}{" "}
            {p.rooms === 1
              ? t("habitación", "room")
              : t("habitaciones", "rooms")}{" "}
            · {baths} {baths === 1 ? t("baño", "bath") : t("baños", "baths")}
          </Txt>
          <Row>
            <ShareBtn item={p} />
            {p.contactable && (
              <Btn
                small
                icon="message-circle"
                label={t("Contactar al anfitrión", "Message host")}
                onPress={() => push("/mensajes/nuevo/" + id)}
              />
            )}
          </Row>
          <Txt>
            {p.description ||
              [
                t(
                  "Un espacio para volver de la playa, cocinar y descansar en familia.",
                  "A place to cook and unwind with family after the beach.",
                ),
                t(
                  "Disfrutá del aire fresco y un café en la terraza después de una caminata.",
                  "Enjoy fresh air and coffee on the terrace after a hike.",
                ),
                t(
                  "Compartí una estadía en grupo con espacio para reunirse y habitaciones privadas.",
                  "Enjoy a group stay with shared living spaces and private bedrooms.",
                ),
              ][p.scene ?? 0]}
          </Txt>
          {features.length > 0 && (
            <Txt bold size={19}>
              {t("Servicios", "Amenities")}
            </Txt>
          )}
          <Row>
            {features.map(([icon, es, en]) => (
              <Row
                key={icon}
                style={{
                  padding: 9,
                  backgroundColor: c.panel,
                  borderRadius: 14,
                }}
              >
                <Feather name={icon} color={c.accent} size={17} />
                <Txt size={14}>{t(es, en)}</Txt>
              </Row>
            ))}
          </Row>
          {illustrative && (
            <Txt muted size={12}>
              {t(
                "Alojamiento ficticio. Fotos y servicios ilustrativos.",
                "Fictional rental. Photos and amenities are illustrative.",
              )}
            </Txt>
          )}
        </View>
      </View>
      <Panel>
        <Txt bold size={20}>
          {t("Antes de reservar", "Before you book")}
        </Txt>
        <Txt>
          {t("Entrada desde las", "Check-in from")} {p.checkIn ?? "15:00"} ·{" "}
          {t("Salida hasta las", "Check-out by")} {p.checkOut ?? "11:00"}
        </Txt>
        {!!p.rules && <Txt>{p.rules}</Txt>}
        {p.seasons
          ?.filter((s) => s.end > today())
          .map((s) => (
            <Txt key={s.start}>
              {s.name}: {fmt(s.start)} – {fmt(s.end)} · {both(s.price)}{" "}
              {t("por noche", "per night")}
            </Txt>
          ))}
        {!!p.weeklyDiscount && (
          <Txt bold style={{ color: c.success }}>
            {p.weeklyDiscount}%{" "}
            {t("de descuento desde 7 noches", "off stays of 7 nights or more")}
          </Txt>
        )}
        {p.location && <PlaceMap location={p.location} />}
      </Panel>
      <Reviews id={id} />
    </>
  );
}
export function Trips() {
  const { t, open, c, home, notify, both } = useUI();
  const list = useQuery({
    queryKey: ["reservations"],
    queryFn: () => send<Stay[]>("/reservations"),
    refetchInterval: 15000,
  });
  const action = useMutation({
    mutationFn: (path: string) => send("/reservations/" + path, "POST"),
    onSuccess: (_, path) =>
      notify(
        path.endsWith("cancel")
          ? t("Reserva cancelada", "Booking cancelled")
          : t("Reserva confirmada", "Booking confirmed"),
      ),
    onSettled: () => {
      list.refetch();
      ask("");
      for (const key of ["calendar", "homes", "host", "inbox"])
        cache.invalidateQueries({ queryKey: [key] });
    },
  });
  const [chosen, choose] = useState<number>();
  const [cancel, ask] = useState("");
  const now = today();
  const groups: Stay[][] = [[], [], []];
  for (const stay of list.data ?? []) {
    const i =
      stay.status === "cancelled" || stay.status === "expired"
        ? 2
        : stay.end <= now
          ? 1
          : 0;
    groups[i].push(stay);
  }
  groups.forEach((g, i) =>
    g.sort((a, b) =>
      i ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start),
    ),
  );
  const active =
    chosen ??
    Math.max(
      0,
      groups.findIndex((g) => g.length),
    );
  const names = [
    t("Actuales y próximos", "Current & upcoming"),
    t("Pasados", "Past"),
    t("Cancelados y vencidos", "Cancelled & expired"),
  ];
  const statusColor = {
    pending: c.pending,
    confirmed: c.success,
    cancelled: c.danger,
    expired: c.muted,
  };
  const statusIcon = {
    pending: "clock-o",
    confirmed: "check-circle",
    cancelled: "times-circle",
    expired: "hourglass-end",
  } as const;
  const labels = {
    pending: t("Pendiente", "Pending"),
    confirmed: t("Confirmada", "Confirmed"),
    cancelled: t("Cancelada", "Cancelled"),
    expired: t("Vencida", "Expired"),
  };
  return (
    <>
      <Txt bold size={30}>
        {t("Mis viajes", "My trips")}
      </Txt>
      <Feedback
        error={list.error || action.error}
        pending={list.isPending || action.isPending}
      />
      {list.data?.length === 0 && (
        <Empty
          icon="calendar"
          title={t("Todavía no hay reservas", "No trips yet")}
          body={t(
            "Tus próximas estadías aparecerán aquí.",
            "Upcoming stays will appear here.",
          )}
          label={t("Explorar", "Explore")}
          onPress={home}
        />
      )}
      {!!list.data?.length && (
        <Row style={{ gap: 6 }}>
          {groups.map((group, i) => (
            <Btn
              key={i}
              small
              active={active === i}
              label={
                [
                  t("Próximos", "Upcoming"),
                  t("Pasados", "Past"),
                  t("Inactivos", "Inactive"),
                ][i] +
                " · " +
                group.length
              }
              onPress={() => {
                choose(i);
                ask("");
              }}
            />
          ))}
        </Row>
      )}
      {!!list.data?.length && (
        <Txt muted size={14}>
          {names[active]}
        </Txt>
      )}
      {!!list.data?.length && !groups[active].length && (
        <Empty
          icon="calendar"
          title={t("Sin viajes en esta sección", "No trips in this section")}
          body={t(
            "Podés revisar tus otras reservas o buscar alojamiento.",
            "Check your other trips or browse homes.",
          )}
          label={t("Explorar", "Explore")}
          onPress={home}
        />
      )}
      {groups[active].map((s) => {
        const photo = tripPhoto(s.preview?.cover, s.preview?.gallery);
        const n = nights(s.start, s.end);
        const status =
          s.status === "confirmed"
            ? active === 1
              ? t("Finalizada", "Completed")
              : s.start <= now
                ? t("En curso", "In progress")
                : labels.confirmed
            : labels[s.status];
        return (
          <Panel key={s._id}>
            <Row style={{ flexWrap: "nowrap", gap: 14 }}>
              {photo ? (
                <Image
                  source={photo}
                  style={{ height: 80, width: 84, borderRadius: 15 }}
                />
              ) : (
                <View
                  style={{
                    height: 70,
                    width: 70,
                    backgroundColor: c.tint,
                    borderRadius: 16,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Feather name="home" color={c.accent} size={28} />
                </View>
              )}
              <View style={{ flex: 1, gap: 3 }}>
                <Txt bold size={19}>
                  {s.name}
                </Txt>
                {s.preview?.district && (
                  <Txt muted size={13}>
                    {s.preview.district}, {s.preview.province}
                  </Txt>
                )}
                <Row style={{ gap: 6 }}>
                  <FontAwesome
                    name={statusIcon[s.status]}
                    size={16}
                    color={statusColor[s.status]}
                  />
                  <Txt bold style={{ color: statusColor[s.status] }}>
                    {status}
                  </Txt>
                </Row>
              </View>
            </Row>
            <Row
              style={{
                padding: 12,
                borderRadius: 14,
                backgroundColor: c.input,
                justifyContent: "space-between",
                gap: 4,
              }}
            >
              <View>
                <Txt muted size={12}>
                  {t("Entrada", "Arrival")}
                </Txt>
                <Txt size={14} bold>
                  {fmt(s.start)}
                </Txt>
              </View>
              <Feather name="arrow-right" size={17} color={c.accent} />
              <View>
                <Txt muted size={12}>
                  {t("Salida", "Departure")}
                </Txt>
                <Txt size={14} bold>
                  {fmt(s.end)}
                </Txt>
              </View>
            </Row>
            <Row style={{ justifyContent: "space-between" }}>
              <Txt size={14}>
                {n} {n === 1 ? t("noche", "night") : t("noches", "nights")} ·{" "}
                {s.guests}{" "}
                {s.guests === 1
                  ? t("huésped", "guest")
                  : t("huéspedes", "guests")}
              </Txt>
              <Txt bold>{both(s.total)}</Txt>
            </Row>
            {s.status === "pending" && (
              <Txt muted>
                {t("Sin cobros reales. Vence", "No real charges. Expires")}{" "}
                {new Date(s.expiresAt).toLocaleTimeString()}
              </Txt>
            )}
            <Row>
              {s.status === "pending" && (
                <Btn
                  primary
                  disabled={action.isPending}
                  label={t(
                    "Simular pago y confirmar",
                    "Simulate payment and confirm",
                  )}
                  onPress={() => action.mutate(s._id + "/confirm")}
                />
              )}
              {["pending", "confirmed"].includes(s.status) &&
                s.start >= today() &&
                cancel !== s._id && (
                  <Btn
                    disabled={action.isPending}
                    destructive
                    label={t("Cancelar reserva", "Cancel stay")}
                    onPress={() => ask(s._id)}
                  />
                )}
              {cancel === s._id && (
                <View style={{ gap: 10 }}>
                  <Txt bold>
                    {t(
                      "¿Cancelar la reserva y liberar estas fechas?",
                      "Cancel and release these dates?",
                    )}
                  </Txt>
                  <Row>
                    <Btn
                      small
                      label={t("Conservar", "Keep trip")}
                      onPress={() => ask("")}
                    />
                    <Btn
                      small
                      destructive
                      disabled={action.isPending}
                      label={t("Sí, cancelar", "Yes, cancel")}
                      onPress={() => action.mutate(s._id + "/cancel")}
                    />
                  </Row>
                </View>
              )}
              {s.status === "confirmed" && <Receipt id={s._id} />}
              {s.preview && (
                <Btn
                  small
                  icon="home"
                  label={t("Ver alojamiento", "View home")}
                  onPress={() => open(s.propertyId)}
                />
              )}
            </Row>
          </Panel>
        );
      })}
    </>
  );
}
