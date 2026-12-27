import { useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform } from "react-native";
// The browser has no native animation engine, so asking for it only logs a warning.
export const nativeDriver = Platform.OS !== "web";
let reduced = false;
const listeners = new Set<() => void>();
function update(value: boolean) {
  reduced = value;
  listeners.forEach((notify) => notify());
}
AccessibilityInfo.isReduceMotionEnabled()
  .then(update)
  .catch(() => {});
AccessibilityInfo.addEventListener("reduceMotionChanged", update);
// Follows the "reduce motion" setting of the phone or browser, also when it changes.
export const isReduced = () => reduced;
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};
export const useReducedMotion = () =>
  useSyncExternalStore(subscribe, isReduced, isReduced);
