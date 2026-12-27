import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useQuery, useMutation } from "@tanstack/react-query";
import type { Inbox, ChatLine } from "@cro/shared";
import { cache, send } from "./client";
import { fmt } from "./Calendar";
import { Empty } from "./motion";
import { Panel, Row, Txt, Btn, Feedback, Field, useUI } from "./ui";

export function useInbox(enabled: boolean) {
  return useQuery(
    {
      queryKey: ["inbox"],
      queryFn: () => send<Inbox>("/inbox"),
      enabled,
      refetchInterval: 15000,
    },
    cache,
  );
}
export function unread(data?: Inbox) {
  const messages = data?.threads.reduce((n, t) => n + t.unread, 0) ?? 0;
  return {
    messages,
    total: messages + (data?.alerts.filter((a) => !a.seen).length ?? 0),
  };
}
const refresh = () => cache.invalidateQueries({ queryKey: ["inbox"] });
type Props = { data?: Inbox; error: unknown };
function Threads({
  data,
  onlyNew = false,
}: {
  data: Inbox;
  onlyNew?: boolean;
}) {
  const { push, c, t } = useUI();
  return (
    <>
      {data.threads
        .filter((x) => !onlyNew || x.unread)
        .map((x) => (
          <Pressable
            key={x._id}
            accessibilityRole="button"
            accessibilityLabel={x.other + " · " + x.name}
            onPress={() => push("/mensajes/" + x._id)}
          >
            <Panel
              style={{ gap: 6, borderColor: x.unread ? c.accent : c.edge }}
            >
              <Row style={{ justifyContent: "space-between" }}>
                <Txt bold size={18}>
                  {x.other}
                </Txt>
                {!!x.unread && (
                  <Txt bold style={{ color: c.accent }}>
                    {x.unread} {t("sin leer", "unread")}
                  </Txt>
                )}
              </Row>
              <Txt bold size={14}>
                {x.name}
              </Txt>
              <Txt muted numberOfLines={2}>
                {x.last}
              </Txt>
            </Panel>
          </Pressable>
        ))}
    </>
  );
}
export function Messages({
  thread,
  contact,
  data,
  error,
}: Props & { thread: string; contact: string }) {
  const { t, home } = useUI();
  if (contact) return <Start id={contact} />;
  if (thread) return <Chat id={thread} />;
  return (
    <>
      <Txt bold size={26}>
        {t("Mensajes", "Messages")}
      </Txt>
      <Feedback pending={!data && !error} error={error} />
      {data &&
        (data.threads.length ? (
          <Threads data={data} />
        ) : (
          <Empty
            icon="message-circle"
            title={t("Sin conversaciones", "No conversations yet")}
            body={t(
              "Abrí una ficha y tocá Contactar al anfitrión para hacer una consulta.",
              "Open a listing and select Message host to ask a question.",
            )}
            label={t("Explorar alojamientos", "Browse stays")}
            onPress={home}
          />
        ))}
    </>
  );
}
function Start({ id }: { id: string }) {
  const { replace } = useUI();
  const start = useMutation({
    mutationFn: () =>
      send<{ _id: string }>("/properties/" + id + "/conversation", "POST"),
    onSuccess: (r) => replace("/mensajes/" + r._id),
  });
  useEffect(() => {
    start.mutate();
  }, [id]);
  return <Feedback pending={!start.error} error={start.error} />;
}
function Chat({ id }: { id: string }) {
  const { c, t, open, bottom } = useUI();
  const url = "/conversations/" + id;
  const [draft, type] = useState("");
  const thread = useQuery({
    queryKey: ["thread", id],
    queryFn: () =>
      send<{
        name: string;
        other: string;
        propertyId: string;
        lines: ChatLine[];
      }>(url),
    refetchInterval: 4000,
    staleTime: 0,
  });
  const chat = thread.data;
  const last = chat?.lines.at(-1);
  useEffect(() => {
    if (!last) return;
    const timer = setTimeout(bottom, 80);
    return () => clearTimeout(timer);
  }, [last?._id]);
  useEffect(() => {
    if (last && !last.mine)
      send(url + "/read", "POST", { last: last._id })
        .then(refresh)
        .catch(() => {});
  }, [last?._id]);
  const post = useMutation({
    mutationFn: () => send(url, "POST", { body: draft.trim() }),
    onSuccess: async () => {
      type("");
      await Promise.all([thread.refetch(), refresh()]);
    },
  });
  if (!chat)
    return <Feedback pending={thread.isPending} error={thread.error} />;
  return (
    <>
      <Row style={{ justifyContent: "space-between" }}>
        <Txt bold size={22}>
          {chat.other}
        </Txt>
        <Btn
          small
          icon="home"
          label={t("Ver ficha", "View stay")}
          onPress={() => open(chat.propertyId)}
        />
      </Row>
      <Txt muted>{chat.name}</Txt>
      {!chat.lines.length && (
        <Panel>
          <Txt>
            {t(
              "Consultá sobre el alojamiento. Evitá compartir datos de pago.",
              "Ask about the stay. Avoid sharing payment details.",
            )}
          </Txt>
        </Panel>
      )}
      {chat.lines.map((m) => (
        <View
          key={m._id}
          style={{
            alignSelf: m.mine ? "flex-end" : "flex-start",
            maxWidth: "87%",
            borderRadius: 18,
            padding: 14,
            gap: 5,
            backgroundColor: m.mine ? c.primary : c.panel,
          }}
        >
          <Txt selectable style={{ color: m.mine ? c.onPrimary : c.text }}>
            {m.body}
          </Txt>
          <Txt size={12} style={{ color: m.mine ? c.onPrimary : c.muted }}>
            {new Date(m.time).toLocaleString(t("es-CR", "en-US"), {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Txt>
        </View>
      ))}
      <Feedback error={thread.error || post.error} />
      <Row style={{ alignItems: "flex-end" }}>
        <Field
          label={t("Mensaje", "Message")}
          maxLength={1000}
          placeholder={t("Escribí tu mensaje", "Write a message")}
          editable={!post.isPending}
          value={draft}
          onChangeText={type}
          multiline
        />
        <Btn
          primary
          icon="send"
          hide
          label={t("Enviar", "Send")}
          loading={post.isPending}
          disabled={!draft.trim()}
          onPress={() => post.mutate()}
        />
      </Row>
    </>
  );
}
export function Alerts({ data, error }: Props) {
  const { t, c, push, trips, home } = useUI();
  const action = useMutation({
    mutationFn: () => send("/inbox/read", "POST"),
    onSuccess: refresh,
  });
  const status = {
    confirmed: t("Reserva confirmada", "Booking confirmed"),
    pending: t("Pendiente de pago", "Awaiting payment"),
    cancelled: t("Reserva cancelada", "Booking cancelled"),
    expired: t("Reserva vencida", "Booking expired"),
  };
  return (
    <>
      <Txt bold size={26}>
        {t("Notificaciones", "Notifications")}
      </Txt>
      <Feedback pending={!data && !error} error={error || action.error} />
      {data && (
        <>
          <Threads data={data} onlyNew />
          {!data.alerts.length && !unread(data).messages && (
            <Empty
              icon="bell"
              title={t("Todo al día", "All caught up")}
              body={t(
                "Acá aparecerán los cambios de tus reservas y mensajes nuevos.",
                "Booking updates and unread messages appear here.",
              )}
              label={t("Inicio", "Home")}
              onPress={home}
            />
          )}
          {data.alerts.some((a) => !a.seen) && (
            <Btn
              small
              icon="check"
              loading={action.isPending}
              label={t(
                "Marcar avisos de reservas como leídos",
                "Mark booking alerts as read",
              )}
              onPress={() => action.mutate()}
            />
          )}
          {data.alerts.map((a) => (
            <Pressable
              accessibilityRole="button"
              key={a.id}
              onPress={() =>
                a.host ? push("/anfitrion/" + a.propertyId) : trips()
              }
            >
              <Panel
                style={{ gap: 6, borderColor: a.seen ? c.edge : c.accent }}
              >
                <Txt bold style={{ color: a.seen ? c.text : c.accent }}>
                  {a.seen ? "" : "● "}
                  {status[a.status]}
                </Txt>
                <Txt>{a.name}</Txt>
                <Txt muted size={13}>
                  {a.host
                    ? t("Anfitrión", "Host")
                    : t("Mis viajes", "My trips")}{" "}
                  · {t("Entrada", "Arrival")} {fmt(a.start)}
                </Txt>
              </Panel>
            </Pressable>
          ))}
        </>
      )}
    </>
  );
}
