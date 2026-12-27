import React from "react";
import { Panel, Txt, useUI } from "./ui";
export function Help() {
  const { t } = useUI();
  return (
    <>
      <Txt size={24} bold>
        {t("Preguntas frecuentes", "Frequently asked questions")}
      </Txt>
      <Panel>
        <Txt bold>
          {t("¿Cómo se calcula el total?", "How is the total calculated?")}
        </Txt>
        <Txt>
          {t(
            "Se suma el precio de cada noche, según la temporada, y el seguro opcional una sola vez. Algunos alojamientos descuentan un porcentaje desde 7 noches. El día de salida no se cobra.",
            "The total adds each night at its seasonal price and one optional insurance fee. Some homes give a discount from 7 nights. The checkout day is excluded.",
          )}
        </Txt>
        <Txt bold>{t("¿Tengo que pagar?", "Do I have to pay?")}</Txt>
        <Txt>
          {t(
            "La demo no pide tarjetas. Confirmá en el resumen. Si queda pendiente, tenés 15 minutos para confirmar en Mis viajes.",
            "No card needed. Confirm at checkout. If pending, confirm in My trips within 15 minutes.",
          )}
        </Txt>
        <Txt bold>{t("¿Puedo cancelar?", "Can I cancel?")}</Txt>
        <Txt>
          {t(
            "En Mis viajes podés cancelar hasta el día de entrada, según la fecha de Costa Rica.",
            "Cancel in My trips through your check-in day, using Costa Rica time.",
          )}
        </Txt>
        <Txt bold>
          {t("¿Cómo comparo alojamientos?", "How do I compare stays?")}
        </Txt>
        <Txt>
          {t(
            "Guardá al menos dos favoritos. En Favoritos, tocá Comparar favoritos y seleccioná hasta tres fichas.",
            "Save at least two homes. In Saved, select Compare favorites and choose up to three homes.",
          )}
        </Txt>
        <Txt bold>
          {t("¿Cómo contacto al anfitrión?", "How do I contact a host?")}
        </Txt>
        <Txt>
          {t(
            "Abrí una ficha con anfitrión y tocá Contactar al anfitrión. Las respuestas aparecen en Mensajes y en la campana de notificaciones.",
            "Open a hosted listing and tap Message host. Replies appear in Messages and under the notification bell.",
          )}
        </Txt>
        <Txt bold>
          {t("¿Dónde obtengo el comprobante?", "Where is my receipt?")}
        </Txt>
        <Txt>
          {t(
            "Buscá tu reserva confirmada en Mis viajes y tocá Comprobante PDF.",
            "Find your confirmed reservation in My trips and tap PDF receipt.",
          )}
        </Txt>
      </Panel>
    </>
  );
}
