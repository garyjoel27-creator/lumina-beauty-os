#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import bookingHandler from '../netlify/functions/booking.js';
import syncHandler from '../netlify/functions/sync.js';
import adminHandler from '../netlify/functions/admin.js';
import {
  resetMemoryStore,
  getShopConfig,
  setShopClients,
  getShopClients,
  getAuditLog,
  hashClientIp,
  setRateLimitState,
} from '../netlify/functions/lib/blobsClient.js';
import { dedupeClientsByPhone, upsertClientInList } from '../src/lib/clientDedupe.js';
import { checkPublicClientPhoneStatus, buildAppointmentWhatsAppConfirmationUrl } from '../src/lib/shopUtils.js';
import { getClientPortrait } from '../src/lib/imageUtils.js';
import {
  MARKETING_TEMPLATES,
  getBeautyMarketingPresets,
  getCanvasDimensions,
  getClientMarketingPhotos,
  buildMarketingCaption,
  buildPromoBookingLink,
  buildMarketingFilename,
} from '../src/lib/marketingStudioUtils.js';
import {
  BEAUTY_THEMES,
  normalizeBeautyThemeId,
  SHOP_CAMPODONICO_NAILS_CONFIG,
  SHOP_PELUQUERIA_ESTETICA_CONFIG,
  formatWhatsAppPhone,
  buildWhatsAppUrl,
  buildCustomerPortalUrl,
  buildAppointmentIcsContent,
  buildSalonVCardContent,
  buildWhatsAppAutoReplyTemplate,
  loadSavedPublicClientProfile,
  savePublicClientProfile,
  clearPublicClientProfile,
  getShopVertical,
  isPublicBookingPath,
  resolveTenantSlug,
  NAIL_SHAPES,
  NAIL_POLISH_COLORS,
  matchClientsByQuery,
  getActiveBarbers,
  getShopLocalDateTime,
  normalizeShopSlug,
  sanitizeSlugInput,
} from '../src/lib/shopUtils.js';
import { generateQrDataUrl } from '../src/lib/qrGenerator.js';
import {
  mergeSyncedAppointments,
  mergeSyncedClients,
  mergeSyncedSales,
  SyncEngine,
  enqueueOutboxAction,
  getOutbox,
  replayOutbox,
  fetchAdminShops,
} from '../src/lib/syncService.js';

