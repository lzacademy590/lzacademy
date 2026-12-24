"use client";

import { useEffect, useRef, useState } from "react";

/*
  La guía de secciones (2026-12-24): un "paso a paso" vertical que
  dice en qué parte de la página vas, cuántas quedan, y lleva a cualquiera de
  ellas, al principio o al final, para que la página no se sienta un scroll
  infinito.

  La usan el inicio (una sección por paso) y /paso-tres (un plan por paso),
  que es a donde redirigen hoy todas las landings de planes.

  ⚠️ **Las secciones salen de la PÁGINA, no de una lista aquí.** Cada una lleva
  `data-paso="Nombre"` (en `iniciopage.tsx`, en cada tarjeta de /paso-tres);
  esto las lee del documento y vigila
  los cambios, así que las que aparecen solo a veces (la guía gratis, el
  Handbook) entran y salen de la lista solas. Una sección nueva solo necesita su
  `data-paso`.

  - Escritorio (desde 1320 px; por debajo se montaba sobre el texto): una columna fija a la izquierda con un punto por sección,
    unidos por una línea que se llena hasta donde vas. Al pasar el ratón (o con
    el teclado) se despliegan los nombres.
  - Móvil: una píldora abajo a la izquierda («3/12 · Planes») que abre la lista.
    Los botones de WhatsApp y Discord ocupan la esquina derecha.
  - Ninguna de las dos se ve en la primera pantalla (`aparecerTras`): ahí
    todavía no hay nada que orientar y competiría con el hero.
  - `encimaDe`: un selector de una barra fija de abajo (la de «Continuar» de
    /paso-tres). La píldora del móvil la MIDE y se pone justo encima: su alto
    cambia con el texto (de 1 a 2 líneas) y un número fijo acababa encima.
  - ⚠️ Lo fijo de abajo (la barra y la píldora) TAPABA el final de la página: el
    pie y su último enlace no se podían pulsar (2026-12-24). Por eso se le da al
    <body> un `padding-bottom` del mismo alto, y se retira al desmontar.
  - `movil={false}` quita la píldora del móvil: en /paso-tres, con su barra de
    «Continuar», las dos juntas tapaban el botón de la carta que se elige.
  - Mientras está oculta lleva `inert`: si no, el tabulador enfocaba botones
    invisibles (con opacidad 0). Va como BOOLEANO por la React 19 de Next.
*/

interface Paso {
  nombre: string;
  el: HTMLElement;
}

/** Lo que mide la barra fija de arriba, para que la sección no quede debajo. */
const ALTO_DE_LA_BARRA = 72;

function leerPasos(): Paso[] {
  return [...document.querySelectorAll<HTMLElement>("[data-paso]")].map((el) => ({
    nombre: el.dataset.paso ?? "",
    el,
  }));
}

function irA(destino: number | HTMLElement) {
  const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const top =
    typeof destino === "number"
      ? destino
      : destino.getBoundingClientRect().top + window.scrollY - ALTO_DE_LA_BARRA + 1;
  window.scrollTo({ top, behavior: suave ? "smooth" : "auto" });
  // El foco va a la sección: si no, el botón de la lista que se pulsó
  // desaparece y quien navega con teclado vuelve al principio de la página.
  if (typeof destino !== "number") {
    if (!destino.hasAttribute("tabindex")) destino.setAttribute("tabindex", "-1");
    destino.focus({ preventScroll: true });
  }
}

