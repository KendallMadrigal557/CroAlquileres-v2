import { Messages, Alerts, useInbox, unread } from "./src/messages";
import { Help } from "./src/Help";
import React, { useEffect, useRef, useState } from "react";
import {
  ScrollView,
  View,
  Pressable,
  useWindowDimensions,
  StatusBar,
  Image,
  RefreshControl,
  BackHandler,
  Linking,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { useFonts } from "expo-font";
import type { Exchange } from "@cro/shared";
import { cache, onExpired, read, send, write } from "./src/client";
import { homePath, parse, tabs, useRoute, requiresLogin } from "./src/route";
import { fmt } from "./src/Calendar";
import { HostEdit, HostList } from "./src/host";
import { ResetPassword } from "./src/reset";
import { Boundary } from "./src/Boundary";
import { Booking, BookBar } from "./src/booking";
import { Fade, Notice, Pill } from "./src/motion";
import { isReduced } from "./src/reduced";
import { Catalog } from "./src/catalog";
import { Details, Trips } from "./src/stays";
import { Account } from "./src/account";
import { Panel, Btn, Txt, Row, Context, dark, light } from "./src/ui";
export default function App() {
  return (
    <Boundary>
      <Main />
    </Boundary>
  );
}
function Main() {
  const [night, setNight] = useState(true);
  const [en, language] = useState(false);
  const [guest, guests] = useState<string[]>([]);
  const [colones, convert] = useState(false);
  const [message, say] = useState("");
  const [refresh, refreshing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function notify(text: string) {
    clearTimeout(timer.current);
    say(text);
    timer.current = setTimeout(() => say(""), 2400);
  }
  const readSetting = async (k: string) =>
    Platform.OS === "web"
      ? localStorage.getItem(k)
      : SecureStore.getItemAsync(k);
  async function setting(key: string, value: string) {
    try {
      if (Platform.OS === "web") localStorage.setItem(key, value);
      else await SecureStore.setItemAsync(key, value);
    } catch {
      notify(
        t(
          "Preferencias solo para esta sesión",
          "Preferences saved for this session only",
        ),
      );
    }
  }
  async function remember(ids: string[]) {
    guests(ids);
    await setting("cro-saved", JSON.stringify(ids));
  }
  useEffect(() => {
    Promise.all(
      ["cro-theme", "cro-lang", "cro-saved", "cro-money"].map(readSetting),
    )
      .then(([mode, lang, ids, currency]) => {
        convert(currency === "CRC");
        setNight(mode !== "light");
        language(lang === "en");
        const saved: unknown = ids && JSON.parse(ids);
        if (Array.isArray(saved))
          guests(saved.filter((v) => typeof v === "string"));
      })
      .catch(() => {});
    return () => clearTimeout(timer.current);
  }, []);
  const [loaded, fontError] = useFonts({
    UbuntuRegular: require("./assets/Ubuntu-Regular.ttf"),
    UbuntuBold: require("./assets/Ubuntu-Bold.ttf"),
    UbuntuItalic: require("./assets/Ubuntu-Italic.ttf"),
  });

  const [token, session] = useState("");
  const inbox = useInbox(!!token);
  const badge = unread(inbox.data);
  const [ready, start] = useState(false);
  const { path, push, replace, back } = useRoute();
  const {
    tab,
    detail,
    booking,
    host,
    reset,
    settings,
    help,
    alerts,
    thread,
    contact,
  } = parse(path);
  const [returnTo, rememberRoute] = useState("/");
  const redirect = ready && !token && requiresLogin(path);
  useEffect(() => {
    if (redirect) {
      rememberRoute(path);
      replace(tabs[3]);
    } else if (path !== tabs[3]) rememberRoute("/");
  }, [path, redirect]);
  const scroll = useRef<ScrollView>(null);
  const w = useWindowDimensions().width;
  const c = night ? dark : light;
  const t = (es: string, eng: string) => (en ? eng : es);
  const titles = [
    t("Inicio", "Home"),
    t("Favoritos", "Saved"),
    t("Mis viajes", "My trips"),
    token ? t("Perfil", "Profile") : t("Cuenta", "Account"),
    t("Mensajes", "Messages"),
  ];
  const icons = ["home", "heart", "calendar", "user", "comments"] as const;
  function go(n: number) {
    if (!token && requiresLogin(tabs[n])) {
      login(tabs[n]);
      return;
    }
    push(tabs[n]);
  }
  function login(destination = path) {
    rememberRoute(destination);
    push(tabs[3]);
  }
  async function save(v: string) {
    await write(v);
    // Signing in halfway through a booking keeps the dates already searched.
    const search = v ? cache.getQueryData(["search"]) : undefined;
    const discovery = v ? cache.getQueryData(["discovery"]) : undefined;
    cache.clear();
    if (search) cache.setQueryData(["search"], search);
    if (discovery) cache.setQueryData(["discovery"], discovery);
    session(v);
    if (!v) push("/");
    else if (path === tabs[3]) replace(returnTo);
    rememberRoute("/");
  }
  useEffect(() => {
    onExpired(() => {
      write("").catch(() => {});
      cache.clear();
      session("");
      notify(
        t(
          "Tu sesión venció. Volvé a ingresar.",
          "Your session expired. Please sign in again.",
        ),
      );
    });
  });
  useEffect(() => {
    read()
      .then(async (v) => {
        if (!v) return;
        await write(v);
        session(v);
      })
      .catch(() => session(""))
      .finally(() => start(true));
  }, []);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [path]);

  const exchange = useQuery(
    {
      queryKey: ["exchange"],
      queryFn: () => send<Exchange>("/exchange"),
      staleTime: 3600000,
    },
    cache,
  ).data;
  const rate = exchange?.rate;
  const inColones = (usd: number) =>
    "₡" +
    String(Math.round((usd * (rate ?? 0)) / 100) * 100).replace(
      /\B(?=(\d{3})+$)/g,
      "\u00a0",
    );
  const money = (usd: number) => (colones && rate ? inColones(usd) : "$" + usd);
  // Bookings are charged in dollars, so totals always show them.
  const both = (usd: number) =>
    "USD $" + usd + (colones && rate ? " (≈ " + inColones(usd) + ")" : "");
  const mobile = w < 740;
  const order = [0, 1, 2, 4, 3];
  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (path === "/") return false;
      back();
      return true;
    });
    return () => sub.remove();
  }, [path]);
  useEffect(() => {
    if (Platform.OS === "web" && !detail)
      document.title =
        (settings
          ? t("Configuración", "Settings") + " · "
          : help
            ? t("Ayuda", "Help") + " · "
            : alerts
              ? t("Notificaciones", "Notifications") + " · "
              : host
                ? t("Mis alojamientos", "My rentals") + " · "
                : tab
                  ? titles[tab] + " · "
                  : "") + "CroAlquileres";
  }, [path, en, token]);
  const navWidth = Math.min(w - 20, 690);
  const slot = (navWidth - 12) / 5;
  const logo = require("./assets/icon.png");
  if ((!loaded && !fontError) || !ready || redirect)
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#6559D6",
        }}
      >
        <Image source={logo} style={{ height: 112, width: 112 }} />
      </View>
    );
  const prefs = () => (
    <>
      <Row>
        <Btn
          small
          label={en ? "Español" : "English"}
          icon="globe"
          onPress={() => {
            language(!en);
            setting("cro-lang", en ? "es" : "en");
          }}
        />
        <Btn
          small
          label={
            night
              ? t("Modo claro", "Light mode")
              : t("Modo oscuro", "Dark mode")
          }
          icon={night ? "sun" : "moon"}
          onPress={() => {
            setNight(!night);
            setting("cro-theme", night ? "light" : "dark");
          }}
        />
        {!!rate && (
          <Btn
            small
            icon="dollar-sign"
            label={
              colones
                ? t("Precios en dólares", "Prices in dollars")
                : t("Precios en colones", "Prices in colones")
            }
            onPress={() => {
              convert(!colones);
              setting("cro-money", colones ? "USD" : "CRC");
            }}
          />
        )}
      </Row>
      {!!rate && !!exchange?.date && (
        <Txt
          muted
          size={13}
          accessibilityRole="link"
          onPress={() =>
            Linking.openURL("https://www.exchangerate-api.com").catch(() => {})
          }
        >
          {t("Referencia", "Reference")}: ₡
          {en ? rate.toFixed(2) : rate.toFixed(2).replace(".", ",")}{" "}
          {t("por dólar", "per dollar")} · {fmt(exchange.date)} · Rates By
          Exchange Rate API
        </Txt>
      )}
    </>
  );
  const nav = (
    <View
      style={{
        backgroundColor: c.nav,
        borderRadius: 34,
        flexDirection: "row",
        alignSelf: "center",
        width: "100%",
        maxWidth: 690,
        alignItems: "center",
        justifyContent: "space-around",
        height: 60,
        boxShadow: c.navShadow,
        borderWidth: 1,
        borderColor: c.edge,
        paddingHorizontal: 5,
        paddingVertical: 5,
      }}
    >
      <Pill index={order.indexOf(tab)} slot={slot} color={c.primary} />
      {order.map((i) => (
        <Pressable
          key={i}
          accessibilityRole="button"
          accessibilityState={{ selected: tab === i }}
          accessibilityLabel={titles[i]}
          onPress={() => go(i)}
          style={{
            flex: 1,
            minWidth: 0,
            paddingHorizontal: 2,
            height: 46,
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "row",
            gap: 9,
            borderRadius: 26,
          }}
        >
          <FontAwesome
            name={icons[i]}
            size={mobile ? 22 : 19}
            color={tab === i ? c.onPrimary : c.navText}
          />
          {i === 4 && !!badge.messages && (
            <View
              style={{
                position: "absolute",
                top: 4,
                right: 6,
                width: 9,
                height: 9,
                borderRadius: 5,
                backgroundColor: tab === 4 ? c.onPrimary : c.accent,
              }}
            />
          )}
          {!mobile && (
            <Txt
              bold
              size={14}
              style={{ color: tab === i ? c.onPrimary : c.navText }}
            >
              {titles[i]}
            </Txt>
          )}
        </Pressable>
      ))}
    </View>
  );
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={cache}>
        <Context.Provider
          value={{
            c,
            t,
            token,
            save,
            login: () => login(),
            open: (id) => push(homePath(id)),
            push,
            replace,
            money,
            both,
            trips: () => go(2),
            home: () => go(0),
            back,
            book: () => {
              const destination = homePath(detail) + "/reservar";
              if (token) push(destination);
              else login(destination);
            },
            top: (animated = true) =>
              scroll.current?.scrollTo({
                y: 0,
                animated: animated && !isReduced(),
              }),
            notify,
            bottom: () => scroll.current?.scrollToEnd({ animated: false }),
            guest,
            remember,
          }}
        >
          <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
            <StatusBar barStyle={night ? "light-content" : "dark-content"} />
            <Row
              style={{
                width: "100%",
                maxWidth: 1110,
                paddingHorizontal: 18,
                alignSelf: "center",
                justifyContent: "space-between",
                paddingTop: mobile ? 12 : 22,
                paddingBottom: 8,
              }}
            >
              <Pressable accessibilityRole="button" onPress={() => go(0)}>
                <Row style={{ gap: 8 }}>
                  <Image
                    source={logo}
                    style={{
                      height: mobile ? 33 : 39,
                      width: mobile ? 33 : 39,
                      borderRadius: 11,
                    }}
                  />
                  <Txt bold size={mobile ? 20 : 25}>
                    Cro
                    <Txt
                      bold
                      size={mobile ? 20 : 25}
                      style={{ color: c.accent }}
                    >
                      Alquileres
                    </Txt>
                  </Txt>
                </Row>
              </Pressable>
              {detail ||
              settings ||
              alerts ||
              help ||
              thread ||
              contact ||
              host ||
              reset ||
              (tab === 3 && !token && returnTo !== "/") ? (
                <Btn
                  small
                  icon="arrow-left"
                  label={t("Volver", "Back")}
                  onPress={back}
                />
              ) : token ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("Notificaciones", "Notifications")}
                  onPress={() => push("/notificaciones")}
                  style={{
                    padding: 10,
                    backgroundColor: c.panel,
                    borderRadius: 30,
                    borderWidth: 1,
                    borderColor: c.control,
                  }}
                >
                  <FontAwesome name="bell-o" size={20} color={c.accent} />
                  {!!badge.total && (
                    <View
                      style={{
                        position: "absolute",
                        top: -4,
                        right: -6,
                        backgroundColor: c.primary,
                        borderRadius: 14,
                        minWidth: 20,
                        alignItems: "center",
                        paddingHorizontal: 4,
                      }}
                    >
                      <Txt bold size={12} style={{ color: c.onPrimary }}>
                        {badge.total > 99 ? "99+" : badge.total}
                      </Txt>
                    </View>
                  )}
                </Pressable>
              ) : tab !== 3 ? (
                <Btn
                  small
                  icon="user"
                  label={t("Ingresar", "Sign in")}
                  onPress={() => go(3)}
                />
              ) : null}
            </Row>
            <ScrollView
              ref={scroll}
              refreshControl={
                <RefreshControl
                  refreshing={refresh}
                  tintColor={c.accent}
                  onRefresh={async () => {
                    refreshing(true);
                    try {
                      await cache.invalidateQueries();
                    } finally {
                      refreshing(false);
                    }
                  }}
                />
              }
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingHorizontal: 18,
                paddingTop: mobile ? 12 : 18,
                paddingBottom: 28,
              }}
            >
              <View
                style={{
                  maxWidth: booking
                    ? 740
                    : detail
                      ? 1074
                      : tab >= 2 || reset
                        ? 680
                        : 1074,
                  width: "100%",
                  alignSelf: "center",
                  gap: 16,
                }}
              >
                <Fade key={path}>
                  <Boundary>
                    {reset ? (
                      <ResetPassword done={() => replace(tabs[3])} />
                    ) : host === "lista" ? (
                      <HostList />
                    ) : host ? (
                      <HostEdit id={host} />
                    ) : booking ? (
                      <Booking id={detail} />
                    ) : detail ? (
                      <Details id={detail} />
                    ) : settings ? (
                      <>
                        <Txt bold size={25}>
                          {t("Configuración", "Settings")}
                        </Txt>
                        <Panel>
                          <Txt bold>
                            {t(
                              "Idioma, apariencia y moneda",
                              "Language, appearance and currency",
                            )}
                          </Txt>
                          {prefs()}
                        </Panel>
                      </>
                    ) : help ? (
                      <Help />
                    ) : alerts ? (
                      <Alerts data={inbox.data} error={inbox.error} />
                    ) : tab === 4 ? (
                      <Messages
                        thread={thread}
                        contact={contact}
                        data={inbox.data}
                        error={inbox.error}
                      />
                    ) : tab === 3 ? (
                      <Account key={token ? "in" : "out"} returnTo={returnTo} />
                    ) : tab === 2 ? (
                      <Trips />
                    ) : (
                      <Catalog saved={tab === 1} />
                    )}
                  </Boundary>
                </Fade>
                <Txt muted size={13} style={{ textAlign: "center" }}>
                  {t(
                    "Proyecto académico · Alojamientos ficticios · Pagos simulados",
                    "Academic project · Fictional stays · Simulated payments",
                  )}
                </Txt>
              </View>
            </ScrollView>
            <View
              pointerEvents="box-none"
              style={{ marginHorizontal: 10, marginTop: 8, marginBottom: 16 }}
            >
              {detail ? booking ? null : <BookBar id={detail} /> : nav}
            </View>
            {!!message && <Notice text={message} />}
          </SafeAreaView>
        </Context.Provider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
