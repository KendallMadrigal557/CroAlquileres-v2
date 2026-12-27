import React, { useRef, useEffect } from "react";
import { Animated, View } from "react-native";
import { isReduced, nativeDriver, useReducedMotion } from "./reduced";
import Feather from "@expo/vector-icons/Feather";
import { Btn, Panel, Txt, useUI, type Glyph } from "./ui";
export function Fade({ children }: { children: React.ReactNode }) {
  const opacity = useRef(new Animated.Value(isReduced() ? 1 : 0.55)).current;
  useEffect(() => {
    if (isReduced()) {
      opacity.setValue(1);
      return;
    }
    const anim = Animated.timing(opacity, {
      toValue: 1,
      duration: 180,
      useNativeDriver: nativeDriver,
    });
    anim.start();
    return () => anim.stop();
  }, []);
  return <Animated.View style={{ opacity, gap: 16 }}>{children}</Animated.View>;
}
// Marks the active tab. It owns its value, so it always appears in the right place
// after opening a link, rotating the phone or coming back from another screen.
export function Pill({
  index,
  slot,
  color,
}: {
  index: number;
  slot: number;
  color: string;
}) {
  const x = useRef(new Animated.Value(index * slot)).current;
  const shown = useRef(slot);
  useEffect(() => {
    const resized = shown.current !== slot;
    shown.current = slot;
    if (resized || isReduced()) {
      x.stopAnimation();
      x.setValue(index * slot);
      return;
    }
    const anim = Animated.timing(x, {
      toValue: index * slot,
      duration: 180,
      useNativeDriver: nativeDriver,
    });
    anim.start();
    return () => anim.stop();
  }, [index, slot]);
  return (
    <Animated.View
      style={{
        pointerEvents: "none",
        position: "absolute",
        top: 6,
        left: 7,
        width: slot - 4,
        height: 46,
        borderRadius: 26,
        backgroundColor: color,
        transform: [{ translateX: x }],
      }}
    />
  );
}
export function pulse(scale: Animated.Value) {
  if (isReduced()) return;
  Animated.sequence([
    Animated.timing(scale, {
      toValue: 1.22,
      duration: 90,
      useNativeDriver: nativeDriver,
    }),
    Animated.spring(scale, {
      toValue: 1,
      speed: 25,
      bounciness: 8,
      useNativeDriver: nativeDriver,
    }),
  ]).start();
}
export function Empty({
  icon,
  title,
  body,
  label,
  onPress,
}: {
  icon: Glyph;
  title: string;
  body: string;
  label: string;
  onPress: () => void;
}) {
  const { c } = useUI();
  return (
    <Panel style={{ alignItems: "center", paddingVertical: 36 }}>
      <View style={{ backgroundColor: c.tint, padding: 19, borderRadius: 50 }}>
        <Feather name={icon} size={32} color={c.accent} />
      </View>
      <Txt size={21} bold style={{ textAlign: "center" }}>
        {title}
      </Txt>
      <Txt muted style={{ maxWidth: 410, textAlign: "center" }}>
        {body}
      </Txt>
      <Btn primary label={label} onPress={onPress} />
    </Panel>
  );
}
export function Skeleton({ width }: { width?: number }) {
  const { c } = useUI();
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence(
        [0.5, 1].map((toValue) =>
          Animated.timing(opacity, {
            toValue,
            duration: 550,
            useNativeDriver: nativeDriver,
          }),
        ),
      ),
    );
    loop.start();
    return () => {
      loop.stop();
      opacity.setValue(1);
    };
  }, [reduced]);
  return (
    <Animated.View
      style={{
        opacity,
        width,
        padding: 14,
        backgroundColor: c.panel,
        borderRadius: 20,
        gap: 12,
      }}
    >
      <View
        style={{
          backgroundColor: c.edge,
          aspectRatio: 1.6,
          width: "100%",
          borderRadius: 15,
        }}
      />
      <View
        style={{
          backgroundColor: c.edge,
          height: 18,
          width: "68%",
          borderRadius: 7,
        }}
      />
      <View
        style={{
          backgroundColor: c.edge,
          height: 14,
          width: "45%",
          borderRadius: 7,
        }}
      />
    </Animated.View>
  );
}
export function Notice({ text }: { text: string }) {
  const { c } = useUI();
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        alignSelf: "center",
        top: 66,
        maxWidth: "90%",
        zIndex: 10,
      }}
    >
      <Fade>
        <View
          style={{
            backgroundColor: c.nav,
            borderRadius: 18,
            paddingHorizontal: 18,
            paddingVertical: 12,
            boxShadow: c.navShadow,
            borderWidth: 1,
            borderColor: c.edge,
          }}
        >
          <Txt
            accessibilityLiveRegion="polite"
            bold
            style={{ color: c.navText }}
          >
            {text}
          </Txt>
        </View>
      </Fade>
    </View>
  );
}
