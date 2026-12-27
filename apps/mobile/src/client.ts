import axios from "axios";
import { QueryClient } from "@tanstack/react-query";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
const bundled =
  Platform.OS === "web" &&
  typeof window !== "undefined" &&
  window.location.port === "4100";
const web = Platform.OS === "web";
const baseURL = bundled
  ? "/api/v1"
  : web &&
      typeof window !== "undefined" &&
      window.location.hostname === "localhost" &&
      window.location.port === "8082"
    ? "http://localhost:4100/api/v1"
    : process.env.EXPO_PUBLIC_API_URL || "http://127.0.0.1:4100/api/v1";
export const photoUrl = (id: string) => baseURL + "/photos/" + id;
const http = axios.create({
  baseURL,
  timeout: 10000,
  withCredentials: web,
});
export const cache = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30000 } },
});
let token = "";
let expired = () => {};
export const onExpired = (handler: () => void) => {
  expired = handler;
};
export async function read() {
  if (!web) return SecureStore.getItemAsync("cro");
  sessionStorage.removeItem("cro");
  const selector = sessionStorage.getItem("cro-tab");
  return selector && /^[a-f0-9]{24}$/.test(selector) ? selector : null;
}
export async function write(value: string) {
  token = value;
  if (Platform.OS === "web") {
    if (value) sessionStorage.setItem("cro-tab", value);
    else sessionStorage.removeItem("cro-tab");
  } else if (value) await SecureStore.setItemAsync("cro", value);
  else await SecureStore.deleteItemAsync("cro");
}
export async function send<T = void>(
  url: string,
  method = "GET",
  data?: unknown,
  params?: object,
  options: {
    headers?: Record<string, string>;
    timeout?: number;
    responseType?: "arraybuffer";
  } = {},
): Promise<T> {
  const used = token;
  try {
    return (
      await http.request({
        url,
        method,
        data,
        params,
        ...options,
        headers: {
          ...options.headers,
          ...(web
            ? { "X-Cro-Web": "1", ...(used ? { "X-Cro-Session": used } : {}) }
            : used
              ? { Authorization: "Bearer " + used }
              : {}),
        },
      })
    ).data;
  } catch (err) {
    // A late reply for a previous session must not close the current one.
    if (
      used &&
      used === token &&
      url !== "/auth/session" &&
      errorCode(err) === "AUTH"
    ) {
      token = "";
      expired();
    }
    throw err;
  }
}
export const errorCode = (err: unknown) =>
  axios.isAxiosError(err)
    ? (err.response?.data?.error ?? "NETWORK")
    : "INVALID";