export default function PasosDeLaPagina({
  aparecerTras = 0.6,
  encimaDe,
  etiqueta = "Secciones de la página",
  movil = true,
}: {
  /** Cuánto hay que bajar, en pantallas, para que aparezca. */
  aparecerTras?: number;
  /** Selector de una barra fija de abajo que la píldora del móvil no debe tapar. */
  encimaDe?: string;
  /** Nombre accesible de la guía («Planes de la página»…). */
  etiqueta?: string;
  /** Si se pinta la píldora del móvil. */
  movil?: boolean;
}) {
  const [pasos, setPasos] = useState<Paso[]>([]);
  const [actual, setActual] = useState(0);
  const [visible, setVisible] = useState(false);
  const [abierta, setAbierta] = useState(false); // la lista del móvil
  const disparador = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLElement>(null);
  // Al abrir, el foco entra en la lista (en la sección actual): el disparador va
  // DESPUÉS en el DOM y con el siguiente Tab se saldría de ella.
  useEffect(() => {
    if (!abierta) return;
    const el = lista.current?.querySelector<HTMLButtonElement>("[aria-current]") ?? lista.current?.querySelector("button");
    el?.focus();
  }, [abierta]);
  /** Cierra la lista y devuelve el foco al disparador. */
  const cerrar = () => {
    setAbierta(false);
    disparador.current?.focus();
  };
  const [abajo, setAbajo] = useState(16); // px desde el borde de abajo (móvil)

  // Las secciones: al montar y cada vez que la página cambia (la guía o el libro
  // llegan después, cuando responde el backend).
  useEffect(() => {
    let pendiente = 0;
    const releer = () => {
      cancelAnimationFrame(pendiente);
      pendiente = requestAnimationFrame(() => {
        setPasos((antes) => {
          const nuevos = leerPasos();
          const igual = antes.length === nuevos.length && antes.every((p, i) => p.el === nuevos[i].el && p.nombre === nuevos[i].nombre);
          return igual ? antes : nuevos;
        });
      });
    };
    releer();
    const obs = new MutationObserver(releer);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => {
      obs.disconnect();
      cancelAnimationFrame(pendiente);
    };
  }, []);

  // En qué sección vas: la última cuyo borde de arriba ya pasó el 40 % de la
  // pantalla. Al llegar al fondo, la última (si no, la de cierre, que es corta,
  // nunca se marcaría).
  useEffect(() => {
    if (!pasos.length) return;
    let pendiente = 0;
    const medir = () => {
      pendiente = 0;
      const linea = window.innerHeight * 0.4;
      let i = 0;
      pasos.forEach((p, k) => {
        if (p.el.getBoundingClientRect().top <= linea) i = k;
      });
      const alFondo = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      setActual(alFondo ? pasos.length - 1 : i);
      setVisible(window.scrollY > window.innerHeight * aparecerTras);
      const barra = encimaDe ? document.querySelector<HTMLElement>(encimaDe) : null;
      const alto = barra ? window.innerHeight - barra.getBoundingClientRect().top : 0;
      setAbajo(Math.max(16, Math.round(alto) + 12));
      // Hueco al final para lo fijo de abajo: la barra y, en el móvil, la píldora.
      const enMovil = window.matchMedia("(max-width: 1319px)").matches;
      const hueco = Math.max(0, Math.round(alto)) + (movil && enMovil ? 72 : 0);
      document.body.style.paddingBottom = hueco ? `${hueco}px` : "";
      // Y el tabulador no deja un control enfocado DETRÁS de la barra fija.
      document.documentElement.style.scrollPaddingBottom = hueco ? `${hueco + 8}px` : "";
    };
    const programar = () => {
      if (!pendiente) pendiente = requestAnimationFrame(medir);
    };
    medir();
    window.addEventListener("scroll", programar, { passive: true });
    window.addEventListener("resize", programar);
    // La barra cambia de alto (o aparece) sin que haya scroll: al elegir un plan.
    const obs = new MutationObserver(programar);
    if (encimaDe) obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => {
      window.removeEventListener("scroll", programar);
      window.removeEventListener("resize", programar);
      obs.disconnect();
      cancelAnimationFrame(pendiente);
      document.body.style.paddingBottom = "";
      document.documentElement.style.scrollPaddingBottom = "";
    };
  }, [pasos, aparecerTras, encimaDe, movil]);

  // Esc cierra la lista del móvil.
  useEffect(() => {
    if (!abierta) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAbierta(false);
      disparador.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [abierta]);

  if (pasos.length < 2) return null;

  const total = pasos.length;
  const progreso = total > 1 ? actual / (total - 1) : 0;
  const alFinal = () => irA(document.documentElement.scrollHeight);

  return (
    <>
      {/* ── Escritorio ── */}
      <nav
        aria-label={etiqueta}
        inert={!visible}
        className={`group/pasos fixed left-2 top-1/2 z-50 hidden -translate-y-1/2 transition-opacity duration-300 min-[1320px]:block min-[1320px]:left-4 ${
          visible ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <div className="flex flex-col items-start gap-1 rounded-2xl py-2 pl-1 pr-1 transition-colors group-focus-within/pasos:bg-white/95 group-focus-within/pasos:pr-4 group-focus-within/pasos:shadow-[0_12px_40px_-12px_rgba(46,8,70,0.35)] group-hover/pasos:bg-white/95 group-hover/pasos:pr-4 group-hover/pasos:shadow-[0_12px_40px_-12px_rgba(46,8,70,0.35)]">
          <BotonExtremo etiqueta="Ir al inicio" flecha="↑" onClick={() => irA(0)} />

          <div className="relative">
            {/* La línea, y lo que ya recorriste en color */}
            <span aria-hidden="true" className="absolute bottom-3 left-[13px] top-3 w-0.5 rounded bg-lz-bd" />
            <span
              aria-hidden="true"
              className="absolute left-[13px] top-3 w-0.5 rounded bg-lz-grape transition-[height] duration-300"
              style={{ height: `calc((100% - 24px) * ${progreso})` }}
            />
            <ol className="relative flex flex-col">
              {pasos.map((p, i) => {
                const hecho = i < actual;
                const aqui = i === actual;
                return (
                  <li key={`${p.nombre}-${i}`}>
                    <button
                      type="button"
                      onClick={() => irA(p.el)}
                      aria-current={aqui ? "step" : undefined}
                      aria-label={`${i + 1} de ${total}: ${p.nombre}`}
                      className="flex h-6 items-center gap-3 rounded-full pr-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-lz-fucsia"
                    >
                      <span className="grid w-7 shrink-0 place-items-center">
                        <span
                          className={`rounded-full border-2 transition-all ${
                            aqui
                              ? "h-3.5 w-3.5 border-lz-grape bg-lz-fucsia"
                              : hecho
                                ? "h-2.5 w-2.5 border-lz-grape bg-lz-grape"
                                : "h-2.5 w-2.5 border-lz-ink3/50 bg-white"
                          }`}
                        />
                      </span>
                      <span
                        className={`max-w-0 overflow-hidden whitespace-nowrap text-[13px] opacity-0 transition-all duration-200 group-focus-within/pasos:max-w-[200px] group-focus-within/pasos:opacity-100 group-hover/pasos:max-w-[200px] group-hover/pasos:opacity-100 ${
                          aqui ? "font-bold text-lz-grape" : "text-lz-ink2"
                        }`}
                      >
                        {p.nombre}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          <BotonExtremo etiqueta="Ir al final" flecha="↓" onClick={alFinal} />
          <span className="pl-1 text-[11px] font-bold tabular-nums text-lz-ink3">
            {actual + 1}/{total}
          </span>
        </div>
      </nav>

      {/* ── Móvil ── */}
      {movil && (
      <div
        inert={!(visible || abierta)}
        style={{ bottom: abajo }}
        className={`fixed left-4 z-50 transition-opacity duration-300 min-[1320px]:hidden ${
          visible || abierta ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        {abierta && (
          <>
            <button
              type="button"
              aria-label="Cerrar la lista de secciones"
              className="fixed inset-0 -z-10 cursor-default bg-lz-ink/20"
              onClick={cerrar}
            />
            <nav
              ref={lista}
              aria-label={etiqueta}
              className="mb-3 max-h-[70vh] w-[260px] overflow-y-auto rounded-2xl bg-white p-2 shadow-[0_16px_48px_-12px_rgba(46,8,70,0.45)]"
            >
              <BotonDeLista
                onClick={() => {
                  cerrar();
                  irA(0);
                }}
              >
                ↑ Ir al inicio
              </BotonDeLista>
              <ol className="my-1 border-y border-lz-bd py-1">
                {pasos.map((p, i) => (
                  <li key={`${p.nombre}-${i}`}>
                    <BotonDeLista
                      aqui={i === actual}
                      onClick={() => {
                        setAbierta(false);
                        irA(p.el);
                      }}
                    >
                      <span className="w-5 shrink-0 text-[12px] tabular-nums text-lz-ink3">{i + 1}</span>
                      {p.nombre}
                    </BotonDeLista>
                  </li>
                ))}
              </ol>
              <BotonDeLista
                onClick={() => {
                  cerrar();
                  alFinal();
                }}
              >
                ↓ Ir al final
              </BotonDeLista>
            </nav>
          </>
        )}
        <button
          ref={disparador}
          type="button"
          onClick={() => setAbierta((v) => !v)}
          aria-expanded={abierta}
          aria-label={`Sección ${actual + 1} de ${total}: ${pasos[actual]?.nombre}. Ver todas las secciones`}
          className="flex h-11 max-w-[60vw] items-center gap-2 rounded-full bg-white px-4 text-[14px] font-bold text-lz-grape shadow-[0_8px_24px_-8px_rgba(46,8,70,0.45)] ring-1 ring-lz-bd"
        >
          <span className="tabular-nums text-lz-ink3">
            {actual + 1}/{total}
          </span>
          <span className="truncate">{pasos[actual]?.nombre}</span>
          <span aria-hidden="true" className="text-[12px]">{abierta ? "▾" : "▴"}</span>
        </button>
      </div>
      )}
    </>
  );
}

function BotonExtremo({ etiqueta, flecha, onClick }: { etiqueta: string; flecha: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiqueta}
      className="flex h-7 items-center gap-3 rounded-full pr-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-lz-fucsia"
    >
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-lz-lila text-[13px] font-bold text-lz-grape">
        {flecha}
      </span>
      <span className="max-w-0 overflow-hidden whitespace-nowrap text-[12px] font-bold text-lz-ink3 opacity-0 transition-all duration-200 group-focus-within/pasos:max-w-[200px] group-focus-within/pasos:opacity-100 group-hover/pasos:max-w-[200px] group-hover/pasos:opacity-100">
        {etiqueta}
      </span>
    </button>
  );
}

function BotonDeLista({ children, onClick, aqui = false }: { children: React.ReactNode; onClick: () => void; aqui?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={aqui ? "step" : undefined}
      className={`flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-left text-[15px] ${
        aqui ? "bg-lz-lila font-bold text-lz-grape" : "text-lz-ink2 hover:bg-lz-lila/60"
      }`}
    >
      {children}
    </button>
  );
}
