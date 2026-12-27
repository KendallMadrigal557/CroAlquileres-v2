import { expect, it, vi } from "vitest";
vi.mock("react-native", () => ({ Platform: { OS: "ios" }, Linking: {} }));
import { fromLink, parent, parse, requiresLogin } from "./route";
const id = "a".repeat(24);
it("reads every screen from its address", () => {
  expect(parse("/")).toMatchObject({ tab: 0, detail: "", host: "" });
  expect(parse("/viajes").tab).toBe(2);
  expect(parse("/alojamiento/" + id)).toMatchObject({
    detail: id,
    booking: false,
  });
  expect(parse("/alojamiento/" + id + "/reservar").booking).toBe(true);
  expect(parse("/anfitrion").host).toBe("lista");
  expect(parse("/anfitrion/nuevo").host).toBe("nuevo");
  expect(parse("/restablecer").reset).toBe(true);
  expect(parse("/alojamiento/../../x")).toMatchObject({ tab: 0, detail: "" });
});
it("goes up one level when there is no history", () => {
  expect(parent("/alojamiento/" + id + "/reservar")).toBe("/alojamiento/" + id);
  expect(parent("/alojamiento/" + id)).toBe("/");
  expect(parent("/anfitrion/" + id)).toBe("/anfitrion");
});
it("opens app links and ignores unrelated ones", () => {
  expect(fromLink("croalquileres://alojamiento/" + id)).toBe(
    "/alojamiento/" + id,
  );
  expect(fromLink("exp://10.0.2.2:8082/--/viajes")).toBe("/viajes");
  expect(fromLink("exp://10.0.2.2:8082")).toBe("");
  expect(fromLink(null)).toBe("");
});

it("keeps browsing public and directs private links to account", () => {
  for (const path of [
    "/viajes",
    "/anfitrion",
    "/anfitrion/nuevo",
    "/alojamiento/" + id + "/reservar",
  ])
    expect(requiresLogin(path)).toBe(true);
  for (const path of [
    "/",
    "/favoritos",
    "/cuenta",
    "/ayuda",
    "/restablecer",
    "/alojamiento/" + id,
  ])
    expect(requiresLogin(path)).toBe(false);
});

it("routes chats and notices through login while settings and help stay public", () => {
  expect(parse("/mensajes/" + id)).toMatchObject({ tab: 4, thread: id });
  expect(parse("/mensajes/nuevo/" + id).contact).toBe(id);
  for (const path of ["/mensajes", "/mensajes/" + id, "/notificaciones"])
    expect(requiresLogin(path)).toBe(true);
  for (const path of ["/configuracion", "/ayuda"])
    expect(requiresLogin(path)).toBe(false);
});
