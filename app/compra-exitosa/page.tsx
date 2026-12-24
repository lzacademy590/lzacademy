"use client";

/*
  /compra-exitosa (2026-12-24): la vuelta de Stripe tras comprar un producto
  digital (el Handbook). Pregunta al backend por la sesión —que completa la
  compra si el webhook aún no llegó— y dice que el enlace va por CORREO.

  ⚠️ El enlace de descarga NUNCA se enseña aquí: el `session_id` viaja en la URL,
  el historial y las capturas, y con él cualquiera podría descargar.
  ⚠️ Si el pago aún no figura (pasa unos segundos), se reintenta unas veces.
*/

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { medirCompraProducto } from "@/app/lib/analitica";

type Estado =
  | { tipo: "cargando" }
  | { tipo: "listo"; producto: string | null; correo: string; enviado: boolean }
  | { tipo: "pendiente" }
  | { tipo: "reembolsada" }
  | { tipo: "error"; mensaje: string };

function Contenido() {
  const sessionId = useSearchParams().get("session_id") ?? "";
  const valida = /^cs_[A-Za-z0-9_]{10,200}$/.test(sessionId);
  const [consultado, setEstado] = useState<Estado>({ tipo: "cargando" });
  const estado: Estado = valida ? consultado : { tipo: "error", mensaje: "No encontramos tu compra en este enlace." };

  useEffect(() => {
    if (!valida) return;
    let vivo = true;
    let intentos = 0;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    async function consultar() {
      intentos += 1;
      try {
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_BACKEND_URL}/productos-digitales/compra?session_id=${encodeURIComponent(sessionId)}`,
          { cache: "no-store" },
        );
        const d = await res.json().catch(() => null);
        if (!vivo) return;
        if (!res.ok) {
          setEstado({ tipo: "error", mensaje: d?.error ?? "No pudimos leer tu compra." });
          return;
        }
        // Reembolsada antes de entregarse: no se dice «te enviamos» ni se mide la venta.
        if (d.reembolsada) {
          setEstado({ tipo: "reembolsada" });
          return;
        }
        if (d.pagada) {
          medirCompraProducto(sessionId, d.slug ?? "", d.producto ?? "", d.montoCents ?? null);
          setEstado({ tipo: "listo", producto: d.producto, correo: d.correo, enviado: Boolean(d.enviado) });
          return;
        }
        if (intentos < 6) temporizador = setTimeout(consultar, 2500);
        else setEstado({ tipo: "pendiente" });
      } catch {
        if (!vivo) return;
        if (intentos < 6) temporizador = setTimeout(consultar, 2500);
        else setEstado({ tipo: "error", mensaje: "No pudimos conectar. Si ya pagaste, el correo te llegará igual." });
      }
    }
    consultar();
    return () => {
      vivo = false;
      clearTimeout(temporizador);
    };
  }, [sessionId, valida]);

  return (
    <div className="lz-card mx-auto flex w-full max-w-[560px] flex-col gap-4 p-8 text-center">
      {estado.tipo === "cargando" && <p className="lz-p">Confirmando tu pago…</p>}
      {estado.tipo === "listo" && (
        <>
          <span aria-hidden="true" className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-lz-lila2 text-[26px] text-lz-grape">
            ✓
          </span>
          <h1 className="lz-display text-[30px]">¡Gracias por tu compra!</h1>
          <p className="lz-p">
            {estado.enviado ? "Te enviamos" : "En unos minutos te llega"} el enlace para descargar{" "}
            <b>{estado.producto ?? "tu libro"}</b> a <b>{estado.correo}</b>.
          </p>
          <p className="text-[14px] text-lz-ink3">
            Si no lo ves, busca en spam o promociones. Guarda ese correo: el enlace te sirve para volver a descargarlo
            cuando quieras.
          </p>
        </>
      )}
      {estado.tipo === "reembolsada" && (
        <>
          <h1 className="lz-display text-[28px]">Esta compra se reembolsó</h1>
          <p className="lz-p">
            El pago se te devolvió, así que el enlace de descarga ya no está activo. ¿Dudas? Escríbenos por WhatsApp.
          </p>
        </>
      )}
      {estado.tipo === "pendiente" && (
        <>
          <h1 className="lz-display text-[28px]">Estamos confirmando tu pago</h1>
          <p className="lz-p">
            Tu banco todavía no lo confirma. En cuanto lo haga te llegará el enlace de descarga por correo; no hace falta
            que te quedes en esta página.
          </p>
        </>
      )}
      {estado.tipo === "error" && (
        <>
          <h1 className="lz-display text-[28px]">Algo no salió bien</h1>
          <p className="lz-p">{estado.mensaje}</p>
          <p className="text-[14px] text-lz-ink3">Si ya pagaste, el correo te llegará igual. ¿Dudas? Escríbenos por WhatsApp.</p>
        </>
      )}
      <Link href="/" className="lz-btn lz-btn-2 mx-auto mt-2">
        Volver al inicio
      </Link>
    </div>
  );
}

export default function CompraExitosaPage() {
  return (
    <main className="min-h-[70vh] bg-lz-lila px-4 py-14">
      <Suspense fallback={null}>
        <Contenido />
      </Suspense>
    </main>
  );
}