const VALID_RGPD_CONSENT = {
  acceptedPrivacy: true,
  acceptedWhatsapp: false,
  policyVersion: '2026.1',
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✔ ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ✖ ${name}\n    ${err.message}`);
  }
}

console.log('\n=====================================================================');
console.log('  LUMINA // BEAUTY & SALON — AUTOMATED VERIFICATION SUITE');
console.log('=====================================================================\n');

await test('1. CM Salón D’ Campodónico (campodonico-nails) has all 10 official services, Arrecife info & PIN 2023', async () => {
  resetMemoryStore();
  const cfg = await getShopConfig('campodonico-nails');
  assert.equal(cfg.slug, 'campodonico-nails');
  assert.equal(cfg.vertical, 'nails');
  assert.equal(cfg.pin, '2023');
  assert.equal(cfg.phone, '638 877 945');
  assert.equal(cfg.instagramSalon, 'cm.salondcampodonico');
  assert.ok(cfg.address.includes('Arrecife'));
  assert.equal(cfg.services.length, 10);

  const expected = [
    ['Uñas acrílicas Talla S', 45, 90],
    ['Uñas acrílicas Talla M/L', 50, 105],
    ['Relleno acrílico', 35, 75],
    ['Manicura semipermanente con refuerzo', 25, 60],
    ['Manicura / Limpieza tradicional', 20, 45],
    ['Pedicura completa & Spa', 30, 60],
    ['Retiro semipermanente', 5, 15],
    ['Retiro tradicional', 3, 15],
    ['Reparación uña caída', 3, 15],
    ['Higiene facial profunda', 35, 60],
  ];
  for (const [name, price, dur] of expected) {
    const found = cfg.services.find((s) => s.name === name);
    assert.ok(found, `Missing service: ${name}`);
    assert.equal(found.price, price, `Price mismatch for ${name}`);
    assert.equal(found.durationMinutes, dur, `Duration mismatch for ${name}`);
  }
});

await test('2. Lumina Atelier Peluquería & Estética (peluqueria-estetica) has 9 pure hair/facial services & ZERO nails/pedicura', async () => {
  resetMemoryStore();
  const cfg = await getShopConfig('peluqueria-estetica');
  assert.equal(cfg.slug, 'peluqueria-estetica');
  assert.equal(cfg.vertical, 'peluqueria');
  assert.equal(cfg.pin, '1234');
  assert.equal(cfg.services.length, 9);

  const forbidden = ['uñas', 'unas', 'manicura', 'pedicura', 'acrílic', 'acrilic'];
  for (const svc of cfg.services) {
    const low = svc.name.toLowerCase();
    for (const bad of forbidden) {
      assert.ok(!low.includes(bad), `Forbidden nail/pedicure term "${bad}" found in "${svc.name}"`);
    }
  }
});

await test('3. Brand & Aesthetic Audit: Quiet Luxury Silk Cream palette, editorial fonts, ZERO barber/KUTZ references in UI', () => {
  const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
  const layout = fs.readFileSync(path.join(rootDir, 'src/components/Layout.jsx'), 'utf8');
  const booking = fs.readFileSync(path.join(rootDir, 'src/pages/PublicBookingView.jsx'), 'utf8');

  assert.ok(html.includes('Cormorant Garamond'));
  assert.ok(html.includes('Playfair Display'));
  assert.ok(html.includes('#FAF6F2'));
  assert.ok(css.includes('#FAF6F2'));
  assert.ok(css.includes('#2A201D'));
  assert.ok(css.includes('#C87A72'));
  assert.ok(css.includes('#C59B5F'));
  assert.ok(css.includes('backdrop-filter: blur(8px)'));

  const combined = (html + layout + booking).toLowerCase();
  assert.ok(!combined.includes('kutz'), 'KUTZ leaked into UI');
  assert.ok(!combined.includes('barbería'), 'Barbería leaked into UI');
  assert.ok(!combined.includes('skin fade'), 'Skin fade leaked into UI');
});

await test('4. Visual Nail Catalog (4 shapes + 6 real polish colors) & WhatsApp +34 normalization', () => {
  assert.equal(NAIL_SHAPES.length, 4);
  assert.equal(NAIL_POLISH_COLORS.length, 6);
  assert.equal(formatWhatsAppPhone('638 877 945'), '34638877945');
  assert.ok(buildWhatsAppUrl('638 877 945', 'Hola').startsWith('https://wa.me/34638877945?text='));
  assert.equal(getShopVertical(SHOP_CAMPODONICO_NAILS_CONFIG, 'campodonico-nails'), 'nails');
  assert.equal(getShopVertical(SHOP_PELUQUERIA_ESTETICA_CONFIG, 'peluqueria-estetica'), 'peluqueria');
  assert.equal(isPublicBookingPath('/r/campodonico-nails'), true);
  assert.equal(isPublicBookingPath('/reservar'), true);
  assert.equal(isPublicBookingPath('/clients'), false);
  assert.equal(resolveTenantSlug('/r/peluqueria-estetica'), 'peluqueria-estetica');
});

await test('5. Public Booking API (/public-state) never leaks PIN & rejects Sunday closed', async () => {
  resetMemoryStore();
  // Monday 2026-11-23
  const res = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/public-state?date=2026-11-23'),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.shop.pin, undefined, 'PIN leaked in public-state!');
  assert.ok(data.availability.length > 0);

  // Sunday 2026-11-22 (closed)
  const sunRes = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/public-state?date=2026-11-22'),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  const sunData = await sunRes.json();
  assert.equal(sunData.closedOnDate, true);
  assert.equal(sunData.availability.length, 0);
});

await test('6. Interval Overlap & Closing Boundary Guard for multi-hour beauty services (105m & 120m)', async () => {
  resetMemoryStore();
  // Book 105m Uñas acrílicas M/L at 11:00 -> 12:45 on Monday 2026-11-23
  const b1 = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Valeria',
        clientPhone: '638877945',
        barberId: 'nails-master',
        serviceId: 'cn2',
        date: '2026-11-23',
        timeSlot: '11:00',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(b1.status, 201);

  // Overlapping booking at 12:00 with same specialist must fail with 409
  const bOverlap = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Lucía',
        clientPhone: '628441122',
        barberId: 'nails-master',
        serviceId: 'cn4',
        date: '2026-11-23',
        timeSlot: '12:00',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(bOverlap.status, 409);

  // Closing boundary: 120m Balayage at 18:30 when close is 19:30 must fail with 400
  const bLate = await bookingHandler(
    new Request('http://localhost/api/shops/peluqueria-estetica/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Sofía',
        clientPhone: '638877945',
        barberId: 'estilista-color',
        serviceId: 'pe3',
        date: '2026-11-23',
        timeSlot: '18:30',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: 'peluqueria-estetica' } }
  );
  assert.equal(bLate.status, 400);
});

await test('7. Sync API enforces strict PIN auth (rejects 1234 on campodonico-nails, accepts 2023, omits PIN)', async () => {
  resetMemoryStore();
  const bad = await syncHandler(
    new Request('http://localhost/api/shops/campodonico-nails/sync', {
      headers: { 'x-shop-pin': '1234' },
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(bad.status, 401);

  const ok = await syncHandler(
    new Request('http://localhost/api/shops/campodonico-nails/sync', {
      headers: { 'x-shop-pin': '2023' },
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(ok.status, 200);
  const data = await ok.json();
  assert.equal(data.config.pin, undefined);

  // Test add_appointment + reschedule + delete_appointment
  const addRes = await syncHandler(
    new Request('http://localhost/api/shops/campodonico-nails/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({
        action: 'add_appointment',
        payload: { id: 'apt-test-1', clientName: 'Elena', date: '2026-11-23', timeSlot: '15:00', durationMinutes: 60 },
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(addRes.status, 201);

  const resched = await syncHandler(
    new Request('http://localhost/api/shops/campodonico-nails/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({
        action: 'reschedule',
        payload: { appointmentId: 'apt-test-1', timeSlot: '16:00', durationMinutes: 90 },
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  const reschedData = await resched.json();
  assert.equal(reschedData.appointment.timeSlot, '16:00');
  assert.equal(reschedData.appointment.durationMinutes, 90);
});

await test('8. Super-Admin API accepts lumina-beauty-admin-2026 & kutz-superadmin-2026, provisions & pauses salons', async () => {
  resetMemoryStore();
  const unauth = await adminHandler(new Request('http://localhost/api/admin/shops'));
  assert.equal(unauth.status, 401);

  const list1 = await adminHandler(
    new Request('http://localhost/api/admin/shops', { headers: { 'x-admin-key': 'lumina-beauty-admin-2026' } })
  );
  assert.equal(list1.status, 200);

  const list2 = await adminHandler(
    new Request('http://localhost/api/admin/shops', { headers: { 'x-admin-key': 'kutz-superadmin-2026' } })
  );
  assert.equal(list2.status, 200);
  const list2Data = await list2.json();
  assert.equal(list2Data.shops[0].pin, undefined);
  assert.equal(list2Data.shops[0].ownerPin, undefined);
  assert.equal(list2Data.shops[0].hasPin, true);

  // Provision new salon
  const created = await adminHandler(
    new Request('http://localhost/api/admin/shops', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': 'lumina-beauty-admin-2026' },
      body: JSON.stringify({
        slug: 'atelier-marfil',
        name: 'Atelier Marfil Estética',
        vertical: 'peluqueria',
        pin: '4545',
        phone: '611222333',
      }),
    })
  );
  assert.equal(created.status, 201);

  // Pause salon and confirm booking portal returns 403 paused
  const paused = await adminHandler(
    new Request('http://localhost/api/admin/shops/atelier-marfil/status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': 'lumina-beauty-admin-2026' },
      body: JSON.stringify({ status: 'paused' }),
    }),
    { params: { shopSlug: 'atelier-marfil' } }
  );
  assert.equal(paused.status, 200);

  const pubPaused = await bookingHandler(
    new Request('http://localhost/api/shops/atelier-marfil/public-state'),
    { params: { shopSlug: 'atelier-marfil' } }
  );
  assert.equal(pubPaused.status, 403);
  const pubPausedData = await pubPaused.json();
  assert.equal(pubPausedData.paused, true);

  // Query-param fallback routing (as used by Netlify redirects) + PIN 4-digit validation
  const badPinRes = await adminHandler(
    new Request('http://localhost/.netlify/functions/admin?shopSlug=atelier-marfil', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': 'lumina-beauty-admin-2026' },
      body: JSON.stringify({ pin: '12' }),
    })
  );
  assert.equal(badPinRes.status, 422);

  const reactivateViaQuery = await adminHandler(
    new Request('http://localhost/.netlify/functions/admin?shopSlug=atelier-marfil&action=status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': 'lumina-beauty-admin-2026' },
      body: JSON.stringify({ status: 'active' }),
    })
  );
  assert.equal(reactivateViaQuery.status, 200);
});

await test('9. Multi-specialist "any" booking assigns free specialist & allows concurrent 2nd booking (not false 409)', async () => {
  resetMemoryStore();
  // campodonico-nails has 2 specialists: nails-master (Camila) & spa-specialist (Nadia)
  const b1 = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Clienta Uno',
        clientPhone: '611111111',
        barberId: 'any',
        serviceId: 'cn4', // 60m
        date: '2026-11-23',
        timeSlot: '10:00',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(b1.status, 201);
  const d1 = await b1.json();
  assert.equal(d1.appointment.barberId, 'nails-master', 'First "any" booking must assign concrete specialist id');

  // Second concurrent booking at 10:00 with "any" must succeed on 2nd specialist (spa-specialist)
  const b2 = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Clienta Dos',
        clientPhone: '622222222',
        barberId: 'any',
        serviceId: 'cn6', // 60m
        date: '2026-11-23',
        timeSlot: '10:00',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(b2.status, 201);
  const d2 = await b2.json();
  assert.equal(d2.appointment.barberId, 'spa-specialist', 'Second "any" booking must assign 2nd free specialist');

  // Third concurrent booking at 10:00 must fail 409 (both specialists busy)
  const b3 = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Clienta Tres',
        clientPhone: '633333333',
        barberId: 'any',
        serviceId: 'cn4',
        date: '2026-11-23',
        timeSlot: '10:00',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(b3.status, 409);
});

await test('10. walkInOpen=false persists via sync & blocks walkin bookings with 403', async () => {
  resetMemoryStore();
  const toggleRes = await syncHandler(
    new Request('http://localhost/api/shops/campodonico-nails/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'update_shop_schedule', payload: { walkInOpen: false } }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(toggleRes.status, 200);

  const walkinRes = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'walkin',
        clientName: 'Elena',
        clientPhone: '611222333',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(walkinRes.status, 403);
  const walkinData = await walkinRes.json();
  assert.equal(walkinData.error, 'walkin_closed');
});

await test('11. Sync merge preserves local demo agenda & VIP clients when server returns empty/partial arrays', () => {
  const localApts = [
    { id: 'demo-1', clientName: 'Valeria', isDemo: true },
    { id: 'demo-2', clientName: 'Deleted', isDemo: true },
  ];
  const remoteApts = [{ id: 'qr-live-1', clientName: 'Nueva QR', status: 'pending' }];
  const mergedApts = mergeSyncedAppointments(remoteApts, localApts, ['demo-2'], []);
  assert.equal(mergedApts.length, 2);
  assert.ok(mergedApts.some((a) => a.id === 'qr-live-1'));
  assert.ok(mergedApts.some((a) => a.id === 'demo-1'));
  assert.ok(!mergedApts.some((a) => a.id === 'demo-2'));

  const localClients = [
    { id: 'n-1', name: 'Valeria' },
    { id: 'n-2', name: 'Lucía' },
  ];
  const remoteClients = [{ id: 'c-qr-1', name: 'Clienta QR' }];
  const mergedClients = mergeSyncedClients(remoteClients, localClients, []);
  assert.equal(mergedClients.length, 3);
});

await test('12. RGPD Booking Consent Gate: missing/false consent returns 422 & valid booking stores rgpdConsent', async () => {
  resetMemoryStore();
  // Missing rgpdConsent -> 422
  const noConsent = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Sin Permiso',
        clientPhone: '611111222',
        serviceId: 'cn4',
        date: '2026-11-23',
        timeSlot: '10:00',
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(noConsent.status, 422);
  const noConsentData = await noConsent.json();
  assert.equal(noConsentData.error, 'rgpd_consent_required');

  // acceptedPrivacy: false on walkin -> 422
  const falseConsent = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'walkin',
        clientName: 'Rechaza Privacidad',
        clientPhone: '611111333',
        rgpdConsent: { acceptedPrivacy: false, acceptedWhatsapp: true },
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(falseConsent.status, 422);

  // Valid consent stores rgpdConsent on saved appointment
  const okBooking = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Valeria Consent',
        clientPhone: '638877945',
        serviceId: 'cn4',
        date: '2026-11-23',
        timeSlot: '10:00',
        rgpdConsent: { acceptedPrivacy: true, acceptedWhatsapp: true, policyVersion: '2026.1' },
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(okBooking.status, 201);
  const okData = await okBooking.json();
  assert.equal(okData.appointment.rgpdConsent.acceptedPrivacy, true);
  assert.equal(okData.appointment.rgpdConsent.acceptedWhatsapp, true);
  assert.equal(okData.appointment.rgpdConsent.policyVersion, '2026.1');
});

await test('13. Anti Brute-Force PIN Rate Limiting (5 fails -> 429 + Retry-After 900s, valid PIN resets counter)', async () => {
  resetMemoryStore();
  // First 2 failures from IP A, then valid PIN resets counter
  for (let i = 0; i < 2; i++) {
    const r = await syncHandler(
      new Request('http://localhost/api/shops/campodonico-nails/sync', {
        headers: { 'x-shop-pin': '9999', 'x-forwarded-for': '198.51.100.10' },
      }),
      { params: { shopSlug: 'campodonico-nails' } }
    );
    assert.equal(r.status, 401);
  }
  const okReset = await syncHandler(
    new Request('http://localhost/api/shops/campodonico-nails/sync', {
      headers: { 'x-shop-pin': '2023', 'x-forwarded-for': '198.51.100.10' },
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(okReset.status, 200);

  // Now 4 failed attempts from IP B -> 401; 5th -> 429 lockout
  for (let i = 1; i <= 4; i++) {
    const r = await syncHandler(
      new Request('http://localhost/api/shops/campodonico-nails/sync', {
        headers: { 'x-shop-pin': '0000', 'x-forwarded-for': '203.0.113.55' },
      }),
      { params: { shopSlug: 'campodonico-nails' } }
    );
    assert.equal(r.status, 401, `Attempt ${i} should return 401`);
  }
  const fifth = await syncHandler(
    new Request('http://localhost/api/shops/campodonico-nails/sync', {
      headers: { 'x-shop-pin': '0000', 'x-forwarded-for': '203.0.113.55' },
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(fifth.status, 429);
  assert.equal(fifth.headers.get('Retry-After'), '900');
  const fifthBody = await fifth.json();
  assert.equal(fifthBody.error, 'too_many_attempts');
  assert.ok(fifthBody.retryAfterSeconds >= 890);

  // Even a valid PIN from the locked IP stays blocked with 429 during the 15-min window
  const blockedValid = await syncHandler(
    new Request('http://localhost/api/shops/campodonico-nails/sync', {
      headers: { 'x-shop-pin': '2023', 'x-forwarded-for': '203.0.113.55' },
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(blockedValid.status, 429);

  // Audit log recorded pin_lockout with zero plaintext PINs
  const audit = await getAuditLog('campodonico-nails');
  const lockoutEvent = audit.find((e) => e.action === 'pin_lockout');
  assert.ok(lockoutEvent, 'Expected pin_lockout in audit log');
  assert.ok(!JSON.stringify(audit).includes('2023'), 'Plaintext PIN must NEVER appear in audit log');

  // Regression: after 15-min lockout expires (blockedUntil <= now), 1 wrong PIN returns 401 with 4 remaining attempts (NOT immediate 429 re-lockout)
  const postExpiryReq = new Request('http://localhost/api/shops/campodonico-nails/sync', {
    headers: { 'x-shop-pin': '0000', 'x-forwarded-for': '203.0.113.55' },
  });
  const ipHash = hashClientIp(postExpiryReq);
  await setRateLimitState('campodonico-nails', ipHash, {
    attempts: 5,
    blockedUntil: Date.now() - 1000,
    updatedAt: Date.now() - 901000,
  });
  const postExpiryRes = await syncHandler(postExpiryReq, { params: { shopSlug: 'campodonico-nails' } });
  assert.equal(postExpiryRes.status, 401);
  const postExpiryData = await postExpiryRes.json();
  assert.equal(postExpiryData.remainingAttempts, 4);
});

await test('13b. SyncEngine prompts auth on empty PIN without hammering /sync & replayOutbox preserves items on 429', async () => {
  const map = new Map();
  const storage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };

  let calls = 0;
  const eng = new SyncEngine({
    shopSlug: 'campodonico-nails',
    pin: '',
    storage,
    fetch: async () => {
      calls++;
      return { ok: false, status: 401 };
    },
  });
  let authRequired = false;
  eng.on('auth', (v) => { authRequired = v; });
  await eng.forceSync();
  assert.equal(calls, 0);
  assert.equal(authRequired, true);
  assert.equal(eng.authPaused, true);
  eng.destroy();

  enqueueOutboxAction('campodonico-nails', 'record_sale', { sale: { id: 's1' } }, storage);
  enqueueOutboxAction('campodonico-nails', 'record_sale', { sale: { id: 's2' } }, storage);
  let replayCalls = 0;
  const replay = await replayOutbox('campodonico-nails', '2023', {
    storage,
    fetch: async () => {
      replayCalls++;
      return { ok: false, status: 429 };
    },
  });
  assert.equal(replayCalls, 1);
  assert.equal(replay.remaining, 2);
  assert.equal(replay.dropped, 0);
  assert.equal(getOutbox('campodonico-nails', storage).length, 2);
});

await test('14. RGPD Audit Log & Cloud Sync for Internal Cash (dailySales + record_sale + mergeSyncedSales)', async () => {
  resetMemoryStore();
  // Upsert client, delete client, update schedule, record sale
  await syncHandler(
    new Request('http://localhost/api/shops/campodonico-nails/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({
        action: 'upsert_client',
        payload: { client: { id: 'c-rgpd-1', name: 'María RGPD', consent: { signed: true } } },
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  await syncHandler(
    new Request('http://localhost/api/shops/campodonico-nails/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'delete_client', payload: { clientId: 'c-rgpd-1' } }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  const saleRes = await syncHandler(
    new Request('http://localhost/api/shops/campodonico-nails/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({
        action: 'record_sale',
        payload: { sale: { id: 'sale-cloud-1', clientName: 'Valeria', amount: 45, method: 'tarjeta', timestamp: 1763500001000 } },
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(saleRes.status, 200);

  const getRes = await syncHandler(
    new Request('http://localhost/api/shops/campodonico-nails/sync', {
      headers: { 'x-shop-pin': '2023' },
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  const getData = await getRes.json();
  assert.ok(Array.isArray(getData.dailySales));
  assert.equal(getData.dailySales.length, 1);
  assert.equal(getData.dailySales[0].id, 'sale-cloud-1');

  const mergedSales = mergeSyncedSales(getData.dailySales, [
    { id: 'sale-local-1', amount: 30, timestamp: 1763500002000 },
  ]);
  assert.equal(mergedSales.length, 2);
  assert.equal(mergedSales[0].id, 'sale-local-1');

  const audit = await getAuditLog('campodonico-nails');
  assert.ok(audit.some((e) => e.action === 'upsert_client'));
  assert.ok(audit.some((e) => e.action === 'delete_client'));
});

await test('15. Block 1 UI Legal & Security Compliance Audit (RGPD, ARSOPOL, VeriFactu, Clean URLs, Legal Hub)', () => {
  const pubBooking = fs.readFileSync(path.join(rootDir, 'src/pages/PublicBookingView.jsx'), 'utf8');
  const rgpdModal = fs.readFileSync(path.join(rootDir, 'src/components/RGPDConsentModal.jsx'), 'utf8');
  const profile = fs.readFileSync(path.join(rootDir, 'src/pages/ClientProfile.jsx'), 'utf8');
  const dashboard = fs.readFileSync(path.join(rootDir, 'src/pages/Dashboard.jsx'), 'utf8');
  const legalModal = fs.readFileSync(path.join(rootDir, 'src/components/LegalComplianceModal.jsx'), 'utf8');
  const superAdmin = fs.readFileSync(path.join(rootDir, 'src/pages/SuperAdminView.jsx'), 'utf8');
  const sigPad = fs.readFileSync(path.join(rootDir, 'src/components/SignaturePad.jsx'), 'utf8');
  const shopCtx = fs.readFileSync(path.join(rootDir, 'src/context/ShopContext.jsx'), 'utf8');

  assert.ok(pubBooking.includes('Art. 13 RGPD'));
  assert.ok(pubBooking.includes('useState(false)'));
  assert.ok(pubBooking.includes('publicOnly={true}'));
  assert.ok(rgpdModal.includes('healthAndFile: false'));
  assert.ok(rgpdModal.includes('internalPhotos: false'));
  assert.ok(rgpdModal.includes('photosMarketing: false'));
  assert.ok(rgpdModal.includes('whatsappReminders: false'));
  assert.ok(sigPad.includes('lastEmittedRef'));
  assert.ok(shopCtx.includes("params.delete('pin')"));
  assert.ok(profile.includes('Privacidad &amp; Derechos ARSOPOL'));
  assert.ok(profile.includes('-datos-rgpd.json'));
  assert.ok(profile.includes('Revocar permisos opcionales'));
  assert.ok(profile.includes('Derecho de Supresión'));
  assert.ok(dashboard.includes('No válido como ticket fiscal ni factura (VeriFactu)'));
  assert.ok(legalModal.includes('DPA-Art28-'));
  assert.ok(!superAdmin.includes('&pin='), 'SuperAdminView must NEVER put &pin= into panel URLs');
});

await test('16. Repeat Booking Without QR: ICS Calendar Export, Local Client Recall & WhatsApp Rebooking Links', () => {
  const portalUrl = buildCustomerPortalUrl('https://lumina-beauty-gary.netlify.app', 'campodonico-nails');
  assert.equal(portalUrl, 'https://lumina-beauty-gary.netlify.app/r/campodonico-nails');

  const ics = buildAppointmentIcsContent({
    title: 'Relleno acrílico · CM Salón D’ Campodónico',
    description: 'Especialista: Camila',
    location: 'Arrecife, Lanzarote',
    date: '2026-12-15',
    timeSlot: '11:30',
    durationMinutes: 90,
    bookingUrl: portalUrl,
  });
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('DTSTART:20261215T113000'));
  assert.ok(ics.includes('DTEND:20261215T130000'));
  assert.ok(ics.includes(`URL:${portalUrl}`));
  assert.ok(ics.includes('END:VCALENDAR'));

  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  savePublicClientProfile('campodonico-nails', { clientName: 'Lucía Martín', clientPhone: '638877945' }, mockStorage);
  const loaded = loadSavedPublicClientProfile('campodonico-nails', mockStorage);
  assert.equal(loaded.clientName, 'Lucía Martín');
  assert.equal(loaded.clientPhone, '638877945');
  clearPublicClientProfile('campodonico-nails', mockStorage);
  assert.equal(loadSavedPublicClientProfile('campodonico-nails', mockStorage), null);

  const pubBooking = fs.readFileSync(path.join(rootDir, 'src/pages/PublicBookingView.jsx'), 'utf8');
  const clientCtx = fs.readFileSync(path.join(rootDir, 'src/context/ClientContext.jsx'), 'utf8');
  const dashboard = fs.readFileSync(path.join(rootDir, 'src/pages/Dashboard.jsx'), 'utf8');
  assert.ok(pubBooking.includes('repeat-booking-kit'));
  assert.ok(pubBooking.includes('download-ics-btn'));
  assert.ok(pubBooking.includes('download-vcard-btn'));
  assert.ok(pubBooking.includes('booking-stepper'));
  assert.ok(pubBooking.includes('returning-client-banner'));
  assert.ok(clientCtx.includes('buildCustomerPortalUrl'));
  assert.ok(dashboard.includes('buildCustomerPortalUrl'));

  const vcard = buildSalonVCardContent({
    name: 'CM Salón D’ Campodónico',
    phone: '638 877 945',
    address: 'Arrecife, Lanzarote',
    bookingUrl: portalUrl,
  });
  assert.ok(vcard.includes('BEGIN:VCARD'));
  assert.ok(vcard.includes(`URL:${portalUrl}`));
  assert.ok(vcard.includes('END:VCARD'));

  const autoReply = buildWhatsAppAutoReplyTemplate('CM Salón', portalUrl);
  assert.ok(autoReply.includes(portalUrl));

  // Multi-Theme Engine verification
  assert.equal(BEAUTY_THEMES.length, 5);
  assert.equal(normalizeBeautyThemeId('botanical-sage'), 'botanical-sage');
  assert.equal(normalizeBeautyThemeId('obsidian-glam'), 'obsidian-glam');
  assert.equal(normalizeBeautyThemeId('unknown-theme'), 'silk-rose');
  const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
  assert.ok(css.includes('html[data-theme="obsidian-glam"]'));
  assert.ok(css.includes('html[data-theme="botanical-sage"]'));
});

await test('18. Audit V2 Parity: GET /public-state includes themeId & propagates custom themeId', async () => {
  resetMemoryStore();
  const res1 = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/public-state?date=2026-12-03'),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(res1.status, 200);
  const d1 = await res1.json();
  assert.equal(d1.shop.themeId, 'silk-rose');

  const upd = await syncHandler(
    new Request('http://localhost/api/shops/campodonico-nails/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'update_shop_schedule', payload: { themeId: 'botanical-sage' } }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(upd.status, 200);

  const res2 = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/public-state?date=2026-12-03'),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  const d2 = await res2.json();
  assert.equal(d2.shop.themeId, 'botanical-sage');
});

await test('19. Audit V2 Parity: isWalkInOnly No-Show 403 block on appointments while allowing walk-ins', async () => {
  resetMemoryStore();
  await setShopClients('campodonico-nails', [
    { id: 'c-ns-1', name: 'Plantón Test', phone: '699222333', isWalkInOnly: true, noShowCount: 2 },
  ]);

  const blocked = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Plantón Test',
        clientPhone: '+34 699 222 333',
        barberId: 'nails-master',
        serviceId: 'cn3',
        date: '2026-12-03',
        timeSlot: '11:00',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(blocked.status, 403);
  const blockedData = await blocked.json();
  assert.equal(blockedData.error, 'walkin_only_client');

  const walkOk = await bookingHandler(
    new Request('http://localhost/api/shops/campodonico-nails/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'walkin',
        clientName: 'Plantón Test',
        clientPhone: '699222333',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: 'campodonico-nails' } }
  );
  assert.equal(walkOk.status, 201);
});

await test('20. Audit V2 Parity: mergeSyncedClients preserves fresh local photos & getClientPortrait fallback chain', () => {
  const now = Date.now();
  const merged = mergeSyncedClients(
    [{ id: 'c1', name: 'Valeria', avatar: '', updatedAt: now - 60000, treatments: [] }],
    [
      {
        id: 'c1',
        name: 'Valeria',
        avatar: 'data:image/jpeg;base64,NEWPORTRAIT',
        updatedAt: now - 1000,
        treatments: [{ id: 't1', afterPhoto: 'data:image/jpeg;base64,AFTER1' }],
      },
      { id: 'c-new', name: 'Nueva Local', avatar: '', updatedAt: now - 500, treatments: [] },
    ],
    [],
    [],
    now
  );
  assert.ok(merged.some((c) => c.id === 'c-new'));
  const c1 = merged.find((c) => c.id === 'c1');
  assert.equal(c1.avatar, 'data:image/jpeg;base64,NEWPORTRAIT');
  assert.equal(c1.treatments.length, 1);

  assert.equal(getClientPortrait({ avatar: 'a.jpg', photo: 'b.jpg' }), 'a.jpg');
  assert.equal(getClientPortrait({ avatar: '', photo: 'b.jpg' }), 'b.jpg');
  assert.equal(getClientPortrait({ avatar: '', treatments: [{ afterPhoto: 'after.jpg' }] }), 'after.jpg');
  assert.equal(getClientPortrait({ avatar: '', treatments: [{ beforePhoto: 'before.jpg' }] }), 'before.jpg');
  assert.equal(getClientPortrait({ avatar: '', treatments: [] }), '');
});

await test('21. Persistence: update_shop_schedule saves hours, edited prices & new service across /sync, /public-state & /booking', async () => {
  resetMemoryStore();
  const slug = 'campodonico-nails';
  const initial = await getShopConfig(slug);
  const editedServices = [
    ...initial.services.slice(0, 2).map((s, idx) => (idx === 0 ? { ...s, price: 47, durationMinutes: 60 } : s)),
    { id: 'nails-custom-test', name: 'Nivelación Gel Premium', price: 39, durationMinutes: 45 },
  ];

  const upd = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({
        action: 'update_shop_schedule',
        payload: {
          schedule: {
            workDays: [1, 2, 3, 4, 5],
            startHour: 9,
            endHour: 21,
            slotMinutes: 45,
            hoursByDay: {
              1: { openTime: '09:00', closeTime: '21:00' },
              2: { openTime: '10:00', closeTime: '20:00' },
              3: { openTime: '10:00', closeTime: '19:00' },
              4: { openTime: '10:00', closeTime: '19:00' },
              5: { openTime: '10:00', closeTime: '19:00' },
            },
          },
          services: editedServices,
        },
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(upd.status, 200);

  const syncRes = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync?pin=2023`),
    { params: { shopSlug: slug } }
  );
  assert.equal(syncRes.status, 200);
  const syncData = await syncRes.json();
  assert.deepEqual(syncData.config.schedule.workDays, [1, 2, 3, 4, 5]);
  assert.equal(syncData.config.schedule.startHour, 9);
  assert.equal(syncData.config.schedule.endHour, 21);
  assert.equal(syncData.config.schedule.slotMinutes, 45);
  assert.equal(syncData.config.services[0].price, 47);
  assert.ok(syncData.config.services.some((s) => s.id === 'nails-custom-test' && s.price === 39));

  // Public portal on newly closed Saturday (2026-12-05 -> dow 6)
  const pubSat = await bookingHandler(
    new Request(`http://localhost/api/shops/${slug}/public-state?date=2026-12-05`),
    { params: { shopSlug: slug } }
  );
  assert.equal(pubSat.status, 200);
  const pubSatData = await pubSat.json();
  assert.equal(pubSatData.closedOnDate, true);
  assert.ok(pubSatData.shop.updatedAt > 0);
  assert.ok(pubSatData.shop.services.some((s) => s.id === 'nails-custom-test' && s.price === 39));

  const satBook = await bookingHandler(
    new Request(`http://localhost/api/shops/${slug}/booking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Sábado Cerrado',
        clientPhone: '611223344',
        barberId: initial.barbers[0].id,
        serviceId: 'nails-custom-test',
        date: '2026-12-05',
        timeSlot: '11:00',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(satBook.status, 400);
  assert.equal((await satBook.json()).error, 'shop_closed_on_date');

  const monBook = await bookingHandler(
    new Request(`http://localhost/api/shops/${slug}/booking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Clienta Lunes Temprano',
        clientPhone: '688990011',
        barberId: initial.barbers[0].id,
        serviceId: 'nails-custom-test',
        serviceName: 'Nivelación Gel Premium',
        durationMinutes: 45,
        date: '2026-12-07',
        timeSlot: '09:00',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(monBook.status, 201);
});

