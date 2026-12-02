"use client";

import { useEffect, useState } from "react";

type WidgetInstance = { render: (containerId: string) => Promise<void> | void; destroy: () => void };

declare global {
  interface Window {
    YooMoneyCheckoutWidget?: new (config: {
      confirmation_token: string;
      return_url: string;
      customization?: { colors?: Record<string, string> };
      error_callback: (error: unknown) => void;
    }) => WidgetInstance;
  }
}

const SCRIPT_SRC = "https://yookassa.ru/checkout-widget/v1/checkout-widget.js";
const CONTAINER_ID = "yookassa-payment-form";

/** Платёжная форма ЮKassa прямо в корзине. После оплаты виджет возвращает на returnUrl. */
export function YooKassaWidget({ confirmationToken, returnUrl }: { confirmationToken: string; returnUrl: string }) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    let widget: WidgetInstance | null = null;

    const init = () => {
      if (cancelled || !window.YooMoneyCheckoutWidget) return;
      widget = new window.YooMoneyCheckoutWidget({
        confirmation_token: confirmationToken,
        return_url: returnUrl,
        customization: { colors: { control_primary: "#C98743", background: "#F4E9D8" } },
        error_callback: (error) => {
          console.error("[yookassa] widget error", error);
          if (!cancelled) setStatus("error");
        },
      });
      Promise.resolve(widget.render(CONTAINER_ID))
        .then(() => {
          if (!cancelled) setStatus("ready");
        })
        .catch(() => {
          if (!cancelled) setStatus("error");
        });
    };

    if (window.YooMoneyCheckoutWidget) {
      init();
    } else {
      const script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      script.onload = init;
      script.onerror = () => {
        if (!cancelled) setStatus("error");
      };
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      widget?.destroy();
    };
  }, [confirmationToken, returnUrl]);

  return (
    <div>
      {status === "loading" ? (
        <p className="py-10 text-center text-sm text-oat" role="status">
          Загружаем платёжную форму…
        </p>
      ) : null}
      {status === "error" ? (
        <p className="rounded-xl border border-berry/40 bg-berry/10 p-4 text-sm text-cream" role="alert">
          Платёжная форма не загрузилась. Деньги не списаны — закройте корзину и попробуйте оформить заказ ещё раз.
        </p>
      ) : null}
      <div id={CONTAINER_ID} className="overflow-hidden rounded-2xl" />
    </div>
  );
}
