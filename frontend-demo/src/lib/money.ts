const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

/** Formatea centavos como moneda es-MX. Solo presenta cifras ya calculadas. */
export function formatMoney(cents: number, currency = "MXN"): string {
  const fmt = currency === "MXN" ? mxn : new Intl.NumberFormat("es-MX", { style: "currency", currency });
  return fmt.format(cents / 100);
}

/** Convierte un monto escrito en pesos a centavos. */
export function parseMoneyToCents(input: string): number | null {
  const clean = input.replace(/[^0-9.,-]/g, "").replace(/,/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [int = "0", frac = ""] = clean.split(".");
  const sign = int.startsWith("-") ? -1 : 1;
  return sign * (Math.abs(Number(int)) * 100 + Number(frac.padEnd(2, "0")));
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}