await test('22. Persistence: upsert_client + edit + delete_client persist in Blobs, replayOutbox skips when !pin, & deterministic QR ID', async () => {
  resetMemoryStore();
  const slug = 'campodonico-nails';
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  enqueueOutboxAction(slug, 'update_shop_schedule', { themeId: 'rose-obsidian' }, mockStorage);
  let fetchCount = 0;
  const replayNoPin = await replayOutbox(slug, '', {
    storage: mockStorage,
    fetch: async () => {
      fetchCount++;
      return new Response('{}', { status: 401 });
    },
  });
  assert.equal(replayNoPin.processed, 0);
  assert.equal(replayNoPin.remaining, 1);
  assert.equal(fetchCount, 0);

  const cUp1 = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({
        action: 'upsert_client',
        payload: { client: { id: 'c-beauty-1', name: 'Sofía Inicial', phone: '633112233', photo: 'data:image/jpeg;base64,XYZ' } },
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(cUp1.status, 200);

  const cUp2 = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({
        action: 'upsert_client',
        payload: { client: { id: 'c-beauty-1', name: 'Sofía VIP Editada', phone: '633112233', photo: 'data:image/jpeg;base64,XYZ' } },
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(cUp2.status, 200);

  const get1 = await (
    await syncHandler(new Request(`http://localhost/api/shops/${slug}/sync?pin=2023`), { params: { shopSlug: slug } })
  ).json();
  assert.equal(get1.clients.find((c) => c.id === 'c-beauty-1')?.name, 'Sofía VIP Editada');

  const cDel = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'delete_client', payload: { clientId: 'c-beauty-1' } }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(cDel.status, 200);

  const get2 = await (
    await syncHandler(new Request(`http://localhost/api/shops/${slug}/sync?pin=2023`), { params: { shopSlug: slug } })
  ).json();
  assert.equal(get2.clients.some((c) => c.id === 'c-beauty-1'), false);

  const cfg = await getShopConfig(slug);
  const bookQr = await bookingHandler(
    new Request(`http://localhost/api/shops/${slug}/booking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Elena QR Única',
        clientPhone: '677001122',
        barberId: cfg.barbers[0].id,
        serviceId: cfg.services[0].id,
        date: '2026-12-03',
        timeSlot: '11:00',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(bookQr.status, 201);
  const qrAptId = (await bookQr.json()).appointment.id;
  const appQr = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'approve', payload: { appointmentId: qrAptId } }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(appQr.status, 200);
  const appQrData = await appQr.json();
  assert.equal(appQrData.matchedClient.id, `c-qr-${qrAptId}`);
});

await test('23. Autocomplete matchClientsByQuery & Team management (add, pause specialist across /sync, /public-state & /booking)', async () => {
  resetMemoryStore();
  const slug = 'campodonico-nails';
  const clientsSample = [
    { id: 'c1', name: 'Sofía Medina', phone: '+34 611 999 000' },
    { id: 'c2', name: 'Valeria Betancor', phone: '638877945' },
  ];
  assert.deepEqual(matchClientsByQuery('sofia', clientsSample).map((c) => c.id), ['c1']);
  assert.deepEqual(matchClientsByQuery('638877', clientsSample).map((c) => c.id), ['c2']);
  assert.deepEqual(matchClientsByQuery('s', clientsSample), []);

  const upd = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({
        action: 'update_shop_schedule',
        payload: {
          barbers: [
            { id: 'nails-1', name: 'Claudia', role: 'Nail Artist', specialty: 'Acrílicas', available: false },
            { id: 'sp-lucia', name: 'Lucía Nail Artist', role: 'Nivelación', specialty: 'Nivelación', available: true },
          ],
        },
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(upd.status, 200);

  const privSync = await (
    await syncHandler(new Request(`http://localhost/api/shops/${slug}/sync?pin=2023`), { params: { shopSlug: slug } })
  ).json();
  assert.equal(privSync.config.barbers.length, 2);
  assert.deepEqual(getActiveBarbers(privSync.config).map((b) => b.id), ['sp-lucia']);

  const pub = await (
    await bookingHandler(
      new Request(`http://localhost/api/shops/${slug}/public-state?date=2026-12-03`),
      { params: { shopSlug: slug } }
    )
  ).json();
  assert.deepEqual(pub.shop.barbers.map((b) => b.id), ['sp-lucia']);
});

await test('24. Zero hardcoded Super-Admin keys in lumina-beauty/src/ and App.jsx includes /entrar', async () => {
  const srcRoot = path.resolve(__dirname, '../src');
  const stack = [srcRoot];
  const banned = ['lumina-beauty-admin-2026', 'lumina-superadmin-2026', 'kutz-superadmin-2026', 'kutz-super-admin-2026'];
  while (stack.length > 0) {
    const dir = stack.pop();
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) stack.push(full);
      else if (/\.(js|jsx)$/.test(ent.name)) {
        const content = fs.readFileSync(full, 'utf8');
        for (const key of banned) {
          assert.equal(content.includes(key), false, `Found hardcoded key ${key} in ${full}`);
        }
      }
    }
  }
  const appText = fs.readFileSync(path.join(srcRoot, 'App.jsx'), 'utf8');
  assert.equal(appText.includes('/entrar'), true);
});

await test('25. Production admin.js requires ADMIN_SECRET (503/401/429) and hides PINs', async () => {
  resetMemoryStore();
  const prevCtx = process.env.CONTEXT;
  const prevSecret = process.env.ADMIN_SECRET;
  try {
    process.env.CONTEXT = 'production';
    delete process.env.ADMIN_SECRET;

    const r503 = await adminHandler(
      new Request('http://localhost/api/admin/shops', {
        headers: { 'x-admin-key': 'lumina-beauty-admin-2026', 'x-forwarded-for': '203.0.113.50' },
      })
    );
    assert.equal(r503.status, 503);

    process.env.ADMIN_SECRET = 'lumina_prod_secret_check_123';
    for (let i = 0; i < 5; i++) {
      const res = await adminHandler(
        new Request('http://localhost/api/admin/shops', {
          headers: { 'x-admin-key': 'lumina-beauty-admin-2026', 'x-forwarded-for': '203.0.113.50' },
        })
      );
      assert.equal(res.status, i === 4 ? 429 : 401);
    }

    const r200 = await adminHandler(
      new Request('http://localhost/api/admin/shops', {
        headers: { 'x-admin-key': 'lumina_prod_secret_check_123', 'x-forwarded-for': '203.0.113.51' },
      })
    );
    assert.equal(r200.status, 200);
    const body = await r200.json();
    assert.equal(body.shops[0].pin, undefined);
    assert.equal(body.shops[0].hasPin, true);
  } finally {
    if (prevCtx === undefined) delete process.env.CONTEXT;
    else process.env.CONTEXT = prevCtx;
    if (prevSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = prevSecret;
  }
});

await test('26. Owner PIN verification, independent ownerPin separation & 429 lockout', async () => {
  resetMemoryStore();
  const slug = 'campodonico-nails';
  await getShopConfig(slug);

  const defOk = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023', 'x-forwarded-for': '198.51.100.20' },
      body: JSON.stringify({ action: 'verify_owner_pin', payload: { ownerPin: '2023' } }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(defOk.status, 200);

  const setNew = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023', 'x-forwarded-for': '198.51.100.20' },
      body: JSON.stringify({ action: 'update_owner_pin', payload: { currentOwnerPin: '2023', newOwnerPin: '7744' } }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(setNew.status, 200);

  const staffDenied = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023', 'x-forwarded-for': '198.51.100.21' },
      body: JSON.stringify({ action: 'verify_owner_pin', payload: { ownerPin: '2023' } }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(staffDenied.status, 401);

  const newOk = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023', 'x-forwarded-for': '198.51.100.21' },
      body: JSON.stringify({ action: 'verify_owner_pin', payload: { ownerPin: '7744' } }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(newOk.status, 200);
});

await test('27. Base64 photo offload -> private signed /media/:id?sig=... (200/403) + RGPD Art. 17 erasure (404)', async () => {
  resetMemoryStore();
  const slug = 'campodonico-nails';
  await getShopConfig(slug);
  const pngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

  const up = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({
        action: 'upsert_client',
        payload: { client: { id: 'c-media-1', name: 'Elena Media', phone: '611223344', photo: `data:image/png;base64,${pngB64}` } },
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(up.status, 200);
  const upData = await up.json();
  const signedUrl = upData.client.photo;
  assert.equal(signedUrl.startsWith(`/api/shops/${slug}/media/`), true);

  const mOk = await syncHandler(new Request(`http://localhost${signedUrl}`), {});
  assert.equal(mOk.status, 200);
  assert.equal(mOk.headers.get('content-type'), 'image/png');

  const mBad = await syncHandler(new Request(`http://localhost${signedUrl.replace(/sig=[a-f0-9]+/i, 'sig=0000')}`), {});
  assert.equal(mBad.status, 403);

  await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'delete_client', payload: { clientId: 'c-media-1' } }),
    }),
    { params: { shopSlug: slug } }
  );
  const mGone = await syncHandler(new Request(`http://localhost${signedUrl}`), {});
  assert.equal(mGone.status, 404);
});

await test('28. GET /sync ETag 304 Not Modified & cache invalidation after mutation', async () => {
  resetMemoryStore();
  const slug = 'campodonico-nails';
  await getShopConfig(slug);

  await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'upsert_client', payload: { client: { id: 'c-e-1', name: 'ETag', phone: '699112233' } } }),
    }),
    { params: { shopSlug: slug } }
  );

  const r1 = await syncHandler(new Request(`http://localhost/api/shops/${slug}/sync?pin=2023`), { params: { shopSlug: slug } });
  assert.equal(r1.status, 200);
  const etag1 = r1.headers.get('etag');
  assert.equal(Boolean(etag1), true);

  const r304 = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync?pin=2023`, { headers: { 'If-None-Match': etag1 } }),
    { params: { shopSlug: slug } }
  );
  assert.equal(r304.status, 304);

  await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'record_sale', payload: { sale: { id: 's-e-1', amount: 35, method: 'tarjeta' } } }),
    }),
    { params: { shopSlug: slug } }
  );
  const r2 = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync?pin=2023`, { headers: { 'If-None-Match': etag1 } }),
    { params: { shopSlug: slug } }
  );
  assert.equal(r2.status, 200);
  assert.notEqual(r2.headers.get('etag'), etag1);
});

