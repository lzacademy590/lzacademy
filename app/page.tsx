import type { Metadata } from "next";
// La home antigua (HomeClient + Plan.tsx) se BORRÓ el 2026-09-08: llevaba
// comentada aquí desde hacía tiempo y su copy se había quedado atrás —decía
// "lunes a miércoles" y "3 sesiones privadas 1:1 por semana" cuando la regla es
// lunes a jueves y UNA sesión—, así que engañaba a quien buscara dónde
// arreglar ese texto. Está en el historial de git si hiciera falta.
import InicioPage from "./inicio/iniciopage";
import { URL_DEL_SITIO } from "@/app/lib/sitio";

export const metadata: Metadata = {
  title: "LainZ590 | Diseña tu vida. Entrena tu cerebro. Vive el idioma.",
  description:
    "Aprende inglés con el Método 590: 5 sesiones al día en nuestra plataforma, desde 30 minutos al día, clases en vivo y una comunidad que te acompaña. De principiante a B2.",
  alternates: {
    canonical: `${URL_DEL_SITIO}/`,
  },
  openGraph: {
    title: "LainZ590 | Diseña tu vida. Entrena tu cerebro. Vive el idioma.",
    description:
      "El Método 590: 5 sesiones al día, a tu ritmo, con clases en vivo y una comunidad que te acompaña. De principiante a B2.",
    url: `${URL_DEL_SITIO}/`,
    images: [{ url: `${URL_DEL_SITIO}/og-image.png`, width: 1200, height: 630 }],
  },
  twitter: {
    title: "LainZ590 | Diseña tu vida. Entrena tu cerebro. Vive el idioma.",
    description:
      "El Método 590: 5 sesiones al día, a tu ritmo, con clases en vivo y una comunidad que te acompaña. De principiante a B2.",
    images: [`${URL_DEL_SITIO}/og-image.png`],
  },
};

export default function Page() {
  // (aquí iba <HomeClient />, ver la nota de arriba)
  return <InicioPage />;
}
