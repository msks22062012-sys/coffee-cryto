"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, MouseEvent } from "react";
import { Field } from "@/components/Field";
import { EMPTY_CARD, PaymentCard, TEST_CARD, validateCard } from "@/components/PaymentCard";
import type { CardErrors, CardValue } from "@/components/PaymentCard";
import { YooKassaWidget } from "@/components/YooKassaWidget";
import { detectBrand, formatPhone, onlyDigits } from "@/lib/card";
import { MAX_QUANTITY, PICKUP_OPTIONS, formatRub } from "@/lib/types";
import type { CartLine, OrderSummary, PaymentProvider, Product } from "@/lib/types";

type Step = "cart" | "checkout" | "widget";
type Customer = { name: string; phone: string; pickup: string; comment: string };
type Errors = CardErrors & { name?: string; phone?: string };

type CartDrawerProps = {
  open: boolean;
  products: Product[];
  cart: CartLine[];
  provider: PaymentProvider;
  receipt: OrderSummary | null;
  onClose: () => void;
  onQuantity: (productId: number, quantity: number) => void;
  onReceipt: (order: OrderSummary) => void;
  onRecheck: () => void;
};

const primaryButton =
  "inline-flex h-13 w-full items-center justify-center gap-2 rounded-full bg-crema px-6 text-base font-semibold text-roast transition-[background-color,transform] hover:bg-[#ecb574] active:scale-[0.98] disabled:opacity-60 disabled:hover:bg-crema";
const quietButton =
  "inline-flex h-11 items-center gap-2 rounded-full px-3 text-sm font-medium text-oat transition-colors hover:text-cream";

