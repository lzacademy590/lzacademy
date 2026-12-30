"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import VideoIntro from "../components/inicio/VideoIntro";
import PlanesDelInicio from "../components/inicio/PlanesDelInicio";
import TestimoniosDelInicio from "../components/inicio/TestimoniosDelInicio";
import GuiaGratis from "../components/inicio/GuiaGratis";
import { useGuiaGratis } from "../hooks/useGuiaGratis";
import ProductoDigitalDestacado, { Portada } from "../components/inicio/ProductoDigital";
import { useProductosDigitales, nombreCortoDelLibro, type ProductoDigital } from "../hooks/useProductosDigitales";
import { usePlanesDelCatalogo, precioEtiqueta } from "../hooks/usePlanesDelCatalogo";
import { useStartDates } from "../hooks/useStartDates";
import { fechaLarga } from "../lib/horario-local";
import { fraseDeClases } from "../lib/dias-de-clase";
import { medirCtaInicio } from "../lib/analitica";
import PasosDeLaPagina from "../components/PasosDeLaPagina";

/*
  El inicio, rediseño 2026-12-23 («Diseña tu vida. Entrena tu cerebro. Vive el
  idioma.», mockup del negocio). FASE 1: solo lo que ya se vende.

  ⚠️ **La guía rápida gratis** (fase 2) sale solo si el admin la activó en
  Admin › Guía gratis y subió su PDF. Con ella activa, el botón principal del
  hero es «Descarga la guía rápida gratis», como en el mockup; sin ella, sigue
  siendo «Descubre tu plan en 1 minuto».

  ⚠️ **El Handbook** (fase 3) se anuncia en el inicio SOLO si hay un libro a la
  venta en Admin › Productos digitales: su sección, «· Nuevo Handbook» en la
  píldora del hero, su mención en el texto y la tapa sobre el panel, la tercera
  tarjeta de «Tres formas» y dos preguntas frecuentes. Sin libro, el inicio es
  el de la fase 1 (la tercera tarjeta vuelve a ser la de las sesiones 1 a 1).

  ⚠️ **Nada que el admin decide se escribe aquí**: precio de entrada, próximo
  grupo, días de las clases en vivo y las tarjetas de planes salen del catálogo y
  de las fechas de inicio, como en el resto del embudo. El mockup los traía
  escritos ($20, $65, «11 de enero», «lunes a jueves»).

  ⚠️ **Los cuatro RITMOS son los de la plataforma** (2026-12-24), no las
  «modalidades» del Handbook (Survival 5 min … Intensive 150 min), que el mockup
  traía y que la plataforma no tiene: su mínimo es 30 minutos. Espejo de
  `platform_frontend/lib/pace.ts` y de `messages/es/ajustes.json`
  (ajustes.configuracion.ritmo.opciones): si la plataforma cambia un ritmo, se
  cambia aquí, en la franja de arriba y en la pregunta del tiempo.
*/

const CALENDLY_INFO_URL =
  process.env.NEXT_PUBLIC_CALENDLY_INFO_URL || "https://calendly.com/lzacademy590/info-session-introduction";

/** Las claves que vende el embudo (el "Speaking" del legacy tiene su propio embudo). */
const CLAVES_DEL_EMBUDO = ["Essential", "Premium", "Personalizado", "Fluidez"];

/** El plan más barato del catálogo, con Essential de respaldo mientras carga. */
function usePrecioDeEntrada(): string {
  const catalogo = usePlanesDelCatalogo();
  const precios = (catalogo ?? [])
    .filter((p) => CLAVES_DEL_EMBUDO.includes(p.key) || p.origenPlataforma)
    .map((p) => p.priceCents)
    .filter((c) => c > 0);
  return precioEtiqueta(precios.length ? Math.min(...precios) : 1000);
}

/**
 * "Próximo grupo: 11 de enero · Nuevo Handbook". Cada mitad sale solo si existe:
 * sin fecha publicada por empezar ni libro a la venta, no se pinta nada.
 */
function ProximoGrupo({ libro }: { libro: ProductoDigital | null }) {
  const { dates, loading } = useStartDates();
  const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Los_Angeles" }).format(new Date());
  const proxima = loading ? null : dates.find((d) => d.value >= hoy);
  const partes = [
    proxima ? `Próximo grupo: ${fechaLarga(proxima.value)}` : null,
    libro ? `Nuevo ${nombreCortoDelLibro(libro)}` : null,
  ].filter(Boolean);
  if (!partes.length) return null;
  return <span className="lz-pill lz-pill-lila self-start">{partes.join(" · ")}</span>;
}

