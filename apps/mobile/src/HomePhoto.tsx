import React, { useRef, useState, useMemo } from "react";
import {
  View,
  Image,
  Pressable,
  PanResponder,
  Modal,
  ScrollView,
  Platform,
  type ImageSourcePropType,
} from "react-native";
import Feather from "@expo/vector-icons/Feather";
import type { Property } from "@cro/shared";
import { photoUrl } from "./client";
import { SafeAreaView } from "react-native-safe-area-context";
import { useReducedMotion } from "./reduced";
import { Btn, Row, Txt, useUI } from "./ui";
const photos: Record<string, ImageSourcePropType[]> = {
  "Casa Brisa": [
    require("../assets/stay-6.jpg"),
    require("../assets/stay-27.jpg"),
    require("../assets/stay-25.jpg"),
  ],
  "Refugio Niebla": [
    require("../assets/stay-10.jpg"),
    require("../assets/stay-22.jpg"),
    require("../assets/stay-33.jpg"),
  ],
  "Villa Palma": [
    require("../assets/stay-0.jpg"),
    require("../assets/stay-5.jpg"),
    require("../assets/stay-13.jpg"),
  ],
  "Casa Arena": [
    require("../assets/stay-11.jpg"),
    require("../assets/stay-30.jpg"),
    require("../assets/stay-21.jpg"),
  ],
  "Cabaña Cedro": [
    require("../assets/stay-1.jpg"),
    require("../assets/stay-40.jpg"),
    require("../assets/stay-37.jpg"),
  ],
  "Villa Sol": [
    require("../assets/stay-3.jpg"),
    require("../assets/stay-29.jpg"),
    require("../assets/stay-26.jpg"),
  ],
  "Casa Coral": [
    require("../assets/stay-2.jpg"),
    require("../assets/stay-38.jpg"),
    require("../assets/stay-41.jpg"),
  ],
  "Bosque Alto": [
    require("../assets/stay-7.jpg"),
    require("../assets/stay-20.jpg"),
    require("../assets/stay-32.jpg"),
  ],
  "Mirador Sur": [
    require("../assets/stay-9.jpg"),
    require("../assets/stay-24.jpg"),
    require("../assets/stay-28.jpg"),
  ],
};
export function tripPhoto(cover?: string, gallery?: string) {
  return cover ? { uri: photoUrl(cover) } : photos[gallery ?? ""]?.[0];
}
export function HomePhoto({
  item,
  large = false,
  children,
}: {
  item: Property;
  large?: boolean;
  children?: React.ReactNode;
}) {
  const { c, t, open, money } = useUI();
  const [index, select] = useState(0);
  const list: ImageSourcePropType[] = useMemo(
    () =>
      item.photos?.length
        ? item.photos.map((id) => ({ uri: photoUrl(id) }))
        : (photos[item.gallery ?? item.name] ?? []),
    [item],
  );
  const [full, expand] = useState(false);
  const reduced = useReducedMotion();
  const pos = list.length ? index % list.length : 0;
  const move = (by: number) =>
    select((i) => (i + by + list.length) % list.length);
  React.useEffect(() => {
    if (!full || Platform.OS !== "web") return;
    function key(ev: KeyboardEvent) {
      if (ev.key === "Escape") expand(false);
      if (list.length > 1 && ev.key === "ArrowLeft") move(-1);
      if (list.length > 1 && ev.key === "ArrowRight") move(1);
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [full, list]);
  // With a mouse, the browser also sends a click when a swipe ends.
  const swiped = useRef(0);
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) =>
          Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderRelease: (_, g) => {
          swiped.current = Date.now();
          if (Math.abs(g.dx) > 30) move(g.dx < 0 ? 1 : -1);
        },
      }),
    [list],
  );
  return (
    <View
      {...swipe.panHandlers}
      style={{
        width: "100%",
        aspectRatio: large ? 1.52 : 1.6,
        borderRadius: 15,
        overflow: "hidden",
        backgroundColor: c.input,
        ...(Platform.OS === "web" ? { touchAction: "pan-y" } : {}),
      }}
    >
      <Pressable
        disabled={large && !list.length}
        accessibilityRole="button"
        accessibilityLabel={
          large
            ? t("Ampliar foto", "Expand photo")
            : t("Ver ", "Open ") + item.name
        }
        onPress={() => {
          if (Date.now() - swiped.current > 250)
            large ? expand(true) : open(item._id);
        }}
        style={{ position: "absolute", inset: 0 }}
      >
        {list.length ? (
          <Image
            source={list[index % list.length]}
            accessibilityLabel={
              (item.photos?.length
                ? t("Foto", "Photo")
                : t("Foto ilustrativa", "Illustrative photo")) +
              " " +
              (pos + 1)
            }
            style={{ width: "100%", height: "100%" }}
          />
        ) : (
          <View
            style={{
              flex: 1,
              gap: 8,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Feather name="image" size={34} color={c.muted} />
            <Txt muted>{t("Todavía sin fotos", "No photos yet")}</Txt>
          </View>
        )}
      </Pressable>
      {(list.length > 1 ? [-1, 1] : []).map((d) => (
        <Pressable
          key={d}
          accessibilityRole="button"
          accessibilityLabel={
            d < 0
              ? t("Foto anterior", "Previous photo")
              : t("Siguiente foto", "Next photo")
          }
          hitSlop={5}
          onPress={() => move(d)}
          style={({ pressed }) => ({
            position: "absolute",
            top: "50%",
            marginTop: -16,
            [d < 0 ? "left" : "right"]: 9,
            width: 32,
            height: 32,
            borderRadius: 20,
            backgroundColor: pressed ? c.primary : "#0d0d1266",
            alignItems: "center",
            justifyContent: "center",
          })}
        >
          <Feather
            name={d < 0 ? "chevron-left" : "chevron-right"}
            color="white"
            size={20}
          />
        </Pressable>
      ))}
      {list.length > 1 && (
        <View
          style={{
            position: "absolute",
            bottom: 11,
            left: 11,
            padding: 7,
            backgroundColor: "#0D0D1299",
            borderRadius: 15,
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
          }}
        >
          {list.map((_, i) => (
            <View
              key={i}
              style={{
                height: 6,
                width: i === pos ? 14 : 6,
                borderRadius: 5,
                backgroundColor: i === pos ? "white" : "#ffffff88",
              }}
            />
          ))}
        </View>
      )}
      {large ? (
        list.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("Abrir galería", "Open gallery")}
            onPress={() => expand(true)}
            style={{
              position: "absolute",
              bottom: 10,
              right: 10,
              backgroundColor: "#0D0D12BE",
              borderRadius: 20,
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}
          >
            <Row style={{ gap: 6 }}>
              <Feather name="maximize-2" color="white" size={15} />
              <Txt bold size={13} style={{ color: "white" }}>
                {pos + 1} / {list.length}
              </Txt>
            </Row>
          </Pressable>
        )
      ) : (
        <View
          style={{
            position: "absolute",
            bottom: 10,
            right: 10,
            backgroundColor: c.primary,
            borderRadius: 8,
            paddingVertical: 7,
            paddingHorizontal: 10,
          }}
        >
          <Txt bold size={15} style={{ color: "white" }}>
            {money(item.price)}{" "}
            <Txt size={12} style={{ color: "white" }}>
              / {t("noche", "night")}
            </Txt>
          </Txt>
        </View>
      )}
      <View style={{ position: "absolute", top: 10, right: 10 }}>
        {children}
      </View>
      {large && full && list.length > 0 && (
        <Modal
          visible
          presentationStyle="fullScreen"
          animationType={reduced ? "none" : "fade"}
          onRequestClose={() => expand(false)}
        >
          <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
            <Row style={{ padding: 14, flexWrap: "nowrap" }}>
              <View style={{ flex: 1 }}>
                <Txt bold size={18} numberOfLines={1}>
                  {item.name}
                </Txt>
                <Txt muted size={13} accessibilityLiveRegion="polite">
                  {pos + 1} / {list.length}
                </Txt>
              </View>
              <Btn
                icon="x"
                small
                label={t("Cerrar", "Close")}
                onPress={() => expand(false)}
              />
            </Row>
            <View
              {...swipe.panHandlers}
              style={{
                flex: 1,
                justifyContent: "center",
                ...(Platform.OS === "web" ? { touchAction: "pan-y" } : {}),
              }}
            >
              <Image
                source={list[pos]}
                resizeMode="contain"
                accessibilityLabel={item.name + " · " + (pos + 1)}
                style={{ width: "100%", height: "100%" }}
              />
              {list.length > 1 &&
                [-1, 1].map((d) => (
                  <View
                    key={d}
                    style={{
                      position: "absolute",
                      [d === 1 ? "right" : "left"]: 12,
                    }}
                  >
                    <Btn
                      hide
                      primary
                      icon={d === 1 ? "chevron-right" : "chevron-left"}
                      label={
                        d === 1
                          ? t("Siguiente foto", "Next photo")
                          : t("Foto anterior", "Previous photo")
                      }
                      onPress={() => move(d)}
                    />
                  </View>
                ))}
            </View>
            {list.length > 1 && (
              <View style={{ height: 96 }}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{
                    flexGrow: 1,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 9,
                    paddingHorizontal: 12,
                  }}
                >
                  {list.map((photo, i) => (
                    <Pressable
                      key={i}
                      accessibilityRole="button"
                      accessibilityLabel={
                        t("Ver foto ", "View photo ") + (i + 1)
                      }
                      accessibilityState={{ selected: pos === i }}
                      onPress={() => select(i)}
                      style={{
                        borderRadius: 13,
                        padding: 3,
                        borderWidth: 2,
                        borderColor: i === pos ? c.accent : "transparent",
                        opacity: i === pos ? 1 : 0.68,
                      }}
                    >
                      <Image
                        source={photo}
                        style={{ width: 75, height: 54, borderRadius: 8 }}
                      />
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}
          </SafeAreaView>
        </Modal>
      )}
    </View>
  );
}
