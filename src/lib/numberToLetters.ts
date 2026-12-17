import { toCardinal } from "n2words/fr-FR";

// Maximum NUMERIC(15,2), exact as an integer below Number.MAX_SAFE_INTEGER.
export function cents(raw: string) {
  const s = raw.trim().replace(/[\u202f\u00a0]/g, " ");
  if (!/^(?:\d+|\d{1,3}(?: \d{3})+)(?:[.,]\d{1,2})?$/.test(s)) return null;
  const [units, fraction = ""] = s.replaceAll(" ", "").split(/[.,]/);
  const n = Number(units + fraction.padEnd(2, "0"));
  return Number.isSafeInteger(n) && n < 1e15 ? n : null;
}
export function decimal(n: number) {
  return Math.floor(n / 100) + "." + String(n % 100).padStart(2, "0");
}
export function figures(n: number, format: string) {
  const [main, dec] = decimal(n).split(".");
  const us = format === "US";
  const value =
    main.replace(/\B(?=(\d{3})+(?!\d))/g, us ? "," : " ") +
    (us ? "." : ",") +
    dec;
  return us || format === "FR"
    ? "#" + value + "#"
    : value + (format === "DH" ? " DH" : "");
}
export function words(n: number, digits = false) {
  const d = Math.floor(n / 100),
    c = n % 100;
  return (
    toCardinal(d) +
    (d > 0 && d % 1000000 === 0 ? " de" : "") +
    " dirham" +
    (d > 1 ? "s" : "") +
    (c
      ? " et " +
        (digits ? String(c).padStart(2, "0") : toCardinal(c)) +
        " centime" +
        (c > 1 ? "s" : "")
      : "")
  ).toUpperCase();
}
export function amountToFrench(amount: number) {
  const n = cents(amount.toFixed(2));
  return n === null ? "" : words(n);
}