await test('29. Automatic daily cloud backups + Owner PIN guard + restore_backup', async () => {
  resetMemoryStore();
  const slug = 'campodonico-nails';
  await getShopConfig(slug);

  await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'upsert_client', payload: { client: { id: 'c-bk-b1', name: 'Clienta Backup', phone: '655889900' } } }),
    }),
    { params: { shopSlug: slug } }
  );

  const listDeny = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'list_backups', payload: { ownerPin: '0000' } }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(listDeny.status, 401);

  const listOk = await (
    await syncHandler(
      new Request(`http://localhost/api/shops/${slug}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
        body: JSON.stringify({ action: 'list_backups', payload: { ownerPin: '2023' } }),
      }),
      { params: { shopSlug: slug } }
    )
  ).json();
  assert.equal(listOk.backups.length >= 1, true);
  const dateKey = listOk.backups[0].date;

  await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'delete_client', payload: { clientId: 'c-bk-b1' } }),
    }),
    { params: { shopSlug: slug } }
  );

  const rest = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'restore_backup', payload: { ownerPin: '2023', date: dateKey } }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(rest.status, 200);

  const after = await (
    await syncHandler(new Request(`http://localhost/api/shops/${slug}/sync?pin=2023`), { params: { shopSlug: slug } })
  ).json();
  assert.equal(after.clients.some((c) => c.id === 'c-bk-b1'), true);
});

