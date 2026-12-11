import crypto from 'node:crypto';
import {
  getShopConfig,
  getShopAppointments,
  setShopAppointments,
  getShopQueue,
  setShopQueue,
  getShopClients,
  normalizePhone,
  normalizePhoneKey,
  hashClientIp,
  getRateLimitState,
  setRateLimitState,
  withShopLock,
} from './lib/blobsClient.js';

export const config = {
  path: [
    '/api/shops/:shopSlug/public-state',
    '/api/shops/:shopSlug/client-status',
    '/api/shops/:shopSlug/booking',
  ],
};

function getScheduleMinutes(timeVal, defaultVal) {
  if (typeof timeVal === 'number') return timeVal * 60;
  if (typeof timeVal === 'string' && timeVal.includes(':')) {
    const [h, m] = timeVal.split(':').map(Number);
    if (!isNaN(h) && !isNaN(m)) return h * 60 + m;
  }
  return defaultVal;
}

function getShopLocalNow(shop = null, nowMs = Date.now()) {
  const dateObj = new Date(nowMs);
  const addressStr = String(shop?.address || '').toLowerCase();
  const isCanary =
    shop?.timezone === 'Atlantic/Canary' ||
    addressStr.includes('lanzarote') ||
    addressStr.includes('arrecife') ||
    addressStr.includes('canarias');
  const timeZone = shop?.timezone || (isCanary ? 'Atlantic/Canary' : 'Europe/Madrid');
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(dateObj);
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    const h = Number(map.hour === '24' ? '0' : map.hour);
    const m = Number(map.minute);
    return {
      isoDate: `${map.year}-${map.month}-${map.day}`,
      totalMinutes: h * 60 + m,
      timeStr: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
      timeZone,
    };
  } catch {
    const isoDate = dateObj.toISOString().split('T')[0];
    const h = dateObj.getUTCHours();
    const m = dateObj.getUTCMinutes();
    return {
      isoDate,
      totalMinutes: h * 60 + m,
      timeStr: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
      timeZone: 'UTC',
    };
  }
}

function getAppointmentDuration(apt, shop) {
  if (apt?.durationMinutes && !isNaN(Number(apt.durationMinutes))) {
    return Math.max(15, Number(apt.durationMinutes));
  }
  if (apt?.serviceId && Array.isArray(shop?.services)) {
    const svc = shop.services.find((s) => s.id === apt.serviceId || s.name === apt.serviceId);
    if (svc?.durationMinutes) return Math.max(15, Number(svc.durationMinutes));
  }
  return Number(shop?.schedule?.slotMinutes || shop?.schedule?.slotIntervalMinutes || 30);
}

const DEFAULT_CANCEL_MIN_MINUTES = 120;

function getShopCancelMinMinutes(shop) {
  if (shop?.schedule?.cancelMinMinutes !== undefined && !isNaN(Number(shop.schedule.cancelMinMinutes))) {
    return Math.max(0, Number(shop.schedule.cancelMinMinutes));
  }
  if (shop?.schedule?.cancelMinHours !== undefined && !isNaN(Number(shop.schedule.cancelMinHours))) {
    return Math.max(0, Math.round(Number(shop.schedule.cancelMinHours) * 60));
  }
  return DEFAULT_CANCEL_MIN_MINUTES;
}

function computeMinutesUntilAppointment(dateIso, timeSlot, localNow) {
  if (!dateIso || !timeSlot || !localNow?.isoDate) return -9999;
  const [ay, am, ad] = String(dateIso).split('-').map(Number);
  const [ny, nm, nd] = String(localNow.isoDate).split('-').map(Number);
  if ([ay, am, ad, ny, nm, nd].some(isNaN)) return -9999;
  const aptDayMs = Date.UTC(ay, am - 1, ad);
  const nowDayMs = Date.UTC(ny, nm - 1, nd);
  const diffDays = Math.round((aptDayMs - nowDayMs) / (24 * 60 * 60 * 1000));
  const slotMins = getScheduleMinutes(timeSlot, -1);
  if (slotMins < 0) return -9999;
  return diffDays * 1440 + (slotMins - Number(localNow.totalMinutes || 0));
}

function sanitizeBookingPromo(rawPromo, rawNotes) {
  if (rawPromo && typeof rawPromo === 'object' && String(rawPromo.title || '').trim()) {
    return {
      id: String(rawPromo.id || '').trim().slice(0, 64),
      title: String(rawPromo.title || '').trim().slice(0, 80),
      price: String(rawPromo.price || '').trim().slice(0, 24),
    };
  }
  const m = String(rawNotes || '').trim().match(/^Promo\s*\/\s*Producto:\s*([^·]+)/i);
  if (m) {
    const inside = m[1].trim();
    const p = inside.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
    return {
      id: '',
      title: (p ? p[1] : inside).trim().slice(0, 80),
      price: p ? p[2].trim().slice(0, 24) : '',
    };
  }
  return null;
}

const BOOKING_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateBookingCode() {
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += BOOKING_CODE_ALPHABET[bytes[i] % BOOKING_CODE_ALPHABET.length];
  }
  return code;
}

