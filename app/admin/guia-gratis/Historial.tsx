"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";
import { ErrorState } from "../_utils/ErrorState";
import {
  Aviso,
  Boton,
  CampoDeBusqueda,
  Chip,
  FilaDeNumeros,
  ICONO_DESCARGA,
  Paginacion,
  Pildoras,
  Spinner,
  Tarjeta,
  TarjetaDeNumero,
  Vacio,
  descargarCSV,
  usePaginacion,
} from "../_ui";

/*
  El historial de descargas de la guía (2026-12-29): totales, por mes y por
  persona. Lo calcula el backend (`historialDeDescargas`).

  ⚠️ «Sin datos» no es «no la descargó»: los correos anteriores a esta función
  enlazaban directo al PDF y sus descargas no se pueden saber. El porcentaje se
  calcula solo sobre quien recibió el enlace que se cuenta.
  ⚠️ Carga aparte de la configuración: si falla, la guía se sigue pudiendo editar.
*/

interface Persona {
  email: string;
  nombre: string | null;
  nivel: string | null;
  pedidos: number;
  pedidaEn: string | null;
  medida: boolean;
  descargas: number;
  ultimaDescarga: string | null;
}
interface Datos {
  totales: { descargas: number; pedidos: number; personas: number; medidas: number; descargaron: number };
  meses: { mes: string; pedidos: number; descargas: number }[];
  personas: Persona[];
  medicionActiva: boolean;
}
type Filtro = "todas" | "si" | "no" | "sin-datos";

const estadoDe = (p: Persona): Exclude<Filtro, "todas"> => (p.descargas > 0 ? "si" : p.medida ? "no" : "sin-datos");
const ETIQUETA = { si: "Descargada", no: "Sin descargar", "sin-datos": "Sin datos" } as const;
const TONO = { si: "verde", no: "ambar", "sin-datos": "gris" } as const;

