/*
  Rehace la captura del hero del inicio (public/inicio-plataforma-hoy.webp):
  el «Hoy» de la plataforma LOCAL con el alumno de prueba, en un móvil de 390 px,
  con la zona de Lima (la del alumno; si no, sale un aviso de zona) y sin la fecha.

  Requisitos: la plataforma local en :3000/:3001 y el alumno sembrado
  (`pnpm alumno:demo` en platform_backend). La contraseña es la del seed y va
  por entorno:
    CLAVE=<la del seed> node scripts/captura-plataforma-hoy.js
*/
const path = require("path");
const { chromium } = require(path.resolve(__dirname, "../../../LainZ590/platform_frontend/node_modules/playwright"));
const sharp = require("sharp");
const SALIDA = path.resolve(__dirname, "../public/inicio-plataforma-hoy.webp");
(async () => {
  let browser;
  try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ channel: "chrome" }); }
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 3, timezoneId: "America/Lima", locale: "es-PE" });
  const page = await ctx.newPage();
  await page.goto("http://localhost:3000/login");
  await page.fill('input[type=email]', "alumno.demo@local.test");
  await page.fill('input[type=password]', process.env.CLAVE);
  await page.click('button[type=submit]');
  await page.waitForURL(/dashboard/, { timeout: 30000 });
  await page.waitForTimeout(6000);
  // Sin la fecha del día: en una imagen fija del sitio envejecería.
  await page.evaluate(() => {
    const els = [...document.querySelectorAll("body *")].filter((e) => /^(lunes|martes|miércoles|jueves|viernes|sábado|domingo)\s+\d+\s+de\s+\S+$/i.test(e.textContent.replace(/\s+/g, " ").trim()));
    els.forEach((e) => (e.style.visibility = "hidden"));
  });
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: 390, height: 800 } });
  await sharp(png).resize({ width: 780 }).webp({ quality: 86 }).toFile(SALIDA);
  console.log("Guardada en", SALIDA);
  await browser.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
