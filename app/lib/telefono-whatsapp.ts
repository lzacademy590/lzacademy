/**
 * El celular que se pide al comprar (2026-12-18): empezando por «+» (o «00») y con
 * 10–15 dígitos. La misma cuenta de dígitos que la plataforma
 * (`whatsapp/telefono.ts`), y además el prefijo ESCRITO (2026-12-24): sin él, un
 * número local de 10 cifras (3001234567, Colombia) se leía como de otro país y el
 * código de verificación, que se paga, salía a otro número. Igual en el servidor
 * de este sitio (`utils/whatsapp-de-la-compra.js`). La usan la compra (`Form.tsx`) y la
 * recompra (`/pago-estudiantes`).
 */
export function telefonoConPrefijo(t: string): boolean {
  const limpio = t.trim();
  if (!limpio.startsWith("+") && !limpio.startsWith("00")) return false;
  let d = limpio.replace(/\D/g, "");
  if (limpio.startsWith("00")) d = d.slice(2);
  return d.length >= 10 && d.length <= 15;
}