await test('30. Estudio Marketing 9:16 templates, vertical separation (ZERO nails in peluqueria), RGPD consent & clean /r/ URLs', async () => {
  assert.deepEqual(
    MARKETING_TEMPLATES.map((t) => t.id),
    ['before_after', 'bono_promo', 'free_slot']
  );
  assert.deepEqual(getCanvasDimensions('story'), { width: 1080, height: 1920 });
  assert.deepEqual(getCanvasDimensions('post'), { width: 1080, height: 1080 });

  // Vertical purity: peluqueria presets must contain ZERO nails/manicura/pedicura terms
  const peluPresets = getBeautyMarketingPresets('peluqueria');
  const peluText = JSON.stringify(peluPresets).toLowerCase();
  assert.equal(/manicura|pedicura|acrílic|soft gel|uñas/.test(peluText), false, 'Peluqueria marketing presets must not mention nails');

  const nailsPresets = getBeautyMarketingPresets('nails');
  assert.equal(nailsPresets.bonoPresets.length >= 3, true);

  const shop = { slug: 'campodonico-nails', name: "CM Salón D' Campodónico", pin: '2023', instagramSalon: 'campodonico.nails' };
  for (const tpl of ['before_after', 'bono_promo', 'free_slot']) {
    const caption = buildMarketingCaption({
      templateId: tpl,
      shop,
      shopSlug: 'campodonico-nails',
      origin: 'https://lumina-beauty-gary.netlify.app',
      vertical: 'nails',
      data: { title: 'Bono 4 Manicuras Spa', price: '90€', slotLabel: 'HOY · 17:30' },
    });
    assert.equal(caption.includes('https://lumina-beauty-gary.netlify.app/r/campodonico-nails'), true);
    assert.equal(caption.includes('?shop='), false);
    assert.equal(caption.includes('2023'), false);
  }

  const consented = getClientMarketingPhotos(
    {
      id: 'n-1',
      rgpdConsent: { photosMarketing: true },
      treatments: [{ service: 'Manicura Rusa', beforePhoto: 'data:image/png;base64,AAA', afterPhoto: 'data:image/png;base64,BBB' }],
    },
    'nails'
  );
  assert.equal(consented.hasMarketingConsent, true);
  assert.equal(consented.afterUrl, 'data:image/png;base64,BBB');
  assert.equal(buildMarketingFilename('bono_promo', 'story', 'campodonico-nails'), 'campodonico-nails-bono_promo-9x16.png');
  assert.equal(
    buildPromoBookingLink('campodonico-nails', 'promo-oil', 'https://lumina-beauty-gary.netlify.app'),
    'https://lumina-beauty-gary.netlify.app/r/campodonico-nails?promo=promo-oil'
  );
  const defaultEngine = new SyncEngine({ shopSlug: 'campodonico-nails' });
  assert.equal(defaultEngine.pollIntervalMs, 60000);
});

