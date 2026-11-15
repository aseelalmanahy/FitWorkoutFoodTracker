/**
 * Food Architecture V2.6.1 (barcode resolution): GTIN check digits, validated on the server before any lookup.
 *
 * A retail barcode is a GTIN-8, UPC-A (GTIN-12), EAN-13 (GTIN-13) or GTIN-14, whose last digit is a check digit over
 * the others (weights 3 and 1 from the right). A code that fails it was mistyped or misread, and is never sent to a
 * provider or matched to a food. The same product can be written as UPC-A or as EAN-13 with a leading zero, so
 * lookups compare a code's canonical 14-digit form.
 *
 * A person's own custom food may carry any 6 to 14 digits (a store's in-house code has no check digit to trust), so
 * custom barcodes are validated separately, by `isCustomBarcode`, and matched only against that person's own foods.
 */

export type GtinKind = "GTIN-8" | "UPC-E" | "UPC-A" | "EAN-13" | "GTIN-14";
export type GtinCheck =
  | { valid: true; kind: GtinKind; code: string; gtin14: string }
  | { valid: false; reason: "format" | "length" | "check_digit"; code: string };

/**
 * A UPC-E code (8 digits, US small packages) is a compressed UPC-A, and its check digit is the UPC-A's, so it must be
 * expanded to be checked (product review of V2.6.1: an EAN-8 check alone refused real UPC-E codes). Null when the
 * code can't be UPC-E (number system 0 or 1 only).
 */
export function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [n, d1, d2, d3, d4, d5, d6, c] = code;
  const body = d6 <= "2" ? `${n}${d1}${d2}${d6}0000${d3}${d4}${d5}`
    : d6 === "3" ? `${n}${d1}${d2}${d3}00000${d4}${d5}`
    : d6 === "4" ? `${n}${d1}${d2}${d3}${d4}00000${d5}`
    : `${n}${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  return `${body}${c}`;
}

const KINDS: Record<number, GtinKind> = { 8: "GTIN-8", 12: "UPC-A", 13: "EAN-13", 14: "GTIN-14" };

/** The check digit for the digits before it (GS1 mod-10). */
export function gtinCheckDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const digit = body.charCodeAt(body.length - 1 - i) - 48;
    sum += digit * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

/** Whether a scanned or typed retail barcode is a well-formed GTIN. Spaces and hyphens are ignored. */
export function checkGtin(input: string): GtinCheck {
  const code = input.replace(/[\s-]/g, "");
  if (!/^\d+$/.test(code)) return { valid: false, reason: "format", code };
  const kind = KINDS[code.length];
  if (!kind) return { valid: false, reason: "length", code };
  if (gtinCheckDigit(code.slice(0, -1)) !== Number(code.at(-1))) {
    const upcA = code.length === 8 ? expandUpcE(code) : null;
    if (upcA && gtinCheckDigit(upcA.slice(0, -1)) === Number(upcA.at(-1))) return { valid: true, kind: "UPC-E", code, gtin14: upcA.padStart(14, "0") };
    return { valid: false, reason: "check_digit", code };
  }
  return { valid: true, kind, code, gtin14: code.padStart(14, "0") };
}

/**
 * The forms a valid GTIN is stored under by the sources this app reads: as given, and as UPC-A / EAN-13 when the
 * leading zeros allow it (Open Food Facts keys US products by their 13-digit form, packages print 12). Nothing for an
 * invalid code.
 */
export function gtinForms(input: string): string[] {
  const c = checkGtin(input);
  if (!c.valid) return [];
  const forms = new Set([c.code]);
  if (c.kind === "GTIN-8") return [...forms]; // its own numbering space: never the same product as a longer code
  // UPC-E: the printed 8 digits, plus its UPC-A, EAN-13 and GTIN-14 forms.
  for (const length of [12, 13, 14]) {
    const extra = 14 - length;
    if (c.gtin14.slice(0, extra) === "0".repeat(extra)) forms.add(c.gtin14.slice(extra));
  }
  return [...forms];
}

/** Two codes name the same retail product. */
export const sameGtin = (a: string, b: string) => {
  const x = checkGtin(a), y = checkGtin(b);
  return x.valid && y.valid && (x.kind === "GTIN-8") === (y.kind === "GTIN-8") && x.gtin14 === y.gtin14;
};

/** A person's own code for a custom food: 6 to 14 digits, no check digit required (the existing rule). */
export const isCustomBarcode = (code: string) => /^\d{6,14}$/.test(code);

export const GTIN_ERRORS: Record<Exclude<GtinCheck, { valid: true }>["reason"], string> = {
  format: "A barcode is digits only.",
  length: "A retail barcode has 8, 12, 13 or 14 digits.",
  check_digit: "This barcode's last digit doesn't match the others, so it was probably mistyped or misread. Check the digits and try again.",
};
