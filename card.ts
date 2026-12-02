export type CardBrand = "Мир" | "Visa" | "Mastercard" | "Карта";

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function formatCardNumber(value: string): string {
  return onlyDigits(value)
    .slice(0, 16)
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

export function formatExpiry(value: string): string {
  const digits = onlyDigits(value).slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

export function detectBrand(number: string): CardBrand {
  const digits = onlyDigits(number);
  const four = Number(digits.slice(0, 4));
  const two = Number(digits.slice(0, 2));
  if (digits.length >= 4 && four >= 2200 && four <= 2204) return "Мир";
  if (digits.startsWith("4")) return "Visa";
  if ((two >= 51 && two <= 55) || (digits.length >= 4 && four >= 2221 && four <= 2720)) return "Mastercard";
  return "Карта";
}

export function passesLuhn(number: string): boolean {
  const digits = onlyDigits(number);
  if (digits.length !== 16) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

export function expiryError(value: string, now: Date = new Date()): string | null {
  const digits = onlyDigits(value);
  if (digits.length !== 4) return "Укажите срок в формате ММ/ГГ.";
  const month = Number(digits.slice(0, 2));
  const year = 2000 + Number(digits.slice(2));
  if (month < 1 || month > 12) return "Месяц — от 01 до 12.";
  const expired = year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1);
  return expired ? "Срок действия карты истёк." : null;
}

export function formatPhone(value: string): string {
  let digits = onlyDigits(value);
  if (digits.startsWith("8")) digits = `7${digits.slice(1)}`;
  if (digits && !digits.startsWith("7")) digits = `7${digits}`;
  digits = digits.slice(0, 11);
  if (!digits) return "";
  const parts = [digits.slice(1, 4), digits.slice(4, 7), digits.slice(7, 9), digits.slice(9, 11)];
  let result = "+7";
  if (parts[0]) result += ` ${parts[0]}`;
  if (parts[1]) result += ` ${parts[1]}`;
  if (parts[2]) result += `-${parts[2]}`;
  if (parts[3]) result += `-${parts[3]}`;
  return result;
}
