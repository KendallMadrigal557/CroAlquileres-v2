import React, { useState } from "react";
import { Linking, Platform, Share } from "react-native";
import type { Amenity, Property } from "@cro/shared";
import { homePath } from "./route";
import { Btn, Txt, useUI, type Glyph } from "./ui";
export const amenityInfo: Record<Amenity, [Glyph, string, string]> = {
  wifi: ["wifi", "Wi-Fi", "Wi-Fi"],
  kitchen: ["coffee", "Cocina", "Kitchen"],
  parking: ["truck", "Parqueo", "Parking"],
  air: ["wind", "Aire acondicionado", "Air conditioning"],
  terrace: ["sun", "Terraza", "Terrace"],
  pool: ["droplet", "Piscina", "Pool"],
  pets: ["heart", "Acepta mascotas", "Pets allowed"],
};
export function PlaceMap({
  location: { lat, lng },
}: {
  location: { lat: number; lng: number };
}) {
  const { t, c } = useUI();
  const [open, show] = useState(false);
  const page = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=13/${lat}/${lng}`;
  const box = [lng - 0.04, lat - 0.025, lng + 0.04, lat + 0.025]
    .map((v) => v.toFixed(3))
    .join("%2C");
  return (
    <>
      {/* The map comes from another service, so it only loads on request. */}
      {open ? (
        React.createElement("iframe", {
          title: t("Mapa de la zona", "Map of the area"),
          src: `https://www.openstreetmap.org/export/embed.html?bbox=${box}&layer=mapnik&marker=${lat}%2C${lng}`,
          style: {
            width: "100%",
            height: 300,
            border: "1px solid " + c.edge,
            borderRadius: 15,
          },
        })
      ) : (
        <Btn
          icon="map"
          label={t("Ver la zona en el mapa", "Show the area on a map")}
          onPress={() =>
            Platform.OS === "web"
              ? show(true)
              : Linking.openURL(page).catch(() => {})
          }
        />
      )}
      <Txt muted size={12}>
        {t(
          "Ubicación aproximada, a cerca de 1 km. Mapa de OpenStreetMap.",
          "Approximate location, within about 1 km. Map by OpenStreetMap.",
        )}
      </Txt>
    </>
  );
}
export function ShareBtn({ item }: { item: Property }) {
  const { t, notify } = useUI();
  async function share() {
    const path = homePath(item._id);
    try {
      if (Platform.OS !== "web") {
        const site = process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/+$/, "");
        const link = site ? site + path : "croalquileres:/" + path;
        await Share.share({ message: item.name + "\n" + link });
        return;
      }
      const url = window.location.origin + path;
      if (navigator.share) await navigator.share({ title: item.name, url });
      else {
        await navigator.clipboard.writeText(url);
        notify(t("Enlace copiado", "Link copied"));
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError")
        notify(t("No se pudo compartir", "Could not share"));
    }
  }
  return (
    <Btn small icon="share-2" label={t("Compartir", "Share")} onPress={share} />
  );
}
