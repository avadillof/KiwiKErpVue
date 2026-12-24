/** Reglas de presentación de los planos. Qué se puede publicar o borrar lo decide el Back. */

/** Revisión que se propone tras otra: A → B, Z → AA, 03 → 04. Si no se entiende, se deja para que la escriba la persona. */
export function nextLabel(label: string): string {
  const text = label.trim().toUpperCase();
  const digits = /^(.*?)(\d+)$/.exec(text);
  if (digits) return digits[1] + String(Number(digits[2]) + 1).padStart(digits[2].length, "0");
  if (!/^[A-Z]{1,2}$/.test(text)) return "";
  let n = 0;
  for (const c of text) n = n * 26 + c.charCodeAt(0) - 64;
  let out = "";
  for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
  return out;
}

/** Código y revisión que sugiere el nombre del archivo: «PL-0123_Rev B.pdf» → PL-0123 y B. */
export function fromFileName(name: string): { code: string; label: string } {
  const base = name.replace(/\.pdf$/i, "").trim(), found = /[\s._-]*\brev(?:isi[oó]n)?[\s._-]*([a-z]{1,2}|\d{1,3})$/i.exec(base.replace(/_/g, " "));
  return { code: (found ? base.slice(0, found.index) : base).trim().toUpperCase().slice(0, 60), label: found ? found[1].toUpperCase() : "" };
}

/** Códigos de un texto pegado. En varias líneas (una columna de Excel) cada una es un código, aunque lleve espacios o vengan más columnas detrás. */
export function pastedCodes(text: string): string[] {
  const parts = text.split(/[\n\r;,]+/).map((line) => line.split("\t")[0].trim()).filter(Boolean);
  return [...new Map(parts.map((p) => [p.toUpperCase(), p])).values()];
}
