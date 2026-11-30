"use client";

import { useEffect, useState } from "react";
import { llavesDeAcceso } from "@/app/lib/llave-de-acceso";

/*
  EL BOTÓN «ENTRAR A LA PLATAFORMA» (2026-11-28).

  Las credenciales llegaban solo por correo y el correo caía en spam: el alumno
  pagaba y decía que nunca le llegó nada. Esta tarjeta le da la entrada AQUÍ.

    activar       cuenta recién creada: crea su contraseña y entra ya
    login         ya tenía cuenta (o ya la estrenó): al ingreso de siempre
    ya-entregado  el enlace de esta compra ya se dio (otra pestaña, recarga en
                  otro navegador): al ingreso, con «¿Olvidaste tu contraseña?»
    preparando    la cuenta aún se está creando: se reintenta unos segundos

  ⚠️ El enlace de activación es de UN solo uso por compra: la segunda petición
  ya no lo recibe. Por eso se guarda en `sessionStorage`, para que recargar
  /success (o el doble efecto de React en desarrollo) no lo pierda.

  ⚠️ Si la plataforma no responde no se pinta NADA: la pantalla sigue diciendo
  lo de siempre («te enviamos tus accesos por correo»). Mejor callar que
  enseñar un botón que no lleva a ningún sitio.
*/

type Acceso =
    | { tipo: "activar"; url: string; caduca?: string | null }
    | { tipo: "login" | "ya-entregado"; url: string }
    | { tipo: "preparando" }
    | { tipo: "no-disponible" }
    | { tipo: "cargando" };

const REINTENTOS = 8;
const ESPERA_MS = 4000;

function leerGuardado(clave: string): Acceso | null {
    try {
        const v = sessionStorage.getItem(clave);
        if (!v) return null;
        const a = JSON.parse(v);
        if (a?.tipo === "activar" && a.caduca && Date.parse(a.caduca) < Date.now()) {
            // Caducó: se enseña el ingreso normal.
            return { tipo: "ya-entregado", url: new URL("/login", a.url).toString() };
        }
        return a?.tipo && typeof a.url === "string" ? a : null;
    } catch {
        return null;
    }
}

function guardar(clave: string, a: Acceso) {
    try {
        // Un `ya-entregado` NO pisa un `activar` guardado: es la misma compra.
        if (a.tipo === "ya-entregado" && leerGuardado(clave)?.tipo === "activar") return;
        sessionStorage.setItem(clave, JSON.stringify(a));
    } catch {
        /* sin almacenamiento: la tarjeta sigue funcionando en esta carga */
    }
}

function urlDeRecuperar(url: string): string | null {
    try {
        return new URL("/forgot-password", url).toString();
    } catch {
        return null;
    }
}

