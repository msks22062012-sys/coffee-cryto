"use client";

import { useState } from "react";
import { Field } from "@/components/Field";
import { detectBrand, expiryError, formatCardNumber, formatExpiry, onlyDigits, passesLuhn } from "@/lib/card";

export type CardValue = { number: string; expiry: string; cvc: string };
export type CardErrors = Partial<Record<keyof CardValue, string>>;

export const EMPTY_CARD: CardValue = { number: "", expiry: "", cvc: "" };
export const TEST_CARD: CardValue = { number: "4242 4242 4242 4242", expiry: "12/30", cvc: "123" };

export function validateCard(value: CardValue): CardErrors {
  const errors: CardErrors = {};
  if (onlyDigits(value.number).length !== 16) {
    errors.number = "Введите все 16 цифр номера карты.";
  } else if (!passesLuhn(value.number)) {
    errors.number = "В номере карты ошибка — проверьте цифры.";
  }
  const expiry = expiryError(value.expiry);
  if (expiry) errors.expiry = expiry;
  if (!/^\d{3}$/.test(value.cvc)) errors.cvc = "Три цифры на обороте карты.";
  return errors;
}

type PaymentCardProps = {
  value: CardValue;
  errors: CardErrors;
  disabled: boolean;
  onChange: (value: CardValue) => void;
};

export function PaymentCard({ value, errors, disabled, onChange }: PaymentCardProps) {
  const [flipped, setFlipped] = useState(false);
  const brand = detectBrand(value.number);
  const digits = onlyDigits(value.number);
  const preview = Array.from({ length: 4 }, (_, group) =>
    Array.from({ length: 4 }, (_, i) => digits[group * 4 + i] ?? "•").join(""),
  );

  return (
    <div>
      {/* Декоративное превью: дублирует поля ниже, поэтому скрыто от скринридеров. */}
      <div className={`card-3d mx-auto w-full max-w-[21rem] ${flipped ? "is-flipped" : ""}`} aria-hidden="true">
        <div className="card-3d__inner aspect-[1.586]">
          <div className="card-3d__face flex h-full flex-col justify-between rounded-2xl border border-cream/15 bg-[linear-gradient(135deg,#3a2417_0%,#6b4023_55%,#c98743_130%)] p-5 shadow-[0_24px_50px_-18px_rgba(0,0,0,0.9)]">
            <div className="flex items-start justify-between">
              <div className="h-8 w-11 rounded-md bg-[linear-gradient(135deg,#f3d9a4,#b98a45)]" />
              <span className="font-display text-xl font-semibold italic text-cream">{brand === "Карта" ? "Зерно" : brand}</span>
            </div>
            <div>
              <div className="flex justify-between font-mono text-[1.15rem] tracking-[0.12em] text-cream tabular-nums">
                {preview.map((group, i) => (
                  <span key={i}>{group}</span>
                ))}
              </div>
              <div className="mt-3 flex items-end justify-between text-xs uppercase tracking-[0.14em] text-cream/70">
                <span>Оплата заказа</span>
                <span className="font-mono text-sm tracking-[0.1em] text-cream tabular-nums">{value.expiry || "ММ/ГГ"}</span>
              </div>
            </div>
          </div>
          <div className="card-3d__face card-3d__face--back overflow-hidden rounded-2xl border border-cream/15 bg-[linear-gradient(135deg,#2a1b13,#4a2d1a)] shadow-[0_24px_50px_-18px_rgba(0,0,0,0.9)]">
            <div className="mt-6 h-10 bg-roast" />
            <div className="mx-5 mt-5 flex items-center justify-end gap-3 rounded-md bg-cream/90 px-3 py-2">
              <span className="text-[0.65rem] uppercase tracking-[0.14em] text-roast/70">CVC</span>
              <span className="font-mono text-base tracking-[0.2em] text-roast tabular-nums">
                {value.cvc ? "•".repeat(value.cvc.length) : "•••"}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-4">
        <Field
          id="card-number"
          className="col-span-2"
          label="Номер карты"
          inputMode="numeric"
          autoComplete="cc-number"
          placeholder="0000 0000 0000 0000"
          value={value.number}
          error={errors.number}
          disabled={disabled}
          onFocus={() => setFlipped(false)}
          onChange={(event) => onChange({ ...value, number: formatCardNumber(event.target.value) })}
        />
        <Field
          id="card-expiry"
          label="Срок действия"
          inputMode="numeric"
          autoComplete="cc-exp"
          placeholder="ММ/ГГ"
          value={value.expiry}
          error={errors.expiry}
          disabled={disabled}
          onFocus={() => setFlipped(false)}
          onChange={(event) => onChange({ ...value, expiry: formatExpiry(event.target.value) })}
        />
        <Field
          id="card-cvc"
          label="CVC"
          type="password"
          inputMode="numeric"
          autoComplete="cc-csc"
          placeholder="•••"
          maxLength={3}
          value={value.cvc}
          error={errors.cvc}
          disabled={disabled}
          onFocus={() => setFlipped(true)}
          onBlur={() => setFlipped(false)}
          onChange={(event) => onChange({ ...value, cvc: onlyDigits(event.target.value).slice(0, 3) })}
        />
      </div>
    </div>
  );
}