await test('31. Marketing Promos with photo offload to signed Blobs, expose in /public-state & clean up on removal', async () => {
  resetMemoryStore();
  const slug = 'campodonico-nails';
  await getShopConfig(slug);
  const SAMPLE_PNG =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

  const pubRes = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({
        action: 'update_shop_schedule',
        payload: {
          marketingPromos: [
            {
              id: 'promo-spa-1',
              title: 'Aceite Cutículas + Manicura Spa',
              price: '42€',
              detail: 'Edición limitada del atelier',
              imageUrl: `data:image/png;base64,${SAMPLE_PNG}`,
              active: true,
            },
          ],
        },
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(pubRes.status, 200);
  const pubData = await pubRes.json();
  const savedPromo = pubData.config.marketingPromos[0];
  assert.equal(savedPromo.imageUrl.startsWith(`/api/shops/${slug}/media/`), true);

  const imgOk = await syncHandler(new Request(`http://localhost${savedPromo.imageUrl}`), {});
  assert.equal(imgOk.status, 200);

  const pubState = await (
    await bookingHandler(new Request(`http://localhost/api/shops/${slug}/public-state`), { params: { shopSlug: slug } })
  ).json();
  assert.equal(pubState.shop.marketingPromos.length, 1);
  assert.equal(pubState.shop.marketingPromos[0].title, 'Aceite Cutículas + Manicura Spa');

  await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'update_shop_schedule', payload: { marketingPromos: [] } }),
    }),
    { params: { shopSlug: slug } }
  );
  const imgGone = await syncHandler(new Request(`http://localhost${savedPromo.imageUrl}`), {});
  assert.equal(imgGone.status, 404);
});

