import React, { useState } from "react";
import { Image, Pressable, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  amenities,
  listing,
  MAX_PHOTOS,
  provinces,
  type Amenity,
  type HostProperty,
  type HostStay,
  type HostMonth,
  today,
  type Season,
} from "@cro/shared";
import { Calendar, fmt } from "./Calendar";
import { cache, photoUrl, send } from "./client";
import { LocationSelect } from "./LocationSelect";
import { Empty } from "./motion";
import { amenityInfo } from "./place";
import { homePath } from "./route";
import { Btn, Feedback, Field, Panel, Row, Txt, useUI } from "./ui";
const refresh = () => {
  for (const key of ["host", "homes", "home", "saved", "locations", "calendar"])
    cache.invalidateQueries({ queryKey: [key] });
};
function Dashboard({ homes }: { homes: HostProperty[] }) {
  const { t, c, money } = useUI();
  const [offset, move] = useState(0);
  const month = new Date(today().slice(0, 7) + "-01");
  month.setUTCMonth(month.getUTCMonth() + offset);
  const key = month.toISOString().slice(0, 7);
  const report = useQuery({
    queryKey: ["host", "summary", key],
    queryFn: () =>
      send<HostMonth[]>("/host/summary", "GET", undefined, { month: key }),
    staleTime: 0,
    refetchInterval: 60000,
  });
  const rows = report.data ?? [];
  const sum = (key: keyof Omit<HostMonth, "propertyId">) =>
    rows.reduce((n, r) => n + r[key], 0);
  const percent = (used: number, total: number) =>
    total ? Math.round((100 * used) / total) + "%" : "—";
  return (
    <Panel>
      <Row style={{ justifyContent: "space-between" }}>
        <Btn
          hide
          small
          icon="chevron-left"
          label={t("Mes anterior", "Previous month")}
          disabled={key === "2000-01"}
          onPress={() => move(offset - 1)}
        />
        <Txt bold size={17}>
          {month.toLocaleDateString(t("es-CR", "en-US"), {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })}
        </Txt>
        <Btn
          hide
          small
          icon="chevron-right"
          label={t("Mes siguiente", "Next month")}
          disabled={key === "2099-12"}
          onPress={() => move(offset + 1)}
        />
      </Row>
      <Feedback error={report.error} pending={report.isPending} />
      {report.isError && (
        <Btn
          label={t("Reintentar", "Retry")}
          onPress={() => report.refetch()}
        />
      )}
      {report.data && (
        <>
          <Row style={{ alignItems: "stretch" }}>
            {[
              [
                t("Ocupación", "Occupancy"),
                percent(sum("booked"), sum("available")),
                sum("booked") +
                  " / " +
                  sum("available") +
                  t(" noches", " nights"),
              ],
              [
                t("Ingresos", "Revenue"),
                money(sum("revenue")),
                t("Entradas", "Arrivals") + " · " + sum("arrivals"),
              ],
            ].map(([label, value, detail]) => (
              <View
                key={label}
                style={{
                  flex: 1,
                  minWidth: 115,
                  gap: 4,
                  padding: 12,
                  borderRadius: 16,
                  backgroundColor: c.tint,
                }}
              >
                <Txt bold size={14}>
                  {label}
                </Txt>
                <Txt
                  bold
                  size={23}
                  style={{ color: c.accent }}
                  adjustsFontSizeToFit
                >
                  {value}
                </Txt>
                <Txt muted size={12}>
                  {detail}
                </Txt>
              </View>
            ))}
          </Row>
          {homes.map((h) => {
            const r = rows.find((x) => x.propertyId === h._id);
            if (!r) return null;
            return (
              <View key={h._id} style={{ gap: 6 }}>
                <Row style={{ justifyContent: "space-between" }}>
                  <Txt bold>{h.name}</Txt>
                  <Txt>
                    {percent(r.booked, r.available)} · {money(r.revenue)}
                  </Txt>
                </Row>
                <View
                  style={{
                    backgroundColor: c.edge,
                    height: 7,
                    borderRadius: 5,
                    overflow: "hidden",
                    flexDirection: "row",
                  }}
                >
                  <View
                    style={{ backgroundColor: c.primary, flex: r.booked }}
                  />
                  <View style={{ flex: r.available - r.booked }} />
                </View>
                <Txt muted size={13}>
                  {r.booked} / {r.available} {t("noches", "nights")} ·{" "}
                  {t("Bloqueadas", "Blocked")} {r.blocked}
                </Txt>
              </View>
            );
          })}
          <Txt muted size={12}>
            {t(
              "Ocupación sobre las noches del mes sin bloqueos. Ingresos simulados de entradas confirmadas en el mes, sin seguro.",
              "Occupancy excludes blocked nights. Simulated revenue counts confirmed arrivals this month, excluding insurance.",
            )}
          </Txt>
        </>
      )}
    </Panel>
  );
}
export function HostList() {
  const { t, push, both } = useUI();
  const list = useQuery({
    queryKey: ["host"],
    queryFn: () => send<HostProperty[]>("/host/properties"),
  });
  const create = () => push("/anfitrion/nuevo");
  return (
    <>
      <Row style={{ justifyContent: "space-between" }}>
        <Txt bold size={26}>
          {t("Mis alojamientos", "My rentals")}
        </Txt>
        {!!list.data?.length && (
          <Btn
            small
            primary
            icon="plus"
            label={t("Publicar otro", "Add another")}
            onPress={create}
          />
        )}
      </Row>
      <Feedback error={list.error} pending={list.isPending} />
      {list.data?.length === 0 && (
        <Empty
          icon="home"
          title={t("Publicá tu primer alojamiento", "List your first rental")}
          body={t(
            "Cargá la ficha, las fotos y las fechas disponibles.",
            "Add its details, photos and available dates.",
          )}
          label={t("Empezar", "Start")}
          onPress={create}
        />
      )}
      {!!list.data?.length && <Dashboard homes={list.data} />}
      {list.data?.map((p) => (
        <Panel key={p._id}>
          <Row style={{ justifyContent: "space-between" }}>
            <Txt bold size={19}>
              {p.name}
            </Txt>
            <Txt muted size={13}>
              {p.published === false
                ? t("Oculto", "Hidden")
                : t("Publicado", "Published")}
            </Txt>
          </Row>
          <Txt muted>
            {p.district}, {p.province} · {both(p.price)}{" "}
            {t("por noche", "per night")}
          </Txt>
          <Row>
            <Btn
              icon="edit-2"
              label={t("Administrar", "Manage")}
              onPress={() => push("/anfitrion/" + p._id)}
            />
            {p.published !== false && (
              <Btn
                label={t("Ver ficha", "View page")}
                onPress={() => push(homePath(p._id))}
              />
            )}
          </Row>
        </Panel>
      ))}
    </>
  );
}
export function HostEdit({ id }: { id: string }) {
  const item = useQuery({
    queryKey: ["host", id],
    queryFn: () => send<HostProperty>("/host/properties/" + id),
    enabled: id !== "nuevo",
    // Refreshing behind the form would not change what is being typed.
    refetchOnWindowFocus: false,
  });
  if (id === "nuevo") return <Form />;
  if (!item.data)
    return <Feedback pending={item.isPending} error={item.error} />;
  return (
    <>
      <Photos home={item.data} />
      <Nights id={id} />
      <Form home={item.data} />
    </>
  );
}
function Form({ home }: { home?: HostProperty }) {
  const { t, replace, notify, both } = useUI();
  const [text, setText] = useState({
    name: home?.name ?? "",
    description: home?.description ?? "",
    canton: home?.canton ?? "",
    district: home?.district ?? "",
    price: String(home?.price ?? ""),
    capacity: String(home?.capacity ?? 2),
    rooms: String(home?.rooms ?? 1),
    baths: String(home?.baths ?? 1),
    weeklyDiscount: String(home?.weeklyDiscount ?? 0),
    checkIn: home?.checkIn ?? "15:00",
    checkOut: home?.checkOut ?? "11:00",
    rules: home?.rules ?? "",
    lat: String(home?.location?.lat ?? ""),
    lng: String(home?.location?.lng ?? ""),
  });
  const [province, choose] = useState(home?.province ?? "");
  const [chosen, pick] = useState<Amenity[]>(home?.amenities ?? []);
  const [seasons, setSeasons] = useState<Season[]>(home?.seasons ?? []);
  const [published, publish] = useState(home?.published !== false);
  const [wrong, warn] = useState<string[]>([]);
  const labels: Record<string, string> = {
    name: t("Nombre", "Name"),
    description: t("Descripción", "Description"),
    province: t("Provincia", "Province"),
    canton: t("Cantón", "Canton"),
    district: t("Distrito", "District"),
    price: t("Precio por noche (USD)", "Price per night (USD)"),
    capacity: t("Huéspedes", "Guests"),
    rooms: t("Habitaciones", "Rooms"),
    baths: t("Baños", "Baths"),
    weeklyDiscount: t("Descuento semanal (%)", "Weekly discount (%)"),
    checkIn: t("Hora de entrada", "Check-in time"),
    checkOut: t("Hora de salida", "Check-out time"),
    rules: t("Reglas", "Rules"),
    location: t("Ubicación", "Location"),
    seasons: t("Temporadas", "Seasons"),
  };
  const input = (
    key: keyof typeof text,
    label = labels[key],
    props: Partial<React.ComponentProps<typeof Field>> = {},
  ) => (
    <Field
      {...props}
      label={label}
      value={text[key]}
      onChangeText={(v) => setText((old) => ({ ...old, [key]: v }))}
    />
  );
  // Costa Rican keyboards often write decimals with a comma.
  const number = (v: string) => (v.trim() ? Number(v.replace(",", ".")) : NaN);
  const numeric = { keyboardType: "number-pad" } as const;
  const action = useMutation({
    mutationFn: async () => {
      const { lat, lng, ...rest } = text;
      const data = listing.safeParse({
        ...rest,
        province,
        price: number(text.price),
        capacity: number(text.capacity),
        rooms: number(text.rooms),
        baths: number(text.baths),
        weeklyDiscount: number(text.weeklyDiscount),
        location:
          lat.trim() || lng.trim()
            ? { lat: number(lat), lng: number(lng) }
            : null,
        amenities: chosen,
        seasons,
        published,
      });
      warn(
        data.success
          ? []
          : [...new Set(data.error.issues.map((i) => String(i.path[0])))],
      );
      if (!data.success) return;
      if (home) await send("/host/properties/" + home._id, "PUT", data.data);
      const created = home
        ? null
        : await send<{ _id: string }>("/host/properties", "POST", data.data);
      refresh();
      notify(t("Alojamiento guardado", "Rental saved"));
      // Going back must not reopen the empty form.
      if (created) replace("/anfitrion/" + created._id);
    },
  });
  return (
    <Panel>
      <Txt bold size={22}>
        {home ? t("Ficha", "Details") : t("Nuevo alojamiento", "New rental")}
      </Txt>
      <Row>{input("name", undefined, { maxLength: 60 })}</Row>
      <Row>
        {input("description", undefined, {
          multiline: true,
          maxLength: 2000,
          placeholder: t("Al menos 20 caracteres", "At least 20 characters"),
        })}
      </Row>
      <Row style={{ alignItems: "flex-end" }}>
        <View style={{ flexGrow: 1, flexBasis: 125, flexDirection: "row" }}>
          <LocationSelect
            label={labels.province}
            value={province}
            options={[...provinces]}
            onChange={choose}
          />
        </View>
        {input("canton")}
        {input("district")}
      </Row>
      <Row>
        {input("price", undefined, numeric)}
        {input("weeklyDiscount", undefined, numeric)}
      </Row>
      <Row>
        {input("capacity", undefined, numeric)}
        {input("rooms", undefined, numeric)}
        {input("baths", undefined, numeric)}
      </Row>
      <Row>
        {input("checkIn", undefined, { placeholder: "15:00" })}
        {input("checkOut", undefined, { placeholder: "11:00" })}
      </Row>
      <Txt bold>{t("Servicios", "Amenities")}</Txt>
      <Row>
        {amenities.map((key) => {
          const [icon, es, en] = amenityInfo[key];
          const on = chosen.includes(key);
          return (
            <Btn
              key={key}
              small
              icon={icon}
              active={on}
              label={t(es, en)}
              onPress={() =>
                pick(on ? chosen.filter((x) => x !== key) : [...chosen, key])
              }
            />
          );
        })}
      </Row>
      <Row>
        {input("rules", undefined, { multiline: true, maxLength: 1000 })}
      </Row>
      <Row>
        {input("lat", t("Latitud (opcional)", "Latitude (optional)"), {
          placeholder: "9.93",
        })}
        {input("lng", t("Longitud (opcional)", "Longitude (optional)"), {
          placeholder: "-84.08",
        })}
      </Row>
      <Txt muted size={13}>
        {t(
          "Guardamos la ubicación redondeada a cerca de 1 km.",
          "We store the location rounded to about 1 km.",
        )}
      </Txt>
      <Txt bold>{labels.seasons}</Txt>
      {seasons.map((s) => (
        <Row key={s.start} style={{ justifyContent: "space-between" }}>
          <Txt>
            {s.name} · {fmt(s.start)} – {fmt(s.end)} · {both(s.price)}
          </Txt>
          <Btn
            small
            hide
            destructive
            icon="trash-2"
            label={t("Quitar ", "Remove ") + s.name}
            onPress={() => setSeasons(seasons.filter((x) => x !== s))}
          />
        </Row>
      ))}
      <AddSeason seasons={seasons} add={(s) => setSeasons([...seasons, s])} />
      <Btn
        icon={published ? "eye" : "eye-off"}
        active={published}
        label={
          published
            ? t("Visible en el catálogo", "Visible in the catalog")
            : t("Oculto del catálogo", "Hidden from the catalog")
        }
        onPress={() => publish(!published)}
      />
      {wrong.length > 0 && (
        <Txt bold accessibilityRole="alert">
          {t("Revisá: ", "Check: ") +
            wrong.map((k) => labels[k] ?? k).join(", ")}
        </Txt>
      )}
      <Feedback error={action.error} />
      <Btn
        primary
        loading={action.isPending}
        label={t("Guardar alojamiento", "Save rental")}
        onPress={() => action.mutate()}
      />
    </Panel>
  );
}
function AddSeason({
  seasons,
  add,
}: {
  seasons: Season[];
  add: (s: Season) => void;
}) {
  const { t } = useUI();
  const [open, toggle] = useState(false);
  const [name, type] = useState("");
  const [price, cost] = useState("");
  const [[start, end], range] = useState(["", ""]);
  if (!open)
    return (
      <Btn
        small
        icon="plus"
        label={t("Agregar temporada", "Add season")}
        onPress={() => toggle(true)}
      />
    );
  const overlaps = seasons.some((s) => s.start < end && start < s.end);
  const valid =
    name.trim().length > 1 &&
    /^[1-9]\d{0,4}$/.test(price) &&
    !!end &&
    !overlaps;
  return (
    <Panel>
      <Row>
        <Field
          label={t("Temporada", "Season")}
          value={name}
          maxLength={40}
          onChangeText={type}
        />
        <Field
          label={t("Precio por noche", "Price per night")}
          keyboardType="number-pad"
          value={price}
          onChangeText={cost}
        />
      </Row>
      <Calendar
        start={start}
        end={end}
        max={365}
        onChange={(a, b) => range([a, b])}
      />
      {overlaps && (
        <Txt bold>
          {t(
            "Esas fechas ya pertenecen a otra temporada.",
            "Those dates belong to another season.",
          )}
        </Txt>
      )}
      <Row>
        <Btn
          disabled={!valid}
          label={t("Agregar", "Add")}
          onPress={() => {
            add({ name: name.trim(), price: Number(price), start, end });
            type("");
            cost("");
            range(["", ""]);
            toggle(false);
          }}
        />
        <Btn label={t("Cancelar", "Cancel")} onPress={() => toggle(false)} />
      </Row>
    </Panel>
  );
}
function Photos({ home }: { home: HostProperty }) {
  const { t, c } = useUI();
  const url = "/host/properties/" + home._id + "/photos";
  const photos = home.photos ?? [];
  const action = useMutation({
    mutationFn: async (remove?: string) => {
      if (remove) await send(url + "/" + remove, "DELETE");
      else {
        const picked = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.8,
        });
        const asset = picked.assets?.[0];
        if (!asset) return;
        const file = asset.file ?? (await (await fetch(asset.uri)).blob());
        await send(url, "POST", file, undefined, {
          headers: { "Content-Type": file.type || "application/octet-stream" },
          timeout: 60000,
        });
      }
      refresh();
    },
  });
  return (
    <Panel>
      <Txt bold size={22}>
        {home.name}
      </Txt>
      <Txt muted>
        {t("Fotos", "Photos")} · {photos.length} / {MAX_PHOTOS}
      </Txt>
      <Row>
        {photos.map((photo, i) => (
          <View key={photo}>
            <Image
              source={{ uri: photoUrl(photo) }}
              accessibilityLabel={t("Foto ", "Photo ") + (i + 1)}
              style={{
                width: 132,
                height: 88,
                borderRadius: 12,
                backgroundColor: c.input,
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("Quitar foto ", "Remove photo ") + (i + 1)}
              disabled={action.isPending}
              onPress={() => action.mutate(photo)}
              style={{
                position: "absolute",
                top: 5,
                right: 5,
                width: 30,
                height: 30,
                borderRadius: 15,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#0D0D12CC",
              }}
            >
              <Txt bold style={{ color: "white" }}>
                ×
              </Txt>
            </Pressable>
          </View>
        ))}
      </Row>
      <Feedback error={action.error} />
      <Btn
        icon="camera"
        loading={action.isPending}
        disabled={photos.length >= MAX_PHOTOS}
        label={t("Agregar foto", "Add photo")}
        onPress={() => action.mutate(undefined)}
      />
      <Txt muted size={13}>
        {t(
          "JPG, PNG o WebP de hasta 10 MB. Quitamos los datos ocultos, como el lugar donde se tomó.",
          "JPG, PNG or WebP up to 10 MB. We remove hidden data such as where it was taken.",
        )}
      </Txt>
    </Panel>
  );
}
function Nights({ id }: { id: string }) {
  const { t, c, both } = useUI();
  const [[start, end], range] = useState(["", ""]);
  const stays = useQuery({
    queryKey: ["host", id, "stays"],
    queryFn: () => send<HostStay[]>("/host/properties/" + id + "/stays"),
  });
  const action = useMutation({
    mutationFn: (block?: string) =>
      block
        ? send("/host/blocks/" + block, "DELETE")
        : send("/host/properties/" + id + "/blocks", "POST", { start, end }),
    onSuccess: () => range(["", ""]),
    onSettled: () => {
      stays.refetch();
      cache.invalidateQueries({ queryKey: ["host", "summary"] });
      cache.invalidateQueries({ queryKey: ["calendar"] });
      cache.invalidateQueries({ queryKey: ["homes"] });
    },
  });
  const labels = {
    pending: t("Pendiente", "Pending"),
    confirmed: t("Confirmada", "Confirmed"),
    blocked: t("Bloqueado", "Blocked"),
  };
  return (
    <Panel>
      <Txt bold size={22}>
        {t("Reservas y fechas bloqueadas", "Bookings and blocked dates")}
      </Txt>
      <Feedback error={stays.error} pending={stays.isPending} />
      {stays.data?.length === 0 && (
        <Txt muted>{t("No hay fechas ocupadas.", "No dates taken.")}</Txt>
      )}
      {stays.data?.map((s) => (
        <Row key={s._id} style={{ justifyContent: "space-between" }}>
          <View style={{ flexShrink: 1 }}>
            <Txt bold>
              {fmt(s.start)} – {fmt(s.end)}
            </Txt>
            <Txt muted size={13}>
              {labels[s.status]}
              {s.status !== "blocked" &&
                ` · ${s.guest ?? ""} · ${s.guests} · ${both(s.total ?? 0)}`}
            </Txt>
          </View>
          {s.status === "blocked" && (
            <Btn
              small
              disabled={action.isPending}
              label={t("Desbloquear", "Unblock")}
              onPress={() => action.mutate(s._id)}
            />
          )}
        </Row>
      ))}
      <View style={{ height: 1, backgroundColor: c.edge }} />
      <Txt muted>
        {t(
          "Elegí el primer día y el día en que vuelve a estar libre.",
          "Choose the first day and the day it becomes free again.",
        )}
      </Txt>
      <Calendar
        id={id}
        start={start}
        end={end}
        max={365}
        onChange={(a, b) => range([a, b])}
      />
      <Feedback error={action.error} />
      <Btn
        icon="lock"
        loading={action.isPending}
        disabled={!end}
        label={t("Bloquear fechas", "Block dates")}
        onPress={() => action.mutate(undefined)}
      />
    </Panel>
  );
}