/** La frase de las clases en vivo de Premium, del catálogo. Sin dato, una genérica. */
function useFraseDeClasesPremium(): string {
  const catalogo = usePlanesDelCatalogo();
  const premium = catalogo?.find((p) => p.key === "Premium");
  const frase = premium
    ? fraseDeClases(premium.liveClasses, premium.classDays, premium.classMode, premium.sessionsPerWeek)
    : null;
  return frase ?? "Clases en vivo con tu grupo";
}

/*
  ── El collage del hero (2026-12-24, opción 1 del negocio) ──
  Lo que nombra el texto de al lado, cada cosa con su pieza:
  · la PLATAFORMA: una captura REAL de «Hoy» en un móvil
    (`public/inicio-plataforma-hoy.webp`, alumno de prueba local, sin fecha para
    que no envejezca). Si la plataforma cambia de cara, se vuelve a sacar;
  · las CLASES EN VIVO: la foto real de una clase en `FOTO_DE_LA_CLASE`. Mientras
    no la haya, una tarjeta dibujada SIN caras: una foto de banco en una
    academia se nota y resta confianza;
  · el HANDBOOK: su tapa, solo si hay un libro a la venta.
*/

/** La foto real de una clase (con permiso de quien sale). `null` = tarjeta dibujada. */
const FOTO_DE_LA_CLASE: string | null = null;

function TarjetaDeClase({ frase }: { frase: string }) {
  // La frase del catálogo empieza por «Clases en vivo…», que ya es el título de
  // la tarjeta: debajo va solo lo que sigue («lunes, martes…» o «con tu grupo»).
  const resto = frase.replace(/^clases en vivo\s*/i, "").trim();
  const detalle = resto ? resto[0].toUpperCase() + resto.slice(1) : "Con tu grupo y tu instructora";
  return (
    <div className="w-[180px] overflow-hidden rounded-[18px] bg-white shadow-[0_20px_50px_-18px_rgba(46,8,70,0.45)] ring-1 ring-lz-bd sm:w-[250px]">
      <div className="relative aspect-video bg-gradient-to-br from-lz-violet to-lz-grape">
        {FOTO_DE_LA_CLASE ? (
          <Image src={FOTO_DE_LA_CLASE} alt="Una clase en vivo de LainZ590" fill sizes="250px" className="object-cover" />
        ) : (
          <div aria-hidden="true" className="grid h-full place-items-center">
            <svg viewBox="0 0 24 24" className="h-12 w-12 text-white/85" fill="none" stroke="currentColor" strokeWidth="1.6">
              <rect x="2.5" y="6" width="13" height="12" rx="2.5" />
              <path d="M15.5 10.5 21 7.5v9l-5.5-3" strokeLinejoin="round" />
            </svg>
          </div>
        )}
        <span className="absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold text-white">
          <span className="h-2 w-2 rounded-full bg-[#ff4d4d]" />
          En vivo
        </span>
      </div>
      <div className="flex flex-col gap-0.5 px-4 py-3">
        <b className="text-[15px] text-lz-ink">Clases en vivo</b>
        <span className="text-[12px] leading-snug text-lz-ink2">{detalle}</span>
      </div>
    </div>
  );
}

function CollageDelHero({ libro, clases }: { libro: ProductoDigital | null; clases: string }) {
  return (
    <div className="relative mx-auto h-[500px] w-full max-w-[560px] sm:h-[560px]">
      <div aria-hidden="true" className="absolute left-1/2 top-1/2 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-lz-lila sm:h-[480px] sm:w-[480px]" />

      {/* El móvil, con la plataforma de verdad */}
      <figure className="absolute left-1/2 top-0 w-[230px] -translate-x-[70%] sm:w-[260px] sm:-translate-x-[75%]">
        <div className="rounded-[38px] bg-[#0d0b16] p-2.5 shadow-[0_30px_70px_-24px_rgba(46,8,70,0.6)]">
          <div className="overflow-hidden rounded-[30px]">
            <Image
              src="/inicio-plataforma-hoy.webp"
              alt="Tu día en la plataforma LainZ590: el tema del día y sus cinco sesiones, Teoría, Listening, Memorización, Lectura y Práctica"
              width={780}
              height={1600}
              sizes="260px"
              priority
              className="h-auto w-full"
            />
          </div>
        </div>
      </figure>

      {/* La clase en vivo */}
      <div className="absolute right-0 top-[150px] z-10 sm:top-[80px]">
        <TarjetaDeClase frase={clases} />
      </div>

      {/* El Handbook, si se vende */}
      {libro && (
        <a
          href="#handbook"
          onClick={() => medirCtaInicio("hero_portada_libro")}
          aria-label={`Ver ${libro.titulo}`}
          className="absolute bottom-2 right-4 z-20 w-[120px] rotate-6 transition-transform hover:rotate-2 sm:right-10 sm:w-[150px]"
        >
          <Portada producto={libro} ancho="max-w-[150px]" />
        </a>
      )}

      <span className="absolute bottom-10 left-0 z-20 rounded-full border-2 border-lz-ink bg-white px-4 py-1.5 text-[14px] font-bold text-lz-violet sm:text-[15px]">
        Comunidad 590
      </span>
    </div>
  );
}

