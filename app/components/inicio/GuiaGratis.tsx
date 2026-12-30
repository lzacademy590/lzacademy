"use client";

import { useState } from "react";
import type { GuiaGratis as Guia } from "@/app/hooks/useGuiaGratis";
import { leerRespuesta, MENSAJE_SATURADO } from "@/app/lib/respuesta-del-backend";
import { medirGuiaGratis } from "@/app/lib/analitica";
import { nombreCortoDelLibro, type ProductoDigital } from "@/app/hooks/useProductosDigitales";
import { BotonComprarProducto } from "./ProductoDigital";

/*
  «Empieza hoy con la guía rápida 590» (2026-12-23, fase 2 del rediseño).
  Nombre, correo y nivel → POST /guia-gratis → le llega el PDF por correo.

  ⚠️ El PDF NUNCA se enseña aquí: solo sale por correo. Es lo que hace que el
  correo que deja la persona sea real.
  ⚠️ Los textos los escribe el admin (Admin › Guía gratis) y vienen ya
  validados; el nivel solo puede ser uno de los que manda el servidor.
  Con un libro a la venta, al pedir la guía se ofrece comprarlo (2026-12-29).
*/

const CAMPO =
  "h-12 w-full rounded-xl border-[1.5px] border-lz-bd2 bg-white px-4 text-[16px] text-lz-ink placeholder:text-lz-ink3 focus:border-lz-grape focus:outline-none focus:ring-[3px] focus:ring-lz-lila2";

type Estado = { tipo: "listo" } | { tipo: "enviando" } | { tipo: "enviada"; correo: string } | { tipo: "error"; mensaje: string };

export default function GuiaGratis({ guia, libro = null }: { guia: Guia; libro?: ProductoDigital | null }) {
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [nivel, setNivel] = useState("");
  const [estado, setEstado] = useState<Estado>({ tipo: "listo" });

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (estado.tipo === "enviando") return;
    setEstado({ tipo: "enviando" });
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/guia-gratis`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: nombre.trim(), email: email.trim(), nivel }),
      });
      const { data, saturado } = await leerRespuesta(res);
      if (!res.ok) {
        setEstado({
          tipo: "error",
          mensaje: saturado && !data?.error ? MENSAJE_SATURADO : data?.error ?? "No pudimos enviarte la guía. Intenta de nuevo en un momento.",
        });
        return;
      }
      medirGuiaGratis(nivel);
      setEstado({ tipo: "enviada", correo: email.trim() });
    } catch {
      setEstado({ tipo: "error", mensaje: "No pudimos conectar. Revisa tu internet e intenta de nuevo." });
    }
  }

  return (
    <section id="guia" className="scroll-mt-24 py-16 lg:py-24">
      <div className="lz-wrap grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
        <div className="flex min-w-0 flex-col gap-5">
          <p className="lz-eyebrow text-lz-fucsia">Gratis</p>
          <h2 className="lz-display text-[34px] sm:text-[46px]">{guia.titulo}</h2>
          {guia.subtitulo && <p className="lz-lead max-w-[520px]">{guia.subtitulo}</p>}
          {guia.vinetas.length > 0 && (
            <ul className="flex flex-col gap-3">
              {guia.vinetas.map((v) => (
                <li key={v} className="flex gap-3 text-[16px] text-lz-ink2">
                  <span aria-hidden="true" className="font-bold text-lz-fucsia">✓</span>
                  {v}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lz-card min-w-0 p-6 shadow-[0_18px_50px_-24px_rgba(46,8,70,0.35)] sm:p-9">
          {estado.tipo === "enviada" ? (
            <div className="flex flex-col gap-3" role="status">
              <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-full bg-lz-lila2 text-[22px] text-lz-grape">✓</span>
              <h3 className="lz-display text-[26px]">¡Listo! Revisa tu correo</h3>
              <p className="lz-p">
                Te enviamos la guía a <b className="text-lz-ink">{estado.correo}</b>. Si en unos minutos no la ves, busca en la
                carpeta de spam o promociones.
              </p>
              {libro && (
                <div className="mt-2 flex flex-col gap-3 rounded-2xl bg-lz-lila p-5">
                  <p className="text-[16px] text-lz-ink2">
                    ¿Quieres ir más allá de la guía? Llévate{" "}
                    <b className="text-lz-ink">{nombreCortoDelLibro(libro) === "Handbook" ? "el Handbook" : libro.titulo}</b>.
                  </p>
                  <BotonComprarProducto producto={libro} />
                </div>
              )}
              <a href="#planes" className="lz-btn lz-btn-3 self-start">Mientras tanto, mira los planes →</a>
            </div>
          ) : (
            <form onSubmit={enviar} className="flex flex-col gap-4">
              <h3 className="lz-display text-[26px]">Recíbela en tu correo</h3>
              <label className="flex flex-col gap-1.5 text-[15px] font-bold text-lz-ink">
                Tu nombre
                <input
                  className={CAMPO}
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Ana"
                  autoComplete="given-name"
                  required
                  minLength={2}
                  maxLength={80}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-[15px] font-bold text-lz-ink">
                Tu correo
                <input
                  className={CAMPO}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tucorreo@email.com"
                  autoComplete="email"
                  inputMode="email"
                  required
                  maxLength={200}
                />
              </label>
              <label className="flex flex-col gap-1.5 text-[15px] font-bold text-lz-ink">
                Tu nivel
                <select className={CAMPO} value={nivel} onChange={(e) => setNivel(e.target.value)} required>
                  <option value="" disabled>
                    Elige tu nivel
                  </option>
                  {guia.niveles.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              {estado.tipo === "error" && (
                <p className="rounded-xl bg-[#fdecef] px-4 py-3 text-[14px] font-semibold text-[#9b1c31]" role="alert">
                  {estado.mensaje}
                </p>
              )}
              <button type="submit" className="lz-btn lz-btn-lg lz-btn-1 mt-1 w-full" disabled={estado.tipo === "enviando"}>
                {estado.tipo === "enviando" ? "Enviando…" : "Envíame la guía gratis"}
              </button>
              <p className="text-center text-[13px] text-lz-ink3">Sin spam. Puedes darte de baja cuando quieras.</p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
