"use client";

import { useEffect, useState } from "react";

/*
  La guía rápida gratis del inicio (2026-12-23). La configura el admin en
  Admin › Guía gratis; aquí solo se lee.

  ⚠️ **Falla del lado de NO enseñarla.** Mientras carga y si falla, `null`: el
  inicio se ve como sin guía (fase 1). Una sección con un formulario que no
  puede enviar nada es peor que no tenerla.

  ⚠️ Una sola lectura por página (single-flight): la usan el hero —para decidir
  su botón principal— y la sección.
*/

export interface GuiaGratis {
  activa: boolean;
  titulo: string;
  subtitulo: string;
  vinetas: string[];
  niveles: string[];
}

let enVuelo: Promise<GuiaGratis | null> | null = null;
let ultima: { valor: GuiaGratis | null; en: number } | null = null;
const TTL_MS = 60_000;

function normalizar(v: unknown): GuiaGratis | null {
  if (!v || typeof v !== "object") return null;
  const g = v as Record<string, unknown>;
  if (g.activa !== true || typeof g.titulo !== "string") return null;
  const lista = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string" && !!s.trim()) : []);
  const niveles = lista(g.niveles);
  if (!niveles.length) return null;
  return {
    activa: true,
    titulo: g.titulo,
    subtitulo: typeof g.subtitulo === "string" ? g.subtitulo : "",
    vinetas: lista(g.vinetas),
    niveles,
  };
}

function leer(): Promise<GuiaGratis | null> {
  if (ultima && Date.now() - ultima.en < TTL_MS) return Promise.resolve(ultima.valor);
  if (enVuelo) return enVuelo;
  const ctrl = new AbortController();
  const techo = setTimeout(() => ctrl.abort(), 8000);
  enVuelo = fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/config/guia-gratis`, { signal: ctrl.signal })
    .then((r) => (r.ok ? r.json() : null))
    .then((b) => {
      const valor = normalizar(b);
      ultima = { valor, en: Date.now() };
      return valor;
    })
    .catch(() => null)
    .finally(() => {
      clearTimeout(techo);
      enVuelo = null;
    });
  return enVuelo;
}

export function useGuiaGratis(): GuiaGratis | null {
  const [guia, setGuia] = useState<GuiaGratis | null>(() => ultima?.valor ?? null);
  useEffect(() => {
    let vivo = true;
    leer().then((g) => {
      if (vivo) setGuia(g);
    });
    return () => {
      vivo = false;
    };
  }, []);
  return guia;
}
