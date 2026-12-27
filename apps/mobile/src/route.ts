import { useEffect, useRef, useState } from "react";
import { Linking, Platform } from "react-native";
const web = Platform.OS === "web" && typeof window !== "undefined";
export const tabs = ["/", "/favoritos", "/viajes", "/cuenta", "/mensajes"];
export const homePath = (id: string) => "/alojamiento/" + id;
export function parse(path: string) {
  const [, first = "", second = "", third = ""] = path.split("/");
  const id = /^[a-f0-9]{24}$/.test(second) ? second : "";
  const detail = first === "alojamiento" ? id : "";
  const host =
    first !== "anfitrion" ? "" : second === "nuevo" ? second : id || "lista";
  const settings = first === "configuracion",
    help = first === "ayuda",
    alerts = first === "notificaciones";
  const thread = first === "mensajes" ? id : "";
  const contact =
    first === "mensajes" && second === "nuevo" && /^[a-f0-9]{24}$/.test(third)
      ? third
      : "";
  return {
    settings,
    help,
    alerts,
    thread,
    contact,
    tab:
      host || settings || help || alerts
        ? 3
        : Math.max(0, tabs.indexOf("/" + first)),
    detail,
    booking: !!detail && third === "reservar",
    host,
    reset: first === "restablecer",
  };
}
export function requiresLogin(path: string) {
  const { booking, host, tab, alerts } = parse(path);
  return alerts || booking || !!host || tab === 2 || tab === 4;
}
export function parent(path: string) {
  const { detail, booking, host, settings, help, alerts, thread, contact } =
    parse(path);
  if (settings || help || alerts) return "/cuenta";
  if (thread || contact) return "/mensajes";
  if (booking) return homePath(detail);
  if (host) return host === "lista" ? "/cuenta" : "/anfitrion";
  return "/";
}
// Accepts croalquileres://alojamiento/id and Expo Go links such as exp://host/--/alojamiento/id.
export function fromLink(url: string | null) {
  const path =
    url?.match(/^croalquileres:\/\/\/?([^?#]*)/)?.[1] ??
    url?.match(/\/--\/([^?#]*)/)?.[1];
  return path ? "/" + path.replace(/\/+$/, "") : "";
}
export function useRoute() {
  const [path, set] = useState(web ? window.location.pathname : "/");
  const previous = useRef<string[]>([]);
  useEffect(() => {
    if (web) {
      const sync = () => set(window.location.pathname);
      window.addEventListener("popstate", sync);
      return () => window.removeEventListener("popstate", sync);
    }
    const visit = (url: string | null) => {
      const to = fromLink(url);
      if (to) set(to);
    };
    Linking.getInitialURL()
      .then(visit)
      .catch(() => {});
    const sub = Linking.addEventListener("url", (e) => visit(e.url));
    return () => sub.remove();
  }, []);
  function push(to: string) {
    if (to === path) return;
    if (web)
      window.history.pushState(
        { depth: (window.history.state?.depth ?? 0) + 1 },
        "",
        to,
      );
    else previous.current.push(path);
    set(to);
  }
  function replace(to: string) {
    if (web) window.history.replaceState(window.history.state, "", to);
    set(to);
  }
  function back() {
    // A shared link has no earlier screen, so it goes up one level instead.
    if (web && window.history.state?.depth) window.history.back();
    else replace((!web && previous.current.pop()) || parent(path));
  }
  return { path, push, replace, back };
}