/* ── Contenido ── */

const PROBLEMAS = [
  ["¿Entiendes, pero no te sale?", "Ves series y entiendes casi todo, pero cuando te toca hablar, las palabras no llegan."],
  ["¿Empiezas con ganas y lo dejas?", "Arrancas motivada o motivado, y a las dos semanas la rutina se cae."],
  ["¿Te da pena tu acento?", "Sientes que tienes que sonar “perfecto” antes de atreverte a hablar."],
];

const SESIONES = [
  ["Theory", "Entiende el patrón"],
  ["Listening", "Entrena tu oído"],
  ["Memorization", "Recuerda activamente"],
  ["Reading", "Lee para adquirir"],
  ["Practice", "Habla y escribe"],
];

/** [cifra, unidad, nombre, qué significa] — los ritmos de Configuración › Tu ritmo. */
const RITMOS = [
  ["30", "minutos", "30 minutos al día", "Cada día del curso en dos partes, con menos repaso de vocabulario"],
  ["1", "hora", "1 hora al día", "Cada día del curso en dos partes"],
  ["2", "horas", "2 horas al día", "El día entero de una sentada"],
  ["2½+", "horas", "Más de 2 horas y media", "El día entero, con todo el repaso de vocabulario"],
];

const DIFERENCIAS = [
  ["Tu español es un puente", "Aquí no te prohibimos tu idioma. Lo usamos a tu favor para entender, conectar y avanzar más rápido."],
  ["Tu acento es bienvenido", "No entrenamos para sonar nativo. Entrenamos para que te entiendan y hables con confianza."],
  ["Hecho con base en ciencia", "Usamos investigación verificable y te decimos con claridad qué está respaldado y qué es decisión pedagógica nuestra."],
];

const PREGUNTAS: { q: string; a: React.ReactNode }[] = [
  {
    q: "¿Y si me inscribo y no es para mí?",
    a: (
      <>
        Si es tu primera inscripción tienes 3 días de garantía: te devolvemos el pago completo. Los detalles están en la{" "}
        <Link href="/reembolsos" className="font-bold text-lz-grape underline">política de reembolso</Link>.
      </>
    ),
  },
  {
    q: "¿Para qué nivel es?",
    a: "Para niveles A1 a B2: no necesitas saber inglés para empezar. Si no sabes tu nivel, lo averiguamos en el primer paso con un test de 5 preguntas.",
  },
  {
    q: "¿Cuánto tiempo necesito al día?",
    a: "Desde 30 minutos hasta más de 2 horas y media al día: eliges tu ritmo al empezar y lo cambias cuando quieras. Con 30 minutos o 1 hora, cada día del curso se reparte en dos partes. Si un día no puedes, sigues al siguiente.",
  },
  {
    q: "¿Cuándo empiezo?",
    a: "Los planes con clases en vivo empiezan con tu grupo, en la fecha que elijas al inscribirte. Essential empieza el mismo día que pagas, salvo cuando abrimos una fecha para que todos empiecen juntos: entonces lo verás antes de pagar.",
  },
  {
    q: "¿Qué pasa si mi grupo no llega al mínimo de alumnos?",
    a: "No pierdes tu pago: te pasamos al horario con lugar más cercano de tu nivel y te avisamos por correo.",
  },
  {
    q: "¿Puedo cancelar cuando quiera?",
    a: (
      <>
        Sí, sin contratos ni penalizaciones. Entra a{" "}
        <Link href="/mi-suscripcion" className="font-bold text-lz-grape underline">Gestionar suscripción</Link>, escribe
        el correo con el que te inscribiste y te enviamos un enlace para cancelar. Conservas tu acceso hasta el final del
        periodo que ya pagaste.
      </>
    ),
  },
  {
    q: "Ya soy alumno, ¿dónde renuevo o veo mi horario?",
    a: (
      <>
        Para renovar, entra a{" "}
        <Link href="/pago-estudiantes" className="font-bold text-lz-grape underline">Renovar mi plan</Link>. Tu horario y
        el enlace para cambiarlo te llegan por correo al inscribirte; si no lo encuentras, escríbenos por WhatsApp.
      </>
    ),
  },
];

