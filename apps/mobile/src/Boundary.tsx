import React, { Component } from "react";
import { View } from "react-native";
import { cache } from "./client";
import { Btn, Txt, useUI } from "./ui";
function Crash({ retry }: { retry: () => void }) {
  const { c, t } = useUI();
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexGrow: 1,
        gap: 14,
        padding: 24,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: c.bg,
      }}
    >
      <Txt bold size={22} style={{ textAlign: "center" }}>
        {t("Algo salió mal", "Something went wrong")}
      </Txt>
      <Txt muted style={{ textAlign: "center" }}>
        {t(
          "No pudimos mostrar esta pantalla. Si estabas reservando, revisá Mis viajes antes de repetir.",
          "We could not show this screen. If you were booking, check My trips before retrying.",
        )}
      </Txt>
      <Btn primary label={t("Reintentar", "Try again")} onPress={retry} />
    </View>
  );
}
export class Boundary extends Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  retry = () => {
    // Cached data may be what broke the screen.
    cache.clear();
    this.setState({ failed: false });
  };
  render() {
    return this.state.failed ? (
      <Crash retry={this.retry} />
    ) : (
      this.props.children
    );
  }
}