export function AccesoPlataforma({ sessionId, backendUrl }: { sessionId: string; backendUrl?: string }) {
    const [acceso, setAcceso] = useState<Acceso>({ tipo: "cargando" });

    useEffect(() => {
        const clave = `lz-acceso:${sessionId}`;
        const guardado = leerGuardado(clave);
        let vivo = true;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const pedir = async (intento: number) => {
            // Ya se recibió el enlace en esta pestaña: no se pide otro (no lo daría).
            if (guardado?.tipo === "activar") {
                await Promise.resolve();
                if (vivo) setAcceso(guardado);
                return;
            }
            // Sin la llave del navegador que pagó (pagó en otro, o con una versión
            // vieja) no hay botón: queda lo de siempre, el correo.
            const llaves = llavesDeAcceso();
            if (!llaves.length) {
                await Promise.resolve();
                if (vivo) setAcceso(guardado ?? { tipo: "no-disponible" });
                return;
            }
            try {
                // La buena es casi siempre la más reciente; una equivocada responde
                // `no-disponible` sin gastar nada, así que se prueba la siguiente.
                let data: { tipo?: string; url?: string } | null = null;
                for (const llave of llaves) {
                    const res = await fetch(`${backendUrl}/acceso-plataforma`, {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ session_id: sessionId, llave }),
                    });
                    data = res.ok ? await res.json() : null;
                    if (data?.tipo !== "no-disponible") break;
                }
                const tipo = data?.tipo;
                // Se guarda AUNQUE este efecto ya se haya desmontado: el enlace
                // es de un solo uso y la siguiente petición ya no lo recibiría.
                if ((tipo === "activar" || tipo === "login" || tipo === "ya-entregado") && typeof data?.url === "string") {
                    guardar(clave, data as Acceso);
                }
                if (!vivo) return;
                if (tipo === "preparando") {
                    if (intento < REINTENTOS) {
                        timer = setTimeout(() => pedir(intento + 1), ESPERA_MS);
                    } else {
                        setAcceso(guardado ?? { tipo: "no-disponible" });
                    }
                    return;
                }
                if ((tipo === "activar" || tipo === "login" || tipo === "ya-entregado") && typeof data?.url === "string") {
                    setAcceso(leerGuardado(clave) ?? (data as Acceso));
                    return;
                }
                setAcceso(guardado ?? { tipo: "no-disponible" });
            } catch {
                if (vivo) setAcceso(guardado ?? { tipo: "no-disponible" });
            }
        };
        pedir(1);
        return () => {
            vivo = false;
            if (timer) clearTimeout(timer);
        };
    }, [sessionId, backendUrl]);

    if (acceso.tipo === "no-disponible") return null;

    if (acceso.tipo === "cargando" || acceso.tipo === "preparando") {
        return (
            <div className="sc-acceso" aria-live="polite">
                <p className="sc-acceso-title">Preparando tu acceso a la plataforma…</p>
                <p className="sc-acceso-sub">En unos segundos aparece aquí el botón para entrar.</p>
            </div>
        );
    }

    const recuperar = urlDeRecuperar(acceso.url);

    if (acceso.tipo === "activar") {
        return (
            <div className="sc-acceso sc-acceso-destacado">
                <p className="sc-acceso-title">Tu cuenta en la plataforma está lista</p>
                <p className="sc-acceso-sub">
                    Crea tu contraseña y entra ahora mismo. Tu usuario es el correo con el que pagaste.
                </p>
                {/* noreferrer: la URL de esta página lleva el session_id y no tiene por qué viajar. */}
                <a href={acceso.url} target="_blank" rel="noopener noreferrer" className="sc-btn sc-btn-primary sc-acceso-btn">
                    Entrar a la plataforma y crear mi contraseña
                </a>
                <p className="sc-acceso-nota">
                    Este botón funciona una sola vez y durante 30 minutos. Si se te pasa, usa el botón «Crear mi
                    contraseña» de tu correo de bienvenida (revisa también la carpeta de spam) o
                    {recuperar ? (
                        <> créala con un código desde <a href={recuperar} target="_blank" rel="noopener noreferrer">«¿Olvidaste tu contraseña?»</a>.</>
                    ) : " créala con un código desde «¿Olvidaste tu contraseña?»."}
                </p>
            </div>
        );
    }

    return (
        <div className="sc-acceso">
            <p className="sc-acceso-title">Entra a la plataforma</p>
            <p className="sc-acceso-sub">
                {acceso.tipo === "login"
                    ? "Usa el correo con el que pagaste y tu contraseña de siempre."
                    : "Usa el correo con el que pagaste y la contraseña que creaste. Si aún no la creaste, usa el botón «Crear mi contraseña» de tu correo de bienvenida (revisa también spam)."}
            </p>
            <a href={acceso.url} target="_blank" rel="noopener noreferrer" className="sc-btn sc-btn-primary sc-acceso-btn">
                Ir a la plataforma
            </a>
            {recuperar && (
                <p className="sc-acceso-nota">
                    ¿No tienes tu contraseña?{" "}
                    <a href={recuperar} target="_blank" rel="noopener noreferrer">Créala con un código</a> que te mandamos al correo con el que pagaste.
                </p>
            )}
        </div>
    );
}