/** Las dos preguntas del libro, solo cuando hay uno a la venta. */
function preguntasDelLibro(libro: ProductoDigital): { q: string; a: React.ReactNode }[] {
  const n = nombreCortoDelLibro(libro);
  return [
    {
      q: `¿Qué diferencia hay entre los planes y el ${n}?`,
      a: `Los planes te dan la plataforma del Método 590 y, según el plan, clases en vivo. El ${n} es un libro que compras una vez para diseñar tu rutina. La garantía de 3 días es de los planes. Si compras el libro en Amazon, la devolución la gestiona Amazon; comprado en este sitio, como producto digital, no tiene reembolso.`,
    },
    {
      q: `¿Puedo usar el ${n} sin un plan?`,
      a: "Sí. Funciona por tu cuenta, y también como complemento de cualquiera de nuestros planes.",
    },
  ];
}

function Preguntas({ libro }: { libro: ProductoDigital | null }) {
  const [abierta, setAbierta] = useState<number>(0);
  // Las del libro van justo después de la primera (la garantía).
  const preguntas = libro ? [PREGUNTAS[0], ...preguntasDelLibro(libro), ...PREGUNTAS.slice(1)] : PREGUNTAS;
  return (
    <div className="flex flex-col">
      {preguntas.map((p, i) => {
        const on = abierta === i;
        return (
          <div key={p.q} className="border-b border-lz-bd">
            <button
              type="button"
              onClick={() => setAbierta(on ? -1 : i)}
              aria-expanded={on}
              className="flex min-h-[64px] w-full items-center justify-between gap-4 py-3 text-left text-[18px] font-bold text-lz-ink"
            >
              {p.q}
              <span aria-hidden="true" className="text-[24px] text-lz-grape">{on ? "−" : "+"}</span>
            </button>
            {on && <p className="lz-p pb-5">{p.a}</p>}
          </div>
        );
      })}
    </div>
  );
}

function BotonPrincipal({ ubicacion, acento = false }: { ubicacion: string; acento?: boolean }) {
  return (
    <Link
      href="/paso-uno"
      onClick={() => medirCtaInicio(ubicacion)}
      className={`lz-btn lz-btn-lg ${acento ? "lz-btn-acento" : "lz-btn-1"}`}
    >
      Descubre tu plan en 1 minuto
    </Link>
  );
}

function Encabezado({ eyebrow, children, claro = false }: { eyebrow: string; children: React.ReactNode; claro?: boolean }) {
  return (
    <div className="flex max-w-[900px] flex-col gap-2.5">
      <p className={`lz-eyebrow ${claro ? "text-lz-fucsia-claro" : "text-lz-fucsia"}`}>{eyebrow}</p>
      <h2 className={`lz-display text-[34px] sm:text-[46px] ${claro ? "text-white" : ""}`}>{children}</h2>
    </div>
  );
}

