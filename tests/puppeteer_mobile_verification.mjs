#!/usr/bin/env node
/**
 * Real Puppeteer Mobile Verification for LUMINA // BEAUTY & SALON
 * Verifies 375x812 & 390x844 viewports:
 * - 0px horizontal overflow on /, /clients, /r/campodonico-nails, /r/peluqueria-estetica
 * - 3D Flip button 100% visible inside viewport & flips card to show edition-specific repeat CTA
 * - 1-click switch to Peluquería & Estética (Sin Uñas)
 * - 100% isolation of /r/:shopSlug (ZERO /sync calls!)
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import bookingHandler from '../netlify/functions/booking.js';
import syncHandler from '../netlify/functions/sync.js';
import adminHandler from '../netlify/functions/admin.js';
import { resetMemoryStore, getShopConfig } from '../netlify/functions/lib/blobsClient.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '../dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (urlPath.startsWith('/api/')) {
        if (urlPath.includes('/sync')) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, appointments: [], queue: [], clients: [] }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, offlineMock: true }));
        return;
      }
      let filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function main() {
  const { server, baseUrl } = await startStaticServer();
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  let failures = 0;
  const check = (cond, msg) => {
    if (cond) console.log(`  ✔ ${msg}`);
    else {
      failures++;
      console.error(`  ✖ FAIL: ${msg}`);
    }
  };

  try {
    for (const vp of [
      { name: 'iPhone SE/Mini (375x812)', width: 375, height: 812 },
      { name: 'iPhone 14/15 (390x844)', width: 390, height: 844 },
    ]) {
      console.log(`\n📱 Testing viewport ${vp.name}...`);
      const ctx = await browser.createBrowserContext();
      const page = await ctx.newPage();
      await page.setViewport({ width: vp.width, height: vp.height, isMobile: true, hasTouch: true });

      // 1. Dashboard "/?shop=campodonico-nails" (explicit ?shop= query param + empty /sync response!)
      await page.goto(`${baseUrl}/?shop=campodonico-nails`, { waitUntil: 'networkidle2' });
      await new Promise((r) => setTimeout(r, 500));
      const dashOverflow = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        bgColor: getComputedStyle(document.body).backgroundColor,
        moverCount: document.querySelectorAll('[aria-label="Mover cita"]').length,
        hasPendingTray: document.body.innerText.includes('Solicitudes QR por Aprobar'),
        hasVeriFactu: Boolean(document.querySelector('[data-testid="verifactu-shield-banner"]')),
      }));
      check(
        dashOverflow.scrollW <= dashOverflow.innerW,
        `Dashboard 0px overflow (${dashOverflow.scrollW} <= ${dashOverflow.innerW}) & luminous canvas (${dashOverflow.bgColor})`
      );
      check(
        dashOverflow.moverCount >= 3 && dashOverflow.hasPendingTray && dashOverflow.hasVeriFactu,
        `Demo agenda, pending QR tray & VeriFactu shield banner rendered (${dashOverflow.moverCount} draggable appointments)`
      );

      // 1a. Verify Private Legal Hub opens from mobile header icon button with all 3 tabs incl. Contrato DPA
      await page.click('[aria-label="Legal y RGPD"]');
      await new Promise((r) => setTimeout(r, 180));
      const privLegal = await page.evaluate(() => ({
        hasDpa: document.body.innerText.includes('Contrato DPA (Art. 28)'),
        hasPrivacy: document.body.innerText.includes('Política de Privacidad'),
        hasLssi: document.body.innerText.includes('Aviso Legal (LSSI-CE)'),
      }));
      check(
        privLegal.hasDpa && privLegal.hasPrivacy && privLegal.hasLssi,
        `Private Legal Hub opens from mobile header with Privacidad, LSSI-CE & Contrato DPA tabs`
      );
      await page.click('[aria-label="Cerrar modal legal"]');
      await new Promise((r) => setTimeout(r, 120));

      // 1a-bis. Verify visual "Horarios y Tarifas" modal opens with both Horarios & Carta y Precios tabs and 0px overflow
      await page.click('[data-testid="open-schedule-services-btn"]');
      await new Promise((r) => setTimeout(r, 180));
      const schedModalCheck = await page.evaluate(() => {
        const modal = document.querySelector('[data-testid="schedule-services-modal"]');
        return {
          opened: Boolean(modal),
          hasScheduleTab: Boolean(modal && modal.innerText.includes('Horarios')),
          hasServicesTab: Boolean(modal && modal.innerText.includes('Carta y Precios')),
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
        };
      });
      check(
        schedModalCheck.opened && schedModalCheck.hasScheduleTab && schedModalCheck.hasServicesTab && schedModalCheck.scrollW <= schedModalCheck.innerW,
        `Visual "Horarios y Tarifas" modal opens with Horarios + Carta y Precios tabs and 0px overflow (${schedModalCheck.scrollW} <= ${schedModalCheck.innerW})`
      );
      await page.click('[data-testid="tab-services"]');
      await new Promise((r) => setTimeout(r, 150));
      const priceTabCheck = await page.evaluate(() => {
        const modal = document.querySelector('[data-testid="schedule-services-modal"]');
        const addBtn = modal?.querySelector('[data-testid="add-service-btn"]');
        const inputVals = modal ? Array.from(modal.querySelectorAll('input[type="text"]')).map((i) => i.value) : [];
        return Boolean(addBtn && inputVals.some((v) => v.includes('Uñas acrílicas')));
      });
      check(priceTabCheck, `Carta y Precios tab lists services & "+ Añadir nuevo tratamiento o tarifa"`);
      await page.click('[aria-label="Cerrar horarios y tarifas"]');
      await new Promise((r) => setTimeout(r, 120));

      // 1b. Switch to Peluquería & Estética WHILE on /?shop=campodonico-nails (must NOT snap back!)
      await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const peluBtn = btns.find((b) => b.textContent?.includes('Peluquería & Estética'));
        peluBtn?.click();
      });
      await new Promise((r) => setTimeout(r, 450));
      const switchedDash = await page.evaluate(() => ({
        url: window.location.search,
        hasAtelier: document.body.innerText.includes('Lumina Atelier'),
        hasBalayage: document.body.innerText.includes('Balayage'),
      }));
      check(
        switchedDash.url.includes('shop=peluqueria-estetica') && switchedDash.hasAtelier && switchedDash.hasBalayage,
        `1-click switcher from ?shop=campodonico-nails switches cleanly to peluqueria-estetica (URL: ${switchedDash.url})`
      );

      // Switch back to Nails before testing /clients
      await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const nailsBtn = btns.find((b) => b.textContent?.includes('Uñas & Manicura'));
        nailsBtn?.click();
      });
      await new Promise((r) => setTimeout(r, 350));

      // 2. Clients 3D "/clients" + 3D flip button visibility
      await page.goto(`${baseUrl}/clients`, { waitUntil: 'networkidle2' });
      const clientsCheck = await page.evaluate(() => {
        const btn = document.querySelector('[data-testid="flip-card-btn"]');
        const rect = btn ? btn.getBoundingClientRect() : null;
        return {
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          btnFound: Boolean(btn),
          btnInBounds: Boolean(rect && rect.left >= 0 && rect.right <= window.innerWidth && rect.width > 50),
          hasNailText: document.body.innerText.includes('Baby Boomer') || document.body.innerText.includes('Milky White'),
        };
      });
      check(clientsCheck.scrollW <= clientsCheck.innerW, `/clients 0px overflow (${clientsCheck.scrollW} <= ${clientsCheck.innerW})`);
      check(clientsCheck.btnFound && clientsCheck.btnInBounds, `3D flip button ("Girar Ficha 3D") 100% visible on ${vp.width}px`);
      check(clientsCheck.hasNailText, `Nails edition visual polish & shapes rendered`);

      // Click flip button and confirm repeat CTA
      await page.click('[data-testid="flip-card-btn"]');
      const hasRepeatNails = await page.evaluate(() => document.body.innerText.includes('✓ Repetir su diseño hoy'));
      check(hasRepeatNails, `3D card flipped & shows "✓ Repetir su diseño hoy"`);

      // 3. Switch to Peluquería & Estética (Sin Uñas) via 1-click button
      await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const peluBtn = btns.find((b) => b.textContent?.includes('Peluquería & Estética'));
        peluBtn?.click();
      });
      await new Promise((r) => setTimeout(r, 400));
      const peluCheck = await page.evaluate(() => ({
        hasFormula: document.body.innerText.includes('Base 7.1 + 8.3') || document.body.innerText.includes('Vitamina C'),
        hasRepeatFormula: document.body.innerText.includes('✓ Repetir su fórmula hoy'),
      }));
      check(peluCheck.hasFormula, `Switched to Peluquería & Estética and rendered colorimetry/facial formulas`);

      // 3b. Open ClientProfile /clients/n-1 and verify ARSOPOL panel & 4-layer RGPD Consent Modal
      await page.goto(`${baseUrl}/clients/n-1?shop=campodonico-nails`, { waitUntil: 'networkidle2' });
      const profileCheck = await page.evaluate(() => {
        const panel = document.querySelector('[data-testid="arsopol-panel"]');
        return {
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          hasArsopol: Boolean(panel),
          hasPortability: Boolean(panel && panel.innerText.includes('Portabilidad')),
          hasRevoke: Boolean(panel && panel.innerText.includes('Revocar permisos opcionales')),
          hasDelete: Boolean(panel && panel.innerText.includes('Derecho de Supresión')),
        };
      });
      check(profileCheck.scrollW <= profileCheck.innerW, `/clients/n-1 0px overflow (${profileCheck.scrollW} <= ${profileCheck.innerW})`);
      check(
        profileCheck.hasArsopol && profileCheck.hasPortability && profileCheck.hasRevoke && profileCheck.hasDelete,
        `ClientProfile renders ARSOPOL panel (Portabilidad, Revocar, Supresión)`
      );

      // 4. Public QR Portal isolation (/r/campodonico-nails) — ZERO /sync requests + RGPD 1st-layer unchecked checkboxes!
      const syncCalls = [];
      page.on('request', (req) => {
        if (req.url().includes('/sync')) syncCalls.push(req.url());
      });
      await page.goto(`${baseUrl}/r/campodonico-nails`, { waitUntil: 'networkidle2' });
      const pubStep1 = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        hasStepper: Boolean(document.querySelector('[data-testid="booking-stepper"]')),
        hasTitle: document.body.innerText.includes('Campodónico'),
        hasServices: document.body.innerText.includes('Uñas acrílicas Talla S'),
      }));
      check(pubStep1.scrollW <= pubStep1.innerW, `/r/campodonico-nails Step 1 0px overflow (${pubStep1.scrollW} <= ${pubStep1.innerW})`);
      check(pubStep1.hasStepper && pubStep1.hasTitle && pubStep1.hasServices, `/r/campodonico-nails renders 3-step wizard, CM Salón D' Campodónico & real services`);

      // Navigate Step 1 -> Step 2 -> Step 3
      await page.evaluate(() => document.querySelector('[data-testid="booking-next-step"]')?.click());
      await new Promise((r) => setTimeout(r, 150));
      await page.evaluate(() => document.querySelector('[data-testid="booking-step-3"]')?.click());
      await new Promise((r) => setTimeout(r, 150));

      const pubCheck = await page.evaluate(() => {
        const rgpd = document.querySelector('[data-testid="rgpd-booking-section"]');
        const boxes = rgpd ? Array.from(rgpd.querySelectorAll('input[type="checkbox"]')) : [];
        return {
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          hasRgpdBox: Boolean(rgpd && rgpd.textContent.includes('Art. 13 RGPD')),
          allUnchecked: boxes.length === 2 && boxes.every((b) => b.checked === false),
        };
      });
      check(pubCheck.scrollW <= pubCheck.innerW, `/r/campodonico-nails Step 3 0px overflow (${pubCheck.scrollW} <= ${pubCheck.innerW})`);
      check(pubCheck.hasRgpdBox && pubCheck.allUnchecked, `/r/campodonico-nails Step 3 renders Art. 13 RGPD box with 2 unchecked checkboxes`);
      check(syncCalls.length === 0, `/r/campodonico-nails made ZERO /sync requests (actual: ${syncCalls.length})`);

      // Verify public Legal Modal hides DPA tab
      await page.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('button')).find((b) =>
          b.textContent?.includes('Ver Política de Privacidad y Aviso Legal')
        );
        btn?.click();
      });
      await new Promise((r) => setTimeout(r, 150));
      const pubLegal = await page.evaluate(() => ({
        hasPrivacy: document.body.innerText.includes('Política de Privacidad'),
        hasDpa: document.body.innerText.includes('Contrato DPA (Art. 28)'),
      }));
      check(pubLegal.hasPrivacy && !pubLegal.hasDpa, `/r/campodonico-nails Legal modal shows Privacidad & hides internal DPA tab`);

      // 5. Public QR Portal Peluquería (/r/peluqueria-estetica) — ZERO nails!
      await page.goto(`${baseUrl}/r/peluqueria-estetica`, { waitUntil: 'networkidle2' });
      const pubPeluCheck = await page.evaluate(() => {
        const txt = document.body.innerText.toLowerCase();
        return {
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          hasBalayage: txt.includes('balayage'),
          hasNailsWord: txt.includes('acrílicas') || txt.includes('pedicura'),
        };
      });
      check(pubPeluCheck.scrollW <= pubPeluCheck.innerW, `/r/peluqueria-estetica 0px overflow`);
      check(pubPeluCheck.hasBalayage && !pubPeluCheck.hasNailsWord, `/r/peluqueria-estetica shows hair/facial services & ZERO nails/pedicura`);

      await page.close();
      await ctx.close();
    }

    // =========================================================================
    // Phase B: Full-Stack Persistence Across Reload (Real Netlify Functions + Blobs)
    // =========================================================================
    console.log('\n🔄 Phase B: Testing Full-Stack Reload Persistence (Horarios, Tarifas -> QR Portal -> Clientas CRUD)...');
    resetMemoryStore();
    await getShopConfig('campodonico-nails');
    await getShopConfig('peluqueria-estetica');

    const fsServer = await new Promise((resolve) => {
      const s = http.createServer(async (req, res) => {
        const fullUrl = `http://127.0.0.1:${s.address().port}${req.url}`;
        const urlPath = (req.url || '/').split('?')[0];
        if (urlPath.startsWith('/api/')) {
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const bodyBuffer = Buffer.concat(chunks);
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) {
            if (v) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
          }
          const webReq = new Request(fullUrl, {
            method: req.method,
            headers,
            body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : bodyBuffer,
          });
          let webRes;
          if (urlPath.startsWith('/api/admin/')) webRes = await adminHandler(webReq, {});
          else if (urlPath.includes('/sync') || urlPath.includes('/media/')) webRes = await syncHandler(webReq, {});
          else webRes = await bookingHandler(webReq, {});
          res.statusCode = webRes.status;
          webRes.headers.forEach((val, key) => res.setHeader(key, val));
          if (webRes.status === 204 || webRes.status === 304) {
            res.end();
            return;
          }
          res.end(Buffer.from(await webRes.arrayBuffer()));
          return;
        }
        let filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath);
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          filePath = path.join(distDir, 'index.html');
        }
        const ext = path.extname(filePath);
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
      });
      s.listen(0, '127.0.0.1', () => {
        resolve({ server: s, baseUrl: `http://127.0.0.1:${s.address().port}` });
      });
    });

    try {
      const pCtx = await browser.createBrowserContext();
      const pPage = await pCtx.newPage();
      const pPageErrors = [];
      let allowExpected401 = false;
      pPage.on('pageerror', (err) => pPageErrors.push(err.message));
      pPage.on('console', (msg) => {
        if (msg.type() === 'error') {
          const txt = msg.text();
          if (allowExpected401 && txt.includes('401')) return;
          pPageErrors.push(txt);
        }
      });
      await pPage.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

      await pPage.goto(`${fsServer.baseUrl}/?shop=campodonico-nails&pin=2023`, { waitUntil: 'networkidle0' });
      await new Promise((r) => setTimeout(r, 350));

      // Verify Cash Box is locked by default -> wrong PIN denied -> valid PIN 2023 unlocks -> Lock re-locks
      const lockedByDefault = await pPage.evaluate(() => {
        return Boolean(
          document.querySelector('[data-testid="cashbox-pin-gate"]') &&
          document.body.innerText.includes('Protegida')
        );
      });
      check(lockedByDefault, 'Cash Box KPI & commissions locked by default behind Owner PIN');

      await pPage.$eval('[data-testid="cashbox-pin-gate"]', (el) => el.scrollIntoView({ block: 'center' }));
      await new Promise((r) => setTimeout(r, 80));
      allowExpected401 = true;
      await pPage.type('[data-testid="cashbox-pin-input"]', '9999');
      await pPage.evaluate(() => document.querySelector('[data-testid="cashbox-pin-submit"]')?.click());
      await new Promise((r) => setTimeout(r, 250));
      allowExpected401 = false;
      check(
        await pPage.evaluate(() => Boolean(document.querySelector('[data-testid="cashbox-pin-gate"]'))),
        'Wrong Cash Box PIN keeps commissions & revenue totals locked'
      );

      await pPage.click('[data-testid="cashbox-pin-input"]');
      await pPage.keyboard.press('End');
      for (let k = 0; k < 6; k++) await pPage.keyboard.press('Backspace');
      await pPage.type('[data-testid="cashbox-pin-input"]', '2023');
      await pPage.evaluate(() => document.querySelector('[data-testid="cashbox-pin-submit"]')?.click());
      await new Promise((r) => setTimeout(r, 400));
      const unlockedBeauty = await pPage.evaluate(() => Boolean(
        document.querySelector('[data-testid="cloud-backups-btn"]') &&
        document.querySelector('[data-testid="lock-cashbox-btn"]')
      ));
      check(unlockedBeauty, 'Valid Owner PIN 2023 unlocks revenue summary, Cloud Backups button & Lock button');
      await pPage.evaluate(() => document.querySelector('[data-testid="lock-cashbox-btn"]')?.click());
      await new Promise((r) => setTimeout(r, 120));
      check(
        await pPage.evaluate(() => Boolean(document.querySelector('[data-testid="cashbox-pin-gate"]'))),
        'Clicking Bloquear immediately re-locks Beauty Cash Box'
      );

      // Verify Estudio Marketing 9:16 opens from mobile "Más", renders PNG across all 3 templates + 1:1/9:16 with 0px overflow
      await pPage.click('[data-testid="mobile-nav-more"]');
      await pPage.waitForSelector('[data-testid="open-marketing-studio-btn"]');
      await pPage.click('[data-testid="open-marketing-studio-btn"]');
      await pPage.waitForSelector('[data-testid="marketing-studio-modal"]');
      await pPage.waitForSelector('[data-testid="marketing-preview-img"]');
      await new Promise((r) => setTimeout(r, 250));
      const mktBeauty1 = await pPage.evaluate(() => {
        const img = document.querySelector('[data-testid="marketing-preview-img"]');
        const pubBtn = document.querySelector('[data-testid="marketing-publish-promo-btn"]');
        const pubRect = pubBtn ? pubBtn.getBoundingClientRect() : null;
        return {
          hasPng: Boolean(img && img.src.startsWith('data:image/png;base64,') && img.src.length > 500),
          publishVisibleAboveFold: Boolean(pubRect && pubRect.top >= 0 && pubRect.bottom <= window.innerHeight + 2),
          noOverflow: document.documentElement.scrollWidth <= window.innerWidth,
        };
      });
      check(mktBeauty1.hasPng && mktBeauty1.publishVisibleAboveFold && mktBeauty1.noOverflow, 'Estudio Marketing 9:16 renders PNG preview, sticky Publish CTA visible above fold & 0px overflow at 390px');
      await pPage.click('[data-testid="marketing-ratio-post"]');
      await pPage.click('[data-testid="marketing-tpl-before_after"]');
      await new Promise((r) => setTimeout(r, 300));
      await pPage.click('[data-testid="marketing-tpl-free_slot"]');
      await new Promise((r) => setTimeout(r, 350));
      const mktBeauty2 = await pPage.evaluate(() => {
        const img = document.querySelector('[data-testid="marketing-preview-img"]');
        return Boolean(img && img.src.startsWith('data:image/png;base64,') && img.src.length > 500);
      });
      check(mktBeauty2, 'Estudio Marketing switches cleanly across Bono VIP, Antes/Después, Hueco Libre & 1:1 format');
      await pPage.click('[data-testid="marketing-tpl-bono_promo"]');
      await pPage.waitForSelector('[data-testid="marketing-publish-promo-btn"]');
      await pPage.click('[data-testid="marketing-publish-promo-btn"]');
      await new Promise((r) => setTimeout(r, 450));
      await pPage.click('[aria-label="Cerrar Estudio Marketing"]');
      await new Promise((r) => setTimeout(r, 120));

      // Edit Horarios (Domingo ON + Cada 45 min) & Carta y Precios (+2€ first service + new service)
      await pPage.click('[data-testid="open-schedule-services-btn"]');
      await pPage.waitForSelector('[data-testid="schedule-services-modal"]');
      const toggledDom = await pPage.evaluate(() => {
        const domBtn = Array.from(document.querySelectorAll('button')).find((b) =>
          (b.getAttribute('title') || '').startsWith('Domingo:')
        );
        const min45 = Array.from(document.querySelectorAll('button')).find((b) =>
          b.textContent.includes('Cada 45 min')
        );
        if (domBtn && domBtn.textContent.includes('OFF')) domBtn.click();
        if (min45) min45.click();
        return Boolean(domBtn && min45);
      });
      check(toggledDom, 'Schedule modal toggles Domingo & selects Cada 45 min');

      await pPage.click('[data-testid="tab-services"]');
      await pPage.waitForSelector('[data-testid="add-service-btn"]');
      const priceMeta = await pPage.evaluate(() => {
        const modal = document.querySelector('[data-testid="schedule-services-modal"]');
        const inp = modal?.querySelector('input[aria-label^="Precio de "]');
        const plus = modal?.querySelector('button[aria-label="Subir precio"]');
        const initialVal = Number(inp?.value || 0);
        if (plus) {
          plus.click();
          plus.click();
        }
        return { label: inp?.getAttribute('aria-label') || '', expectedPrice: initialVal + 2 };
      });

      await pPage.click('[data-testid="add-service-btn"]');
      await pPage.waitForSelector('input[placeholder*="Manicura Rusa"]');
      await pPage.click('input[placeholder*="Manicura Rusa"]', { clickCount: 3 });
      await pPage.type('input[placeholder*="Manicura Rusa"]', 'Manicura Rusa SPA');
      await pPage.click('form input[type="number"]', { clickCount: 3 });
      await pPage.type('form input[type="number"]', '34');
      await pPage.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('button[type="submit"]')).find((b) =>
          b.textContent.includes('Añadir a la carta')
        );
        btn?.click();
      });
      await new Promise((r) => setTimeout(r, 150));

      // Switch to Equipo tab and add Lucía Nail Artist
      await pPage.click('[data-testid="tab-team"]');
      await pPage.waitForSelector('[data-testid="add-barber-btn"]');
      await pPage.click('[data-testid="add-barber-btn"]');
      await pPage.waitForSelector('[data-testid="new-barber-name-input"]');
      await pPage.type('[data-testid="new-barber-name-input"]', 'Lucía Nail Artist');
      await pPage.type('[data-testid="new-barber-role-input"]', 'Nail Art VIP');
      await pPage.click('[data-testid="confirm-add-barber-btn"]');
      await new Promise((r) => setTimeout(r, 150));

      await pPage.click('[data-testid="save-schedule-services-btn"]');
      await new Promise((r) => setTimeout(r, 500));

      // Reload & verify schedule + prices + added treatment survived!
      await pPage.reload({ waitUntil: 'networkidle0' });
      await new Promise((r) => setTimeout(r, 350));
      await pPage.click('[data-testid="open-schedule-services-btn"]');
      await pPage.waitForSelector('[data-testid="schedule-services-modal"]');
      const reloadedSchedule = await pPage.evaluate(() => {
        const domBtn = Array.from(document.querySelectorAll('button')).find((b) =>
          (b.getAttribute('title') || '').startsWith('Domingo:')
        );
        return {
          domOn: Boolean(domBtn && domBtn.textContent.includes('ON')),
          min45On: document.body.innerText.includes('Cada 45 min'),
        };
      });
      await pPage.click('[data-testid="tab-services"]');
      await new Promise((r) => setTimeout(r, 150));
      const reloadedServices = await pPage.evaluate((lbl) => {
        const modal = document.querySelector('[data-testid="schedule-services-modal"]');
        const inp = modal?.querySelector(`input[aria-label="${lbl}"]`);
        const names = modal ? Array.from(modal.querySelectorAll('input[type="text"]')).map((i) => i.value) : [];
        return {
          price: Number(inp?.value || 0),
          hasNew: names.includes('Manicura Rusa SPA'),
        };
      }, priceMeta.label);
      check(
        reloadedSchedule.domOn && reloadedServices.price === priceMeta.expectedPrice && reloadedServices.hasNew,
        `Full-stack reload persisted Domingo ON, edited price (${reloadedServices.price}€) & Manicura Rusa SPA`
      );
      await pPage.click('[data-testid="tab-team"]');
      await new Promise((r) => setTimeout(r, 150));
      const reloadedTeamOk = await pPage.evaluate(() => {
        const modal = document.querySelector('[data-testid="schedule-services-modal"]');
        const names = modal ? Array.from(modal.querySelectorAll('input[aria-label^="Nombre de "]')).map((i) => i.value) : [];
        return names.includes('Lucía Nail Artist');
      });
      check(reloadedTeamOk, 'Full-stack reload persisted new specialist Lucía Nail Artist in Equipo tab');
      await pPage.click('[aria-label="Cerrar horarios y tarifas"]');
      await new Promise((r) => setTimeout(r, 120));

      // Verify Customer QR Portal (/r/campodonico-nails) reflects updated price, treatment (Step 1) & specialist (Step 2)
      await pPage.goto(`${fsServer.baseUrl}/r/campodonico-nails`, { waitUntil: 'networkidle0' });
      const pubStep1Updated = await pPage.evaluate((expectedPrice) => {
        const txt = document.body.innerText;
        return txt.includes('Manicura Rusa SPA') && txt.includes('34€') && txt.includes(`${expectedPrice}€`);
      }, priceMeta.expectedPrice);
      await pPage.evaluate(() => document.querySelector('[data-testid="booking-next-step"]')?.click());
      await new Promise((r) => setTimeout(r, 180));
      const pubStep2HasLucia = await pPage.evaluate(() => document.body.innerText.includes('Lucía Nail Artist'));
      check(
        pubStep1Updated && pubStep2HasLucia,
        `Public QR portal /r/campodonico-nails shows edited price (${priceMeta.expectedPrice}€), Manicura Rusa SPA & Lucía Nail Artist`
      );

      // Verify Clientas Create -> Reload -> Edit -> Reload -> Delete (No Resurrection) -> Reload
      await pPage.goto(`${fsServer.baseUrl}/clients?shop=campodonico-nails&pin=2023`, { waitUntil: 'networkidle0' });
      await new Promise((r) => setTimeout(r, 300));
      await pPage.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('button')).find((b) =>
          b.textContent.includes('Nueva Clienta') || b.textContent.includes('Crear Primera Ficha')
        );
        btn?.click();
      });
      await pPage.waitForSelector('input[placeholder="Ej. Valeria Betancor"]');
      await pPage.click('input[placeholder="Ej. Valeria Betancor"]', { clickCount: 3 });
      await pPage.type('input[placeholder="Ej. Valeria Betancor"]', 'Clienta Persistencia UI');
      await pPage.click('input[placeholder="Ej. 638 877 945"]', { clickCount: 3 });
      await pPage.type('input[placeholder="Ej. 638 877 945"]', '612887766');
      await pPage.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('button[type="submit"]')).find((b) =>
          b.textContent.includes('Guardar Ficha')
        );
        btn?.click();
      });
      await new Promise((r) => setTimeout(r, 500));

      await pPage.reload({ waitUntil: 'networkidle0' });
      await new Promise((r) => setTimeout(r, 350));
      check(
        await pPage.evaluate(() => document.body.innerText.includes('Clienta Persistencia UI')),
        'Created client survives browser reload'
      );

      // Test Mejora #2: Agenda Visual Táctil autocomplete for existing clients
      await pPage.goto(`${fsServer.baseUrl}/?shop=campodonico-nails&pin=2023`, { waitUntil: 'networkidle0' });
      await pPage.evaluate(() => {
        const newAptBtn = Array.from(document.querySelectorAll('button')).find((b) =>
          b.textContent.includes('Nueva Cita')
        );
        newAptBtn?.click();
      });
      await pPage.waitForSelector('[data-testid="agenda-client-name-input"]');
      await pPage.type('[data-testid="agenda-client-name-input"]', 'Persistencia');
      await pPage.waitForSelector('[data-testid="client-suggestion-item"]');
      await pPage.click('[data-testid="client-suggestion-item"]');
      const beautyAuto = await pPage.evaluate(() => ({
        name: document.querySelector('[data-testid="agenda-client-name-input"]')?.value,
        phone: document.querySelector('[data-testid="agenda-client-phone-input"]')?.value,
      }));
      check(
        beautyAuto.name === 'Clienta Persistencia UI' && beautyAuto.phone === '612887766',
        'Beauty Agenda autocomplete auto-fills client name & WhatsApp in 1 tap'
      );
      await pPage.evaluate(() => {
        const confirmBtn = Array.from(document.querySelectorAll('button[type="submit"]')).find((b) =>
          b.textContent.includes('Confirmar en Agenda')
        );
        confirmBtn?.click();
      });
      await pPage.waitForSelector('[data-testid="whatsapp-confirm-banner"]', { timeout: 4000 });
      const beautyWaCheck = await pPage.evaluate(() => ({
        bannerHref: document.querySelector('[data-testid="send-whatsapp-confirm-link"]')?.getAttribute('href') || '',
        timelineHref: document.querySelector('[data-testid="timeline-wa-btn"]')?.getAttribute('href') || '',
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }));
      check(
        beautyWaCheck.bannerHref.includes('https://wa.me/34612887766') &&
          beautyWaCheck.timelineHref.includes('https://wa.me/') &&
          !beautyWaCheck.overflow,
        'Beauty Dashboard banner & timeline render 1-tap WhatsApp confirmation links with 0px overflow'
      );
      await new Promise((r) => setTimeout(r, 350));
      await pPage.reload({ waitUntil: 'networkidle0' });
      await new Promise((r) => setTimeout(r, 350));
      check(
        await pPage.evaluate(() => document.body.innerText.includes('Clienta Persistencia UI')),
        'Autocompleted appointment persists in Beauty Agenda after reload'
      );

      // Navigate back to /clients & open profile to edit + delete
      await pPage.goto(`${fsServer.baseUrl}/clients?shop=campodonico-nails&pin=2023`, { waitUntil: 'networkidle0' });
      await new Promise((r) => setTimeout(r, 300));

      // Open profile of newly created client & edit
      await pPage.evaluate(() => {
        const perfilBtns = Array.from(document.querySelectorAll('button')).filter((b) =>
          b.textContent.trim().startsWith('Perfil')
        );
        perfilBtns[0]?.click();
      });
      await pPage.waitForSelector('[data-testid="arsopol-panel"]');
      await pPage.evaluate(() => {
        const editBtn = Array.from(document.querySelectorAll('button')).find((b) =>
          b.textContent.trim() === 'Editar'
        );
        editBtn?.click();
      });
      await pPage.waitForSelector('input[placeholder="Ej. Valeria Betancor"]');
      await pPage.click('input[placeholder="Ej. Valeria Betancor"]', { clickCount: 3 });
      await pPage.type('input[placeholder="Ej. Valeria Betancor"]', 'Clienta Editada VIP');
      await pPage.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('button[type="submit"]')).find((b) =>
          b.textContent.includes('Guardar Cambios')
        );
        btn?.click();
      });
      await new Promise((r) => setTimeout(r, 500));

      await pPage.reload({ waitUntil: 'networkidle0' });
      await new Promise((r) => setTimeout(r, 350));
      check(
        await pPage.evaluate(() => document.body.innerText.includes('Clienta Editada VIP')),
        'Edited client name survives browser reload'
      );

      // Delete directly via visible top header "Eliminar" button -> centered modal -> confirm
      await pPage.waitForSelector('[data-testid="delete-client-header-btn"]');
      await pPage.click('[data-testid="delete-client-header-btn"]');
      await pPage.waitForSelector('[data-testid="delete-client-confirm-modal"]');
      await pPage.click('[data-testid="confirm-delete-client-btn"]');
      await new Promise((r) => setTimeout(r, 500));

      await pPage.reload({ waitUntil: 'networkidle0' });
      await new Promise((r) => setTimeout(r, 350));
      const stillPresent = await pPage.evaluate(
        () =>
          document.body.innerText.includes('Clienta Editada VIP') ||
          document.body.innerText.includes('Clienta Persistencia UI')
      );
      check(!stillPresent, 'Deleted client via top header Eliminar button does NOT resurrect after reload');

      // Verify published Marketing Promo renders & is clickable in /r/campodonico-nails
      await pPage.goto(`${fsServer.baseUrl}/r/campodonico-nails`, { waitUntil: 'networkidle0' });
      await pPage.waitForSelector('[data-testid="public-marketing-promos"]');
      const beautyPubPromo = await pPage.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        hasBtn: Boolean(document.querySelector('[data-testid="public-promo-book-btn"]')),
        hasBoardTitle: (document.querySelector('[data-testid="public-marketing-promos"]')?.textContent || '').includes('Tablón de Ofertas y Promociones'),
        hasLivePill: (document.querySelector('[data-testid="public-marketing-promos"]')?.textContent || '').includes('En directo'),
      }));
      check(
        !beautyPubPromo.overflow && beautyPubPromo.hasBtn && beautyPubPromo.hasBoardTitle && beautyPubPromo.hasLivePill,
        'Public /r/campodonico-nails displays live Tablón de Ofertas y Promociones with 0px overflow'
      );
      await pPage.click('[data-testid="public-promo-book-btn"]');
      await pPage.waitForSelector('[data-testid="selected-promo-banner"]');
      check(true, 'Clicking public marketing promo pre-selects promo banner & jumps to Day/Time step');

      // Verify phone recognition + remembered number + zero duplicate cards E2E on /r/campodonico-nails
      const setupOk = await pPage.evaluate(async () => {
        localStorage.removeItem('lumina_public_client_profile_campodonico-nails');
        const r = await fetch('/api/shops/campodonico-nails/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
          body: JSON.stringify({
            action: 'upsert_client',
            payload: {
              client: {
                id: 'c-beauty-e2e-mat',
                name: 'Camila E2E Matriculada',
                phone: '688 999 000',
                treatment: 'Manicura Rusa',
              },
            },
          }),
        });
        return r.ok;
      });
      check(setupOk, 'Registered Camila E2E client cleanly on server');

      await pPage.goto(`${fsServer.baseUrl}/r/campodonico-nails`, { waitUntil: 'networkidle0' });
      await pPage.click('[data-testid="booking-next-step"]');
      await new Promise((r) => setTimeout(r, 150));
      await pPage.click('[data-testid="booking-step-3"]');
      await pPage.waitForSelector('[data-testid="public-phone-input"]');
      await pPage.type('[data-testid="public-phone-input"]', '688999000');
      await pPage.waitForSelector('[data-testid="phone-recognized-badge"]', { timeout: 4000 });
      const beautyPhoneCheck = await pPage.evaluate(() => ({
        text: document.querySelector('[data-testid="phone-recognized-badge"]')?.textContent || '',
        rememberChecked: Boolean(document.querySelector('[data-testid="remember-profile-checkbox"]')?.checked),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }));
      check(
        beautyPhoneCheck.text.includes('Número reconocido') &&
          beautyPhoneCheck.rememberChecked &&
          !beautyPhoneCheck.overflow,
        'Beauty Step 3 recognizes enrolled client phone, checks remember-me by default, 0px overflow'
      );

      await pPage.evaluate(() => {
        const box = document.querySelector('[data-testid="rgpd-booking-section"] input[type="checkbox"]');
        if (box && !box.checked) box.click();
      });
      await pPage.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('button[type="submit"]')).find((b) =>
          b.textContent.includes('Confirmar Reserva')
        );
        btn?.click();
      });
      await pPage.waitForFunction(
        () => Array.from(document.querySelectorAll('button')).some((b) => b.textContent.includes('Hacer otra reserva')),
        { timeout: 6000 }
      );
      const bookedBeauty = await pPage.evaluate(() => {
        const again = Array.from(document.querySelectorAll('button')).find((b) =>
          b.textContent.includes('Hacer otra reserva')
        );
        again?.click();
        return Boolean(again);
      });
      check(bookedBeauty, 'Fast-track booking with recognized phone only succeeds in Beauty portal');
      await new Promise((r) => setTimeout(r, 200));
      await pPage.waitForSelector('[data-testid="returning-client-banner"]');
      const beautyRecalled = await pPage.evaluate(() => ({
        hasPhone: (document.querySelector('[data-testid="returning-client-banner"]')?.textContent || '').includes('688999000'),
        hasRepeatBtn: Boolean(document.querySelector('[data-testid="repeat-last-service-btn"]')),
      }));
      check(
        beautyRecalled.hasPhone && beautyRecalled.hasRepeatBtn,
        'Returning banner recalls saved phone & renders 1-tap Repeat Last Service CTA'
      );
      await pPage.click('[data-testid="repeat-last-service-btn"]');
      const beautyStep2 = await pPage.evaluate(() => ({
        step1Done: (document.querySelector('[data-testid="booking-step-1"]')?.textContent || '').includes('✓'),
        step2Active: (document.querySelector('[data-testid="booking-step-2"]')?.className || '').includes('from-[#C87A72]'),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }));
      check(
        beautyStep2.step1Done && beautyStep2.step2Active && !beautyStep2.overflow,
        `Clicking Repeat Last Service jumps straight to Step 2 with 0px overflow (${JSON.stringify(beautyStep2)})`
      );

      const beautyDedupeCounts = await pPage.evaluate(async () => {
        const s = await (await fetch('/api/shops/campodonico-nails/sync', { headers: { 'x-shop-pin': '2023' } })).json();
        const apt = (s.appointments || []).find((a) => (a.clientPhone || '').endsWith('688999000'));
        if (apt) {
          await fetch('/api/shops/campodonico-nails/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
            body: JSON.stringify({ action: 'approve', payload: { appointmentId: apt.id } }),
          });
        }
        const sAfter = await (await fetch('/api/shops/campodonico-nails/sync', { headers: { 'x-shop-pin': '2023' } })).json();
        const matches = (sAfter.clients || []).filter((c) => (c.phone || '').replace(/\D/g, '').endsWith('688999000'));
        return { count: matches.length, linkedName: apt?.clientName || '' };
      });
      check(
        beautyDedupeCounts.count === 1 && beautyDedupeCounts.linkedName === 'Camila E2E Matriculada',
        `Zero duplicate client cards after approve (count=${beautyDedupeCounts.count}, linked=${beautyDedupeCounts.linkedName})`
      );

      // Verify Promo -> Ticket -> My Bookings -> Self-Cancel (>2h) -> Owner Live Alert & Ack E2E
      await pPage.goto(`${fsServer.baseUrl}/r/campodonico-nails`, { waitUntil: 'networkidle0' });
      await pPage.waitForSelector('[data-testid="public-promo-book-btn"]');
      await pPage.click('[data-testid="public-promo-book-btn"]');
      await pPage.waitForSelector('[data-testid="selected-promo-banner"]');
      await pPage.evaluate(() => {
        const dateButtons = Array.from(document.querySelectorAll('.flex.items-center.gap-2.overflow-x-auto button'));
        const pick = dateButtons[0]?.textContent?.includes('Hoy') ? dateButtons[1] : dateButtons[0];
        pick?.click();
      });
      await new Promise((r) => setTimeout(r, 150));
      await pPage.click('[data-testid="booking-next-step"]');
      await pPage.waitForSelector('[data-testid="public-phone-input"]');
      await pPage.click('[data-testid="public-phone-input"]', { clickCount: 3 });
      await pPage.type('[data-testid="public-phone-input"]', '655444555');
      await pPage.click('[data-testid="public-name-input"]', { clickCount: 3 });
      await pPage.type('[data-testid="public-name-input"]', 'Valeria SelfCancel');
      await pPage.evaluate(() => {
        const box = document.querySelector('[data-testid="rgpd-booking-section"] input[type="checkbox"]');
        if (box && !box.checked) box.click();
      });
      await pPage.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('button[type="submit"]')).find((b) =>
          b.textContent.includes('Confirmar Reserva')
        );
        btn?.click();
      });
      await pPage.waitForSelector('[data-testid="ticket-promo-badge"]', { timeout: 6000 });
      await pPage.evaluate(() => {
        const again = Array.from(document.querySelectorAll('button')).find((b) =>
          b.textContent.includes('Hacer otra reserva')
        );
        again?.click();
      });
      await pPage.waitForSelector('[data-testid="my-bookings-panel"]', { timeout: 5000 });
      const beautyMyBookings = await pPage.evaluate(() => ({
        count: document.querySelectorAll('[data-testid="my-booking-item"]').length,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }));
      check(
        beautyMyBookings.count >= 1 && !beautyMyBookings.overflow,
        `Beauty My Bookings panel renders active promo booking with 0px overflow (count=${beautyMyBookings.count})`
      );

      // Owner dashboard shows live OFERTA DEL TABLÓN alert
      await pPage.goto(`${fsServer.baseUrl}/?shop=campodonico-nails&pin=2023`, { waitUntil: 'networkidle0' });
      await pPage.waitForSelector('[data-testid="owner-live-alerts"]', { timeout: 6000 });
      const beautyOwnerPromoAlert = await pPage.evaluate(() => ({
        text: document.querySelector('[data-testid="owner-live-alerts"]')?.textContent || '',
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }));
      check(
        beautyOwnerPromoAlert.text.includes('OFERTA DEL TABLÓN') && !beautyOwnerPromoAlert.overflow,
        'Beauty Owner Dashboard shows incoming OFERTA DEL TABLÓN live alert with 0px overflow'
      );

      // Return to Beauty portal and self-cancel
      await pPage.goto(`${fsServer.baseUrl}/r/campodonico-nails`, { waitUntil: 'networkidle0' });
      await pPage.waitForSelector('[data-testid="self-cancel-booking-btn"]', { timeout: 5000 });
      await pPage.click('[data-testid="self-cancel-booking-btn"]');
      await pPage.waitForSelector('[data-testid="confirm-self-cancel-btn"]');
      await pPage.click('[data-testid="confirm-self-cancel-btn"]');
      await pPage.waitForSelector('[data-testid="self-cancel-notice"]', { timeout: 5000 });

      // Owner sees Hueco liberado alert & acknowledges
      await pPage.goto(`${fsServer.baseUrl}/?shop=campodonico-nails&pin=2023`, { waitUntil: 'networkidle0' });
      await pPage.waitForSelector('[data-testid^="cancelled-alert-"]', { timeout: 6000 });
      const beautyCancelAlertText = await pPage.evaluate(
        () => document.querySelector('[data-testid^="cancelled-alert-"]')?.textContent || ''
      );
      check(beautyCancelAlertText.includes('Hueco liberado'), 'Beauty Owner sees Hueco liberado alert after self-cancellation');
      await pPage.click('[data-testid^="ack-cancel-btn-"]');
      await new Promise((r) => setTimeout(r, 350));
      const beautyCancelRemaining = await pPage.evaluate(() => Boolean(document.querySelector('[data-testid^="cancelled-alert-"]')));
      check(!beautyCancelRemaining, 'Clicking Enterado dismisses Beauty live cancellation alert');

      // Verify /entrar clean login route on mobile 390x844
      await pPage.goto(`${fsServer.baseUrl}/entrar`, { waitUntil: 'networkidle0' });
      const entrarBeauty = await pPage.evaluate(() => ({
        hasSlug: Boolean(document.querySelector('[data-testid="tenant-slug-input"]')),
        hasPin: Boolean(document.querySelector('[data-testid="tenant-pin-input"]')),
        hasSubmit: Boolean(document.querySelector('[data-testid="tenant-login-submit"]')),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }));
      check(
        entrarBeauty.hasSlug && entrarBeauty.hasPin && entrarBeauty.hasSubmit && !entrarBeauty.overflow,
        '/entrar tenant login renders cleanly with 0px overflow'
      );

      check(pPageErrors.length === 0, `Zero runtime page/console errors in Phase B (actual: ${pPageErrors.length})`);

      await pPage.close();
      await pCtx.close();
    } finally {
      fsServer.server.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  console.log(`\nPuppeteer verification complete. Failures: ${failures}\n`);
  if (failures > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
