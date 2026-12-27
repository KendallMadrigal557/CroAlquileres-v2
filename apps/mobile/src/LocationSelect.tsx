import React, { useState } from "react";
import { View, Pressable, Modal, ScrollView } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import { useReducedMotion } from "./reduced";
import { Txt, useUI } from "./ui";

export function LocationSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) {
  const { c, t } = useUI();
  const reduced = useReducedMotion();
  const [open, set] = useState(false);
  const any = t(label === "Provincia" ? "Todas" : "Todos", "All");
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
      <Txt size={13} bold>
        {label}
      </Txt>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        onPress={() => set(true)}
        style={{
          height: 40,
          backgroundColor: value ? c.tint : c.input,
          borderColor: value || open ? c.accent : c.line,
          borderWidth: 1,
          borderRadius: 7,
          paddingHorizontal: 9,
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        <Txt muted={!value} size={14} numberOfLines={1} style={{ flex: 1 }}>
          {value || any}
        </Txt>
        <Feather name="chevron-down" color={c.text} size={15} />
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType={reduced ? "none" : "fade"}
        onRequestClose={() => set(false)}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            backgroundColor: "#000a",
            padding: 24,
          }}
        >
          <Pressable
            accessibilityLabel={t("Cerrar", "Close")}
            onPress={() => set(false)}
            style={{ position: "absolute", inset: 0 }}
          />
          <View
            style={{
              width: "100%",
              maxWidth: 340,
              maxHeight: "80%",
              borderRadius: 20,
              backgroundColor: c.panel,
              padding: 18,
            }}
          >
            <Txt bold size={20} style={{ marginBottom: 12 }}>
              {label}
            </Txt>
            <ScrollView>
              {["", ...options].map((option) => (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  onPress={() => {
                    onChange(option);
                    set(false);
                  }}
                  style={{
                    padding: 13,
                    borderRadius: 9,
                    flexDirection: "row",
                    justifyContent: "space-between",
                    backgroundColor: value === option ? c.tint : undefined,
                  }}
                >
                  <Txt bold={value === option}>{option || any}</Txt>
                  {value === option && (
                    <Feather name="check" size={18} color={c.accent} />
                  )}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
