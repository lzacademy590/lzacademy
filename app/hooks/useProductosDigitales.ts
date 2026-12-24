"use client";

import { useEffect, useState } from "react";

/*
  Los productos digitales a la venta (el Handbook y los que se agreguen). Los
  administra Admin › Productos digitales; aquí solo se leen.

  ⚠️ **Falla del lado de NO enseñarlos.** Mientras carga y si falla, lista
  vacía: el inicio se ve sin la sección. Un botón de comprar que no puede abrir
  el pago es peor que no tenerlo.
  ⚠️ Un libro se enseña si se puede pagar AQUÍ (`seVendeAqui`: hay PDF y enlace
  de descarga) o si tiene enlace a Amazon. Si no, se descarta: una tarjeta sin
  ningún botón de compra no sirve.
  ⚠️ Una sola lectura por página (single-flight + TTL 60 s).
*/

export interface Capitulo {
  titulo: string;
  descripcion: string;
}
export interface Modalidad {
  valor: string;
  unidad: string;
  nombre: string;
  descripcion: string;
}
export interface ProductoDigital {
  slug: string;
  titulo: string;
  etiqueta: string | null;
  titular: string | null;
  descripcion: string | null;
  capitulos: Capitulo[];
  datos: { valor: string; etiqueta: string }[];
  /** Las modalidades PROPIAS del libro (no los ritmos de la plataforma). */
  modalidades: { titulo: string | null; items: Modalidad[] };
  precioCents: number;
  destacado: boolean;
  portadaUrl: string | null;
  amazonUrl: string | null;
  seVendeAqui: boolean;
}

let enVuelo: Promise<ProductoDigital[] | null> | null = null;
let ultima: { valor: ProductoDigital[]; en: number } | null = null;
const TTL_MS = 60_000;

const txt = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);

function leerModalidades(m: unknown): ProductoDigital["modalidades"] {
  const o = (m && typeof m === "object" ? m : {}) as { titulo?: unknown; items?: unknown };
  const items = (Array.isArray(o.items) ? o.items : [])
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((x) => ({
      valor: typeof x.valor === "string" ? x.valor : "",
      unidad: typeof x.unidad === "string" ? x.unidad : "",
      nombre: typeof x.nombre === "string" ? x.nombre : "",
      descripcion: typeof x.descripcion === "string" ? x.descripcion : "",
    }))
    .filter((x) => x.valor && x.nombre);
  return { titulo: txt(o.titulo), items };
}

function normalizar(b: unknown): ProductoDigital[] {
  if (!b || typeof b !== "object") return [];
  const o = b as { productos?: unknown };
  if (!Array.isArray(o.productos)) return [];
  return o.productos
    .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
    .filter((p) => typeof p.slug === "string" && typeof p.titulo === "string" && Number.isInteger(p.precioCents))
    .map((p) => ({
      slug: p.slug as string,
      titulo: p.titulo as string,
      etiqueta: txt(p.etiqueta),
      titular: txt(p.titular),
      descripcion: txt(p.descripcion),
      capitulos: Array.isArray(p.capitulos)
        ? (p.capitulos as Capitulo[]).filter((c) => c && typeof c.titulo === "string" && c.titulo.trim())
        : [],
      datos: Array.isArray(p.datos)
        ? (p.datos as { valor: string; etiqueta: string }[]).filter((d) => d && typeof d.valor === "string" && typeof d.etiqueta === "string")
        : [],
      modalidades: leerModalidades(p.modalidades),
      precioCents: p.precioCents as number,
      destacado: p.destacado === true,
      portadaUrl: typeof p.portadaUrl === "string" && /^https?:\/\//.test(p.portadaUrl) ? p.portadaUrl : null,
      amazonUrl: typeof p.amazonUrl === "string" && /^https:\/\//.test(p.amazonUrl) ? p.amazonUrl : null,
      seVendeAqui: p.seVendeAqui === true,
    }))
    .filter((p) => p.seVendeAqui || p.amazonUrl);
}

/*
  Todos los que muestran el catálogo (el menú, el inicio, /libros) se enteran
  de cada lectura nueva: si «Reintentar» de /libros funciona, el menú también
  pasa a enseñar el libro. Un fallo solo llega como `null`.
*/
const oyentes = new Set<(l: ProductoDigital[] | null) => void>();

function leer(): Promise<ProductoDigital[] | null> {
  if (ultima && Date.now() - ultima.en < TTL_MS) return Promise.resolve(ultima.valor);
  if (enVuelo) return enVuelo;
  const ctrl = new AbortController();
  const techo = setTimeout(() => ctrl.abort(), 8000);
  enVuelo = fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/config/productos-digitales`, { signal: ctrl.signal })
    // Un 429 o un 500 es un FALLO, no «no hay libros»: no se guarda en la caché,
    // para que la siguiente lectura lo vuelva a intentar.
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((b) => {
      const valor = normalizar(b);
      ultima = { valor, en: Date.now() };
      return valor;
    })
    .catch(() => null)
    .then((valor) => {
      oyentes.forEach((f) => f(valor));
      return valor;
    })
    .finally(() => {
      clearTimeout(techo);
      enVuelo = null;
    });
  return enVuelo;
}

/** `null` mientras carga; después, la lista (vacía si falla: fail-open). */
export function useProductosDigitales(): ProductoDigital[] | null {
  return useProductosDigitalesConEstado().productos;
}

/**
 * Igual, pero dice si la lectura FALLÓ. Para /libros: con el backend caído no
 * puede decir «no hay libros a la venta», que es una explicación de negocio
 * para un problema técnico.
 */
export function useProductosDigitalesConEstado(): { productos: ProductoDigital[] | null; fallo: boolean; reintentar: () => void } {
  const [lista, setLista] = useState<ProductoDigital[] | null>(() => ultima?.valor ?? null);
  const [fallo, setFallo] = useState(false);
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    // Un fallo no borra lo que ya se ve: solo cuenta como fallo si nunca hubo lista.
    const aplicar = (l: ProductoDigital[] | null) => {
      setFallo(l === null && !ultima);
      setLista((antes) => l ?? antes ?? []);
    };
    oyentes.add(aplicar);
    leer().then(aplicar);
    return () => {
      oyentes.delete(aplicar);
    };
  }, [intento]);
  return { productos: lista, fallo, reintentar: () => setIntento((n) => n + 1) };
}

export const precioDeProducto = (c: number) =>
  `$${(c / 100).toFixed(c % 100 === 0 ? 0 : 2)}`;

/**
 * El libro que se anuncia en el sitio: el marcado como destacado en el admin o,
 * si ninguno lo está, el primero. `null` mientras carga o si no hay ninguno.
 */
export function useLibroDestacado(): ProductoDigital | null {
  const productos = useProductosDigitales();
  return productos?.find((p) => p.destacado) ?? productos?.[0] ?? null;
}

/**
 * Cómo se le llama al libro en el menú y en las menciones cortas: «Handbook» si
 * su título lo dice (The 590 Lifestyle Handbook), si no, su título entero.
 */
export function nombreCortoDelLibro(p: ProductoDigital): string {
  return /handbook/i.test(p.titulo) ? "Handbook" : p.titulo;
}
