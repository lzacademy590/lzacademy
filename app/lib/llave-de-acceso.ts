/**
 * La LLAVE DE ACCESO de una compra (2026-11-29).
 *
 * Al pulsar «pagar», este navegador genera 32 bytes aleatorios y los guarda;
 * al servidor (y de ahí a Stripe) solo llega su huella. La página de éxito
 * presenta la llave para recibir el botón «Crear mi contraseña y entrar»: el
 * `session_id` de la URL, que se filtra por historial y enlaces copiados, ya no
 * basta para llevarse la cuenta de otro.
 *
 * Se guardan las ÚLTIMAS pocas (quien abre dos checkouts sigue teniendo la
 * buena) y caducan a los 2 días. Pagar en otro dispositivo = no hay llave aquí
 * = no sale el botón, y se entra por el correo de bienvenida. Es lo correcto.
 *
 * ⚠️ Gemelo en la plataforma: `platform_frontend/lib/llave-de-acceso.ts`.
 */
const CLAVE = 'lz-llaves-de-acceso';
const MAXIMO = 5;
const VIDA_MS = 2 * 24 * 60 * 60 * 1000;

type Guardada = { llave: string; en: number };

function leer(): Guardada[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? '[]');
    if (!Array.isArray(v)) return [];
    const ahora = Date.now();
    return v.filter(
      (x): x is Guardada =>
        typeof x?.llave === 'string' &&
        /^[a-f0-9]{64}$/.test(x.llave) &&
        typeof x.en === 'number' &&
        ahora - x.en < VIDA_MS,
    );
  } catch {
    return [];
  }
}

/** Genera y guarda una llave nueva. `null` si el navegador no deja (sin botón, nada más). */
export function nuevaLlaveDeAcceso(): string | null {
  try {
    const b = new Uint8Array(32);
    crypto.getRandomValues(b);
    const llave = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(CLAVE, JSON.stringify([{ llave, en: Date.now() }, ...leer()].slice(0, MAXIMO)));
    return llave;
  } catch {
    return null;
  }
}

/** Las llaves de este navegador, la más reciente primero. */
export function llavesDeAcceso(): string[] {
  return leer().map((x) => x.llave);
}
