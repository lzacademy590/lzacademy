"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";
import { ErrorState } from "../_utils/ErrorState";
import Historial from "./Historial";
import { Pagina, EncabezadoDePagina, Tarjeta, Cargando, Boton, Aviso, useToast } from "../_ui";

/*
  Admin › Guía gratis (2026-12-23, fase 2 del rediseño del inicio).

  La sección «Empieza hoy con la guía rápida 590» del inicio: si se enseña, sus
  textos y el PDF que se manda por correo. El TEXTO DEL CORREO se edita en
  Textos de los correos › Guía rápida gratis.

  ⚠️ Mostrarla exige un PDF subido: el servidor lo rechaza (409) y aquí el
  interruptor no se deja encender sin él.
  ⚠️ Cambiar el PDF no rompe los correos ya enviados: los que llevan el enlace
  que se cuenta (desde el 2026-12-29) bajan la versión nueva, y los de antes, la
  suya, que sigue publicada.
*/

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL;
const MAX_BYTES = 15 * 1024 * 1024;
const CAMPO =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm focus:border-falu-red-300 focus:outline-none focus:ring-2 focus:ring-falu-red-200";

interface Guia {
  activa: boolean;
  titulo: string;
  subtitulo: string;
  vinetas: string[];
  pdfUrl: string | null;
  pdfNombre: string | null;
  pdfSubidoEn: string | null;
}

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

