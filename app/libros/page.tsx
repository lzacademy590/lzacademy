"use client";

/*
  /libros (2026-12-24): todos los productos digitales a la venta, en el orden
  que pone el admin (Admin › Productos digitales). El inicio enseña solo el
  destacado; esta página, todos.
*/

import Link from "next/link";
import ProductoDigitalDestacado from "@/app/components/inicio/ProductoDigital";
import { useProductosDigitalesConEstado } from "@/app/hooks/useProductosDigitales";

export default function LibrosPage() {
  const { productos, fallo, reintentar } = useProductosDigitalesConEstado();

  return (
    <main className="min-h-screen">
      <div className="lz-wrap pt-12 lg:pt-16">
        <p className="lz-eyebrow text-lz-fucsia">Libros digitales</p>
        <h1 className="lz-display mt-3 text-[36px] sm:text-[48px]">El Método 590, para leer y aplicar</h1>
      </div>
      {productos === null ? (
        <p className="lz-wrap py-16 text-lz-ink3">Cargando…</p>
      ) : fallo ? (
        <div className="lz-wrap flex flex-col items-start gap-4 py-16">
          <p className="lz-lead">No pudimos cargar los libros. Es un problema nuestro: inténtalo de nuevo en un momento.</p>
          <button type="button" onClick={reintentar} className="lz-btn lz-btn-2">Reintentar</button>
        </div>
      ) : productos.length === 0 ? (
        <div className="lz-wrap flex flex-col items-start gap-4 py-16">
          <p className="lz-lead">Por ahora no hay libros a la venta. Vuelve pronto.</p>
          <Link href="/" className="lz-btn lz-btn-2">Volver al inicio</Link>
        </div>
      ) : (
        productos.map((p, i) => (
          <ProductoDigitalDestacado key={p.slug} producto={p} id={p.slug} fondo={i % 2 === 0 ? "blanco" : "lila"} />
        ))
      )}
    </main>
  );
}