await test('32. Deduplicates clients by normalized 9-digit phone across upsert_client, merge, and approves', async () => {
  resetMemoryStore();
  const slug = 'campodonico-nails';
  await getShopConfig(slug);
  await setShopClients(slug, [
    {
      id: 'c-beauty-orig',
      name: 'Lucía Matriculada',
      phone: '+34 622 333 444',
      treatment: 'Manicura Rusa',
      bonos: [{ id: 'b-nails', title: 'Bono 4 Rellenos', total: 4, used: 1 }],
      treatments: [{ id: 'tb-1', name: 'Manicura Rusa', timestamp: 1700000000000, formula: 'Milky White' }],
    },
  ]);

  const upsertRes = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({
        action: 'upsert_client',
        payload: {
          client: {
            id: 'c-temp-dup',
            name: 'Lucía',
            phone: '622-333-444',
            treatments: [{ id: 'tb-2', name: 'Pedicura Spa', timestamp: 1700001000000, formula: 'Coral' }],
          },
        },
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(upsertRes.status, 200);
  const upsertData = await upsertRes.json();
  assert.equal(upsertData.merged, true);
  assert.equal(upsertData.client.id, 'c-beauty-orig');
  assert.equal(upsertData.client.bonos.length, 1);
  assert.equal(upsertData.client.treatments.length, 2);
  assert.equal((await getShopClients(slug)).length, 1);

  const collapsed = dedupeClientsByPhone([
    { id: 'c-beauty-orig', name: 'Lucía Matriculada', phone: '622 333 444', treatments: [{ id: 't1', timestamp: 1 }] },
    { id: 'c-qr-dup', name: 'Lucía', phone: '+34622333444', treatments: [{ id: 't2', timestamp: 2 }] },
  ]);
  assert.equal(collapsed.length, 1);
  assert.equal(collapsed[0].id, 'c-beauty-orig');

  const mergedSync = mergeSyncedClients(collapsed, [
    { id: 'c-local-dup', name: 'Lucía', phone: '622333444', updatedAt: Date.now() },
  ]);
  assert.equal(mergedSync.length, 1);

  const { list: afterUpsert } = upsertClientInList(collapsed, { id: 'c-extra', name: 'Lucía', phone: '622 333 444' });
  assert.equal(afterUpsert.length, 1);

  const bookRes = await bookingHandler(
    new Request(`http://localhost/api/shops/${slug}/booking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Lucía Matriculada',
        clientPhone: '622333444',
        date: '2026-12-21',
        timeSlot: '10:00',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(bookRes.status, 201);
  const bookData = await bookRes.json();

  const approveRes = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'approve', payload: { appointmentId: bookData.bookingId } }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(approveRes.status, 200);
  const approveData = await approveRes.json();
  assert.equal(approveData.matchedClient.id, 'c-beauty-orig');
  assert.equal((await getShopClients(slug)).length, 1);
});

await test('33. RGPD-safe /client-status recognizes phone with zero PII and links phone-only returning booking', async () => {
  resetMemoryStore();
  const slug = 'campodonico-nails';
  await getShopConfig(slug);
  await setShopClients(slug, [
    {
      id: 'c-vip-beauty',
      name: 'Valeria Secreta',
      phone: '655 777 888',
      bonos: [{ id: 'b-2', title: 'Bono Spa', total: 5, used: 2 }],
    },
  ]);

  const checkKnown = await checkPublicClientPhoneStatus(
    slug,
    '+34 655 777 888',
    (url, init) => bookingHandler(new Request(`http://localhost${url}`, init), { params: { shopSlug: slug } })
  );
  assert.equal(checkKnown.recognized, true);
  assert.equal(checkKnown.hasActiveBono, true);

  const rawText = await (
    await bookingHandler(
      new Request(`http://localhost/api/shops/${slug}/client-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '655777888' }),
      }),
      { params: { shopSlug: slug } }
    )
  ).text();
  assert.equal(rawText.includes('Valeria'), false);
  assert.equal(rawText.includes('c-vip-beauty'), false);

  const fastBook = await bookingHandler(
    new Request(`http://localhost/api/shops/${slug}/booking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: '',
        clientPhone: '655 777 888',
        date: '2026-12-21',
        timeSlot: '11:00',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(fastBook.status, 201);
  const fastText = await fastBook.text();
  assert.equal(fastText.includes('Valeria Secreta'), false);
  assert.equal(fastText.includes('c-vip-beauty'), false);

  const syncData = await (
    await syncHandler(
      new Request(`http://localhost/api/shops/${slug}/sync`, { headers: { 'x-shop-pin': '2023' } }),
      { params: { shopSlug: slug } }
    )
  ).json();
  assert.equal(syncData.appointments[0].clientName, 'Valeria Secreta');
  assert.equal(syncData.appointments[0].matchedClientId, 'c-vip-beauty');
});

await test('34. buildAppointmentWhatsAppConfirmationUrl formats 1-tap WhatsApp confirmation link cleanly', () => {
  const url = buildAppointmentWhatsAppConfirmationUrl({
    shop: { slug: 'campodonico-nails', name: "CM Salón D’ Campodónico", address: 'Arrecife, Lanzarote' },
    shopSlug: 'campodonico-nails',
    clientName: 'Lucía Gómez',
    phone: '622 333 444',
    serviceName: 'Manicura Rusa SPA',
    date: '2026-12-21',
    timeSlot: '16:00',
    barberName: 'Lucía Nail Artist',
    origin: 'https://lumina-beauty-gary.netlify.app',
  });
  assert.equal(url.startsWith('https://wa.me/34622333444?text='), true);
  const decoded = decodeURIComponent(url.split('?text=')[1]);
  assert.equal(decoded.includes('CONFIRMADA'), true);
  assert.equal(decoded.includes('16:00'), true);
  assert.equal(decoded.includes('Manicura Rusa SPA'), true);
  assert.equal(decoded.includes('https://lumina-beauty-gary.netlify.app/r/campodonico-nails'), true);
  assert.equal(decoded.includes('2023'), false);
});

await test('35. Booksy-style 15m/45m interval slots open exact remainder (10:45 after 45m) cleanly', async () => {
  resetMemoryStore();
  const slug = 'campodonico-nails';
  await getShopConfig(slug);

  await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({
        action: 'update_shop_schedule',
        payload: { schedule: { workDays: [1, 2, 3, 4, 5, 6], openTime: '09:30', closeTime: '19:30', slotMinutes: 15 } },
      }),
    }),
    { params: { shopSlug: slug } }
  );

  const bookRes = await bookingHandler(
    new Request(`http://localhost/api/shops/${slug}/booking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Sofia Booksy',
        clientPhone: '611 999 001',
        date: '2026-12-21',
        timeSlot: '10:00',
        durationMinutes: 45,
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(bookRes.status, 201);
  const bookJson = await bookRes.json();
  const assignedId = bookJson.appointment?.barberId;
  assert.ok(assignedId);

  const pubState = await (
    await bookingHandler(
      new Request(`http://localhost/api/shops/${slug}/public-state?date=2026-12-21&durationMinutes=30`),
      { params: { shopSlug: slug } }
    )
  ).json();
  const slot1030 = pubState.availability.find((s) => s.time === '10:30');
  const slot1045 = pubState.availability.find((s) => s.time === '10:45');
  assert.equal(slot1030?.barbers?.find((b) => b.barberId === assignedId)?.available, false);
  assert.equal(slot1045?.barbers?.find((b) => b.barberId === assignedId)?.available, true);
});

await test('36. Promo traceability, RGPD-safe lookup, 2h self-cancel guard, slot release & Owner live cancel ack', async () => {
  resetMemoryStore();
  const slug = 'campodonico-nails';
  const shop = await getShopConfig(slug);

  await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({
        action: 'update_shop_schedule',
        payload: {
          schedule: {
            workDays: [0, 1, 2, 3, 4, 5, 6],
            openTime: '00:00',
            closeTime: '23:59',
            slotMinutes: 15,
            // Per-day hours override openTime/closeTime, so pin them too (test must not depend on time of day)
            hoursByDay: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), { openTime: '00:00', closeTime: '23:59' }])),
          },
        },
      }),
    }),
    { params: { shopSlug: slug } }
  );

  const pubInit = await (
    await bookingHandler(
      new Request(`http://localhost/api/shops/${slug}/public-state`),
      { params: { shopSlug: slug } }
    )
  ).json();
  assert.equal(pubInit.shop?.cancelMinMinutes, 120);

  const futureIso = getShopLocalDateTime(shop, new Date(Date.now() + 48 * 60 * 60 * 1000)).isoDate;
  const bFutureRes = await bookingHandler(
    new Request(`http://localhost/api/shops/${slug}/booking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Paula Bono',
        clientPhone: '666 111 222',
        date: futureIso,
        timeSlot: '11:00',
        durationMinutes: 45,
        serviceName: 'Manicura Rusa',
        notes: 'Promo / Producto: Bono Glow 5 Sesiones (110€)',
        promo: { id: 'promo-beauty-bono', title: 'Bono Glow 5 Sesiones', price: '110€' },
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(bFutureRes.status, 201);
  const bFuture = await bFutureRes.json();
  assert.equal(bFuture.bookingCode?.length, 6);
  assert.ok(bFuture.cancelToken?.length >= 12);
  assert.equal(bFuture.promo?.title, 'Bono Glow 5 Sesiones');

  // Phone-only lookup without bookingCode / token returns empty (RGPD privacy)
  const phoneOnlyLookup = await (
    await bookingHandler(
      new Request(`http://localhost/api/shops/${slug}/booking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'lookup_my_bookings', phone: '666 111 222' }),
      }),
      { params: { shopSlug: slug } }
    )
  ).json();
  assert.equal(phoneOnlyLookup.bookings.length, 0);

  const tokenLookup = await (
    await bookingHandler(
      new Request(`http://localhost/api/shops/${slug}/booking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'lookup_my_bookings', tokens: [bFuture.cancelToken] }),
      }),
      { params: { shopSlug: slug } }
    )
  ).json();
  assert.equal(tokenLookup.bookings.length, 1);
  assert.equal(tokenLookup.bookings[0].canSelfCancel, true);
  assert.equal(tokenLookup.bookings[0].promo?.title, 'Bono Glow 5 Sesiones');
  assert.equal(tokenLookup.bookings[0].cancelToken, undefined);

  const codeLookup = await (
    await bookingHandler(
      new Request(`http://localhost/api/shops/${slug}/booking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'lookup_my_bookings',
          phone: '666111222',
          bookingCode: bFuture.bookingCode,
        }),
      }),
      { params: { shopSlug: slug } }
    )
  ).json();
  assert.equal(codeLookup.bookings.length, 1);

  const approveRes = await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'approve', payload: { appointmentId: bFuture.bookingId } }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(approveRes.status, 200);
  const approveJson = await approveRes.json();
  assert.equal(
    Boolean(approveJson.matchedClient?.bonos?.some((b) => String(b.name).includes('Bono Glow 5 Sesiones'))),
    true
  );
  assert.equal(decodeURIComponent(approveJson.whatsappUrl || '').includes('Bono Glow 5 Sesiones'), true);

  const syncGet = await (
    await syncHandler(
      new Request(`http://localhost/api/shops/${slug}/sync`, { headers: { 'x-shop-pin': '2023' } }),
      { params: { shopSlug: slug } }
    )
  ).json();
  assert.equal(syncGet.appointments.some((a) => Boolean(a.cancelToken)), false);

  const cancelOkRes = await bookingHandler(
    new Request(`http://localhost/api/shops/${slug}/booking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'cancel_booking',
        bookingId: bFuture.bookingId,
        cancelToken: bFuture.cancelToken,
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(cancelOkRes.status, 200);
  const cancelOkJson = await cancelOkRes.json();
  assert.equal(cancelOkJson.cancelledBy, 'client');

  const assignedSpecialist = bFuture.appointment?.barberId;
  const pubAfterCancel = await (
    await bookingHandler(
      new Request(`http://localhost/api/shops/${slug}/public-state?date=${futureIso}&durationMinutes=45`),
      { params: { shopSlug: slug } }
    )
  ).json();
  assert.equal(
    pubAfterCancel.availability.find((s) => s.time === '11:00')?.barbers?.find((b) => b.barberId === assignedSpecialist)?.available,
    true
  );

  await syncHandler(
    new Request(`http://localhost/api/shops/${slug}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-shop-pin': '2023' },
      body: JSON.stringify({ action: 'ack_cancel', payload: { appointmentId: bFuture.bookingId } }),
    }),
    { params: { shopSlug: slug } }
  );
  const syncAfterAck = await (
    await syncHandler(
      new Request(`http://localhost/api/shops/${slug}/sync`, { headers: { 'x-shop-pin': '2023' } }),
      { params: { shopSlug: slug } }
    )
  ).json();
  assert.equal(syncAfterAck.appointments.find((a) => a.id === bFuture.bookingId)?.cancelAlertSeen, true);

  // Late self-cancellation < 120 min rejected cleanly
  const probeMs = Date.now() + 30 * 60 * 1000;
  const probeLocal = getShopLocalDateTime(shop, new Date(probeMs));
  const useLateNextDay = probeLocal.totalMinutes >= 23 * 60;
  const lateLocal = useLateNextDay
    ? getShopLocalDateTime(shop, new Date(probeMs + 60 * 60 * 1000))
    : probeLocal;
  const roundedMins = Math.ceil(lateLocal.totalMinutes / 15) * 15;
  const lateSlot = `${String(Math.floor(roundedMins / 60)).padStart(2, '0')}:${String(roundedMins % 60).padStart(2, '0')}`;

  const bLateRes = await bookingHandler(
    new Request(`http://localhost/api/shops/${slug}/booking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'appointment',
        clientName: 'Lucía Tarde',
        clientPhone: '666 999 888',
        date: lateLocal.isoDate,
        timeSlot: lateSlot,
        durationMinutes: 15,
        serviceName: 'Diseño de Cejas',
        rgpdConsent: VALID_RGPD_CONSENT,
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(bLateRes.status, 201);
  const bLate = await bLateRes.json();

  const lateCancelRes = await bookingHandler(
    new Request(`http://localhost/api/shops/${slug}/booking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'cancel_booking',
        bookingId: bLate.bookingId,
        cancelToken: bLate.cancelToken,
      }),
    }),
    { params: { shopSlug: slug } }
  );
  assert.equal(lateCancelRes.status, 400);
  const lateCancelJson = await lateCancelRes.json();
  assert.equal(lateCancelJson.error, 'cancel_too_late');
  assert.equal(lateCancelJson.cancelMinMinutes, 120);
});