export function CartDrawer(props: CartDrawerProps) {
  const { open, products, cart, provider, receipt, onClose, onQuantity, onReceipt, onRecheck } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState<Step>("cart");
  const [customer, setCustomer] = useState<Customer>({ name: "", phone: "", pickup: PICKUP_OPTIONS[0], comment: "" });
  const [card, setCard] = useState<CardValue>(EMPTY_CARD);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pending, setPending] = useState<{ token: string; signature: string } | null>(null);
  const [widget, setWidget] = useState<{ token: string; confirmationToken: string; number: number } | null>(null);

  const lines = useMemo(
    () =>
      cart.flatMap((line) => {
        const product = products.find((item) => item.id === line.productId);
        return product ? [{ product, quantity: line.quantity }] : [];
      }),
    [cart, products],
  );
  const total = lines.reduce((sum, line) => sum + line.product.priceRub * line.quantity, 0);
  const view: Step | "done" = receipt ? "done" : step === "cart" || lines.length > 0 ? step : "cart";

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);

  // При смене шага переносим фокус на заголовок — понятно, где вы оказались.
  useEffect(() => {
    if (open) heading.current?.focus();
  }, [open, view]);

  // Ошибка под полем исчезает, как только это поле начали исправлять.
  const clearErrors = (...keys: Array<keyof Errors>) => {
    setFormError(null);
    setErrors((current) => {
      if (!keys.some((key) => current[key])) return current;
      const next = { ...current };
      for (const key of keys) delete next[key];
      return next;
    });
  };

  const changeCard = (value: CardValue) => {
    clearErrors(...(Object.keys(value) as Array<keyof CardValue>).filter((key) => value[key] !== card[key]));
    setCard(value);
  };

  const close = () => {
    setStep("cart");
    setFormError(null);
    onClose();
  };

  const onBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialog.current && !submitting) close();
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const next: Errors = provider === "demo" ? validateCard(card) : {};
    if (customer.name.trim().length < 2) next.name = "Напишите имя — так бариста позовёт вас к стойке.";
    if (onlyDigits(customer.phone).length !== 11) next.phone = "Введите номер полностью: +7 и 10 цифр.";
    setErrors(next);
    const order: Array<[keyof Errors, string]> = [
      ["name", "customer-name"],
      ["phone", "customer-phone"],
      ["number", "card-number"],
      ["expiry", "card-expiry"],
      ["cvc", "card-cvc"],
    ];
    const firstInvalid = order.find(([key]) => next[key]);
    if (firstInvalid) {
      document.getElementById(firstInvalid[1])?.focus();
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const signature = JSON.stringify([cart, customer]);
      let token = pending?.signature === signature ? pending.token : null;

      if (!token) {
        const response = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: cart, customer }),
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.token) {
          throw new Error(data?.error ?? "Не удалось оформить заказ. Попробуйте ещё раз.");
        }
        if (data.provider === "yookassa") {
          setWidget({ token: data.token, confirmationToken: data.confirmationToken, number: data.number });
          setStep("widget");
          return;
        }
        token = data.token as string;
        setPending({ token, signature });
      }

      // В тестовом режиме на сервер уходят только платёжная система и 4 последние цифры.
      const payment = await fetch(`/api/orders/${token}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand: detectBrand(card.number), last4: onlyDigits(card.number).slice(-4) }),
      });
      const paid = await payment.json().catch(() => null);
      if (!payment.ok || !paid?.order) {
        throw new Error(paid?.error ?? "Оплата не прошла. Деньги не списаны — попробуйте ещё раз.");
      }
      setPending(null);
      setCard(EMPTY_CARD);
      setStep("cart");
      onReceipt(paid.order as OrderSummary);
    } catch (error) {
      setFormError(
        error instanceof TypeError || !(error instanceof Error)
          ? "Нет связи с сервером. Проверьте интернет и попробуйте ещё раз — деньги не списаны."
          : error.message,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    view === "done"
      ? receipt?.status === "paid"
        ? "Заказ оплачен"
        : receipt?.status === "failed"
          ? "Оплата не прошла"
          : "Проверяем оплату"
      : view === "cart"
        ? "Корзина"
        : view === "checkout"
          ? "Оформление"
          : "Оплата";

  return (
    <dialog
      ref={dialog}
      className="sheet bg-bark text-cream"
      aria-labelledby="cart-title"
      onClick={onBackdrop}
      onClose={close}
      onCancel={(event) => {
        if (submitting) event.preventDefault();
      }}
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-7">
          <h2 id="cart-title" ref={heading} tabIndex={-1} className="font-display text-3xl font-semibold outline-none">
            {title}
          </h2>
          <button
            type="button"
            onClick={close}
            disabled={submitting}
            aria-label="Закрыть корзину"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-cream transition-colors hover:bg-husk"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        {view === "cart" ? (
          lines.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
              <p className="font-display text-3xl font-semibold">Пока пусто</p>
              <p className="max-w-xs text-oat">Выберите напиток или десерт в меню — они появятся здесь.</p>
              <button type="button" onClick={close} className={`${primaryButton} mt-4 max-w-56`}>
                Открыть меню
              </button>
            </div>
          ) : (
            <>
              <ul className="flex-1 divide-y divide-line overflow-y-auto px-5 sm:px-7">
                {lines.map(({ product, quantity }) => (
                  <li key={product.id} className="flex items-center gap-4 py-4">
                    <span className="h-10 w-10 shrink-0 rounded-full border border-cream/15" style={{ backgroundColor: product.tint }} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{product.name}</p>
                      <p className="text-sm text-oat tabular-nums">
                        {product.volume} · {formatRub(product.priceRub * quantity)}
                      </p>
                    </div>
                    <div className="flex items-center rounded-full border border-line">
                      <button
                        type="button"
                        onClick={() => onQuantity(product.id, quantity - 1)}
                        aria-label={quantity === 1 ? `Убрать из корзины: ${product.name}` : `Уменьшить количество: ${product.name}`}
                        className="flex h-11 w-11 items-center justify-center rounded-full text-lg transition-colors hover:bg-husk"
                      >
                        −
                      </button>
                      <span className="w-6 text-center tabular-nums" aria-live="polite" aria-label={`Количество: ${quantity}`}>
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onQuantity(product.id, quantity + 1)}
                        disabled={quantity >= MAX_QUANTITY}
                        aria-label={`Увеличить количество: ${product.name}`}
                        className="flex h-11 w-11 items-center justify-center rounded-full text-lg transition-colors hover:bg-husk disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <footer className="border-t border-line px-5 py-5 sm:px-7">
                <div className="mb-4 flex items-baseline justify-between">
                  <span className="text-oat">Итого</span>
                  <span className="font-display text-3xl font-semibold tabular-nums">{formatRub(total)}</span>
                </div>
                <button type="button" onClick={() => setStep("checkout")} className={primaryButton}>
                  К оформлению
                </button>
              </footer>
            </>
          )
        ) : null}

        {view === "checkout" ? (
          <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-8 overflow-y-auto px-5 py-5 sm:px-7">
              <button type="button" onClick={() => setStep("cart")} disabled={submitting} className={`${quietButton} -ml-3`}>
                ← Корзина
              </button>

              <section className="space-y-4">
                <h3 className="font-display text-2xl font-semibold">Кто заберёт заказ</h3>
                <Field
                  id="customer-name"
                  label="Имя"
                  autoComplete="given-name"
                  placeholder="Анна"
                  value={customer.name}
                  error={errors.name}
                  disabled={submitting}
                  maxLength={60}
                  onChange={(event) => {
                    clearErrors("name");
                    setCustomer({ ...customer, name: event.target.value });
                  }}
                />
                <Field
                  id="customer-phone"
                  label="Телефон"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+7 900 123-45-67"
                  hint="Позвоним, только если что-то пойдёт не так."
                  value={customer.phone}
                  error={errors.phone}
                  disabled={submitting}
                  onChange={(event) => {
                    clearErrors("phone");
                    setCustomer({ ...customer, phone: formatPhone(event.target.value) });
                  }}
                />
                <fieldset disabled={submitting}>
                  <legend className="mb-2 text-sm font-medium">Когда заберёте</legend>
                  <div className="flex flex-wrap gap-2">
                    {PICKUP_OPTIONS.map((option) => (
                      <label
                        key={option}
                        className="flex h-11 cursor-pointer items-center rounded-full border border-line px-4 text-sm transition-colors hover:border-cream/30 has-checked:border-crema has-checked:bg-crema has-checked:font-semibold has-checked:text-roast has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-crema"
                      >
                        <input
                          type="radio"
                          name="pickup"
                          value={option}
                          checked={customer.pickup === option}
                          onChange={() => setCustomer({ ...customer, pickup: option })}
                          className="sr-only"
                        />
                        {option}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </section>

              <section className="space-y-4">
                <h3 className="font-display text-2xl font-semibold">Оплата</h3>
                {provider === "demo" ? (
                  <>
                    <div className="rounded-2xl border border-crema/30 bg-crema/10 p-4 text-sm leading-relaxed">
                      <p className="font-semibold text-crema">Тестовый режим — деньги не списываются</p>
                      <p className="mt-1 text-cream/85">
                        Данные карты проверяются в браузере и не сохраняются. Карта с окончанием 0002 покажет отказ банка.
                      </p>
                      <button
                        type="button"
                        onClick={() => changeCard(TEST_CARD)}
                        disabled={submitting}
                        className="mt-3 inline-flex h-11 items-center rounded-full border border-crema/50 px-4 font-medium text-crema transition-colors hover:bg-crema/15"
                      >
                        Подставить тестовую карту
                      </button>
                    </div>
                    <PaymentCard value={card} errors={errors} disabled={submitting} onChange={changeCard} />
                  </>
                ) : (
                  <p className="rounded-2xl border border-line bg-roast p-4 text-sm leading-relaxed text-cream/85">
                    Способ оплаты выберете на следующем шаге — в защищённой форме ЮKassa. Данные карты к нам не попадают.
                  </p>
                )}
              </section>
            </div>

            <footer className="border-t border-line px-5 py-5 sm:px-7">
              {formError ? (
                <p role="alert" className="mb-4 rounded-xl border border-berry/40 bg-berry/10 p-3 text-sm text-cream">
                  {formError}
                </p>
              ) : null}
              <button type="submit" disabled={submitting} className={primaryButton}>
                {submitting ? "Проводим оплату…" : provider === "demo" ? `Оплатить ${formatRub(total)}` : `Перейти к оплате · ${formatRub(total)}`}
              </button>
            </footer>
          </form>
        ) : null}

        {view === "widget" && widget ? (
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7">
            <button type="button" onClick={() => setStep("checkout")} className={`${quietButton} -ml-3`}>
              ← Изменить заказ
            </button>
            <p className="text-oat">
              Заказ №{widget.number} · <span className="text-cream tabular-nums">{formatRub(total)}</span>
            </p>
            <YooKassaWidget
              confirmationToken={widget.confirmationToken}
              returnUrl={`${window.location.origin}/?order=${widget.token}`}
            />
          </div>
        ) : null}

        {view === "done" && receipt ? (
          <div className="flex-1 overflow-y-auto px-5 py-8 sm:px-7">
            {receipt.status === "paid" ? (
              <>
                <div className="mx-auto flex h-20 w-20 animate-pop items-center justify-center rounded-full bg-leaf/15 text-leaf">
                  <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </div>
                <p className="mt-6 text-center font-display text-5xl font-semibold tabular-nums">№{receipt.number}</p>
                <p className="mx-auto mt-3 max-w-sm text-center leading-relaxed text-cream/85">
                  {receipt.customerName}, заказ принят. Время выдачи: «{receipt.pickup.toLowerCase()}». Назовите номер на стойке.
                </p>
                <ul className="mt-8 divide-y divide-line border-y border-line">
                  {receipt.items.map((item) => (
                    <li key={item.name} className="flex justify-between gap-4 py-3 text-sm">
                      <span>
                        {item.name} <span className="text-oat">× {item.quantity}</span>
                      </span>
                      <span className="tabular-nums">{formatRub(item.priceRub * item.quantity)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex items-baseline justify-between">
                  <span className="text-oat">
                    Оплачено{receipt.cardLast4 ? ` · ${receipt.cardBrand ?? "Карта"} •• ${receipt.cardLast4}` : ""}
                  </span>
                  <span className="font-display text-2xl font-semibold tabular-nums">{formatRub(receipt.totalRub)}</span>
                </div>
                {receipt.provider === "demo" ? (
                  <p className="mt-4 text-sm text-oat">Это тестовая оплата: деньги с карты не списывались.</p>
                ) : null}
                <button type="button" onClick={close} className={`${primaryButton} mt-8`}>
                  Отлично
                </button>
              </>
            ) : (
              <div className="space-y-4 text-center">
                <p className="leading-relaxed text-cream/85">
                  {receipt.status === "failed"
                    ? `Платёж по заказу №${receipt.number} отменён, деньги не списаны. Корзина сохранена — можно попробовать ещё раз.`
                    : `Банк ещё обрабатывает платёж по заказу №${receipt.number}. Обычно это занимает меньше минуты.`}
                </p>
                {receipt.status === "pending" ? (
                  <button type="button" onClick={onRecheck} className={primaryButton}>
                    Проверить ещё раз
                  </button>
                ) : (
                  <button type="button" onClick={close} className={primaryButton}>
                    Понятно
                  </button>
                )}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
