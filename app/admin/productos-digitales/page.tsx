"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";
import { ErrorState } from "../_utils/ErrorState";
import { Pagina, EncabezadoDePagina, Tarjeta, Cargando, Boton, Aviso, Chip, Vacio, useToast, useConfirmar } from "../_ui";

/*
  Admin › Productos digitales (2026-12-24, fase 3 del rediseño del inicio).

  Los libros en PDF que vende el sitio: el Handbook y los que se agreguen. Cada
  uno con su título, textos, precio, portada y PDF. El destacado sale en el
  inicio; los demás, en /libros.

  ⚠️ Ponerlo a la venta exige el PDF subido (el servidor responde 409).
  ⚠️ El PDF es PRIVADO: cada comprador lo descarga con un enlace personal que
  le llega por correo. Cambiar el PDF hace que TODOS los compradores bajen la
  versión nueva desde su mismo enlace.
  ⚠️ El texto del correo de entrega se edita en Textos de los correos.
*/

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL;
const MAX_PDF = 50 * 1024 * 1024;
const MAX_PORTADA = 1.4 * 1024 * 1024;
const MAX_CAPITULOS = 12;
const MAX_DATOS = 6;
const MAX_MODALIDADES = 6;
const CAMPO =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm focus:border-falu-red-300 focus:outline-none focus:ring-2 focus:ring-falu-red-200";
const ETIQUETA = "flex flex-col gap-1.5 text-sm font-semibold text-gray-800";

interface Capitulo {
  titulo: string;
  descripcion: string;
}
interface Dato {
  valor: string;
  etiqueta: string;
}
/** Una modalidad PROPIA del libro (Survival · 5 minutos…), no un ritmo de la plataforma. */
interface Modalidad {
  valor: string;
  unidad: string;
  nombre: string;
  descripcion: string;
}
interface Producto {
  id: string;
  slug: string;
  titulo: string;
  etiqueta: string | null;
  titular: string | null;
  descripcion: string | null;
  capitulos: Capitulo[];
  datos: Dato[];
  modalidades: { titulo: string | null; items: Modalidad[] };
  precioCents: number;
  destacado: boolean;
  portadaUrl: string | null;
  amazonUrl: string | null;
  activo: boolean;
  orden: number;
  tienePdf: boolean;
  pdfNombre: string | null;
  pdfSubidoEn: string | null;
  compras: number;
}
interface Compra {
  id: string;
  producto_id: string;
  email: string;
  nombre: string | null;
  monto_cents: number | null;
  estado: "pagada" | "reembolsada" | "revocada";
  descargas: number;
  ultima_descarga: string | null;
  correo_enviado_at: string | null;
  created_at: string;
}

/** Lo que se edita en el formulario: el precio va en dólares, como texto. */
interface Borrador {
  slug: string;
  titulo: string;
  etiqueta: string;
  titular: string;
  descripcion: string;
  capitulos: Capitulo[];
  datos: Dato[];
  modalidadesTitulo: string;
  modalidades: Modalidad[];
  precio: string;
  amazonUrl: string;
  destacado: boolean;
  activo: boolean;
  orden: string;
}

const VACIO: Borrador = {
  slug: "",
  titulo: "",
  etiqueta: "",
  titular: "",
  descripcion: "",
  capitulos: [],
  datos: [],
  modalidadesTitulo: "",
  modalidades: [],
  precio: "",
  amazonUrl: "",
  destacado: false,
  activo: false,
  orden: "0",
};

function aBorrador(p: Producto): Borrador {
  return {
    slug: p.slug,
    titulo: p.titulo,
    etiqueta: p.etiqueta ?? "",
    titular: p.titular ?? "",
    descripcion: p.descripcion ?? "",
    capitulos: p.capitulos,
    datos: p.datos,
    modalidadesTitulo: p.modalidades?.titulo ?? "",
    modalidades: p.modalidades?.items ?? [],
    precio: (p.precioCents / 100).toFixed(2),
    amazonUrl: p.amazonUrl ?? "",
    destacado: p.destacado,
    activo: p.activo,
    orden: String(p.orden),
  };
}