await test('37. Slug hyphen typing, offline /admin auth rejection, RGPD marketing consent & offline QR generator', async () => {
  assert.equal(sanitizeSlugInput('campodonico-'), 'campodonico-');
  assert.equal(sanitizeSlugInput('Studio Rosé-'), 'studio-rose-');
  assert.equal(normalizeShopSlug('campodonico-'), 'campodonico');

  const offlineAdmin = await fetchAdminShops('fake-offline-key', {
    fetch: () => Promise.reject(new Error('network_down')),
  });
  assert.equal(offlineAdmin.success, false);
  assert.equal(offlineAdmin.status, 503);

  const photos = getClientMarketingPhotos(
    {
      name: 'Sofía VIP',
      consent: { signed: true, permissions: { photosMarketing: true } },
      treatments: [{ name: 'Manicura Rusa SPA', beforePhoto: 'b.jpg', afterPhoto: 'a.jpg' }],
    },
    'nails'
  );
  assert.equal(photos.hasMarketingConsent, true);
  assert.equal(photos.serviceName, 'Manicura Rusa SPA');

  const qr = await generateQrDataUrl('https://lumina-beauty-gary.netlify.app/r/campodonico-nails');
  assert.equal(qr.startsWith('data:image/png;base64,'), true);
  assert.ok(qr.length > 200);
});

console.log(`\n---------------------------------------------------------------------`);
console.log(`Total: ${passed + failed} | Passed: ${passed} | Failed: ${failed}`);
console.log(`---------------------------------------------------------------------\n`);

if (failed > 0) process.exit(1);
