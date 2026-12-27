import React, { useRef, useState, useEffect } from "react";
import {
  Animated,
  View,
  TextInput,
  Pressable,
  useWindowDimensions,
} from "react-native";
import { Compare, Discover, recordSearch, PriceMap } from "./discover";
import { useMutation, useQuery, useInfiniteQuery } from "@tanstack/react-query";
import { quote, type Property, type User, type Location } from "@cro/shared";
import { cache, errorCode, send } from "./client";
import { Txt, Btn, Feedback, Row, useUI } from "./ui";
import { HomePhoto } from "./HomePhoto";
import { LocationSelect } from "./LocationSelect";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import Feather from "@expo/vector-icons/Feather";
import { fmt } from "./Calendar";
import { blank, Dates, type Filter, Extra } from "./filters";
import { Empty, Skeleton, pulse } from "./motion";
export function useMe() {
  const { token } = useUI();
  return useQuery({
    queryKey: ["me"],
    queryFn: () => send<User & { favorites: string[] }>("/me"),
    enabled: !!token,
  });
}

export function Favorite({ id }: { id: string }) {
  const { token, t, c, notify, guest, remember } = useUI();
  const ids = useMe().data?.favorites;
  const saved = token ? !!ids?.includes(id) : guest.includes(id);
  const scale = useRef(new Animated.Value(1)).current;
  const action = useMutation({
    mutationFn: async () => {
      if (!token)
        return remember(saved ? guest.filter((x) => x !== id) : [...guest, id]);
      await send("/me/favorites/" + id, "PUT", { saved: !saved });
    },
    onError: () => notify(t("No se pudo guardar", "Could not save")),
    onSuccess: async () => {
      pulse(scale);
      notify(
        saved
          ? t("Quitado de favoritos", "Removed from favorites")
          : t("Guardado en favoritos", "Saved to favorites"),
      );
      if (token) {
        await cache.invalidateQueries({ queryKey: ["me"] });
        await cache.invalidateQueries({ queryKey: ["saved"] });
      }
    },
  });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      accessibilityLabel={
        saved
          ? t("Quitar de favoritos", "Remove from favorites")
          : t("Guardar en favoritos", "Save to favorites")
      }
      disabled={action.isPending}
      onPress={() => action.mutate()}
      style={{
        width: 38,
        height: 38,
        borderRadius: 22,
        backgroundColor: "#0D0D12A6",
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <FontAwesome
          name={saved ? "heart" : "heart-o"}
          color={saved ? "#FF858F" : "white"}
          size={20}
        />
      </Animated.View>
    </Pressable>
  );
}
export function Stats({ item }: { item: Property }) {
  const { c, t } = useUI();
  return (
    <Row style={{ gap: 5 }}>
      <FontAwesome
        name={item.reviewCount ? "star" : "star-o"}
        color={item.reviewCount ? c.star : c.muted}
        size={14}
      />
      <Txt size={13} bold={!!item.reviewCount} muted={!item.reviewCount}>
        {item.reviewCount
          ? Number(item.rating).toFixed(1) + " (" + item.reviewCount + ")"
          : t("Sin reseñas", "No reviews")}
      </Txt>
    </Row>
  );
}
function Card({
  item,
  width,
  start,
  end,
}: {
  item: Property;
  width: number;
  start: string;
  end: string;
}) {
  const { c, t, open, money } = useUI();
  const stay = start && end ? quote(item, start, end) : null;
  return (
    <View
      style={{
        width,
        padding: 13,
        backgroundColor: c.panel,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: c.edge,
      }}
    >
      <HomePhoto item={item}>
        <Favorite id={item._id} />
      </HomePhoto>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={item.name}
        onPress={() => open(item._id)}
        style={({ pressed }) => ({
          gap: 6,
          paddingTop: 11,
          opacity: pressed ? 0.72 : 1,
        })}
      >
        <Row style={{ justifyContent: "space-between", gap: 3 }}>
          <Txt bold size={19}>
            {item.name}
          </Txt>
          <Stats item={item} />
        </Row>
        <Row style={{ gap: 6, flexWrap: "nowrap" }}>
          <FontAwesome name="map-marker" size={15} color={c.accent} />
          <Txt
            muted
            size={14}
            numberOfLines={1}
            style={{ fontFamily: "UbuntuItalic", flex: 1 }}
          >
            {[...new Set([item.district, item.canton, item.province])].join(
              ", ",
            )}
          </Txt>
        </Row>
        <Row style={{ gap: 7, marginTop: 6 }}>
          <Feather name="users" size={15} color={c.accent} />
          <Txt size={13}>
            {item.capacity} {t("huéspedes", "guests")}
          </Txt>
          <FontAwesome
            name="bed"
            size={15}
            color={c.accent}
            style={{ marginLeft: 5 }}
          />
          <Txt size={13}>
            {item.rooms}{" "}
            {item.rooms === 1
              ? t("habitación", "room")
              : t("habitaciones", "rooms")}
          </Txt>
        </Row>
        {stay && (
          <Txt bold size={14}>
            {money(stay.total)} {t("en total por", "total for")} {stay.nights}{" "}
            {stay.nights === 1 ? t("noche", "night") : t("noches", "nights")}
          </Txt>
        )}
      </Pressable>
    </View>
  );
}
const clean = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export function Catalog({ saved }: { saved: boolean }) {
  const { c, t, token, guest, home, top } = useUI();
  const [filter, set] = useState<Filter>(
    () => cache.getQueryData<Filter>(["search"]) ?? blank,
  );
  const [search, type] = useState(filter.q);
  const [map, showMap] = useState(false);
  const [more, toggle] = useState(false);
  const [dates, showDates] = useState(false);
  const [incomplete, markIncomplete] = useState(false);
  const [focused, focus] = useState(false);
  const [params, apply] = useState(filter);
  function update(changes: Partial<Filter>) {
    set((prev) => ({ ...prev, ...changes, page: 1 }));
  }
  useEffect(() => {
    cache.setQueryData(["search"], filter);
    const timer = setTimeout(() => apply(filter), 220);
    return () => clearTimeout(timer);
  }, [filter]);
  function submit() {
    focus(false);
    apply(filter);
  }
  function clear() {
    set(blank);
    type("");
    apply(blank);
    toggle(false);
    showDates(false);
    focus(false);
  }
  const locations = useQuery({
    queryKey: ["locations"],
    queryFn: () => send<Location[]>("/locations"),
  });
  const suggestions =
    focused && clean(search)
      ? Array.from(
          new Set(
            locations.data
              ?.flatMap((l) => [l.district, l.canton, l.province])
              .filter((x) => clean(x).includes(clean(search))),
          ),
        ).slice(0, 5)
      : [];
  const pages = useInfiniteQuery({
    initialPageParam: 1,
    getNextPageParam: (last: { items: Property[]; total: number }, all) =>
      saved ||
      !last.items.length ||
      all.reduce((n, p) => n + p.items.length, 0) >= last.total
        ? undefined
        : all.length + 1,
    queryKey: saved ? ["saved", !!token, guest] : ["homes", params, map],
    queryFn: async ({ pageParam }) => {
      if (saved) {
        const items = token
          ? await send<Property[]>("/me/favorites")
          : (
              await Promise.all(
                guest.map((id) =>
                  // A home can be hidden after it was saved.
                  send<Property>("/properties/" + id).catch((err) => {
                    if (errorCode(err) === "NOT_FOUND") return null;
                    throw err;
                  }),
                ),
              )
            ).filter((home) => home !== null);
        return { items, total: items.length };
      }
      return send<{ items: Property[]; total: number }>(
        "/properties",
        "GET",
        undefined,
        Object.fromEntries(
          Object.entries({
            ...params,
            page: pageParam,
            limit: map ? 50 : 6,
          }).filter(
            ([k, v]) =>
              (v !== "" && v !== 0 && !(k === "maxPrice" && v === 300)) ||
              (k === "maxPrice" && v === 0),
          ),
        ),
      );
    },
  });
  const list = {
    ...pages,
    data: pages.data
      ? {
          items: pages.data.pages.flatMap((p) => p.items),
          total: pages.data.pages[0].total,
        }
      : undefined,
  };
  useEffect(() => {
    if (
      map &&
      pages.hasNextPage &&
      !pages.isFetching &&
      !pages.isError &&
      !pages.isPlaceholderData &&
      pages.data &&
      pages.data.pages.length < 10
    )
      pages.fetchNextPage();
  }, [map, pages.data, pages.isFetching, pages.isError]);
  useEffect(() => {
    if (
      !saved &&
      list.data?.total &&
      !pages.isPlaceholderData &&
      params === filter
    )
      recordSearch(params);
  }, [params, pages.data, saved]);
  const [measured, measure] = useState(0);
  const screen = useWindowDimensions().width;
  const w = measured || Math.min(screen - 36, 1074);
  const cols = w > 900 ? 3 : w > 590 ? 2 : 1;
  const width = Math.floor((w - 18 * (cols - 1)) / cols);
  const count =
    Object.keys(blank).filter(
      (k) =>
        !["page", "q", "start", "end", "features"].includes(k) &&
        filter[k as keyof Filter] !== blank[k as keyof Filter],
    ).length + filter.features.split(",").filter(Boolean).length;
  const compact = w < 620;
  const locationsRow = (
    <Row
      style={{
        flex: w > 800 ? 1.35 : undefined,
        flexWrap: "nowrap",
        gap: 9,
      }}
    >
      {(["province", "canton", "district"] as const).map((k, i) => {
        const rows = (locations.data ?? []).filter(
          (l) =>
            (!i || !filter.province || l.province === filter.province) &&
            (i < 2 || !filter.canton || l.canton === filter.canton),
        );
        return (
          <LocationSelect
            key={k}
            label={
              [
                t("Provincia", "Province"),
                t("Cantón", "Canton"),
                t("Distrito", "District"),
              ][i]
            }
            value={filter[k]}
            options={Array.from(new Set(rows.map((l) => l[k])))}
            onChange={(v) =>
              set({
                ...filter,
                ...(i === 0 ? { canton: "" } : {}),
                district: "",
                [k]: v,
                page: 1,
              })
            }
          />
        );
      })}
    </Row>
  );
  const active = !!(count || filter.q || filter.end);
  const extraCount = count + Number(!!filter.end);
  const refreshing =
    !saved && (filter !== params || list.isPlaceholderData || list.isPending);
  const resultCount = refreshing ? undefined : list.data?.total;
  const results =
    (resultCount ?? "…") +
    " " +
    (resultCount === 1 ? t("alojamiento", "stay") : t("alojamientos", "stays"));
  return (
    <>
      {saved ? (
        <>
          <Txt bold size={25}>
            {t("Tus favoritos", "Saved homes")}
          </Txt>
          {(list.data?.items.length ?? 0) > 1 && (
            <Compare items={list.data!.items} />
          )}
        </>
      ) : (
        <>
          <View
            onLayout={(event) => measure(event.nativeEvent.layout.width)}
            style={{
              flexDirection: w > 800 ? "row" : "column",
              gap: 16,
              alignItems: w > 800 ? "flex-end" : "stretch",
            }}
          >
            <Row
              style={{
                flex: w > 800 ? 1 : undefined,
                flexWrap: "nowrap",
                gap: 8,
              }}
            >
              <TextInput
                accessibilityLabel={t("Nombre", "Name")}
                value={search}
                maxLength={80}
                onChangeText={(v) => {
                  type(v);
                  update({ q: v.trim() });
                  focus(true);
                }}
                onSubmitEditing={submit}
                placeholder={t("Nombre o ubicación", "Name or location")}
                placeholderTextColor={c.muted}
                selectionColor={c.accent}
                onFocus={() => focus(true)}
                onBlur={() => setTimeout(() => focus(false), 200)}
                returnKeyType="search"
                style={{
                  height: 42,
                  paddingHorizontal: 14,
                  fontSize: 16,
                  fontFamily: "UbuntuRegular",
                  color: c.text,
                  backgroundColor: c.input,
                  borderWidth: 1,
                  borderColor: focused ? c.accent : c.line,
                  borderRadius: 10,
                  flex: 1,
                  minWidth: 0,
                }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("Buscar", "Search")}
                onPress={submit}
                style={({ pressed }) => ({
                  backgroundColor: pressed ? c.pressed : c.primary,
                  height: 42,
                  width: 44,
                  borderRadius: 11,
                  alignItems: "center",
                  justifyContent: "center",
                })}
              >
                <FontAwesome name="search" size={19} color={c.onPrimary} />
              </Pressable>
            </Row>
            {!compact && locationsRow}
          </View>

          {suggestions.length > 0 && (
            <Row>
              {suggestions.map((v) => (
                <Btn
                  key={v}
                  label={v}
                  small
                  icon="map-pin"
                  onPress={() => {
                    type(v);
                    update({ q: v });
                    focus(false);
                  }}
                />
              ))}
            </Row>
          )}
          <Feedback error={locations.error} />
          <View style={{ gap: 10 }}>
            <Row style={{ justifyContent: "space-between", gap: 6 }}>
              <Row style={{ gap: 7 }}>
                <Btn
                  small
                  label={t("Filtros", "Filters") + (count ? " · " + count : "")}
                  icon="sliders"
                  active={more || count > 0}
                  onPress={() => {
                    toggle(!more);
                    showDates(false);
                  }}
                />
                <Btn
                  small
                  icon="calendar"
                  label={
                    filter.end
                      ? fmt(filter.start).slice(0, 5) +
                        " – " +
                        fmt(filter.end).slice(0, 5)
                      : t("Fechas", "Dates")
                  }
                  active={dates || !!filter.end}
                  onPress={() => {
                    markIncomplete(false);
                    showDates(!dates);
                    toggle(false);
                  }}
                />
                <Btn
                  small
                  hide={compact}
                  icon={map ? "list" : "map"}
                  label={map ? t("Lista", "List") : t("Mapa", "Map")}
                  active={map}
                  onPress={() => {
                    showMap(!map);
                    toggle(false);
                    showDates(false);
                  }}
                />
              </Row>
              {!compact && (
                <Txt muted size={14}>
                  {results}
                </Txt>
              )}
              {active && (
                <Btn
                  small
                  hide={compact}
                  icon="rotate-ccw"
                  label={t("Limpiar búsqueda", "Clear search")}
                  onPress={clear}
                />
              )}
            </Row>
            {dates && (
              <Dates
                incomplete={markIncomplete}
                filter={filter}
                update={update}
              />
            )}
            {more && (
              <>
                {compact && locationsRow}
                <Extra filter={filter} update={update} />
              </>
            )}
            {(more || dates) && (
              <Btn
                primary
                loading={refreshing}
                disabled={dates && incomplete}
                label={
                  dates && incomplete
                    ? t("Falta elegir la salida", "Select departure first")
                    : refreshing
                      ? t("Buscando…", "Searching…")
                      : t("Ver resultados", "Show results") +
                        " · " +
                        (resultCount ?? "…")
                }
                onPress={() => {
                  showDates(false);
                  toggle(false);
                  top(false);
                }}
              />
            )}
            {compact && !more && !dates && (
              <Row style={{ justifyContent: "space-between" }}>
                <Txt muted size={14}>
                  {results}
                </Txt>
                {extraCount > 0 && (
                  <Txt
                    size={13}
                    bold
                    style={{ color: c.accent, flexShrink: 1 }}
                    numberOfLines={1}
                  >
                    {[
                      filter.district || filter.canton || filter.province,
                      filter.guests
                        ? filter.guests +
                          (filter.guests === 1
                            ? t(" huésped", " guest")
                            : t(" huéspedes", " guests"))
                        : "",
                      filter.rooms ? filter.rooms + t(" hab.", " rooms") : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Txt>
                )}
              </Row>
            )}
          </View>
        </>
      )}
      {!saved && !map && !active && !dates && !more && <Discover />}
      {list.isError ? (
        <Empty
          icon="wifi-off"
          title={t(
            "No pudimos cargar los alojamientos",
            "Could not load homes",
          )}
          body={t(
            "Revisá la conexión y volvé a intentar.",
            "Check your connection and try again.",
          )}
          label={t("Reintentar", "Retry")}
          onPress={() => list.refetch()}
        />
      ) : list.data?.total === 0 ? (
        <Empty
          icon={saved ? "heart" : "search"}
          title={
            saved
              ? t("Todavía no tenés favoritos", "No favorites yet")
              : t("No encontramos coincidencias", "No matches found")
          }
          body={
            saved
              ? t(
                  "Tocá el corazón de un alojamiento para guardarlo aquí.",
                  "Tap a heart to save a home here.",
                )
              : t(
                  "Probá otra zona u otras fechas, o ajustá el precio y la cantidad de huéspedes.",
                  "Try a different area or dates, or adjust price and guests.",
                )
          }
          label={
            saved
              ? t("Explorar alojamientos", "Explore homes")
              : t("Limpiar búsqueda", "Clear search")
          }
          onPress={saved ? home : clear}
        />
      ) : null}
      {!saved && map && !refreshing && list.data?.items.length ? (
        <PriceMap
          key={JSON.stringify(params)}
          items={list.data.items}
          filter={params}
        />
      ) : (
        <Row
          pointerEvents={refreshing ? "none" : "auto"}
          accessibilityElementsHidden={refreshing}
          onLayout={
            saved
              ? (event) => measure(event.nativeEvent.layout.width)
              : undefined
          }
          style={{
            gap: 18,
            alignItems: "flex-start",
            opacity: refreshing ? 0.55 : 1,
          }}
        >
          {refreshing || list.isPending
            ? Array.from({ length: cols }, (_, i) => (
                <Skeleton key={i} width={width} />
              ))
            : list.data?.items.map((item) => (
                <Card
                  key={item._id}
                  item={item}
                  width={width}
                  start={saved ? "" : params.start}
                  end={saved ? "" : params.end}
                />
              ))}
        </Row>
      )}
      {!saved && pages.hasNextPage && !refreshing && (
        <Btn
          icon="plus"
          loading={pages.isFetchingNextPage}
          label={
            t("Cargar más", "Load more") +
            " · " +
            list.data?.items.length +
            " / " +
            resultCount
          }
          onPress={() => pages.fetchNextPage()}
        />
      )}
    </>
  );
}
