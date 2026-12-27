import React, { useState } from "react";
import { View } from "react-native";
import type { Review } from "@cro/shared";
import { useQuery, useMutation } from "@tanstack/react-query";
import { cache, send } from "./client";
import { Panel, Row, Txt, Field, Btn, Feedback, useUI } from "./ui";
import { useMe } from "./catalog";
export function Account({ returnTo }: { returnTo: string }) {
  const { c, t, save, token, notify, trips, open, push } = useUI();
  const [mailed, tell] = useState(false);
  const me = useMe();
  const [register, toggle] = useState(false);
  const [email, mail] = useState("");
  const [password, pass] = useState("");
  const [name, type] = useState("");
  const [current, old] = useState("");
  const [editing, edit] = useState(false);
  const [passwordForm, expand] = useState(false);
  const [history, show] = useState(false);
  const reviews = useQuery({
    queryKey: ["my-reviews"],
    queryFn: () =>
      send<(Review & { name: string; propertyId: string })[]>("/me/reviews"),
    enabled: history && !!token,
  });
  const action = useMutation({
    mutationFn: async (mode: string) => {
      if (mode === "rename") {
        await send("/me", "PATCH", { name: name.trim() });
        await me.refetch();
        edit(false);
        cache.invalidateQueries({ queryKey: ["my-reviews"] });
        notify(t("Nombre actualizado", "Name updated"));
        return;
      }
      if (mode === "forgot") {
        await send("/auth/forgot", "POST", { email: email.trim() });
        tell(true);
        return;
      }
      if (mode === "exit") {
        try {
          await send("/auth/session", "DELETE");
        } finally {
          await save("");
        }
        return;
      }
      if (token) {
        await send("/me/password", "PUT", { current, password });
        await save("");
        return;
      }
      const user = await send<{ token: string; selector?: string }>(
        "/auth/" + (register ? "register" : "login"),
        "POST",
        { ...(register ? { name } : {}), email: email.trim(), password },
      );
      await save(user.selector ?? user.token);
    },
  });
  return (
    <Panel
      style={{
        alignSelf: "center",
        width: "100%",
        maxWidth: 440,
        marginTop: 16,
        backgroundColor: c.panel,
      }}
    >
      {token && (
        <View
          style={{
            alignSelf: "center",
            borderRadius: 40,
            width: 72,
            height: 72,
            backgroundColor: c.primary,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Txt bold size={26} style={{ color: c.onPrimary }}>
            {me.data?.name
              .split(" ")
              .slice(0, 2)
              .map((x) => x[0])
              .join("")
              .toUpperCase()}
          </Txt>
        </View>
      )}
      <Txt bold size={26} style={{ textAlign: "center", marginBottom: 10 }}>
        {token
          ? me.data?.name || t("Perfil", "Profile")
          : register
            ? t("Crear cuenta", "Create account")
            : t("Iniciar sesión", "Sign in")}
      </Txt>
      {!token && returnTo !== "/" && (
        <Txt muted style={{ textAlign: "center" }}>
          {returnTo.startsWith("/mensajes")
            ? t(
                "Ingresá para conversar con tu anfitrión o tus huéspedes.",
                "Sign in to chat with your host or guests.",
              )
            : returnTo === "/notificaciones"
              ? t(
                  "Ingresá para consultar tus notificaciones.",
                  "Sign in to see your notifications.",
                )
              : returnTo === "/viajes"
                ? t(
                    "Al ingresar vas a ver tus viajes y reservas.",
                    "Sign in to see your trips and bookings.",
                  )
                : returnTo.endsWith("/reservar")
                  ? t(
                      "Al ingresar vas a continuar con tu reserva.",
                      "Sign in to continue booking.",
                    )
                  : returnTo.startsWith("/anfitrion")
                    ? t(
                        "Ingresá para administrar tus alojamientos.",
                        "Sign in to manage your listings.",
                      )
                    : t(
                        "Al ingresar vas a volver al alojamiento.",
                        "Sign in to return to the listing.",
                      )}
        </Txt>
      )}
      {token ? (
        <>
          <Txt muted style={{ textAlign: "center" }}>
            {me.data?.email}
          </Txt>
          <Btn
            icon="edit-2"
            label={
              editing
                ? t("Cancelar", "Cancel")
                : t("Editar nombre", "Edit name")
            }
            onPress={() => {
              type(me.data?.name || "");
              edit(!editing);
            }}
          />
          {editing && (
            <>
              <Row>
                <Field
                  label={t("Nombre", "Name")}
                  value={name}
                  onChangeText={type}
                />
              </Row>
              <Btn
                primary
                loading={action.isPending}
                label={t("Guardar nombre", "Save name")}
                onPress={() => action.mutate("rename")}
              />
            </>
          )}
          <Btn
            icon="calendar"
            label={t("Mis viajes", "My trips")}
            onPress={trips}
          />
          <Btn
            icon="home"
            label={t("Mis alojamientos", "My rentals")}
            onPress={() => push("/anfitrion")}
          />
          <Btn
            icon="star"
            active={history}
            label={t("Mis reseñas", "My reviews")}
            onPress={() => show(!history)}
          />
          {history && (
            <>
              <Feedback error={reviews.error} pending={reviews.isPending} />
              {reviews.data?.length === 0 && (
                <Txt muted>
                  {t("Todavía no escribiste reseñas", "No reviews written yet")}
                </Txt>
              )}
              {reviews.data?.map((r) => (
                <Panel key={r._id}>
                  <Txt>{r.comment}</Txt>
                  <Btn
                    small
                    label={r.name + " · " + r.rating + "/5"}
                    onPress={() => open(r.propertyId)}
                  />
                </Panel>
              ))}
            </>
          )}
          <Btn
            icon="lock"
            active={passwordForm}
            label={t("Cambiar contraseña", "Change password")}
            onPress={() => expand(!passwordForm)}
          />
          <Btn
            icon="log-out"
            disabled={action.isPending}
            label={t("Cerrar sesión", "Sign out")}
            onPress={() => action.mutate("exit")}
          />
          {passwordForm && (
            <>
              <Txt bold>
                {t(
                  "Cambiar contraseña y salir",
                  "Change password and sign out",
                )}
              </Txt>
              <Row>
                <Field
                  label={t("Contraseña actual", "Current password")}
                  secureTextEntry
                  value={current}
                  onChangeText={old}
                />
              </Row>
            </>
          )}
        </>
      ) : (
        <>
          {register && (
            <Row>
              <Field
                label={t("Nombre", "Name")}
                value={name}
                onChangeText={type}
              />
            </Row>
          )}
          <Row>
            <Field
              label={t("Correo", "Email")}
              placeholder="correo@example.com"
              value={email}
              onChangeText={mail}
              keyboardType="email-address"
            />
          </Row>
        </>
      )}
      {(!token || passwordForm) && (
        <>
          <Row>
            <Field
              label={
                token
                  ? t("Nueva contraseña", "New password")
                  : t("Contraseña", "Password")
              }
              placeholder={t("Contraseña", "Password")}
              secureTextEntry
              value={password}
              onChangeText={pass}
            />
          </Row>
          {(register || token.length > 0) && (
            <Txt muted size={13}>
              {t("De 10 a 64 caracteres.", "10 to 64 characters.")}
            </Txt>
          )}

          <Btn
            primary
            loading={action.isPending}
            label={
              token
                ? t("Guardar", "Save")
                : register
                  ? t("Registrarme", "Register")
                  : t("Ingresar", "Sign in")
            }
            disabled={action.isPending}
            onPress={() => action.mutate("submit")}
          />
        </>
      )}
      <Feedback error={action.error || me.error} />
      {!token && (
        <>
          {mailed ? (
            <Txt accessibilityRole="alert">
              {t(
                "Si el correo tiene una cuenta, te enviamos un enlace. Vence en 30 minutos.",
                "If that email has an account, we sent a link. It expires in 30 minutes.",
              )}
            </Txt>
          ) : (
            !register && (
              <Btn
                disabled={action.isPending || !email.includes("@")}
                label={t("Olvidé mi contraseña", "Forgot password")}
                onPress={() => action.mutate("forgot")}
              />
            )
          )}
          <Btn
            label={
              register
                ? t("Ya tengo cuenta", "Sign in instead")
                : t("Crear cuenta", "Create account")
            }
            onPress={() => {
              toggle(!register);
              action.reset();
            }}
          />
        </>
      )}
      <View style={{ height: 1, backgroundColor: c.edge }} />
      <Btn
        icon="sliders"
        label={t("Configuración", "Settings")}
        onPress={() => push("/configuracion")}
      />
      <Btn
        icon="help-circle"
        label={t("Ayuda", "Help")}
        onPress={() => push("/ayuda")}
      />
    </Panel>
  );
}
