import React, { useState } from "react";
import { View } from "react-native";
import Slider from "@react-native-community/slider";
import { amenities } from "@cro/shared";
import { amenityInfo } from "./place";
import { Calendar } from "./Calendar";
import { Btn, Row, Txt, Panel, useUI } from "./ui";
export const blank = {
  q: "",
  features: "",
  province: "",
  canton: "",
  district: "",
  minPrice: 0,
  maxPrice: 300,
  guests: 0,
  rooms: 0,
  sort: "low",
  start: "",
  end: "",
  page: 1,
};
export type Filter = typeof blank;
export function Counter({
  value,
  label,
  min = 0,
  max = 12,
  set,
}: {
  value: number;
  label: string;
  min?: number;
  max?: number;
  set: (v: number) => void;
}) {
  const { t } = useUI();
  return (
    <Row style={{ justifyContent: "space-between" }}>
      <Txt bold>{label}</Txt>
      <Row>
        <Btn
          small
          hide
          icon="minus"
          label={t("Reducir ", "Decrease ") + label}
          disabled={value <= min}
          onPress={() => set(value - 1)}
        />
        <Txt bold style={{ minWidth: 26, textAlign: "center" }}>
          {value || "—"}
        </Txt>
        <Btn
          small
          hide
          icon="plus"
          label={t("Aumentar ", "Increase ") + label}
          disabled={value >= max}
          onPress={() => set(value + 1)}
        />
      </Row>
    </Row>
  );
}
export function Dates({
  incomplete,
  filter,
  update,
}: {
  incomplete: (value: boolean) => void;
  filter: Filter;
  update: (changes: Partial<Filter>) => void;
}) {
  const { t } = useUI();
  const [[start, end], pick] = useState([filter.start, filter.end]);
  // The search only changes once both days are chosen.
  const change = (a: string, b: string) => {
    pick([a, b]);
    incomplete(!!a && !b);
    if (!a === !b) update({ start: a, end: b });
  };
  return (
    <Panel>
      <Txt bold>
        {t("Mostrar solo lo disponible", "Show only available stays")}
      </Txt>
      <Calendar start={start} end={end} onChange={change} />
      {start && !end && (
        <Txt muted>
          {t("Elegí la fecha de salida", "Choose a departure date")}
        </Txt>
      )}
    </Panel>
  );
}
export function Extra({
  filter,
  update,
}: {
  filter: Filter;
  update: (changes: Partial<Filter>) => void;
}) {
  const { c, t } = useUI();
  return (
    <Panel>
      <Row>
        {(["minPrice", "maxPrice"] as const).map((key, i) => {
          const label = i ? t("Máximo", "Max") : t("Mínimo", "Min");
          return (
            <View key={key} style={{ flex: 1, minWidth: 130, gap: 7 }}>
              <Txt bold size={14}>
                {label} · {filter[key]} USD
                {i && filter.maxPrice === 300 ? "+" : ""}
              </Txt>
              <Slider
                accessibilityLabel={label}
                minimumValue={0}
                maximumValue={300}
                step={5}
                value={filter[key]}
                onValueChange={(value) =>
                  update({
                    [key]: i
                      ? Math.max(filter.minPrice, value)
                      : Math.min(filter.maxPrice, value),
                  })
                }
                thumbTintColor={c.primary}
                minimumTrackTintColor={c.accent}
                maximumTrackTintColor={c.line}
                style={{ height: 30, width: "100%" }}
              />
            </View>
          );
        })}
      </Row>
      <Counter
        label={t("Huéspedes", "Guests")}
        value={filter.guests}
        set={(v) => update({ guests: v })}
      />
      <Counter
        label={t("Habitaciones", "Rooms")}
        value={filter.rooms}
        max={8}
        set={(v) => update({ rooms: v })}
      />
      <Txt bold>{t("Servicios", "Amenities")}</Txt>
      <Row>
        {amenities.map((key) => {
          const [icon, es, en] = amenityInfo[key],
            keys = filter.features.split(",").filter(Boolean),
            selected = keys.includes(key);
          return (
            <Btn
              small
              key={key}
              active={selected}
              icon={selected ? "check" : icon}
              label={t(es, en)}
              onPress={() =>
                update({
                  features: (selected
                    ? keys.filter((x) => x !== key)
                    : [...keys, key]
                  ).join(","),
                })
              }
            />
          );
        })}
      </Row>
      <Txt bold>{t("Ordenar por", "Sort by")}</Txt>
      <Row>
        {[
          ["low", t("Menor precio", "Lowest price")],
          ["high", t("Mayor precio", "Highest price")],
          ["rating", t("Valoración", "Rating")],
        ].map(([sort, label]) => (
          <Btn
            key={sort}
            small
            active={filter.sort === sort}
            label={label}
            onPress={() => update({ sort })}
          />
        ))}
      </Row>
    </Panel>
  );
}