function getFallbackBookingCode(apt) {
  if (apt?.bookingCode) {
    return String(apt.bookingCode).trim().toUpperCase().replace(/^#/, '');
  }
  return String(apt?.id || '')
    .replace(/[^A-Z0-9]/gi, '')
    .slice(-6)
    .toUpperCase();
}

function resolveDayBreakRange(daySchedule = {}, shopSchedule = {}) {
  const rawStart = daySchedule?.breakStart ?? shopSchedule?.breakStart;
  const rawEnd = daySchedule?.breakEnd ?? shopSchedule?.breakEnd;
  if (!rawStart || !rawEnd) return null;
  const start = getScheduleMinutes(rawStart, -1);
  const end = getScheduleMinutes(rawEnd, -1);
  if (start < 0 || end < 0 || end <= start) return null;
  return { start, end, startStr: String(rawStart), endStr: String(rawEnd) };
}

function overlapsBreak(slotStart, slotEnd, breakRange) {
  if (!breakRange) return false;
  return slotStart < breakRange.end && slotEnd > breakRange.start;
}

function matchesBookingCredentials(apt, { tokens = [], phoneKey = '', bookingCode = '' }) {
  if (!apt) return false;
  const aptToken = String(apt.cancelToken || '').trim();
  if (aptToken && Array.isArray(tokens) && tokens.some((t) => String(t || '').trim() === aptToken)) {
    return true;
  }
  const aptPhoneKey = normalizePhoneKey(apt.clientPhone || apt.rawPhone || apt.phone);
  const aptCode = getFallbackBookingCode(apt);
  if (phoneKey && bookingCode && aptPhoneKey && aptPhoneKey === phoneKey && aptCode === bookingCode) {
    return true;
  }
  return false;
}

function appointmentMatchesSpecialist(apt, specialistObj, allSpecialists = []) {
  if (!apt) return false;
  if (allSpecialists.length <= 1) return true;
  if (apt.isBlock && (!apt.barberId || apt.barberId === 'any')) return true;
  const aptId = String(apt.barberId || apt.specialistId || '').trim();
  const aptName = String(apt.barberName || apt.specialistName || '').trim().toLowerCase();
  if (!aptId || aptId === 'any') return true;
  if (specialistObj?.id && aptId === String(specialistObj.id)) return true;
  if (
    specialistObj?.name &&
    (aptName === String(specialistObj.name).toLowerCase() ||
      aptId.toLowerCase() === String(specialistObj.name).toLowerCase())
  ) {
    return true;
  }
  const matchesKnown = allSpecialists.some(
    (s) => String(s.id) === aptId || String(s.name || '').toLowerCase() === aptName
  );
  if (!matchesKnown && allSpecialists[0]?.id === specialistObj?.id) return true;
  return false;
}

function generateTimeSlots(openTime = '09:30', closeTime = '19:30', intervalMinutes = 30, breakRange = null) {
  const slots = [];
  const openMins = getScheduleMinutes(openTime, 9 * 60 + 30);
  const endMinutes = getScheduleMinutes(closeTime, 19 * 60 + 30);
  const step = Math.max(15, Math.min(180, Number(intervalMinutes) || 30));
  if (endMinutes <= openMins) return slots;
  let currentMinutes = openMins;

  while (currentMinutes + step <= endMinutes) {
    const insideBreak = Boolean(breakRange && currentMinutes >= breakRange.start && currentMinutes < breakRange.end);
    if (!insideBreak) {
      const h = String(Math.floor(currentMinutes / 60)).padStart(2, '0');
      const m = String(currentMinutes % 60).padStart(2, '0');
      slots.push(`${h}:${m}`);
    }
    currentMinutes += step;
  }
  return slots;
}

export default async function handler(request, context) {
  const url = new URL(request.url);
  const method = request.method;

  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-shop-pin, x-admin-key',
      },
    });
  }

  let shopSlug = context?.params?.shopSlug;
  if (!shopSlug) {
    const match = url.pathname.match(/\/api\/shops\/([^/]+)/);
    shopSlug = match ? match[1] : url.searchParams.get('shop') || url.searchParams.get('shopSlug');
  }

  if (!shopSlug) {
    return new Response(
      JSON.stringify({ success: false, error: 'missing_shop_slug', message: 'Identificador de salón no especificado.' }),
      { status: 400, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
    );
  }

  const shop = await getShopConfig(shopSlug);
  if (!shop) {
    return new Response(
      JSON.stringify({ success: false, error: 'shop_not_found', message: 'Este salón no existe.' }),
      { status: 404, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
    );
  }

  if (String(shop.status || '').toLowerCase() === 'paused') {
    return new Response(
      JSON.stringify({
        success: false,
        error: 'shop_inactive',
        paused: true,
        message: 'Este salón está temporalmente en pausa.',
        shop: {
          slug: shop.slug,
          name: shop.name,
          subtitle: shop.subtitle || '',
          vertical: shop.vertical || 'nails',
          address: shop.address,
          phone: shop.phone,
          status: 'paused',
        },
      }),
      { status: 403, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
    );
  }

  // --- ROUTE 0: GET/POST /api/shops/:shopSlug/client-status (RGPD-safe phone recognition) ---
  if (url.pathname.includes('/client-status') || url.searchParams.get('action') === 'client-status') {
    let rawPhone = url.searchParams.get('phone') || '';
    if (method === 'POST') {
      try {
        const body = await request.json();
        rawPhone = body?.phone || body?.clientPhone || rawPhone;
      } catch {
        // ignore invalid json
      }
    }
    const normPhoneKey = normalizePhoneKey(rawPhone);
    if (!normPhoneKey) {
      return new Response(
        JSON.stringify({
          success: true,
          recognized: false,
          hasActiveBono: false,
          isWalkInOnly: false,
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'no-store, max-age=0',
          },
        }
      );
    }

    const ipHash = hashClientIp(request);
    const rlScope = `client_status_${ipHash}`;
    const now = Date.now();
    const rlState = (await getRateLimitState(shopSlug, rlScope)) || { attempts: 0, windowStart: now };
    if (rlState.windowStart && now - rlState.windowStart > 15 * 60 * 1000) {
      rlState.attempts = 0;
      rlState.windowStart = now;
    }
    if ((rlState.attempts || 0) >= 60) {
      return new Response(
        JSON.stringify({ success: false, error: 'rate_limited', recognized: false }),
        { status: 429, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
      );
    }
    await setRateLimitState(shopSlug, rlScope, {
      attempts: (rlState.attempts || 0) + 1,
      windowStart: rlState.windowStart || now,
    });

    const shopClients = await getShopClients(shopSlug);
    const matched = Array.isArray(shopClients)
      ? shopClients.find((c) => normalizePhoneKey(c.phone) === normPhoneKey)
      : null;

    const hasActiveBono = Boolean(
      matched &&
        Array.isArray(matched.bonos) &&
        matched.bonos.some((b) => Number(b?.used ?? b?.usedSessions ?? 0) < Number(b?.total ?? b?.totalSessions ?? 0))
    );

    return new Response(
      JSON.stringify({
        success: true,
        recognized: Boolean(matched),
        hasActiveBono,
        isWalkInOnly: Boolean(matched && (matched.isWalkInOnly || Number(matched.noShowCount || 0) >= 2)),
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  }

  // --- ROUTE 1: GET /api/shops/:shopSlug/public-state ---
  if (method === 'GET' && (url.pathname.includes('/public-state') || url.searchParams.get('action') === 'public-state')) {
    const now = Date.now();
    const localNow = getShopLocalNow(shop, now);
    const targetDate = url.searchParams.get('date') || localNow.isoDate;
    const requestedServiceId = url.searchParams.get('serviceId');
    const requestedDurationParam = Number(url.searchParams.get('durationMinutes'));

    const appointments = await getShopAppointments(shopSlug);
    const queue = await getShopQueue(shopSlug);

    const dayAppointments = appointments.filter((a) => {
      if (a.date !== targetDate) return false;
      if (a.status === 'confirmed' || a.status === 'seated') return true;
      if (a.status === 'pending' && a.holdExpiresAt && a.holdExpiresAt > now) return true;
      return false;
    });

    const targetDateParts = String(targetDate).split('-').map(Number);
    const isValidTargetDate = targetDateParts.length === 3 && !targetDateParts.some(isNaN);
    const targetDayOfWeek = isValidTargetDate
      ? new Date(Date.UTC(targetDateParts[0], targetDateParts[1] - 1, targetDateParts[2])).getUTCDay()
      : new Date().getDay();

    const openDays = shop.schedule?.workDays || shop.schedule?.daysOpen || [1, 2, 3, 4, 5, 6];
    const daySchedule =
      shop.schedule?.hoursByDay?.[targetDayOfWeek] ||
      shop.schedule?.hoursByDay?.[String(targetDayOfWeek)] ||
      {};
    const isDayOpen =
      !daySchedule.closed &&
      (openDays.includes(targetDayOfWeek) || (targetDayOfWeek === 0 && openDays.includes(7)));

    const dayOpenTime = daySchedule.openTime ?? shop.schedule?.openTime ?? '09:30';
    const dayCloseTime = daySchedule.closeTime ?? shop.schedule?.closeTime ?? '19:30';
    const closeMinutes = getScheduleMinutes(dayCloseTime, 19 * 60 + 30);
    const defaultStep = Math.max(15, Math.min(180, Number(shop.schedule?.slotMinutes || shop.schedule?.slotIntervalMinutes || 30)));
    const breakRange = resolveDayBreakRange(daySchedule, shop.schedule);

    let effectiveReqDuration = defaultStep;
    if (!isNaN(requestedDurationParam) && requestedDurationParam >= 15) {
      effectiveReqDuration = requestedDurationParam;
    } else if (requestedServiceId && Array.isArray(shop.services)) {
      const matchedSvc = shop.services.find((s) => s.id === requestedServiceId || s.name === requestedServiceId);
      if (matchedSvc?.durationMinutes) effectiveReqDuration = Number(matchedSvc.durationMinutes);
    }

    const timeSlots = isDayOpen ? generateTimeSlots(dayOpenTime, dayCloseTime, defaultStep, breakRange) : [];
    const configuredSpecialists =
      Array.isArray(shop.barbers) && shop.barbers.length > 0
        ? shop.barbers
        : [{ id: 's1', name: 'Especialista Titular' }];
    const activeSpecialists = configuredSpecialists.filter((sp) => sp && sp.available !== false);
    const specialists = activeSpecialists.length > 0 ? activeSpecialists : configuredSpecialists;

    const availability = timeSlots.map((time) => {
      const slotStart = getScheduleMinutes(time, 0);
      const slotEnd = slotStart + effectiveReqDuration;
      const fitsBeforeClose = slotEnd <= closeMinutes;
      const fitsWithoutBreak = !overlapsBreak(slotStart, slotEnd, breakRange);
      const isPast = targetDate < localNow.isoDate || (targetDate === localNow.isoDate && slotStart <= localNow.totalMinutes);
      const slotEligible = !isPast && fitsBeforeClose && fitsWithoutBreak;

      const specialistAvailability = specialists.map((sp) => {
        if (!slotEligible) return { barberId: sp.id, available: false };
        const isBooked = dayAppointments.some((a) => {
          if (!appointmentMatchesSpecialist(a, sp, specialists)) return false;
          const aptTime = a.timeSlot || a.time;
          const aptStart = getScheduleMinutes(aptTime, -1);
          if (aptStart < 0) return false;
          const aptEnd = aptStart + getAppointmentDuration(a, shop);
          return slotStart < aptEnd && slotEnd > aptStart;
        });
        return { barberId: sp.id, available: !isBooked };
      });

      const anyAvailable = slotEligible && specialistAvailability.some((s) => s.available);
      return { time, available: anyAvailable, isPast, barbers: specialistAvailability };
    });

    const busyIntervals = dayAppointments.map((a) => ({
      start: a.timeSlot || a.time,
      durationMinutes: getAppointmentDuration(a, shop),
      barberId: specialists.length <= 1 ? specialists[0]?.id || 'any' : a.barberId || 'any',
      isBlock: Boolean(a.isBlock),
    }));

    const activeWaitingQueue = queue.filter((q) => q.status === 'waiting');
    const anonymizedQueue = {
      count: activeWaitingQueue.length,
      waitMinutes: activeWaitingQueue.reduce((acc, q) => acc + (Number(q.waitMinutes) || 25), 0),
      entries: activeWaitingQueue.map((_q, idx) => ({
        position: idx + 1,
        waitMinutes: (idx + 1) * 25,
      })),
    };

    // Strict GDPR & Privacy boundary: NEVER expose pin or client list
    const publicState = {
      success: true,
      shop: {
        slug: shop.slug,
        name: shop.name,
        subtitle: shop.subtitle || '',
        vertical: shop.vertical || 'nails',
        theme: shop.theme || 'quiet-luxury',
        themeId: shop.themeId || 'silk-rose',
        address: shop.address,
        phone: shop.phone,
        logo: shop.logo,
        status: shop.status || 'active',
        walkInOpen: shop.walkInOpen !== false,
        description: shop.description || '',
        instagramSalon: shop.instagramSalon || '',
        googleReviewUrl: shop.googleReviewUrl || '',
        barbers: specialists,
        services: shop.services,
        schedule: shop.schedule,
        marketingPromos: Array.isArray(shop.marketingPromos)
          ? shop.marketingPromos.filter((p) => p && p.active !== false)
          : [],
        cancelMinMinutes: getShopCancelMinMinutes(shop),
        updatedAt: shop.updatedAt || 0,
      },
      date: targetDate,
      closedOnDate: !isDayOpen,
      availability,
      busyIntervals,
      queue: anonymizedQueue,
    };

    return new Response(JSON.stringify(publicState), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  }

  // --- ROUTE 2: POST /api/shops/:shopSlug/booking ---
  if (method === 'POST' && (url.pathname.includes('/booking') || url.searchParams.get('action') === 'booking')) {
    let body;
    try {
      body = await request.json();
    } catch {
      return new Response(
        JSON.stringify({ success: false, error: 'invalid_json', message: 'Solicitud inválida.' }),
        { status: 400, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
      );
    }

    const { type, clientName, clientPhone, indicativeStyle } = body;

    // SELF-SERVICE LOOKUP: list active bookings authenticated by device token or phone + #code
    if (type === 'lookup_my_bookings') {
      const cleanTokens = Array.isArray(body.tokens) ? body.tokens.map((t) => String(t || '').trim()).filter(Boolean) : [];
      const cleanPhoneKey = normalizePhoneKey(body.phone || body.clientPhone || '');
      const cleanCode = String(body.bookingCode || '').trim().toUpperCase().replace(/^#/, '');
      const cancelMinMinutes = getShopCancelMinMinutes(shop);

      if (cleanTokens.length === 0 && (!cleanPhoneKey || !cleanCode)) {
        return new Response(JSON.stringify({ success: true, bookings: [], cancelMinMinutes }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store, max-age=0' },
        });
      }

      const ipHash = hashClientIp(request);
      const isManualCodeLookup = Boolean(cleanPhoneKey && cleanCode);
      const rlScope = isManualCodeLookup
        ? `my_bookings_code_${ipHash}_${cleanPhoneKey.slice(-6) || 'x'}`
        : `my_bookings_tok_${ipHash}`;
      const rlLimit = isManualCodeLookup ? 30 : 120;
      const rlNow = Date.now();
      const rlState = (await getRateLimitState(shopSlug, rlScope)) || { attempts: 0, windowStart: rlNow };
      if (rlState.windowStart && rlNow - rlState.windowStart > 15 * 60 * 1000) {
        rlState.attempts = 0;
        rlState.windowStart = rlNow;
      }
      if ((rlState.attempts || 0) >= rlLimit) {
        return new Response(JSON.stringify({ success: false, error: 'rate_limited', bookings: [] }), {
          status: 429,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        });
      }
      await setRateLimitState(shopSlug, rlScope, { attempts: (rlState.attempts || 0) + 1, windowStart: rlState.windowStart || rlNow });

      const localNow = getShopLocalNow(shop, rlNow);
      const appointments = await getShopAppointments(shopSlug);
      const matched = appointments
        .filter((apt) => {
          if (apt.status !== 'pending' && apt.status !== 'confirmed') return false;
          if (apt.status === 'pending' && apt.holdExpiresAt && apt.holdExpiresAt <= rlNow) return false;
          const minsUntil = computeMinutesUntilAppointment(apt.date, apt.timeSlot || apt.time, localNow);
          if (minsUntil < -60) return false;
          return matchesBookingCredentials(apt, { tokens: cleanTokens, phoneKey: cleanPhoneKey, bookingCode: cleanCode });
        })
        .map((apt) => {
          const minsUntil = computeMinutesUntilAppointment(apt.date, apt.timeSlot || apt.time, localNow);
          const promoObj = sanitizeBookingPromo(apt.promo, apt.notes);
          return {
            id: apt.id,
            bookingCode: getFallbackBookingCode(apt),
            date: apt.date,
            timeSlot: apt.timeSlot || apt.time,
            durationMinutes: getAppointmentDuration(apt, shop),
            serviceName: apt.serviceName || 'Tratamiento Beauty',
            barberName: apt.barberName || '',
            promo: promoObj,
            status: apt.status,
            minutesUntilStart: minsUntil,
            canSelfCancel: minsUntil >= cancelMinMinutes,
            cancelMinMinutes,
          };
        })
        .sort((a, b) => `${a.date} ${a.timeSlot}`.localeCompare(`${b.date} ${b.timeSlot}`));

      return new Response(JSON.stringify({ success: true, bookings: matched, cancelMinMinutes }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store, max-age=0' },
      });
    }

    // SELF-SERVICE CANCELLATION (enforces >= cancelMinMinutes before appointment start)
    if (type === 'cancel_booking') {
      const ipHash = hashClientIp(request);
      const rlScope = `cancel_booking_${ipHash}`;
      const rlNow = Date.now();
      const rlState = (await getRateLimitState(shopSlug, rlScope)) || { attempts: 0, windowStart: rlNow };
      if (rlState.windowStart && rlNow - rlState.windowStart > 15 * 60 * 1000) {
        rlState.attempts = 0;
        rlState.windowStart = rlNow;
      }
      if ((rlState.attempts || 0) >= 30) {
        return new Response(JSON.stringify({ success: false, error: 'rate_limited', message: 'Demasiados intentos. Espera unos minutos.' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        });
      }
      await setRateLimitState(shopSlug, rlScope, { attempts: (rlState.attempts || 0) + 1, windowStart: rlState.windowStart || rlNow });

      const cleanId = String(body.bookingId || '').trim();
      const cleanToken = String(body.cancelToken || '').trim();
      const cleanPhoneKey = normalizePhoneKey(body.phone || body.clientPhone || '');
      const cleanCode = String(body.bookingCode || '').trim().toUpperCase().replace(/^#/, '');
      if (!cleanToken && (!cleanPhoneKey || !cleanCode)) {
        return new Response(JSON.stringify({
          success: false,
          error: 'unauthorized_cancel',
          message: 'Introduce tu teléfono y código de reserva para cancelar.',
        }), {
          status: 403,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        });
      }

      const cancelMinMinutes = getShopCancelMinMinutes(shop);
      return await withShopLock(shopSlug, async () => {
        const now = Date.now();
        const localNow = getShopLocalNow(shop, now);
        const appointments = await getShopAppointments(shopSlug);
        const idx = appointments.findIndex((a) => {
          const matchesId = cleanId ? String(a.id) === cleanId : getFallbackBookingCode(a) === cleanCode;
          return matchesId && matchesBookingCredentials(a, { tokens: cleanToken ? [cleanToken] : [], phoneKey: cleanPhoneKey, bookingCode: cleanCode });
        });
        if (idx === -1) {
          return new Response(JSON.stringify({
            success: false,
            error: 'booking_not_found',
            message: 'No encontramos esa reserva activa o el código no coincide.',
          }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
          });
        }

        const target = appointments[idx];
        if (target.status === 'cancelled') {
          return new Response(JSON.stringify({
            success: true,
            alreadyCancelled: true,
            bookingId: target.id,
            status: 'cancelled',
          }), {
            status: 200,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
          });
        }
        if (target.status === 'rejected' || target.status === 'completed' || target.status === 'expired') {
          return new Response(JSON.stringify({
            success: false,
            error: 'cannot_cancel_status',
            message: 'Esta cita ya no está activa.',
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
          });
        }

        const minsUntil = computeMinutesUntilAppointment(target.date, target.timeSlot || target.time, localNow);
        if (minsUntil < cancelMinMinutes) {
          const hrsLabel = cancelMinMinutes >= 60 && cancelMinMinutes % 60 === 0
            ? `${cancelMinMinutes / 60} horas`
            : `${cancelMinMinutes} minutos`;
          return new Response(JSON.stringify({
            success: false,
            error: 'cancel_too_late',
            minutesUntilStart: minsUntil,
            cancelMinMinutes,
            message: `Faltan menos de ${hrsLabel} para tu cita. Por respeto al hueco, avisa directamente por WhatsApp al salón.`,
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
          });
        }

        appointments[idx] = {
          ...target,
          status: 'cancelled',
          cancelledBy: 'client',
          cancelledAt: now,
          cancelAlertSeen: false,
          holdExpiresAt: null,
        };
        await setShopAppointments(shopSlug, appointments);

        return new Response(JSON.stringify({
          success: true,
          bookingId: target.id,
          bookingCode: getFallbackBookingCode(target),
          status: 'cancelled',
          cancelledBy: 'client',
          date: target.date,
          timeSlot: target.timeSlot || target.time,
          message: 'Tu cita ha sido cancelada y el hueco ha quedado libre.',
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        });
      });
    }

    const normalizedClientPhone = normalizePhone(clientPhone);
    const clientPhoneKey = normalizePhoneKey(clientPhone);
    const trimmedProvidedName = String(clientName || '').trim();

    const shopClients = clientPhoneKey ? await getShopClients(shopSlug) : [];
    const matchedClient =
      clientPhoneKey && Array.isArray(shopClients)
        ? shopClients.find((c) => normalizePhoneKey(c.phone) === clientPhoneKey)
        : null;

    if (!clientPhone || (!trimmedProvidedName && !matchedClient)) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'validation_error',
          message: !clientPhone
            ? 'El teléfono móvil es obligatorio.'
            : 'Nombre y teléfono son obligatorios en tu primera visita.',
        }),
        { status: 422, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
      );
    }

    if (body.rgpdConsent?.acceptedPrivacy !== true) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'rgpd_consent_required',
          message: 'Debes aceptar la política de privacidad para reservar.',
        }),
        { status: 422, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
      );
    }

    const rgpdConsentRecord = {
      acceptedPrivacy: true,
      acceptedWhatsapp: Boolean(body.rgpdConsent?.acceptedWhatsapp),
      acceptedAt:
        typeof body.rgpdConsent?.acceptedAt === 'string' && body.rgpdConsent.acceptedAt
          ? body.rgpdConsent.acceptedAt
          : new Date().toISOString(),
      policyVersion: String(body.rgpdConsent?.policyVersion || '2026.1'),
    };

    const effectiveClientName = trimmedProvidedName || String(matchedClient?.name || 'Clienta habitual').trim();

    if (type === 'appointment') {
      if (matchedClient && (matchedClient.isWalkInOnly || Number(matchedClient.noShowCount || 0) >= 2)) {
        return new Response(
          JSON.stringify({
            success: false,
            error: 'walkin_only_client',
            message:
              'Tu perfil tiene reserva anticipada restringida por inasistencias previas. Por favor, contacta por WhatsApp o solicita turno presencial.',
          }),
          { status: 403, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
        );
      }

      const { barberId, serviceId, date, timeSlot, time, notes } = body;
      const slotTime = timeSlot || time;
      if (!date || !slotTime) {
        return new Response(
          JSON.stringify({ success: false, error: 'missing_time_slot', message: 'Fecha y hora requeridas.' }),
          { status: 422, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
        );
      }

      const openDays = shop.schedule?.workDays || shop.schedule?.daysOpen || [1, 2, 3, 4, 5, 6];
      const dateParts = String(date).split('-').map(Number);
      if (dateParts.length !== 3 || dateParts.some(isNaN)) {
        return new Response(
          JSON.stringify({ success: false, error: 'shop_closed_on_date', message: 'Fecha inválida.' }),
          { status: 400, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
        );
      }
      const dateObj = new Date(Date.UTC(dateParts[0], dateParts[1] - 1, dateParts[2]));
      const dayOfWeek = dateObj.getUTCDay();
      const dayHrs = shop.schedule?.hoursByDay?.[dayOfWeek] || shop.schedule?.hoursByDay?.[String(dayOfWeek)] || {};
      const isOpen = !dayHrs.closed && (openDays.includes(dayOfWeek) || (dayOfWeek === 0 && openDays.includes(7)));
      if (!isOpen) {
        return new Response(
          JSON.stringify({ success: false, error: 'shop_closed_on_date', message: 'El salón permanece cerrado este día.' }),
          { status: 400, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
        );
      }

      const [sh, sm] = String(slotTime).split(':').map(Number);
      if (isNaN(sh) || isNaN(sm) || sh < 0 || sh > 23 || sm < 0 || sm > 59) {
        return new Response(
          JSON.stringify({ success: false, error: 'outside_business_hours', message: 'Formato de hora inválido.' }),
          { status: 400, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
        );
      }

      const matchedService = Array.isArray(shop.services)
        ? shop.services.find((s) => s.id === serviceId || s.name === serviceId)
        : null;
      const rawDuration = matchedService
        ? Number(matchedService.durationMinutes) || Number(shop.schedule?.slotMinutes || shop.schedule?.slotIntervalMinutes || 30)
        : Number(body.durationMinutes) || Number(shop.schedule?.slotMinutes || shop.schedule?.slotIntervalMinutes || 30);
      const durationMinutes = Math.max(15, Math.min(240, rawDuration));
      const authoritativePrice = matchedService && matchedService.price !== undefined
        ? Number(matchedService.price)
        : (body.price !== undefined && !isNaN(Number(body.price)) ? Number(body.price) : 35);

      const slotMinutes = sh * 60 + sm;
      const openMinutes = getScheduleMinutes(dayHrs.openTime ?? shop.schedule?.openTime, 9 * 60 + 30);
      const closeMinutes = getScheduleMinutes(dayHrs.closeTime ?? shop.schedule?.closeTime, 19 * 60 + 30);
      const breakRange = resolveDayBreakRange(dayHrs, shop.schedule);

      if (slotMinutes < openMinutes || slotMinutes >= closeMinutes || slotMinutes + durationMinutes > closeMinutes) {
        return new Response(
          JSON.stringify({
            success: false,
            error: 'outside_business_hours',
            message:
              slotMinutes + durationMinutes > closeMinutes && slotMinutes < closeMinutes
                ? `El tratamiento (${durationMinutes} min) supera la hora de cierre (${dayHrs.closeTime || shop.schedule?.closeTime || '19:30'}).`
                : 'Horario fuera del horario del salón.',
          }),
          { status: 400, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
        );
      }

      if (overlapsBreak(slotMinutes, slotMinutes + durationMinutes, breakRange)) {
        return new Response(
          JSON.stringify({
            success: false,
            error: 'outside_business_hours',
            message: `El horario coincide con el descanso de mediodía (${breakRange.startStr}–${breakRange.endStr}).`,
          }),
          { status: 400, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
        );
      }

      return await withShopLock(shopSlug, async () => {
        const appointments = await getShopAppointments(shopSlug);
        const now = Date.now();
        const configuredSpecialists =
          Array.isArray(shop.barbers) && shop.barbers.length > 0
            ? shop.barbers
            : [{ id: 's1', name: 'Especialista' }];
        const activeSpecialists = configuredSpecialists.filter((sp) => sp && sp.available !== false);
        const specialists = activeSpecialists.length > 0 ? activeSpecialists : configuredSpecialists;

        const reqStart = slotMinutes;
        const reqEnd = slotMinutes + durationMinutes;

        const activeDayApts = appointments.filter((a) => {
          if (a.date !== date) return false;
          if (a.status === 'confirmed' || a.status === 'seated') return true;
          if (a.status === 'pending' && a.holdExpiresAt && a.holdExpiresAt > now) return true;
          return false;
        });

        const overlapsApt = (a) => {
          const aptStart = getScheduleMinutes(a.timeSlot || a.time, -1);
          if (aptStart < 0) return false;
          const aptEnd = aptStart + getAppointmentDuration(a, shop);
          return reqStart < aptEnd && reqEnd > aptStart;
        };

        let collision = false;
        let assigned = null;

        if (specialists.length <= 1) {
          collision = activeDayApts.some((a) => overlapsApt(a));
          assigned = specialists[0];
        } else if (barberId && barberId !== 'any') {
          const target = specialists.find((b) => b.id === barberId || b.name === barberId);
          if (!target) {
            return new Response(
              JSON.stringify({
                success: false,
                error: 'invalid_barber',
                message: 'La especialista seleccionada no está disponible en este salón.',
              }),
              { status: 400, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
            );
          }
          assigned = target;
          collision = activeDayApts.some((a) => overlapsApt(a) && appointmentMatchesSpecialist(a, target, specialists));
        } else {
          const globalCollision = activeDayApts.some((a) => overlapsApt(a) && (!a.barberId || a.barberId === 'any'));
          if (globalCollision) {
            collision = true;
          } else {
            const free = specialists.find((b) => !activeDayApts.some((a) => overlapsApt(a) && appointmentMatchesSpecialist(a, b, specialists)));
            if (!free) collision = true;
            else assigned = free;
          }
        }

        if (collision) {
          return new Response(
            JSON.stringify({
              success: false,
              error: 'slot_unavailable',
              message: 'La franja seleccionada ya está reservada o coincide con otra cita.',
            }),
            { status: 409, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
          );
        }

        const holdDurationMs = 10 * 60 * 1000;
        const resolvedId = assigned?.id || specialists[0]?.id || 'any';
        const resolvedName = assigned?.name || specialists[0]?.name || 'Especialista disponible';

        const newId = `apt-${now}-${crypto.randomBytes(3).toString('hex')}`;
        const bookingCode = generateBookingCode();
        const cancelToken = crypto.randomBytes(6).toString('hex');
        const promoRecord = sanitizeBookingPromo(body.promo, notes);

        const newAppointment = {
          id: newId,
          bookingCode,
          cancelToken,
          shopSlug,
          type: 'appointment',
          clientName: effectiveClientName,
          clientPhone: normalizedClientPhone,
          rawPhone: clientPhone,
          ...(matchedClient?.id ? { matchedClientId: matchedClient.id } : {}),
          barberId: resolvedId,
          barberName: resolvedName,
          serviceId: matchedService?.id || serviceId || shop.services?.[0]?.id || 'service-1',
          serviceName: matchedService?.name || body.serviceName || serviceId || 'Tratamiento Beauty',
          durationMinutes,
          price: authoritativePrice,
          priceLabel: matchedService?.priceLabel || (matchedService?.price !== undefined ? `${matchedService.price}€` : ''),
          date,
          timeSlot: slotTime,
          time: slotTime,
          indicativeStyle: indicativeStyle || '',
          notes: notes || '',
          ...(promoRecord ? { promo: promoRecord } : {}),
          rgpdConsent: rgpdConsentRecord,
          status: 'pending',
          createdAt: now,
          holdExpiresAt: now + holdDurationMs,
        };

        appointments.push(newAppointment);
        await setShopAppointments(shopSlug, appointments);

        const { cancelToken: _ct, ...safeAppointment } = newAppointment;
        const publicAppointment = {
          ...safeAppointment,
          clientName: trimmedProvidedName || 'Clienta habitual',
          matchedClientId: undefined,
        };

        return new Response(
          JSON.stringify({
            success: true,
            bookingId: newAppointment.id,
            bookingCode,
            cancelToken,
            cancelMinMinutes: getShopCancelMinMinutes(shop),
            promo: promoRecord || null,
            status: 'pending',
            recognizedClient: Boolean(matchedClient),
            holdExpiresAt: newAppointment.holdExpiresAt,
            appointment: publicAppointment,
            message: 'Solicitud recibida con cariño. El salón confirmará tu cita en unos instantes.',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
        );
      });
    }

    if (type === 'walkin') {
      if (shop.walkInOpen === false) {
        return new Response(
          JSON.stringify({
            success: false,
            error: 'walkin_closed',
            message: 'Este salón atiende actualmente solo con cita previa. Elige día y hora en el calendario.',
          }),
          { status: 403, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
        );
      }
      const { barberId, serviceId } = body;
      return await withShopLock(shopSlug, async () => {
        const queue = await getShopQueue(shopSlug);
        const now = Date.now();
        const localNow = getShopLocalNow(shop, now);
        const waitingCount = queue.filter((q) => q.status === 'waiting').length;
        const position = waitingCount + 1;
        const waitMinutes = position * 25;

        const newQueueItem = {
          id: `wq-${now}-${Math.random().toString(36).slice(2, 7)}`,
          shopSlug,
          type: 'walkin',
          name: effectiveClientName,
          phone: normalizedClientPhone,
          rawPhone: clientPhone,
          ...(matchedClient?.id ? { matchedClientId: matchedClient.id } : {}),
          barber: barberId || (shop.barbers?.length === 1 ? shop.barbers[0].name : 'Cualquier Especialista'),
          service: serviceId || shop.services?.[0]?.name || 'Servicio Express',
          indicativeStyle: indicativeStyle || '',
          rgpdConsent: rgpdConsentRecord,
          position,
          waitMinutes,
          status: 'waiting',
          timeIn: localNow.timeStr,
          createdAt: now,
        };

        queue.push(newQueueItem);
        await setShopQueue(shopSlug, queue);

        return new Response(
          JSON.stringify({
            success: true,
            bookingId: newQueueItem.id,
            status: 'waiting',
            recognizedClient: Boolean(matchedClient),
            position,
            waitMinutes,
            message: `¡Te hemos reservado turno! Eres la #${position} en lista (~${waitMinutes} min).`,
          }),
          { status: 201, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
        );
      });
    }

    return new Response(
      JSON.stringify({ success: false, error: 'invalid_type', message: 'Tipo de reserva inválido.' }),
      { status: 400, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
    );
  }

  return new Response(JSON.stringify({ success: false, error: 'not_found' }), {
    status: 404,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}