export default function InicioPage() {
  const desde = usePrecioDeEntrada();
  const clasesPremium = useFraseDeClasesPremium();
  const guia = useGuiaGratis();
  // El libro destacado (el Handbook) lo eligen en Admin › Productos digitales;
  // si ninguno está marcado, el primero a la venta. Sin productos, no hay sección.
  const productos = useProductosDigitales();
  const destacado = productos?.find((p) => p.destacado) ?? productos?.[0] ?? null;
  const nombreLibro = destacado ? nombreCortoDelLibro(destacado) : null;

  return (
    <>
      <PasosDeLaPagina />

      {/* ── Hero ── */}
      <section data-paso="Inicio" className="overflow-hidden py-12 lg:py-20">
        <div className="lz-wrap grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
          <div className="flex min-w-0 flex-col gap-5">
            <ProximoGrupo libro={destacado} />
            <h1 className="lz-display text-[42px] sm:text-[56px] lg:text-[52px] xl:text-[60px]">
              Diseña tu vida.
              <br />
              Entrena tu cerebro.
              <br />
              <span className="text-lz-fucsia">Vive el idioma.</span>
            </h1>
            <p className="lz-lead max-w-[540px]">
              En LainZ590 el inglés vive en tu día: el Método 590 en nuestra plataforma, clases en vivo
              {destacado ? (
                <>
                  , una comunidad que te acompaña y {nombreLibro === "Handbook" ? "un handbook" : `el libro ${destacado.titulo}`}{" "}
                  para diseñar tu rutina.
                </>
              ) : (
                " y una comunidad que te acompaña."
              )}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {guia ? (
                <a href="#guia" onClick={() => medirCtaInicio("hero_guia")} className="lz-btn lz-btn-lg lz-btn-1">
                  Descarga la guía rápida gratis
                </a>
              ) : (
                <BotonPrincipal ubicacion="hero" />
              )}
              <a
                href="#planes"
                onClick={() => medirCtaInicio("hero_ver_planes")}
                className="lz-btn lz-btn-lg bg-white text-lz-grape shadow-[inset_0_0_0_2px_var(--color-lz-grape)] hover:bg-lz-lila"
              >
                Ver planes
              </a>
              {/* Lleva a su sección, donde están el pago aquí y/o Amazon. */}
              {destacado && (
                <a href="#handbook" onClick={() => medirCtaInicio("hero_comprar_libro")} className="lz-btn lz-btn-lg lz-btn-2">
                  Comprar {nombreLibro === "Handbook" ? "el Handbook" : "el libro"}
                </a>
              )}
            </div>
            <p className="text-[14px] text-lz-ink3">
              Planes desde <b className="tabular-nums text-lz-ink2">{desde} USD</b> cada 28 días ·{" "}
              {guia ? "Guía gratis: tu primera práctica de 10 minutos" : "Pago seguro con Stripe"}
            </p>
          </div>
          <CollageDelHero libro={destacado} clases={clasesPremium} />
        </div>
      </section>

      {/* ── Franja ── */}
      <section className="bg-lz-lila py-6">
        <ul className="lz-wrap flex flex-wrap justify-center gap-x-12 gap-y-2 text-[16px] font-bold text-lz-grape sm:text-[17px]">
          <li>✦ De principiante a B2</li>
          <li>✦ A tu ritmo: desde 30 minutos al día</li>
          <li>
            <Link href="/reembolsos" className="underline decoration-dotted underline-offset-4">
              ✦ Garantía de 3 días en tu 1.ª inscripción
            </Link>
          </li>
        </ul>
      </section>

      {/* ── Planes ── */}
      <section id="planes" data-paso="Planes" className="scroll-mt-24 bg-lz-lila py-16 lg:py-24">
        <div className="lz-wrap flex flex-col gap-10">
          <div className="flex flex-wrap items-center gap-8">
            <div className="flex min-w-0 flex-1 basis-[460px] flex-col gap-5">
              <Encabezado eyebrow="Planes">
                ¿Por dónde empiezo? <span className="text-lz-fucsia">Descubre tu plan en 1 minuto.</span>
              </Encabezado>
              <p className="lz-lead max-w-[560px]">
                Dinos tu nivel y lo que más se te dificulta, y te recomendamos el plan ideal.
              </p>
              <Link
                href="/paso-uno"
                onClick={() => medirCtaInicio("planes")}
                className="lz-btn lz-btn-lg lz-btn-1 self-start"
              >
                Descubre tu plan
              </Link>
            </div>
            <Image
              src="/muñecapaso2.webp"
              alt=""
              width={320}
              height={420}
              className="mx-auto hidden h-[340px] w-auto object-contain md:block"
              sizes="260px"
            />
          </div>
          <PlanesDelInicio />
        </div>
      </section>

      {/* ── La guía rápida gratis (solo si el admin la activó) ── */}
      {guia && (
        <div data-paso="Guía gratis">
          <GuiaGratis guia={guia} libro={destacado} />
        </div>
      )}

      {/* ── El problema ── */}
      <section data-paso="¿Te suena?" className="py-16 lg:py-24">
        <div className="lz-wrap flex flex-col gap-10">
          <Encabezado eyebrow="¿Te suena esto?">
            No te falta talento. <span className="text-lz-fucsia">Te falta un sistema.</span>
          </Encabezado>
          <div className="grid gap-4 md:grid-cols-3">
            {PROBLEMAS.map(([t, d], i) => (
              <article key={t} className="lz-card flex flex-col gap-3 p-7">
                <span className="lz-display text-[40px] tabular-nums text-lz-fucsia">0{i + 1}</span>
                <h3 className="text-[21px] font-bold leading-tight">{t}</h3>
                <p className="lz-p text-[15px]">{d}</p>
              </article>
            ))}
          </div>
          <p className="rounded-2xl bg-lz-grape px-6 py-5 text-center text-[18px] font-bold text-white sm:text-[20px]">
            En LainZ590 el inglés se vuelve parte de tu día, no una tarea más.
          </p>
        </div>
      </section>

      {/* ── La filosofía ── */}
      <section data-paso="La filosofía 590" className="bg-lz-lila py-16 lg:py-24">
        <div className="lz-wrap flex flex-col gap-10">
          <Encabezado eyebrow="La filosofía 590">
            Haz que practicar sea automático, <span className="text-lz-fucsia">para que hablar también lo sea.</span>
          </Encabezado>
          <div className="grid gap-4 md:grid-cols-2">
            <article className="lz-card flex flex-col gap-2.5 p-8">
              <p className="lz-eyebrow text-lz-fucsia">1 · Automaticidad de hábito</p>
              <h3 className="text-[24px] font-bold">Practicar sin pensarlo</h3>
              <p className="lz-p">
                Diseñas tu entorno, tus horarios y tus disparadores para que practicar inglés ocurra casi solo, como
                lavarte los dientes.
              </p>
            </article>
            <article className="flex flex-col gap-2.5 rounded-[20px] bg-lz-grape p-8 text-white">
              <p className="lz-eyebrow text-lz-fucsia-claro">2 · Automaticidad de idioma</p>
              <h3 className="text-[24px] font-bold">Hablar sin traducir todo</h3>
              <p className="text-[16px] leading-relaxed text-lz-sobre-oscuro">
                Con práctica constante, las frases que usas a diario empiezan a salir con menos esfuerzo y más confianza.
              </p>
            </article>
          </div>
          <p className="lz-p">Para principiantes y para quienes ya tienen base. Así lo vives en nuestra plataforma y en las clases.</p>
        </div>
      </section>

      {/* ── El método ── */}
      <section id="como" data-paso="El método" className="scroll-mt-24 py-16 lg:py-24">
        <div className="lz-wrap flex flex-col gap-10">
          <Encabezado eyebrow="El Método 590">
            5 sesiones al día. <span className="text-lz-fucsia">Tú eliges cuánto tiempo.</span>
          </Encabezado>
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {SESIONES.map(([t, d], i) => (
              <li key={t} className="flex flex-col gap-1.5 rounded-2xl border-t-[6px] border-lz-grape bg-lz-lila p-5">
                <span className="lz-display text-[28px] text-lz-grape">S{i + 1}</span>
                <b className="text-[19px]">{t}</b>
                <span className="text-[14px] leading-snug text-lz-ink2">{d}</span>
              </li>
            ))}
          </ol>
          <div className="flex flex-col gap-4">
            <h3 className="text-[22px] font-bold">Cuatro ritmos para vidas reales</h3>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {RITMOS.map(([cifra, unidad, nombre, d]) => (
                <article key={nombre} className="lz-card flex flex-col gap-0.5 p-6">
                  <span className="lz-display text-[40px] tabular-nums text-lz-fucsia">{cifra}</span>
                  <span className="text-[14px] font-bold text-lz-grape">{unidad}</span>
                  <b className="mt-1 text-[18px] leading-tight sm:text-[20px]">{nombre}</b>
                  <span className="text-[14px] text-lz-ink2">{d}</span>
                </article>
              ))}
            </div>
            <p className="lz-p text-[15px]">
              Eliges tu ritmo al empezar y lo cambias cuando quieras. Con 30 minutos o 1 hora, cada día del curso se
              reparte en dos partes (hoy una, mañana la otra): avanzas por el nivel a la mitad de velocidad.
            </p>
          </div>
          <p className="lz-p">
            El detalle de cada sesión y la ciencia detrás están en{" "}
            <Link href="/metodo" className="font-bold text-lz-grape underline">Método</Link>.
          </p>
        </div>
      </section>

      {/* ── Formas de vivirlo ── */}
      <section data-paso="Tres formas" className="bg-lz-lila py-16 lg:py-24">
        <div className="lz-wrap flex flex-col gap-10">
          <Encabezado eyebrow="Tres formas de vivir el 590">
            Un método. <span className="text-lz-fucsia">Todo lo que necesitas para practicarlo.</span>
          </Encabezado>
          <div className="grid gap-4 md:grid-cols-3">
            <article className="lz-card flex flex-col gap-2.5 p-7">
              <p className="lz-eyebrow text-lz-fucsia">Plataforma</p>
              <h3 className="text-[22px] font-bold leading-tight">Tu método, todos los días</h3>
              <p className="lz-p text-[15px]">
                Las 5 sesiones del Método 590 en nuestra plataforma, para practicar listening, lectura, vocabulario,
                speaking y writing a tu ritmo.
              </p>
              <Link href="/paso-tres" className="mt-auto pt-4 text-[15px] font-bold text-lz-grape underline-offset-4 hover:underline">
                Desde el Plan Essential →
              </Link>
            </article>
            <article className="flex flex-col gap-2.5 rounded-[20px] bg-lz-grape p-7 text-white">
              <p className="lz-eyebrow text-lz-fucsia-claro">Clases en vivo</p>
              <h3 className="text-[22px] font-bold leading-tight">Practica con personas reales</h3>
              <p className="text-[15px] leading-relaxed text-lz-sobre-oscuro">
                {clasesPremium}, para ganar confianza al comunicarte
                {destacado ? ", y sesiones 1 a 1 si quieres ir más rápido." : "."}
              </p>
              <Link href="/paso-tres" className="mt-auto pt-4 text-[15px] font-bold text-lz-fucsia-claro underline-offset-4 hover:underline">
                {destacado ? "Planes Premium, Personalizado y Fluidez" : "Plan Premium"} →
              </Link>
            </article>
            {/* Con un libro a la venta, la tercera forma es el libro (las sesiones
                1 a 1 pasan a la tarjeta de las clases); sin él, las sesiones 1 a 1. */}
            {destacado ? (
              <article className="lz-card flex flex-col gap-2.5 p-7">
                <p className="lz-eyebrow text-lz-fucsia">{nombreLibro}</p>
                <h3 className="text-[22px] font-bold leading-tight">
                  {nombreLibro === "Handbook" ? "Tu manual para vivir en inglés" : destacado.titular ?? destacado.titulo}
                </h3>
                <p className="lz-p text-[15px]">
                  {nombreLibro === "Handbook"
                    ? "El libro interactivo para diseñar tu entorno, tus hábitos y tu rutina 590. Úsalo por tu cuenta o junto a tu plan."
                    : "Un libro para practicar el Método 590 a tu manera. Úsalo por tu cuenta o junto a tu plan."}
                </p>
                <a
                  href="#handbook"
                  onClick={() => medirCtaInicio("formas_libro")}
                  className="mt-auto pt-4 text-[15px] font-bold text-lz-grape underline-offset-4 hover:underline"
                >
                  Compra única →
                </a>
              </article>
            ) : (
              <article className="lz-card flex flex-col gap-2.5 p-7">
                <p className="lz-eyebrow text-lz-fucsia">Sesiones 1 a 1</p>
                <h3 className="text-[22px] font-bold leading-tight">Un plan solo para ti</h3>
                <p className="lz-p text-[15px]">
                  Sesiones privadas con un plan hecho para ti, o coaching de speaking para perder el miedo a hablar.
                </p>
                <b className="mt-auto pt-4 text-[15px] text-lz-grape">Planes Personalizado y Fluidez</b>
              </article>
            )}
          </div>
          <p className="rounded-2xl bg-lz-grape px-6 py-5 text-center text-[18px] font-bold text-white sm:text-[20px]">
            Y una comunidad que te acompaña en el camino.
          </p>
        </div>
      </section>

      {/* ── Testimonios ── */}
      <section data-paso="Testimonios" className="py-16 lg:py-24">
        <div className="lz-wrap flex flex-col gap-10">
          <Encabezado eyebrow="Alumnos reales">
            Resultados que <span className="text-lz-fucsia">se sienten.</span>
          </Encabezado>
          <TestimoniosDelInicio />
        </div>
      </section>

      {/* ── Lo que nos hace diferentes ── */}
      <section data-paso="Lo que nos diferencia" className="bg-lz-violet py-16 lg:py-24">
        <div className="lz-wrap flex flex-col gap-10">
          <Encabezado eyebrow="Lo que nos hace diferentes" claro>
            Aprende inglés <span className="text-lz-fucsia-claro">sin dejar de ser tú.</span>
          </Encabezado>
          <div className="grid gap-4 md:grid-cols-3">
            {DIFERENCIAS.map(([t, d]) => (
              <article key={t} className="flex flex-col gap-3 rounded-[20px] border border-white/15 bg-white/10 p-7">
                <span aria-hidden="true" className="text-[22px] text-lz-fucsia-claro">✦</span>
                <h3 className="text-[21px] font-bold leading-tight text-white">{t}</h3>
                <p className="text-[15px] leading-relaxed text-lz-sobre-oscuro">{d}</p>
              </article>
            ))}
          </div>
          <p lang="en" className="lz-display text-center text-[30px] text-lz-fucsia-claro sm:text-[38px]">
            “Your accent is welcome here.”
          </p>
        </div>
      </section>

      {/* ── El Handbook (fase 3): el libro destacado del catálogo de productos digitales ── */}
      {destacado && (
        <>
          <div data-paso={nombreLibro ?? "El libro"}>
            <ProductoDigitalDestacado producto={destacado} id="handbook" fondo="blanco" />
          </div>
          {productos!.length > 1 && (
            <div className="lz-wrap -mt-8 pb-12 text-center lg:-mt-12">
              <Link href="/libros" className="lz-btn lz-btn-3">
                Ver los {productos!.length} libros →
              </Link>
            </div>
          )}
        </>
      )}

      {/* ── Quién está detrás ── */}
      <section data-paso="Quién está detrás" className="bg-lz-lila py-16 lg:py-20">
        <div className="lz-wrap flex flex-wrap items-center gap-10 lg:gap-14">
          <div className="flex min-w-0 flex-1 basis-[420px] flex-col gap-3.5">
            <p className="lz-eyebrow text-lz-fucsia">Quién está detrás</p>
            <h2 className="lz-display text-[28px] sm:text-[36px]">
              Loren pasó de no saber el verbo “to be” a una entrevista en inglés en 3 meses
            </h2>
            <p className="lz-p">
              Le dijeron que era imposible en menos de 6 meses. Diseñó una rutina de 5 sesiones diarias, pasó la
              entrevista y esa rutina es hoy el Método 590. Una parte de cada inscripción va a la Fundación LZ, que
              ayuda a niños de Honduras a seguir en la escuela.
            </p>
            <Link href="/nosotros" className="lz-btn lz-btn-3 self-start">Leer la historia completa →</Link>
          </div>
          <VideoIntro />
        </div>
      </section>

      {/* ── Preguntas frecuentes ── */}
      <section id="preguntas" data-paso="Preguntas" className="scroll-mt-24 py-16 lg:py-24">
        <div className="lz-wrap flex flex-col gap-8">
          <Encabezado eyebrow="Preguntas frecuentes">Lo que más nos preguntan</Encabezado>
          <Preguntas libro={destacado} />
        </div>
      </section>

      {/* ── Cierre ── */}
      <section data-paso="Empieza hoy" className="bg-lz-violet py-16 text-white lg:py-20">
        <div className="lz-wrap flex flex-col items-center gap-4 text-center">
          <h2 className="lz-display max-w-[760px] text-[32px] text-white sm:text-[44px]">
            Diseña tu vida. Entrena tu cerebro. <span className="text-lz-fucsia-claro">Vive el idioma.</span>
          </h2>
          <p className="max-w-[560px] text-[17px] text-lz-sobre-oscuro">
            Cuéntanos tu nivel y lo que te cuesta, y te decimos qué plan te conviene.
          </p>
          <BotonPrincipal ubicacion="cierre" acento />
          <a
            href={CALENDLY_INFO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[15px] text-lz-sobre-oscuro underline underline-offset-2 hover:text-white"
          >
            ¿Prefieres hablar con alguien? Reserva una sesión informativa
          </a>
          <Link
            href="/interes"
            className="mt-4 border-t border-white/15 pt-6 text-[15px] text-lz-sobre-oscuro underline underline-offset-2 hover:text-white"
          >
            ¿Aún no estás listo? Déjanos tus datos y te enviamos toda la información por correo
          </Link>
        </div>
      </section>
    </>
  );
}