export default function GuiaGratisPage() {
  const router = useRouter();
  const toast = useToast();
  const entrada = useRef<HTMLInputElement>(null);
  const [guia, setGuia] = useState<Guia | null>(null);
  const [borrador, setBorrador] = useState<Guia | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [errorPdf, setErrorPdf] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setLoadError(null);
    try {
      const t = await token(router);
      if (!t) return;
      const res = await fetch(`${BACKEND}/config/guia-gratis/all`, { headers: { Authorization: `Bearer ${t}` } });
      if (!res.ok) throw new Error(`Error del servidor (${res.status})`);
      const g = (await res.json()) as Guia;
      setGuia(g);
      setBorrador(g);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Error de red");
    }
  }, [router]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const hayCambios =
    !!guia &&
    !!borrador &&
    (guia.activa !== borrador.activa ||
      guia.titulo !== borrador.titulo ||
      guia.subtitulo !== borrador.subtitulo ||
      guia.vinetas.join("\n") !== borrador.vinetas.join("\n"));

  useEffect(() => {
    if (!hayCambios) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [hayCambios]);

  async function guardar() {
    if (!borrador) return;
    // Lo que se envía. Si el admin sigue escribiendo mientras llega la
    // respuesta, su borrador NO se pisa: sigue con «cambios sin guardar».
    const enviado = borrador;
    setGuardando(true);
    try {
      const t = await token(router);
      if (!t) return;
      const res = await fetch(`${BACKEND}/config/guia-gratis`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          activa: borrador.activa,
          titulo: borrador.titulo,
          subtitulo: borrador.subtitulo,
          vinetas: borrador.vinetas.map((v) => v.trim()).filter(Boolean),
        }),
      });
      const cuerpo = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(cuerpo?.error ?? `No se pudo guardar (${res.status}). No se cambió nada.`);
        return;
      }
      setGuia(cuerpo as Guia);
      setBorrador((ahora) => (ahora === enviado ? (cuerpo as Guia) : ahora));
      toast.exito("Guardado. En el sitio se ve en 1 minuto, o al recargar.");
    } catch {
      toast.error("No se pudo conectar con el servidor. No se cambió nada.");
    } finally {
      setGuardando(false);
    }
  }

  async function subir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    setErrorPdf(null);
    if (!archivo) return;
    if (archivo.type !== "application/pdf" && !/\.pdf$/i.test(archivo.name)) {
      setErrorPdf("Tiene que ser un archivo PDF.");
      return;
    }
    if (archivo.size > MAX_BYTES) {
      setErrorPdf(`Pesa ${(archivo.size / 1024 / 1024).toFixed(1)} MB. El máximo es 15 MB.`);
      return;
    }
    setSubiendo(true);
    try {
      const t = await token(router);
      if (!t) return;
      const res = await fetch(`${BACKEND}/config/guia-gratis/pdf?nombre=${encodeURIComponent(archivo.name)}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/pdf" },
        body: archivo,
      });
      const cuerpo = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorPdf(cuerpo?.error ?? `No se pudo subir el PDF (${res.status}).`);
        return;
      }
      const g = cuerpo as Guia;
      setGuia(g);
      // El PDF se guarda solo; lo que el admin estaba escribiendo se conserva.
      setBorrador((b) => (b ? { ...b, pdfUrl: g.pdfUrl, pdfNombre: g.pdfNombre, pdfSubidoEn: g.pdfSubidoEn } : g));
      toast.exito("PDF publicado. Los próximos correos ya llevan este archivo.");
    } catch {
      setErrorPdf("No se pudo conectar con el servidor. El PDF NO se cambió.");
    } finally {
      setSubiendo(false);
    }
  }

  if (loadError) return <ErrorState message={loadError} onRetry={cargar} />;
  if (!guia || !borrador) return <Cargando />;

  const vinetas = [...borrador.vinetas, ...Array(Math.max(0, 5 - borrador.vinetas.length)).fill("")].slice(0, 5);
  const setVineta = (i: number, v: string) => {
    const nuevas = [...vinetas];
    nuevas[i] = v;
    setBorrador({ ...borrador, vinetas: nuevas });
  };

  return (
    <Pagina ancho="estrecho">
      <EncabezadoDePagina
        titulo="Guía gratis"
        descripcion="La sección del inicio donde la gente deja su correo y recibe la guía rápida 590 en PDF."
      />
      <div className="flex flex-col gap-5 pb-24">
        {!guia.pdfUrl && (
          <Aviso tono="ambar" titulo="Falta el PDF">
            Sube el PDF de la guía para poder mostrar la sección en el sitio.
          </Aviso>
        )}

        <Tarjeta titulo="El PDF" descripcion="El archivo que recibe cada persona por correo. Máximo 15 MB." plegable={false}>
          {guia.pdfUrl ? (
            <p className="text-sm text-gray-700">
              En uso:{" "}
              <a href={guia.pdfUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-falu-red-700 underline">
                {guia.pdfNombre ?? "guía.pdf"}
              </a>
              {guia.pdfSubidoEn && (
                <span className="text-gray-500">
                  {" "}
                  · subido el {new Date(guia.pdfSubidoEn).toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" })}
                </span>
              )}
            </p>
          ) : (
            <p className="text-sm text-gray-500">Todavía no hay ningún PDF.</p>
          )}
          <p className="mt-1 text-xs text-gray-500">
            Al cambiarlo, los correos que ya enviaste siguen funcionando.
          </p>
          {errorPdf && (
            <p className="mt-2 text-sm font-medium text-red-700" role="alert">
              {errorPdf}
            </p>
          )}
          <input
            ref={entrada}
            type="file"
            accept="application/pdf,.pdf"
            onChange={subir}
            className="sr-only"
            aria-label="Elegir el PDF de la guía"
          />
          <div className="mt-4">
            <Boton variante="secundario" onClick={() => entrada.current?.click()} cargando={subiendo}>
              {guia.pdfUrl ? "Cambiar el PDF" : "Subir el PDF"}
            </Boton>
          </div>
        </Tarjeta>

        <Tarjeta titulo="En el sitio" plegable={false}>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={borrador.activa}
              disabled={!guia.pdfUrl}
              onChange={(e) => setBorrador({ ...borrador, activa: e.target.checked })}
              className="mt-1 h-4 w-4 accent-falu-red-700"
            />
            <span className="text-sm">
              <b className="text-gray-900">Mostrar la guía en el inicio</b>
              <span className="block text-gray-500">
                Con la guía visible, el botón principal de la portada pasa a ser «Descarga la guía rápida gratis».
              </span>
            </span>
          </label>

          <div className="mt-5 flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-800">
              Título
              <input
                className={CAMPO}
                value={borrador.titulo}
                maxLength={120}
                onChange={(e) => setBorrador({ ...borrador, titulo: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-800">
              Subtítulo
              <textarea
                className={CAMPO}
                rows={2}
                value={borrador.subtitulo}
                maxLength={300}
                onChange={(e) => setBorrador({ ...borrador, subtitulo: e.target.value })}
              />
            </label>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 text-sm font-semibold text-gray-800">Lo que incluye (hasta 5; las vacías no salen)</legend>
              {vinetas.map((v, i) => (
                <input
                  key={i}
                  className={CAMPO}
                  value={v}
                  maxLength={140}
                  placeholder={`Viñeta ${i + 1}`}
                  aria-label={`Viñeta ${i + 1}`}
                  onChange={(e) => setVineta(i, e.target.value)}
                />
              ))}
            </fieldset>
          </div>
        </Tarjeta>

        <h2 className="mt-4 text-lg font-bold text-gray-900">Historial de descargas</h2>
        <Historial />

        <Aviso tono="azul">
          El correo que recibe cada persona se edita en{" "}
          <Link href="/admin/correo-interes" className="font-semibold underline">
            Textos de los correos › Guía rápida gratis
          </Link>
          . Los leads de la guía aparecen en Correos, junto a los del Formulario de Interés.
        </Aviso>
      </div>

      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur md:left-64">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <p className="text-sm text-gray-600">{hayCambios ? "Tienes cambios sin guardar." : "Todo guardado."}</p>
          <div className="flex gap-2">
            {hayCambios && (
              <Boton variante="fantasma" onClick={() => setBorrador(guia)} disabled={guardando}>
                Descartar
              </Boton>
            )}
            <Boton onClick={guardar} cargando={guardando} disabled={!hayCambios || !borrador.titulo.trim()}>
              Guardar
            </Boton>
          </div>
        </div>
      </div>
    </Pagina>
  );
}