function aCentavos(precio: string): number | null {
  const n = Number(String(precio).replace(",", ".").trim());
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

const dinero = (c: number | null | undefined) => (c == null ? "—" : `$${(c / 100).toFixed(2)}`);
const fecha = (s: string | null) =>
  s ? new Date(s).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" }) : "—";

async function token(router: ReturnType<typeof useRouter>): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) {
    router.push("/admin/login");
    return null;
  }
  return session.access_token;
}

function leerComoDataUrl(archivo: File): Promise<string> {
  return new Promise((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => mal(r.error);
    r.readAsDataURL(archivo);
  });
}

export default function ProductosDigitalesPage() {
  const router = useRouter();
  const toast = useToast();
  const confirmar = useConfirmar();
  const entradaPdf = useRef<HTMLInputElement>(null);
  const entradaPortada = useRef<HTMLInputElement>(null);

  const [productos, setProductos] = useState<Producto[] | null>(null);
  const [ventaActiva, setVentaActiva] = useState(true);
  const [compras, setCompras] = useState<Compra[] | null>(null);
  const [errorCompras, setErrorCompras] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // null = ninguno abierto; "nuevo" = creando; si no, el id del que se edita.
  const [abierto, setAbierto] = useState<string | null>(null);
  const [borrador, setBorrador] = useState<Borrador>(VACIO);
  const [original, setOriginal] = useState<Borrador>(VACIO);
  const [guardando, setGuardando] = useState(false);
  const [subiendo, setSubiendo] = useState<"pdf" | "portada" | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [accionCompra, setAccionCompra] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setLoadError(null);
    try {
      const t = await token(router);
      if (!t) return;
      const [r1, r2] = await Promise.all([
        fetch(`${BACKEND}/admin/productos-digitales`, { headers: { Authorization: `Bearer ${t}` } }),
        fetch(`${BACKEND}/admin/productos-digitales/compras`, { headers: { Authorization: `Bearer ${t}` } }),
      ]);
      if (!r1.ok) throw new Error(`Error del servidor (${r1.status})`);
      const d1 = await r1.json();
      setProductos(d1.productos as Producto[]);
      setVentaActiva(Boolean(d1.ventaActiva));
      if (r2.ok) {
        setCompras((await r2.json()).compras as Compra[]);
        setErrorCompras(null);
      } else {
        // Un 429 o un 500 NO es «todavía no hay compras»: escondería las que hay.
        setCompras(null);
        setErrorCompras(`No se pudieron cargar las compras (${r2.status}).`);
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Error de red");
    }
  }, [router]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const hayCambios = abierto !== null && JSON.stringify(borrador) !== JSON.stringify(original);

  useEffect(() => {
    if (!hayCambios) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [hayCambios]);

  const actual = productos?.find((p) => p.id === abierto) ?? null;

  async function abrir(id: string | null) {
    if (hayCambios && !(await confirmar({ titulo: "¿Descartar los cambios?", mensaje: "Hay cambios sin guardar en este producto.", confirmar: "Descartar", peligro: true }))) {
      return;
    }
    setErrorArchivo(null);
    if (id === null) {
      setAbierto(null);
      return;
    }
    const b = id === "nuevo" ? VACIO : aBorrador(productos!.find((p) => p.id === id)!);
    setBorrador(b);
    setOriginal(b);
    setAbierto(id);
  }

  function reemplazarProducto(p: Producto) {
    setProductos((lista) => {
      const sin = (lista ?? []).filter((x) => x.id !== p.id).map((x) => (p.destacado ? { ...x, destacado: false } : x));
      return [...sin, p].sort((a, b) => a.orden - b.orden);
    });
  }

  async function guardar() {
    const precioCents = aCentavos(borrador.precio);
    if (!borrador.titulo.trim()) return toast.error("Escribe el título.");
    if (precioCents == null || precioCents < 50) return toast.error("Escribe un precio válido (mínimo $0.50).");
    setGuardando(true);
    try {
      const t = await token(router);
      if (!t) return;
      const esNuevo = abierto === "nuevo";
      const res = await fetch(`${BACKEND}/admin/productos-digitales${esNuevo ? "" : `/${abierto}`}`, {
        method: esNuevo ? "POST" : "PUT",
        headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: borrador.slug.trim(),
          titulo: borrador.titulo,
          etiqueta: borrador.etiqueta,
          titular: borrador.titular,
          descripcion: borrador.descripcion,
          capitulos: borrador.capitulos,
          datos: borrador.datos,
          modalidades: { titulo: borrador.modalidadesTitulo, items: borrador.modalidades },
          precioCents,
          amazonUrl: borrador.amazonUrl.trim(),
          destacado: borrador.destacado,
          activo: borrador.activo,
          orden: Number(borrador.orden) || 0,
        }),
      });
      const cuerpo = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(cuerpo?.error ?? `No se pudo guardar (${res.status}). No se cambió nada.`);
        return;
      }
      const p = cuerpo as Producto;
      reemplazarProducto(p);
      const b = aBorrador(p);
      setBorrador(b);
      setOriginal(b);
      setAbierto(p.id);
      toast.exito(esNuevo ? "Producto creado. Ahora sube su portada y su PDF." : "Guardado. En el sitio se ve en 1 minuto, o al recargar.");
    } catch {
      toast.error("No se pudo conectar con el servidor. No se cambió nada.");
    } finally {
      setGuardando(false);
    }
  }

  async function subirArchivo(tipo: "pdf" | "portada", e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    setErrorArchivo(null);
    if (!archivo || !actual) return;
    if (tipo === "pdf") {
      if (archivo.type !== "application/pdf" && !/\.pdf$/i.test(archivo.name)) return setErrorArchivo("Tiene que ser un archivo PDF.");
      if (archivo.size > MAX_PDF) return setErrorArchivo(`El PDF pesa ${(archivo.size / 1024 / 1024).toFixed(1)} MB. El máximo es 50 MB.`);
      if (
        actual.compras > 0 &&
        !(await confirmar({
          titulo: "¿Cambiar el PDF?",
          mensaje: `Los ${actual.compras} compradores descargarán la versión nueva desde su mismo enlace.`,
          confirmar: "Cambiar el PDF",
        }))
      ) {
        return;
      }
    } else {
      if (!["image/png", "image/jpeg", "image/webp"].includes(archivo.type)) return setErrorArchivo("La portada tiene que ser PNG, JPG o WebP.");
      if (archivo.size > MAX_PORTADA) return setErrorArchivo(`La portada pesa ${(archivo.size / 1024 / 1024).toFixed(1)} MB. El máximo es 1,4 MB.`);
    }
    setSubiendo(tipo);
    try {
      const t = await token(router);
      if (!t) return;
      const res =
        tipo === "pdf"
          ? await fetch(`${BACKEND}/admin/productos-digitales/${actual.id}/pdf?nombre=${encodeURIComponent(archivo.name)}`, {
              method: "PUT",
              headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/pdf" },
              body: archivo,
            })
          : await fetch(`${BACKEND}/admin/productos-digitales/${actual.id}/portada`, {
              method: "PUT",
              headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
              body: JSON.stringify({ imagen: await leerComoDataUrl(archivo) }),
            });
      const cuerpo = await res.json().catch(() => null);
      if (!res.ok) return setErrorArchivo(cuerpo?.error ?? `No se pudo subir (${res.status}).`);
      reemplazarProducto(cuerpo as Producto);
      toast.exito(tipo === "pdf" ? "PDF publicado." : "Portada actualizada.");
    } catch {
      setErrorArchivo("No se pudo conectar con el servidor. No se cambió el archivo.");
    } finally {
      setSubiendo(null);
    }
  }

  async function accionSobreCompra(c: Compra, accion: "reenviar" | "revocada" | "pagada") {
    if (accion === "revocada" && !(await confirmar({ titulo: `¿Cortar la descarga de ${c.email}?`, mensaje: "Su enlace dejará de funcionar. Se puede devolver después. No devuelve el dinero: eso se hace en Stripe.", confirmar: "Cortar la descarga", peligro: true }))) {
      return;
    }
    setAccionCompra(c.id);
    try {
      const t = await token(router);
      if (!t) return;
      const res = await fetch(
        `${BACKEND}/admin/productos-digitales/compras/${c.id}/${accion === "reenviar" ? "reenviar" : "estado"}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
          body: accion === "reenviar" ? "{}" : JSON.stringify({ estado: accion }),
        },
      );
      const cuerpo = await res.json().catch(() => null);
      if (!res.ok) return toast.error(cuerpo?.error ?? `No se pudo (${res.status}).`);
      if (accion === "reenviar") {
        toast.exito(`Correo reenviado a ${c.email}.`);
        setCompras((l) => (l ?? []).map((x) => (x.id === c.id ? { ...x, correo_enviado_at: new Date().toISOString() } : x)));
      } else {
        toast.exito(accion === "revocada" ? "Descarga cortada." : "Descarga devuelta.");
        setCompras((l) => (l ?? []).map((x) => (x.id === c.id ? { ...x, estado: accion } : x)));
      }
    } catch {
      toast.error("No se pudo conectar con el servidor.");
    } finally {
      setAccionCompra(null);
    }
  }

  if (loadError) return <ErrorState message={loadError} onRetry={cargar} />;
  if (!productos) return <Cargando />;

  const set = <K extends keyof Borrador>(k: K, v: Borrador[K]) => setBorrador((b) => ({ ...b, [k]: v }));
  const nombreDe = (id: string) => productos.find((p) => p.id === id)?.titulo ?? "—";

  return (
    <Pagina ancho="estrecho">
      <EncabezadoDePagina
        titulo="Productos digitales"
        descripcion="Los libros en PDF que se venden en el sitio: el Handbook y los que agregues. El destacado sale en el inicio; todos, en /libros."
        acciones={
          abierto === null ? (
            <Boton onClick={() => abrir("nuevo")}>Nuevo producto</Boton>
          ) : undefined
        }
      />
      <div className="flex flex-col gap-5 pb-24">
        {!ventaActiva && (
          <Aviso tono="rojo" titulo="La venta está apagada en este servidor">
            Falta configurar el enlace de descarga (DESCARGAS_SECRET o UNSUBSCRIBE_SECRET, y PUBLIC_API_URL). Sin eso no se puede
            entregar el PDF, así que el sitio no cobra.
          </Aviso>
        )}

        {abierto === null ? (
          <Tarjeta titulo="Productos" plegable={false}>
            {productos.length === 0 ? (
              <Vacio>Todavía no hay productos. Crea el primero con «Nuevo producto».</Vacio>
            ) : (
              <ul className="flex flex-col divide-y divide-gray-100">
                {productos.map((p) => (
                  <li key={p.id} className="flex items-center gap-4 py-3">
                    <div className="h-16 w-12 shrink-0 overflow-hidden rounded-md bg-gray-100">
                      {p.portadaUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.portadaUrl} alt="" className="h-full w-full object-cover" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-gray-900">{p.titulo}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
                        <span>{dinero(p.precioCents)} USD</span>
                        <span>·</span>
                        <span>{p.compras} {p.compras === 1 ? "compra" : "compras"}</span>
                        {p.activo ? <Chip tono="verde" conPunto>A la venta</Chip> : <Chip tono="gris">Oculto</Chip>}
                        {p.destacado && <Chip tono="violeta">En el inicio</Chip>}
                        {p.amazonUrl && <Chip tono="azul">En Amazon</Chip>}
                        {!p.tienePdf && <Chip tono="ambar">{p.amazonUrl ? "Sin PDF: solo Amazon" : "Falta el PDF"}</Chip>}
                      </div>
                    </div>
                    <Boton variante="secundario" onClick={() => abrir(p.id)}>
                      Editar
                    </Boton>
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
        ) : (
          // Mientras guarda, el editor no se puede tocar ni cambiar de producto:
          // la respuesta pisaría lo escrito después o reabriría el anterior.
          <div inert={guardando} className={`flex flex-col gap-5 ${guardando ? "opacity-60" : ""}`}>
            <div>
              <button type="button" onClick={() => abrir(null)} className="text-sm font-semibold text-falu-red-700 hover:underline">
                ← Todos los productos
              </button>
            </div>

            {actual && (
              <Tarjeta titulo="Archivos" descripcion="El PDF que se entrega y la portada que se ve en el sitio." plegable={false}>
                <div className="flex flex-col gap-5 sm:flex-row">
                  <div className="flex flex-col items-start gap-2">
                    <div className="h-40 w-28 overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                      {actual.portadaUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={actual.portadaUrl} alt="Portada" className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center px-2 text-center text-xs text-gray-400">Sin portada</span>
                      )}
                    </div>
                    <input ref={entradaPortada} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Elegir la portada" onChange={(e) => subirArchivo("portada", e)} />
                    <Boton variante="secundario" tamano="sm" onClick={() => entradaPortada.current?.click()} cargando={subiendo === "portada"}>
                      {actual.portadaUrl ? "Cambiar portada" : "Subir portada"}
                    </Boton>
                    <p className="text-xs text-gray-500">PNG, JPG o WebP · vertical · máx. 1,4 MB</p>
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-gray-800">El PDF</p>
                    {actual.tienePdf ? (
                      <p className="mt-1 text-sm text-gray-700">
                        En uso: <b>{actual.pdfNombre}</b>
                        <span className="text-gray-500"> · subido el {fecha(actual.pdfSubidoEn)}</span>
                      </p>
                    ) : (
                      <p className="mt-1 text-sm text-gray-500">Todavía no hay PDF. Sin él no se puede poner a la venta.</p>
                    )}
                    <p className="mt-1 text-xs text-gray-500">
                      Es privado: cada comprador lo baja con un enlace personal que le llega por correo. Al cambiarlo, todos bajan la versión nueva.
                      Máximo 50 MB.
                    </p>
                    <input ref={entradaPdf} type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="Elegir el PDF" onChange={(e) => subirArchivo("pdf", e)} />
                    <div className="mt-3">
                      <Boton variante="secundario" onClick={() => entradaPdf.current?.click()} cargando={subiendo === "pdf"}>
                        {actual.tienePdf ? "Cambiar el PDF" : "Subir el PDF"}
                      </Boton>
                    </div>
                  </div>
                </div>
                {errorArchivo && (
                  <p className="mt-3 text-sm font-medium text-red-700" role="alert">
                    {errorArchivo}
                  </p>
                )}
              </Tarjeta>
            )}
            {abierto === "nuevo" && (
              <Aviso tono="azul">Guarda el producto primero; después podrás subir su portada y su PDF.</Aviso>
            )}

            <Tarjeta titulo={abierto === "nuevo" ? "Nuevo producto" : "Datos y textos"} plegable={false}>
              <div className="flex flex-col gap-4">
                <label className={ETIQUETA}>
                  Título
                  <input className={CAMPO} value={borrador.titulo} maxLength={120} placeholder="The 590 Lifestyle Handbook" onChange={(e) => set("titulo", e.target.value)} />
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={ETIQUETA}>
                    Precio (USD)
                    <input className={CAMPO} inputMode="decimal" value={borrador.precio} placeholder="19.00" onChange={(e) => set("precio", e.target.value)} />
                    <span className="text-xs font-normal text-gray-500">Pago único. Se cobra este importe, nunca el que mande el navegador.</span>
                  </label>
                  <label className={ETIQUETA}>
                    Identificador
                    <input className={CAMPO} value={borrador.slug} maxLength={80} placeholder="se crea del título" onChange={(e) => set("slug", e.target.value.toLowerCase())} />
                    <span className="text-xs font-normal text-gray-500">Minúsculas, números y guiones. Va en el enlace de compra.</span>
                  </label>
                </div>
                <label className={ETIQUETA}>
                  Enlace a Amazon (opcional)
                  <input className={CAMPO} type="url" inputMode="url" value={borrador.amazonUrl} maxLength={500} placeholder="https://www.amazon.com/dp/…" onChange={(e) => set("amazonUrl", e.target.value)} />
                  <span className="text-xs font-normal text-gray-500">
                    Si el libro está publicado en Amazon, sale un botón «Comprar en Amazon» junto al de pagar aquí. Sin PDF, se
                    muestra solo el de Amazon.
                  </span>
                </label>
                <label className={ETIQUETA}>
                  Etiqueta (sobre el título)
                  <input className={CAMPO} value={borrador.etiqueta} maxLength={80} placeholder="Nuevo · Libro digital" onChange={(e) => set("etiqueta", e.target.value)} />
                </label>
                <label className={ETIQUETA}>
                  Frase principal
                  <input className={CAMPO} value={borrador.titular} maxLength={160} placeholder="El sistema 590 para vivir el inglés, en un libro." onChange={(e) => set("titular", e.target.value)} />
                </label>
                <label className={ETIQUETA}>
                  Descripción
                  <textarea className={CAMPO} rows={4} value={borrador.descripcion} maxLength={600} onChange={(e) => set("descripcion", e.target.value)} />
                </label>

                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-1.5 text-sm font-semibold text-gray-800">Datos destacados (hasta {MAX_DATOS}; p. ej. «120» · «páginas»)</legend>
                  {borrador.datos.map((d, i) => (
                    <div key={i} className="flex gap-2">
                      <input className={`${CAMPO} max-w-[7rem]`} value={d.valor} maxLength={12} placeholder="120" aria-label={`Dato ${i + 1}: valor`} onChange={(e) => set("datos", borrador.datos.map((x, j) => (j === i ? { ...x, valor: e.target.value } : x)))} />
                      <input className={CAMPO} value={d.etiqueta} maxLength={40} placeholder="páginas" aria-label={`Dato ${i + 1}: texto`} onChange={(e) => set("datos", borrador.datos.map((x, j) => (j === i ? { ...x, etiqueta: e.target.value } : x)))} />
                      <Boton variante="fantasma" onClick={() => set("datos", borrador.datos.filter((_, j) => j !== i))} aria-label={`Quitar el dato ${i + 1}`}>
                        Quitar
                      </Boton>
                    </div>
                  ))}
                  {borrador.datos.length < MAX_DATOS && (
                    <div>
                      <Boton variante="secundario" tamano="sm" onClick={() => set("datos", [...borrador.datos, { valor: "", etiqueta: "" }])}>
                        Agregar dato
                      </Boton>
                    </div>
                  )}
                </fieldset>

                <fieldset className="flex flex-col gap-3">
                  <legend className="mb-1.5 text-sm font-semibold text-gray-800">
                    Modalidades del libro (opcional, hasta {MAX_MODALIDADES})
                  </legend>
                  <p className="-mt-1 text-xs text-gray-500">
                    Las que propone el propio libro (p. ej. «5» · «minutos» · «Survival» · «Para días difíciles»). Son
                    contenido del libro: los ritmos de la plataforma ya salen aparte en el inicio. Sin filas, no se muestra
                    el bloque.
                  </p>
                  <label className={ETIQUETA}>
                    Título del bloque
                    <input className={CAMPO} value={borrador.modalidadesTitulo} maxLength={80} placeholder="Cuatro modalidades flexibles" onChange={(e) => set("modalidadesTitulo", e.target.value)} />
                  </label>
                  {borrador.modalidades.map((m, i) => {
                    const cambiar = (campo: keyof Modalidad, v: string) =>
                      set("modalidades", borrador.modalidades.map((x, j) => (j === i ? { ...x, [campo]: v } : x)));
                    return (
                      <div key={i} className="flex flex-col gap-2 rounded-xl border border-gray-100 p-3">
                        <div className="flex flex-wrap gap-2">
                          <input className={`${CAMPO} max-w-[5.5rem]`} value={m.valor} maxLength={8} placeholder="5" aria-label={`Modalidad ${i + 1}: cifra`} onChange={(e) => cambiar("valor", e.target.value)} />
                          <input className={`${CAMPO} max-w-[8rem]`} value={m.unidad} maxLength={20} placeholder="minutos" aria-label={`Modalidad ${i + 1}: unidad`} onChange={(e) => cambiar("unidad", e.target.value)} />
                          <input className={`${CAMPO} min-w-[8rem] flex-1`} value={m.nombre} maxLength={40} placeholder="Survival" aria-label={`Modalidad ${i + 1}: nombre`} onChange={(e) => cambiar("nombre", e.target.value)} />
                        </div>
                        <div className="flex gap-2">
                          <input className={CAMPO} value={m.descripcion} maxLength={120} placeholder="Para días difíciles" aria-label={`Modalidad ${i + 1}: descripción`} onChange={(e) => cambiar("descripcion", e.target.value)} />
                          <Boton variante="fantasma" onClick={() => set("modalidades", borrador.modalidades.filter((_, j) => j !== i))} aria-label={`Quitar la modalidad ${i + 1}`}>
                            Quitar
                          </Boton>
                        </div>
                      </div>
                    );
                  })}
                  {borrador.modalidades.length < MAX_MODALIDADES && (
                    <div>
                      <Boton variante="secundario" tamano="sm" onClick={() => set("modalidades", [...borrador.modalidades, { valor: "", unidad: "minutos", nombre: "", descripcion: "" }])}>
                        Agregar modalidad
                      </Boton>
                    </div>
                  )}
                </fieldset>

                <fieldset className="flex flex-col gap-3">
                  <legend className="mb-1.5 text-sm font-semibold text-gray-800">Qué incluye (capítulos, hasta {MAX_CAPITULOS})</legend>
                  {borrador.capitulos.map((c, i) => (
                    <div key={i} className="flex flex-col gap-2 rounded-xl border border-gray-100 p-3">
                      <div className="flex gap-2">
                        <input className={CAMPO} value={c.titulo} maxLength={80} placeholder={`Capítulo ${i + 1}`} aria-label={`Capítulo ${i + 1}: título`} onChange={(e) => set("capitulos", borrador.capitulos.map((x, j) => (j === i ? { ...x, titulo: e.target.value } : x)))} />
                        <Boton variante="fantasma" onClick={() => set("capitulos", borrador.capitulos.filter((_, j) => j !== i))} aria-label={`Quitar el capítulo ${i + 1}`}>
                          Quitar
                        </Boton>
                      </div>
                      <input className={CAMPO} value={c.descripcion} maxLength={200} placeholder="Una línea sobre lo que trae (opcional)" aria-label={`Capítulo ${i + 1}: descripción`} onChange={(e) => set("capitulos", borrador.capitulos.map((x, j) => (j === i ? { ...x, descripcion: e.target.value } : x)))} />
                    </div>
                  ))}
                  {borrador.capitulos.length < MAX_CAPITULOS && (
                    <div>
                      <Boton variante="secundario" tamano="sm" onClick={() => set("capitulos", [...borrador.capitulos, { titulo: "", descripcion: "" }])}>
                        Agregar capítulo
                      </Boton>
                    </div>
                  )}
                </fieldset>

                <div className="grid gap-3 border-t border-gray-100 pt-4">
                  <label className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={borrador.activo}
                      // Solo se bloquea ACTIVARLO sin PDF ni Amazon; desmarcarlo siempre se puede.
                      disabled={!borrador.activo && !actual?.tienePdf && !borrador.amazonUrl.trim()}
                      onChange={(e) => set("activo", e.target.checked)}
                      className="mt-1 h-4 w-4 accent-falu-red-700"
                    />
                    <span className="text-sm">
                      <b className="text-gray-900">Mostrarlo en el sitio</b>
                      <span className="block text-gray-500">
                        {actual?.tienePdf
                          ? "Se puede comprar aquí" + (borrador.amazonUrl.trim() ? " y en Amazon." : ".")
                          : borrador.amazonUrl.trim()
                            ? "Sin PDF subido: se muestra con el botón de Amazon."
                            : "Sube el PDF o pon el enlace de Amazon para poder mostrarlo."}
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start gap-3">
                    <input type="checkbox" checked={borrador.destacado} onChange={(e) => set("destacado", e.target.checked)} className="mt-1 h-4 w-4 accent-falu-red-700" />
                    <span className="text-sm">
                      <b className="text-gray-900">Mostrarlo en el inicio</b>
                      <span className="block text-gray-500">Solo uno a la vez: marcar este quita la marca del anterior.</span>
                    </span>
                  </label>
                  <label className={`${ETIQUETA} max-w-[10rem]`}>
                    Orden en /libros
                    <input className={CAMPO} inputMode="numeric" value={borrador.orden} onChange={(e) => set("orden", e.target.value.replace(/[^0-9-]/g, ""))} />
                  </label>
                </div>
              </div>
            </Tarjeta>
          </div>
        )}

        {abierto === null && (
          <Tarjeta titulo="Compras" descripcion="Las últimas 500. Un reembolso total en Stripe corta la descarga solo." abierta={true}>
            {errorCompras ? (
              <ErrorState message={errorCompras} onRetry={cargar} />
            ) : !compras || compras.length === 0 ? (
              <Vacio>Todavía no hay compras.</Vacio>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                    <th className="py-2 pr-3">Fecha</th>
                    <th className="py-2 pr-3">Comprador</th>
                    <th className="py-2 pr-3">Producto</th>
                    <th className="py-2 pr-3">Pagó</th>
                    <th className="py-2 pr-3">Descargas</th>
                    <th className="py-2 pr-3">Estado</th>
                    <th className="py-2">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {compras.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2 pr-3 whitespace-nowrap">{fecha(c.created_at)}</td>
                      <td className="py-2 pr-3">
                        <span className="block">{c.email}</span>
                        {c.nombre && <span className="block text-xs text-gray-500">{c.nombre}</span>}
                      </td>
                      <td className="py-2 pr-3">{nombreDe(c.producto_id)}</td>
                      <td className="py-2 pr-3">{dinero(c.monto_cents)}</td>
                      <td className="py-2 pr-3">{c.descargas}</td>
                      <td className="py-2 pr-3">
                        {c.estado === "pagada" ? (
                          c.correo_enviado_at ? <Chip tono="verde">Entregada</Chip> : <Chip tono="ambar">Correo pendiente</Chip>
                        ) : c.estado === "reembolsada" ? (
                          <Chip tono="gris">Reembolsada</Chip>
                        ) : (
                          <Chip tono="rojo">Descarga cortada</Chip>
                        )}
                      </td>
                      <td className="py-2">
                        <div className="flex flex-wrap gap-1.5">
                          {c.estado === "pagada" && (
                            <>
                              <Boton variante="secundario" tamano="sm" cargando={accionCompra === c.id} onClick={() => accionSobreCompra(c, "reenviar")}>
                                Reenviar
                              </Boton>
                              <Boton variante="fantasma" tamano="sm" disabled={accionCompra === c.id} onClick={() => accionSobreCompra(c, "revocada")}>
                                Cortar
                              </Boton>
                            </>
                          )}
                          {c.estado === "revocada" && (
                            <Boton variante="secundario" tamano="sm" cargando={accionCompra === c.id} onClick={() => accionSobreCompra(c, "pagada")}>
                              Devolver la descarga
                            </Boton>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Tarjeta>
        )}

        <Aviso tono="azul">
          El correo con el enlace de descarga se edita en{" "}
          <Link href="/admin/correo-interes" className="font-semibold underline">
            Textos de los correos › Entrega de un producto digital
          </Link>
          .
        </Aviso>
      </div>

      {abierto !== null && (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur md:left-64">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <p className="text-sm text-gray-600">{hayCambios ? "Tienes cambios sin guardar." : "Todo guardado."}</p>
            <div className="flex gap-2">
              {hayCambios && (
                <Boton variante="fantasma" onClick={() => setBorrador(original)} disabled={guardando}>
                  Descartar
                </Boton>
              )}
              <Boton onClick={guardar} cargando={guardando} disabled={!hayCambios || !borrador.titulo.trim()}>
                {abierto === "nuevo" ? "Crear producto" : "Guardar"}
              </Boton>
            </div>
          </div>
        </div>
      )}
    </Pagina>
  );
}
