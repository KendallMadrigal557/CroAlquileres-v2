import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { dayMs, lastDeparture, nights, today } from "@cro/shared";
import { send } from "./client";
import { Btn, Feedback, Row, Txt, useUI } from "./ui";
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const fmt = (s: string) => (s ? s.split("-").reverse().join("/") : "—");
export function Calendar({
  id,
  start,
  end,
  onChange,
  max = 30,
  disabled = false,
}: {
  id?: string;
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
  max?: number;
  disabled?: boolean;
}) {
  const { t, c } = useUI();
  const current = today(),
    last = lastDeparture();
  const now = new Date(current);
  const [offset, move] = useState(() => {
    if (!start) return 0;
    const d = new Date(start);
    return Math.max(
      0,
      (d.getUTCFullYear() - now.getUTCFullYear()) * 12 +
        d.getUTCMonth() -
        now.getUTCMonth(),
    );
  });
  const month = (delta: number) =>
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset + delta, 1);
  const first = month(0),
    next = month(1);
  const taken = useQuery({
    queryKey: ["calendar", id, first],
    queryFn: () =>
      send<string[]>("/properties/" + id + "/calendar", "GET", undefined, {
        start: iso(first - 30 * dayMs),
        end: iso(next),
      }),
    staleTime: 0,
    enabled: !!id,
  });
  const busy = id ? taken.data : [];
  return (
    <>
      <Row style={{ gap: 8, flexWrap: "nowrap" }}>
        {[start, end].map((d, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              gap: 4,
              padding: 10,
              borderRadius: 13,
              borderWidth: 1,
              borderColor: (i === 0 ? !start : start && !end)
                ? c.accent
                : c.edge,
              backgroundColor: d ? c.tint : c.input,
            }}
          >
            <Txt muted size={12}>
              {i ? t("Salida", "Departure") : t("Entrada", "Arrival")}
            </Txt>
            <Txt bold size={14}>
              {d ? fmt(d) : t("Elegir día", "Select date")}
            </Txt>
          </View>
        ))}
      </Row>
      <Row style={{ justifyContent: "space-between" }}>
        <Btn
          small
          hide
          label={t("Mes anterior", "Previous month")}
          icon="chevron-left"
          disabled={!offset}
          onPress={() => move(offset - 1)}
        />
        <Txt bold>
          {new Date(first).toLocaleDateString(t("es-CR", "en-US"), {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })}
        </Txt>
        <Btn
          small
          hide
          label={t("Mes siguiente", "Next month")}
          icon="chevron-right"
          disabled={iso(next) > last}
          onPress={() => move(offset + 1)}
        />
      </Row>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {t("LMXJVSD", "MTWTFSS")
          .split("")
          .map((x, i) => (
            <Txt
              key={i}
              muted
              style={{ width: "14.285%", textAlign: "center" }}
            >
              {x}
            </Txt>
          ))}
        {Array.from(
          { length: (new Date(first).getUTCDay() + 6) % 7 },
          (_, i) => (
            <View key={i} style={{ width: "14.285%" }} />
          ),
        )}
        {Array.from({ length: (next - first) / dayMs }, (_, i) => {
          const d = iso(first + i * dayMs);
          const checkout =
            start &&
            !end &&
            d > start &&
            nights(start, d) <= max &&
            !busy?.some((x) => x >= start && x < d);
          const blocked =
            d < current ||
            d > last ||
            (d === last && !checkout) ||
            (!!busy?.includes(d) && !checkout);
          const selected = d === start || d === end;
          const between = !!end && d > start && d < end;
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={fmt(d)}
              accessibilityState={{
                selected,
                disabled: blocked || !busy || disabled,
              }}
              disabled={blocked || !busy || disabled}
              onPress={() => (checkout ? onChange(start, d) : onChange(d, ""))}
              style={{
                width: "14.285%",
                height: 43,
                alignItems: "center",
                justifyContent: "center",
                borderTopLeftRadius: d === start || !end ? 20 : 0,
                borderBottomLeftRadius: d === start || !end ? 20 : 0,
                borderTopRightRadius: d === end || !end ? 20 : 0,
                borderBottomRightRadius: d === end || !end ? 20 : 0,
                borderWidth: d === current && !selected ? 1 : 0,
                borderColor: c.accent,
                backgroundColor: selected
                  ? c.primary
                  : between
                    ? c.tint
                    : "transparent",
              }}
            >
              <Txt
                bold={selected || d === current}
                style={{
                  color: selected
                    ? c.onPrimary
                    : blocked
                      ? c.muted
                      : between || d === current
                        ? c.accent
                        : c.text,
                  textDecorationLine: blocked ? "line-through" : "none",
                }}
              >
                {i + 1}
              </Txt>
            </Pressable>
          );
        })}
      </View>
      {!!id && <Feedback error={taken.error} pending={taken.isPending} />}
      <Row style={{ justifyContent: "space-between", gap: 6 }}>
        <Row style={{ gap: 6 }}>
          <View
            style={{
              width: 11,
              height: 11,
              borderRadius: 4,
              borderWidth: 1,
              borderColor: c.accent,
            }}
          />
          <Txt muted size={12}>
            {t("Hoy", "Today")}
          </Txt>
        </Row>
        <Txt muted size={12} style={{ textDecorationLine: "line-through" }}>
          {t("No disponible", "Unavailable")}
        </Txt>
        {!!start && (
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            hitSlop={6}
            onPress={() => onChange("", "")}
          >
            <Txt bold size={13} style={{ color: c.accent }}>
              {t("Borrar", "Clear")}
            </Txt>
          </Pressable>
        )}
      </Row>
    </>
  );
}
