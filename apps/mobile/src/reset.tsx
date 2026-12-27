import React, { useEffect, useState } from "react";
import { Platform } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { password as rule } from "@cro/shared";
import { send } from "./client";
import { Btn, Feedback, Field, Panel, Row, Txt, useUI } from "./ui";
export function ResetPassword({ done }: { done: () => void }) {
  const { t, notify } = useUI();
  const [token] = useState(() =>
    Platform.OS === "web" ? window.location.hash.slice(1) : "",
  );
  // Keeps the token out of the address bar and the browser history.
  useEffect(() => {
    if (Platform.OS === "web" && window.location.hash)
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
  }, []);
  const [password, type] = useState("");
  const action = useMutation({
    mutationFn: () => send("/auth/reset", "POST", { token, password }),
    onSuccess: () => {
      notify(
        t(
          "Contraseña cambiada. Ya podés ingresar.",
          "Password changed. You can sign in.",
        ),
      );
      done();
    },
  });
  return (
    <Panel>
      <Txt bold size={24}>
        {t("Elegí una contraseña nueva", "Choose a new password")}
      </Txt>
      {token ? (
        <>
          <Row>
            <Field
              label={t("Nueva contraseña", "New password")}
              secureTextEntry
              value={password}
              onChangeText={type}
            />
          </Row>
          <Txt muted size={13}>
            {t("De 10 a 64 caracteres.", "10 to 64 characters.")}
          </Txt>
          <Feedback error={action.error} />
          <Btn
            primary
            loading={action.isPending}
            disabled={!rule.safeParse(password).success}
            label={t("Guardar", "Save")}
            onPress={() => action.mutate()}
          />
        </>
      ) : (
        <Txt>
          {t(
            "Abrí el enlace completo que te enviamos por correo.",
            "Open the full link we sent you by email.",
          )}
        </Txt>
      )}
    </Panel>
  );
}
