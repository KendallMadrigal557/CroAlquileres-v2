import React, { createContext, useContext } from "react";
import {
  View,
  Pressable,
  Text,
  TextInput,
  ActivityIndicator,
  type TextInputProps,
  type TextProps,
  type ViewProps,
} from "react-native";
import Feather from "@expo/vector-icons/Feather";
import { errorCode } from "./client";
import { light } from "./theme";
export { dark, light } from "./theme";
export const Context = createContext({
  c: light,
  t: (es: string, en: string) => es,
  token: "",
  login: () => {},
  save: async (value: string) => {},
  open: (id: string) => {},
  trips: () => {},
  home: () => {},
  back: () => {},
  push: (_path: string) => {},
  replace: (_path: string) => {},
  money: (usd: number) => "$" + usd,
  both: (usd: number) => "$" + usd,
  book: () => {},
  top: (_animated = true) => {},
  notify: (_text: string) => {},
  bottom: () => {},
  guest: [] as string[],
  remember: async (_ids: string[]) => {},
});
export const useUI = () => useContext(Context);
export type Glyph = React.ComponentProps<typeof Feather>["name"];
export function Txt({
  size = 15,
  bold = false,
  muted = false,
  style,
  ...rest
}: TextProps & { size?: number; bold?: boolean; muted?: boolean }) {
  const { c } = useUI();
  return (
    <Text
      {...rest}
      style={[
        {
          fontSize: size,
          lineHeight: Math.round(size * 1.35),
          color: muted ? c.muted : c.text,
          fontFamily: bold ? "UbuntuBold" : "UbuntuRegular",
          letterSpacing: size >= 22 ? -0.8 : 0,
        },
        style,
      ]}
    />
  );
}
export function Row({ style, ...rest }: ViewProps) {
  return (
    <View
      {...rest}
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        },
        style,
      ]}
    />
  );
}
export function Panel({ style, ...rest }: ViewProps) {
  const { c } = useUI();
  return (
    <View
      {...rest}
      style={[
        {
          padding: 20,
          gap: 14,
          backgroundColor: c.panel,
          borderRadius: 20,
          borderColor: c.control,
          borderWidth: 1,
        },
        style,
      ]}
    />
  );
}
export function Btn({
  label,
  icon,
  onPress,
  primary,
  destructive,
  loading,
  active,
  disabled,
  small,
  hide = false,
}: {
  label: string;
  icon?: Glyph;
  onPress: () => void;
  primary?: boolean;
  destructive?: boolean;
  loading?: boolean;
  active?: boolean;
  disabled?: boolean;
  small?: boolean;
  hide?: boolean;
}) {
  const { c } = useUI();
  const color = primary
    ? c.onPrimary
    : destructive
      ? c.danger
      : active
        ? c.accent
        : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: primary
          ? pressed
            ? c.pressed
            : c.primary
          : active || pressed
            ? c.tint
            : c.panel,
        borderRadius: primary && !hide ? 30 : small ? 30 : 10,
        borderWidth: 1,
        borderColor: primary
          ? c.primary
          : active
            ? c.accent
            : destructive
              ? c.danger
              : c.edge,
        paddingHorizontal: hide ? 11 : small ? 13 : 18,
        minHeight: small ? 39 : 46,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        opacity: disabled ? 0.55 : 1,
      })}
    >
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        icon && <Feather name={icon} size={18} color={color} />
      )}
      {!hide && (
        <Txt bold size={small ? 13 : 15} style={{ color }}>
          {label}
        </Txt>
      )}
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { c } = useUI();
  const [focused, focus] = React.useState(false);
  return (
    <View style={{ gap: 6, minWidth: 125, flexGrow: 1, flexBasis: 125 }}>
      <Txt bold size={13}>
        {label}
      </Txt>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        placeholderTextColor={c.muted}
        {...props}
        selectionColor={c.accent}
        onFocus={(e) => {
          focus(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          focus(false);
          props.onBlur?.(e);
        }}
        style={{
          color: c.text,
          backgroundColor: c.input,
          borderColor: focused ? c.accent : c.line,
          borderWidth: 1,
          paddingHorizontal: 14,
          paddingVertical: 12,
          minHeight: 46,
          fontSize: 16,
          fontFamily: "UbuntuRegular",
          borderRadius: 12,
        }}
      />
    </View>
  );
}
const messages: Record<string, [string, string]> = {
  NETWORK: ["No hay conexión con la API.", "Cannot reach the API."],
  BOOKED: ["Fechas ocupadas.", "Unavailable dates."],
  STATE: ["Reserva vencida o procesada.", "Expired or already processed."],
  LOGIN: ["Correo o contraseña incorrectos.", "Incorrect email or password."],
  NOT_FOUND: ["Ya no está disponible.", "No longer available."],
  OWN_CHAT: [
    "Este alojamiento es tuyo. Podés responder consultas en Mensajes.",
    "This is your listing. Reply to guests in Messages.",
  ],
  OWN_HOME: [
    "No podés reservar tu propio alojamiento.",
    "You cannot book your own rental.",
  ],
  NAME_TAKEN: [
    "Ya existe un alojamiento con ese nombre.",
    "Another rental already uses that name.",
  ],
  TOO_MANY: ["Llegaste al máximo permitido.", "You reached the limit."],
  TOO_LARGE: ["El archivo es demasiado grande.", "The file is too large."],
  PHOTO: ["Usá una foto JPG, PNG o WebP.", "Use a JPG, PNG or WebP photo."],
  RESET_EXPIRED: [
    "El enlace venció o ya se usó. Pedí uno nuevo.",
    "The link expired or was already used. Request a new one.",
  ],
  AUTH: ["Volvé a iniciar sesión.", "Please sign in again."],
  DUPLICATE: ["El correo ya existe.", "Email already in use."],
  DATES: [
    "Elegí entre 1 y 30 noches, desde hoy y hasta un año.",
    "Choose 1–30 nights, from today and up to a year ahead.",
  ],
  GUESTS: ["Superaste la capacidad.", "Too many guests."],
  RATE_LIMIT: ["Esperá un minuto.", "Please wait a minute."],
  TOO_MANY_ATTEMPTS: [
    "Demasiados intentos. Probá de nuevo en 15 minutos.",
    "Too many attempts. Try again in 15 minutes.",
  ],
  HOLDS: [
    "Tenés demasiadas reservas sin confirmar. Confirmá alguna o probá más tarde.",
    "Too many unconfirmed bookings. Confirm one or try later.",
  ],
  STAY_REQUIRED: [
    "Podés opinar después de completar una estadía confirmada aquí.",
    "You can review after completing a confirmed stay here.",
  ],
  DEMO_DISABLED: ["Simulación desactivada.", "Simulation disabled."],
  INVALID: ["Revisá los datos ingresados.", "Check your input."],
};
export function Feedback({
  pending,
  error,
}: {
  pending?: boolean;
  error?: unknown;
}) {
  const { c, t } = useUI();
  if (pending) return <ActivityIndicator color={c.accent} />;
  if (!error) return null;
  return (
    <Txt accessibilityRole="alert" style={{ color: c.danger }}>
      {t(
        ...(messages[errorCode(error)] ??
          (["Intentá de nuevo.", "Try again."] as [string, string])),
      )}
    </Txt>
  );
}
