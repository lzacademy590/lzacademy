"use client";

import { useState } from "react";
import { precioDeProducto, type ProductoDigital } from "@/app/hooks/useProductosDigitales";
import { leerRespuesta, MENSAJE_SATURADO } from "@/app/lib/respuesta-del-backend";
import { medirInicioCompraProducto, medirClicAmazon } from "@/app/lib/analitica";

/*
  Un libro digital a la venta (2026-12-24, fase 3 del rediseño): el Handbook en
  el inicio y cada uno en /libros. Todo el contenido lo escribe el admin en
  Admin › Productos digitales.

  ⚠️ El botón solo manda el `slug`: el precio lo pone el servidor al cobrar.
  ⚠️ El PDF nunca está en esta página: llega por correo después de pagar.
*/

export function BotonComprarProducto({ producto, className = "" }: { producto: ProductoDigital; className?: string }) {
  const [abriendo, setAbriendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function comprar() {
    if (abriendo) return;
    setAbriendo(true);
    setError(null);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/productos-digitales/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: producto.slug }),
      });
      const { data, saturado } = await leerRespuesta(res);
      if (!res.ok || typeof data?.url !== "string") {
        setError(saturado && !data?.error ? MENSAJE_SATURADO : data?.error ?? "No pudimos abrir el pago. Intenta de nuevo en un momento.");
        setAbriendo(false);
        return;
      }
      medirInicioCompraProducto(producto.slug, producto.titulo, producto.precioCents);
      window.location.href = data.url;
    } catch {
      setError("No pudimos conectar. Revisa tu internet e intenta de nuevo.");
      setAbriendo(false);
    }
  }

  // Un libro solo en Amazon (sin PDF aquí) enseña únicamente ese botón.
  const amazon = producto.amazonUrl && (
    <a
      href={producto.amazonUrl}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => medirClicAmazon(producto.slug)}
      className={`lz-btn lz-btn-lg ${producto.seVendeAqui ? "lz-btn-2" : "lz-btn-1"}`}
    >
      Comprar en Amazon ↗
    </a>
  );

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <div className="flex flex-wrap items-center gap-3">
        {producto.seVendeAqui && (
          <button type="button" onClick={comprar} disabled={abriendo} className="lz-btn lz-btn-1 lz-btn-lg">
            {abriendo ? "Abriendo el pago…" : `Comprar por ${precioDeProducto(producto.precioCents)} USD`}
          </button>
        )}
        {amazon}
      </div>
      {producto.seVendeAqui ? (
        <p className="text-[13px] text-lz-ink3">
          Aquí: PDF con pago único y seguro con Stripe · Te llega por correo al instante ·{" "}
          <a href="/reembolsos" className="underline underline-offset-2">
            Sin reembolso
          </a>
          {producto.amazonUrl && " · En Amazon aplican su precio y sus condiciones"}
        </p>
      ) : (
        <p className="text-[13px] text-lz-ink3">
          Se compra en Amazon, con su precio y sus condiciones. La devolución la gestiona Amazon (
          <a href="/reembolsos" className="underline underline-offset-2">
            nuestra política
          </a>
          ).
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[14px] text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

/** La tapa del libro. `ancho` cambia su tamaño máximo (el hero la usa pequeña). */
export function Portada({ producto, ancho }: { producto: ProductoDigital; ancho?: string }) {
  if (producto.portadaUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={producto.portadaUrl}
        alt={`Portada de ${producto.titulo}`}
        className={`w-full ${ancho ?? "max-w-[340px]"} rounded-[14px] shadow-[0_24px_60px_-20px_rgba(94,16,139,0.45)]`}
        loading="lazy"
      />
    );
  }
  // Sin portada subida: una tapa dibujada con el título, para no dejar un hueco.
  return (
    <div
      aria-hidden="true"
      className={`flex aspect-[3/4] w-full ${ancho ?? "max-w-[300px] p-7"} flex-col justify-between rounded-[14px] bg-lz-violet text-white shadow-[0_24px_60px_-20px_rgba(94,16,139,0.45)] ${ancho ? "p-4" : ""}`}
    >
      <span className="text-[13px] font-semibold tracking-[0.2em] text-lz-fucsia-claro">LAINZ590</span>
      <span className={`lz-display leading-tight text-white ${ancho ? "text-[18px]" : "text-[30px]"}`}>{producto.titulo}</span>
      <span className="h-1 w-12 rounded bg-lz-fucsia" />
    </div>
  );
}

export default function ProductoDigitalDestacado({
  producto,
  id,
  fondo = "lila",
}: {
  producto: ProductoDigital;
  id?: string;
  fondo?: "lila" | "blanco";
}) {
  return (
    <section id={id} className={`scroll-mt-24 py-16 lg:py-24 ${fondo === "lila" ? "bg-lz-lila" : ""}`}>
      <div className="lz-wrap grid items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
        <div className="flex justify-center">
          <Portada producto={producto} />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {producto.etiqueta && <p className="lz-eyebrow text-lz-fucsia">{producto.etiqueta}</p>}
          <h2 className="lz-display text-[34px] sm:text-[44px]">{producto.titulo}</h2>
          {producto.titular && <p className="lz-lead max-w-[600px]">{producto.titular}</p>}
          {producto.descripcion && <p className="lz-p max-w-[600px] whitespace-pre-line">{producto.descripcion}</p>}

          {producto.datos.length > 0 && (
            <dl className="flex flex-wrap gap-x-8 gap-y-3">
              {producto.datos.map((d) => (
                // El rótulo va primero en el HTML (como pide <dl>) y se pinta debajo:
                // antes el lector de pantalla leía «páginas 123 páginas».
                <div key={`${d.valor}-${d.etiqueta}`} className="flex flex-col-reverse">
                  <dt className="text-[14px] text-lz-ink2">{d.etiqueta}</dt>
                  <dd className="lz-display text-[28px] text-lz-grape">{d.valor}</dd>
                </div>
              ))}
            </dl>
          )}

          {producto.capitulos.length > 0 && (
            <ul className="grid gap-3 sm:grid-cols-2">
              {producto.capitulos.map((c, i) => (
                <li key={`${i}-${c.titulo}`} className="lz-card flex gap-3 p-4">
                  <span aria-hidden="true" className="text-[15px] font-bold text-lz-fucsia">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[15px] font-semibold text-lz-ink">{c.titulo}</span>
                    {c.descripcion && <span className="text-[14px] text-lz-ink2">{c.descripcion}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {/* Las modalidades PROPIAS del libro (Admin › Productos digitales).
              No son los ritmos de la plataforma, que el inicio enseña aparte. */}
          {producto.modalidades.items.length > 0 && (
            <div className="flex flex-col gap-3">
              <div>
                <h3 className="text-[19px] font-bold text-lz-ink">
                  {producto.modalidades.titulo ?? "Las modalidades del libro"}
                </h3>
                <p className="text-[14px] text-lz-ink2">
                  Las propone el libro para organizar tu día. Son aparte de los ritmos de la plataforma.
                </p>
              </div>
              <ul className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {producto.modalidades.items.map((m, i) => (
                  <li key={`${i}-${m.nombre}`} className="lz-card flex flex-col gap-0.5 p-4">
                    <span className="lz-display text-[30px] leading-none tabular-nums text-lz-fucsia">{m.valor}</span>
                    {m.unidad && <span className="text-[13px] font-bold text-lz-grape">{m.unidad}</span>}
                    <b className="mt-1 text-[16px] leading-tight text-lz-ink">{m.nombre}</b>
                    {m.descripcion && <span className="text-[13px] leading-snug text-lz-ink2">{m.descripcion}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <BotonComprarProducto producto={producto} className="mt-2" />
        </div>
      </div>
    </section>
  );
}
