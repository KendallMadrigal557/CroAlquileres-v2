import React from "react";
import { Platform } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { send } from "./client";
import { Btn, useUI } from "./ui";
export function Receipt({ id }: { id: string }) {
  const { t, notify } = useUI();
  const action = useMutation({
    mutationFn: async () => {
      const bytes = await send<ArrayBuffer>(
        "/reservations/" + id + "/receipt",
        "GET",
        undefined,
        undefined,
        { responseType: "arraybuffer" },
      );
      const name = "CroAlquileres-" + id + ".pdf";
      if (Platform.OS === "web") {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([bytes], { type: "application/pdf" }),
        );
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      } else {
        const { File, Paths } = await import("expo-file-system");
        const { shareAsync } = await import("expo-sharing");
        const file = new File(Paths.cache, name);
        file.create({ overwrite: true });
        file.write(new Uint8Array(bytes));
        await shareAsync(file.uri, {
          mimeType: "application/pdf",
          UTI: "com.adobe.pdf",
        });
      }
    },
    onError: () =>
      notify(t("No se pudo abrir el comprobante.", "Could not open receipt.")),
  });
  return (
    <Btn
      small
      icon="download"
      label={t("Comprobante PDF", "PDF receipt")}
      onPress={() => action.mutate()}
      loading={action.isPending}
    />
  );
}