const fecha = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" }) : "—";
const nombreDelMes = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  const t = new Date(a, m - 1, 1).toLocaleDateString("es", { month: "long", year: "numeric" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export default function Historial() {
  const router = useRouter();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");

  const cargar = useCallback(async () => {
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.push("/admin/login");
        return;
      }
      const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/admin/guia-gratis/historial`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) throw new Error(`No se pudo cargar el historial de descargas (${res.status}).`);
      setDatos((await res.json()) as Datos);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de red");
    }
  }, [router]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const personas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return (datos?.personas ?? []).filter(
      (p) => (filtro === "todas" || estadoDe(p) === filtro) && (!q || `${p.nombre ?? ""} ${p.email}`.toLowerCase().includes(q)),
    );
  }, [datos, busqueda, filtro]);
  const pag = usePaginacion(personas, 15, `${busqueda}|${filtro}`);

  if (error) return <ErrorState message={error} onRetry={cargar} />;
  if (!datos) {
    return (
      <div className="flex justify-center py-10 text-gray-400" role="status" aria-label="Cargando el historial">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  const { totales: t } = datos;
  const cuenta = (f: Exclude<Filtro, "todas">) => datos.personas.filter((p) => estadoDe(p) === f).length;
  const sinDatos = cuenta("sin-datos");

  function exportar() {
    descargarCSV(
      "descargas-guia-rapida.csv",
      ["Nombre", "Correo", "Nivel", "Última vez que la pidió", "Veces que la pidió", "Estado", "Descargas", "Última descarga"],
      personas.map((p) => [p.nombre, p.email, p.nivel, fecha(p.pedidaEn), p.pedidos, ETIQUETA[estadoDe(p)], p.medida ? p.descargas : "", fecha(p.ultimaDescarga)]),
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {!datos.medicionActiva && (
        <Aviso tono="ambar" titulo="Las descargas no se están contando">
          Falta configurar en el servidor PUBLIC_API_URL y DESCARGAS_SECRET (o UNSUBSCRIBE_SECRET). La guía se sigue enviando.
        </Aviso>
      )}
      <div className="-mb-6">
        <FilaDeNumeros columnas={3}>
          <TarjetaDeNumero etiqueta="Descargas" valor={t.descargas} detalle="En total, desde que se cuentan" />
          <TarjetaDeNumero
            etiqueta="La descargaron"
            valor={t.descargaron}
            detalle={t.medidas ? `${Math.round((t.descargaron / t.medidas) * 100)}% de ${t.medidas} con datos` : "Aún sin datos"}
          />
          <TarjetaDeNumero etiqueta="La pidieron" valor={t.personas} detalle={`${t.pedidos} ${t.pedidos === 1 ? "pedido" : "pedidos"}`} />
        </FilaDeNumeros>
      </div>

      {sinDatos > 0 && (
        <Aviso tono="azul">
          {sinDatos === 1 ? "1 persona recibió" : `${sinDatos} personas recibieron`} la guía antes de que se contaran las descargas. De
          {sinDatos === 1 ? " ella" : " ellas"} no se puede saber si la bajaron.
        </Aviso>
      )}

      {datos.meses.length > 0 && (
        <Tarjeta titulo="Por mes">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="py-2 pr-3">Mes</th>
                <th className="py-2 pr-3">Pedidos</th>
                <th className="py-2">Descargas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {datos.meses.map((m) => (
                <tr key={m.mes}>
                  <td className="py-2 pr-3">{nombreDelMes(m.mes)}</td>
                  <td className="py-2 pr-3 tabular-nums">{m.pedidos}</td>
                  <td className="py-2 tabular-nums">{m.descargas}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Tarjeta>
      )}

      <Tarjeta
        titulo="Quién la pidió y quién la descargó"
        sinRelleno
        acciones={
          personas.length > 0 && (
            <Boton variante="secundario" tamano="sm" onClick={exportar}>
              {ICONO_DESCARGA} Exportar
            </Boton>
          )
        }
      >
        {datos.personas.length === 0 ? (
          <Vacio>Todavía nadie ha pedido la guía.</Vacio>
        ) : (
          <>
            <div className="flex flex-col gap-3 p-5 pb-3">
              <CampoDeBusqueda valor={busqueda} onCambio={setBusqueda} />
              <Pildoras<Filtro>
                valor={filtro}
                onCambio={setFiltro}
                opciones={[
                  { valor: "todas", label: "Todas", cuenta: datos.personas.length },
                  { valor: "si", label: "Descargada", cuenta: cuenta("si") },
                  { valor: "no", label: "Sin descargar", cuenta: cuenta("no") },
                  ...(sinDatos > 0 ? [{ valor: "sin-datos" as const, label: "Sin datos", cuenta: sinDatos }] : []),
                ]}
              />
            </div>
            {personas.length === 0 ? (
              <Vacio>Nadie coincide con esa búsqueda.</Vacio>
            ) : (
              <div className="px-5 pb-3">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                      <th className="py-2 pr-3">Persona</th>
                      <th className="py-2 pr-3">Nivel</th>
                      <th className="py-2 pr-3">La pidió</th>
                      <th className="py-2 pr-3">Estado</th>
                      <th className="py-2 pr-3">Descargas</th>
                      <th className="py-2">Última</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {pag.visibles.map((p) => (
                      <tr key={p.email}>
                        <td className="py-2 pr-3">
                          <span className="block">{p.nombre ?? "—"}</span>
                          <span className="block text-xs text-gray-500">{p.email}</span>
                        </td>
                        <td className="py-2 pr-3">{p.nivel ?? "—"}</td>
                        <td className="py-2 pr-3 whitespace-nowrap">{fecha(p.pedidaEn)}</td>
                        <td className="py-2 pr-3">
                          <Chip tono={TONO[estadoDe(p)]}>{ETIQUETA[estadoDe(p)]}</Chip>
                        </td>
                        <td className="py-2 pr-3 tabular-nums">{p.medida ? p.descargas : "—"}</td>
                        <td className="py-2 whitespace-nowrap">{fecha(p.ultimaDescarga)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Paginacion {...pag} />
          </>
        )}
      </Tarjeta>
    </div>
  );
}
