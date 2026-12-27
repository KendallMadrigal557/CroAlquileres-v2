import React, { useState, useRef } from "react";
import { View, Image, Pressable, ScrollView, PanResponder } from "react-native";
import { useQuery } from "@tanstack/react-query";
import Svg, { Path, Line, Circle } from "react-native-svg";
import { amenities, quote, type Property } from "@cro/shared";
import type { Filter } from "./filters";
import { tripPhoto } from "./HomePhoto";
import { amenityInfo } from "./place";
import { send, cache, errorCode } from "./client";
import { Btn, Row, Panel, Txt, useUI, Feedback } from "./ui";
// Natural Earth coastlines via world-atlas 10m, projected in thousandths of a degree.
const coast: Record<string, string> = require("./coast.json");
type Props = { items: Property[] };
type History = { views: string[]; searches: Partial<Filter>[] };
const local = ["discovery"];
const empty: History = { views: [], searches: [] };
cache.setQueryDefaults(local, { gcTime: Infinity, staleTime: Infinity });
export function recordView(id: string) {
  cache.setQueryData<History>(local, (h = empty) => ({
    ...h,
    views: [id, ...h.views.filter((v) => v !== id)].slice(0, 8),
  }));
}
export function recordSearch(filter: Filter) {
  const {
    province,
    canton,
    district,
    q,
    guests,
    rooms,
    minPrice,
    maxPrice,
    features,
  } = filter;
  if (
    !province &&
    !canton &&
    !district &&
    !q &&
    !guests &&
    !rooms &&
    !minPrice &&
    maxPrice === 300 &&
    !features
  )
    return;
  const next = {
    province,
    canton,
    district,
    q,
    guests,
    rooms,
    minPrice,
    maxPrice,
    features,
  };
  cache.setQueryData<History>(local, (h = empty) => ({
    ...h,
    searches: [
      next,
      ...h.searches.filter((x) => JSON.stringify(x) !== JSON.stringify(next)),
    ].slice(0, 3),
  }));
}
function Photo({ p }: { p: Property }) {
  const photo = tripPhoto(p.photos?.[0], p.gallery ?? p.name);
  return photo ? (
    <Image
      source={photo}
      style={{ width: "100%", height: 82, borderRadius: 12 }}
    />
  ) : null;
}
function Rail({ items }: Props) {
  const { open, money, c } = useUI();
  return (
    <ScrollView
      horizontal
      contentContainerStyle={{ gap: 10, paddingBottom: 7 }}
    >
      {items.map((p) => (
        <Pressable
          key={p._id}
          accessibilityRole="button"
          accessibilityLabel={p.name}
          onPress={() => open(p._id)}
          style={{
            width: 168,
            padding: 8,
            gap: 5,
            backgroundColor: c.panel,
            borderWidth: 1,
            borderColor: c.edge,
            borderRadius: 16,
          }}
        >
          <Photo p={p} />
          <Txt size={14} bold numberOfLines={1}>
            {p.name}
          </Txt>
          <Txt size={13} muted>
            {money(p.price)} · {p.province}
          </Txt>
        </Pressable>
      ))}
    </ScrollView>
  );
}
export function Discover() {
  const { t } = useUI();
  const { data: h = empty } = useQuery<History>({
    queryKey: local,
    initialData: empty,
    enabled: false,
  });
  const history = useQuery({
    queryKey: ["viewed", h.views],
    enabled: !!h.views.length,
    queryFn: async () =>
      (
        await Promise.all(
          h.views.map((id) =>
            send<Property>("/properties/" + id).catch((e) => {
              if (errorCode(e) === "NOT_FOUND") return null;
              throw e;
            }),
          ),
        )
      ).filter((x) => x !== null),
  });
  const suggestions = useQuery({
    queryKey: ["suggested", h.searches],
    enabled: !!h.searches.length,
    queryFn: async () => {
      const sets = await Promise.all(
        h.searches.map((filters) =>
          send<{ items: Property[] }>(
            "/properties",
            "GET",
            undefined,
            Object.fromEntries(
              Object.entries({ ...filters, sort: "rating", limit: 10 }).filter(
                ([k, v]) =>
                  v !== "" && v !== 0 && !(k === "maxPrice" && v === 300),
              ),
            ),
          ),
        ),
      );
      return Array.from(
        new Map(sets.flatMap((s) => s.items).map((p) => [p._id, p])).values(),
      );
    },
  });
  const picks =
    suggestions.data?.filter((p) => !h.views.includes(p._id)).slice(0, 6) ?? [];
  const [mode, choose] = useState("recent");
  if (!h.views.length && !h.searches.length) return null;
  const recent = !!h.views.length && (mode === "recent" || !picks.length);
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ justifyContent: "space-between" }}>
        <Txt bold size={17}>
          {recent
            ? t("Vistos recientemente", "Recently viewed")
            : t("Según tus búsquedas", "Based on your searches")}
        </Txt>
        <Btn
          small
          hide
          icon="trash-2"
          label={t("Borrar historial", "Clear history")}
          onPress={() => cache.setQueryData(local, empty)}
        />
      </Row>
      <Feedback
        error={history.error || suggestions.error}
        pending={history.isLoading || suggestions.isLoading}
      />
      <Rail items={recent ? (history.data ?? []) : picks} />
      {!!h.views.length && !!picks.length && (
        <Btn
          small
          icon={recent ? "compass" : "clock"}
          label={
            recent
              ? t("Ver recomendaciones", "Show recommendations")
              : t("Ver recientes", "Recently viewed")
          }
          onPress={() => choose(recent ? "picks" : "recent")}
        />
      )}
      <Txt bold size={18}>
        {t("Todos los alojamientos", "All stays")}
      </Txt>
    </View>
  );
}
export function Compare({ items }: Props) {
  const { t, c, money, open } = useUI();
  const [visible, show] = useState(false);
  const [ids, select] = useState(items.slice(0, 2).map((p) => p._id));
  const chosen = items.filter((p) => ids.includes(p._id));
  return (
    <>
      <Btn
        icon="columns"
        active={visible}
        label={
          visible
            ? t("Cerrar comparación", "Close comparison")
            : t("Comparar favoritos", "Compare favorites")
        }
        onPress={() => show(!visible)}
      />
      {visible && (
        <Panel style={{ padding: 12 }}>
          <Txt muted>
            {t("Elegí dos o tres alojamientos.", "Select two or three stays.")}
          </Txt>
          <ScrollView
            horizontal
            contentContainerStyle={{ gap: 8, paddingBottom: 8 }}
          >
            {items.map((p) => {
              const checked = ids.includes(p._id);
              return (
                <Btn
                  key={p._id}
                  small
                  active={checked}
                  disabled={!checked && chosen.length >= 3}
                  icon={checked ? "check" : "plus"}
                  label={p.name}
                  onPress={() =>
                    select(
                      [
                        ...chosen.filter((x) => x !== p),
                        ...(checked ? [] : [p]),
                      ].map((x) => x._id),
                    )
                  }
                />
              );
            })}
          </ScrollView>
          {chosen.length >= 2 && (
            <ScrollView
              horizontal
              contentContainerStyle={{ gap: 8, paddingBottom: 8 }}
            >
              {chosen.map((p) => (
                <View key={p._id} style={{ width: 146, gap: 7 }}>
                  <Photo p={p} />
                  <Txt bold size={14} numberOfLines={2} style={{ height: 40 }}>
                    {p.name}
                  </Txt>
                  <Txt bold style={{ color: c.accent }}>
                    {money(p.price)} / {t("noche", "night")}
                  </Txt>
                  <Txt size={14} numberOfLines={1}>
                    {p.district}
                  </Txt>
                  <Txt size={14}>
                    {p.capacity} {t("huéspedes", "guests")}
                  </Txt>
                  <Txt size={14}>
                    {p.rooms} {t("hab.", "rooms")} · {p.baths ?? "—"}{" "}
                    {t("baños", "baths")}
                  </Txt>
                  <Txt size={14}>
                    {p.rating
                      ? "★ " + p.rating.toFixed(1) + " (" + p.reviewCount + ")"
                      : t("Sin reseñas", "No reviews")}
                  </Txt>
                  {amenities.map((k) => {
                    const [, es, en] = amenityInfo[k],
                      yes = p.amenities?.includes(k);
                    return (
                      <Txt size={13} muted={!yes} key={k}>
                        {yes ? "✓ " : "– "}
                        {t(es, en)}
                      </Txt>
                    );
                  })}
                  <Btn
                    small
                    label={t("Ver ficha", "View home")}
                    onPress={() => open(p._id)}
                  />
                </View>
              ))}
            </ScrollView>
          )}
        </Panel>
      )}
    </>
  );
}
type Marker = {
  x: number;
  y: number;
  homes: Property[];
  anchorX: number;
  anchorY: number;
};
export function PriceMap({ items, filter }: Props & { filter: Filter }) {
  const { c, t, money, open } = useUI();
  const [width, measure] = useState(320);
  const height = Math.min(width + 55, 425);
  const [zoom, setZoom] = useState(1);
  const [center, move] = useState({ x: 2200, y: 1700 });
  const [picked, pick] = useState("");
  const scale = Math.min((width - 84) / 4070, (height - 46) / 3300) * zoom;
  const origin = useRef(center);
  const drag = React.useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          zoom > 1 && Math.abs(g.dx) + Math.abs(g.dy) > 8,
        onPanResponderGrant: () => {
          origin.current = center;
        },
        onPanResponderMove: (_, g) =>
          move({
            x: Math.max(0, Math.min(4400, origin.current.x - g.dx / scale)),
            y: Math.max(0, Math.min(3450, origin.current.y - g.dy / scale)),
          }),
      }),
    [zoom, scale, center],
  );
  const coords = items.filter((h) => h.location);
  const price = (p: Property) =>
    filter.end ? quote(p, filter.start, filter.end).total : p.price;
  const groups: Marker[] = [];
  for (const p of coords) {
    const x = width / 2 + ((p.location!.lng + 86.3) * 1000 - center.x) * scale;
    const y =
      height / 2 + ((11.45 - p.location!.lat) * 1000 - center.y) * scale;
    if (x < 0 || y < 0 || x > width || y > height) continue;
    const group = groups.find((g) =>
      zoom === 1
        ? g.homes[0].province === p.province
        : Math.abs(g.anchorX - x) < 50 && Math.abs(g.anchorY - y) < 30,
    );
    if (group) {
      group.homes.push(p);
      group.anchorX += (x - group.anchorX) / group.homes.length;
      group.anchorY += (y - group.anchorY) / group.homes.length;
    } else groups.push({ x, y, anchorX: x, anchorY: y, homes: [p] });
  }
  // Place price labels near each centroid without covering neighboring labels.
  const labelHeight = zoom === 1 ? 46 : 32;
  const placed: Marker[] = [];
  for (const g of groups.sort((a, b) => a.anchorY - b.anchorY)) {
    const clamp = (n: number, lo: number, hi: number) =>
      Math.max(lo, Math.min(hi, n));
    const candidate = (dx: number, dy: number) => ({
      x: clamp(g.anchorX + dx, 44, width - 44),
      y: clamp(
        g.anchorY + dy,
        labelHeight / 2 + 2,
        height - labelHeight / 2 - 2,
      ),
    });
    const free = (q: { x: number; y: number }) =>
      placed.every(
        (prev) =>
          Math.abs(prev.x - q.x) >= 88 ||
          Math.abs(prev.y - q.y) >= labelHeight + 4,
      );
    let best = candidate(0, 0);
    for (let radius = 16; radius <= height && !free(best); radius += 14) {
      for (let i = 0; i < 16; i++) {
        const q = candidate(
          Math.cos((i * Math.PI) / 8) * radius,
          Math.sin((i * Math.PI) / 8) * radius,
        );
        if (free(q)) {
          best = q;
          break;
        }
      }
    }
    Object.assign(g, best);
    placed.push(g);
  }
  const selected = groups.find((g) => g.homes.some((h) => h._id === picked));
  const dark = c.bg === "#0D0D12";
  const box = [
    center.x - width / (2 * scale),
    center.y - height / (2 * scale),
    width / scale,
    height / scale,
  ].join(" ");
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ justifyContent: "space-between" }}>
        <Txt bold>
          {filter.end
            ? t("Total de estadía", "Stay total")
            : t("Precio por noche", "Nightly rate")}
        </Txt>
        <Row style={{ gap: 5 }}>
          <Btn
            hide
            small
            icon="minus"
            label={t("Alejar", "Zoom out")}
            disabled={zoom === 1}
            onPress={() => {
              setZoom(zoom / 2);
              if (zoom === 2) move({ x: 2200, y: 1700 });
            }}
          />
          <Btn
            small
            hide
            icon="crosshair"
            label={t("Centrar", "Reset map")}
            onPress={() => {
              move({ x: 2200, y: 1700 });
              setZoom(1);
              pick("");
            }}
          />
          <Btn
            hide
            small
            icon="plus"
            label={t("Acercar", "Zoom in")}
            disabled={zoom >= 8}
            onPress={() => setZoom(zoom * 2)}
          />
        </Row>
      </Row>
      <View
        {...drag.panHandlers}
        onLayout={(e) => measure(e.nativeEvent.layout.width)}
        style={{
          height,
          borderRadius: 20,
          overflow: "hidden",
          backgroundColor: dark ? "#14283B" : "#D3E9F8",
        }}
      >
        <View pointerEvents="none" style={{ position: "absolute", inset: 0 }}>
          <Svg width={width} height={height} viewBox={box}>
            {["558", "591", "188"].map((k) => (
              <Path
                key={k}
                d={coast[k]}
                fill={
                  k === "188"
                    ? dark
                      ? "#284842"
                      : "#C8E7D5"
                    : dark
                      ? "#303B42"
                      : "#E1E6DD"
                }
                stroke={dark ? "#80A296" : "#87AF9A"}
                strokeWidth={1 / scale}
              />
            ))}
          </Svg>
        </View>
        <View pointerEvents="none" style={{ position: "absolute", inset: 0 }}>
          <Svg width={width} height={height}>
            {groups.map((g) => (
              <React.Fragment key={g.homes[0]._id}>
                <Line
                  x1={g.anchorX}
                  x2={g.x}
                  y1={g.anchorY}
                  y2={g.y}
                  stroke={c.accent}
                  strokeWidth={1.4}
                />
                <Circle cx={g.anchorX} cy={g.anchorY} r={3} fill={c.accent} />
              </React.Fragment>
            ))}
          </Svg>
        </View>
        {groups.map((g) => {
          const label = money(Math.min(...g.homes.map(price)));
          return (
            <Pressable
              key={g.homes[0]._id}
              accessibilityRole="button"
              accessibilityLabel={
                (zoom === 1 ? g.homes[0].province : g.homes[0].district) +
                " · " +
                label +
                " · " +
                g.homes.length
              }
              onPress={() => pick(g.homes[0]._id)}
              style={{
                position: "absolute",
                top: g.y - labelHeight / 2,
                left: g.x - 43,
                width: 86,
                height: labelHeight,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <View
                style={{
                  alignItems: "center",
                  paddingHorizontal: 6,
                  paddingVertical: 5,
                  backgroundColor: selected === g ? c.primary : c.panel,
                  borderWidth: 1,
                  borderColor: selected === g ? c.primary : c.control,
                  borderRadius: 16,
                  boxShadow: "0 2px 5px #0002",
                }}
              >
                {zoom === 1 && (
                  <Txt
                    bold
                    size={11}
                    style={{ color: selected === g ? c.onPrimary : c.muted }}
                  >
                    {g.homes[0].province}
                  </Txt>
                )}
                <Txt
                  bold
                  size={12}
                  numberOfLines={1}
                  style={{ color: selected === g ? c.onPrimary : c.text }}
                >
                  {label}
                  {g.homes.length > 1 ? "+" : ""}
                </Txt>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Txt muted size={12}>
        {coords.length} / {items.length} ·{" "}
        {t(
          "Precio mínimo por zona. Tocá un precio para ver opciones. Acercá para mover el mapa.",
          "Starting prices by area. Tap a price for stays. Zoom in to pan.",
        )}{" "}
        · Natural Earth
      </Txt>
      {selected && (
        <>
          <Row style={{ justifyContent: "space-between" }}>
            <Txt bold>
              {selected.homes.length} ·{" "}
              {zoom === 1
                ? selected.homes[0].province
                : t("en esta zona", "in this area")}
            </Txt>
            <Btn
              small
              label={t("Acercar a la zona", "Zoom to area")}
              onPress={() => {
                move({
                  x: (selected.homes[0].location!.lng + 86.3) * 1000,
                  y: (11.45 - selected.homes[0].location!.lat) * 1000,
                });
                setZoom(Math.min(8, zoom * 2));
              }}
            />
          </Row>
          {[...selected.homes]
            .sort((a, b) => price(a) - price(b))
            .map((p) => (
              <Pressable
                key={p._id}
                accessibilityRole="button"
                onPress={() => open(p._id)}
              >
                <Panel style={{ padding: 13, gap: 4 }}>
                  <Row style={{ justifyContent: "space-between" }}>
                    <Txt bold>{p.name}</Txt>
                    <Txt bold style={{ color: c.accent }}>
                      {money(price(p))}
                    </Txt>
                  </Row>
                  <Txt muted>
                    {p.district}, {p.province}
                  </Txt>
                </Panel>
              </Pressable>
            ))}
        </>
      )}
    </View>
  );
}
