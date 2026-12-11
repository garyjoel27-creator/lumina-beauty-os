import { getStore } from '@netlify/blobs';
import crypto from 'node:crypto';

const memoryStore = new Map();
const memoryEtags = new Map();
let memoryEtagSeq = 0;

function nextMemEtag() {
  memoryEtagSeq += 1;
  return `"mem-${memoryEtagSeq}"`;
}

export const STORE_NAME = 'lumina_beauty_platform';
export const DEFAULT_SHOP_SLUG = 'campodonico-nails';

export const SHOP_CAMPODONICO_NAILS_CONFIG = {
  slug: 'campodonico-nails',
  name: 'CM Salón D’ Campodónico · Nails & Beauty',
  subtitle: 'Uñas Acrílicas, Manicura, Pedicura & Cabina Facial',
  vertical: 'nails',
  theme: 'quiet-luxury',
  pin: '2023',
  timezone: 'Atlantic/Canary',
  status: 'active',
  walkInOpen: true,
  address: 'Av. Alcalde Ginés de la Hoz, 2, 35500 Arrecife, Lanzarote',
  phone: '638 877 945',
  description:
    'Atelier especializado en uñas acrílicas Talla S y M/L, rellenos, manicura semipermanente con refuerzo, pedicura completa Spa e higiene facial profunda en Arrecife.',
  instagramSalon: 'cm.salondcampodonico',
  googleReviewUrl:
    "https://www.google.com/maps/search/?api=1&query=CM+Sal%C3%B3n+D%27+Campod%C3%B3nico+Av.+Alcalde+Gin%C3%A9s+de+la+Hoz+2+Arrecife",
  logo: '/favicon.svg',
  configVersion: 1,
  barbers: [
    {
      id: 'nails-master',
      name: 'Camila (Uñas & Nail Art)',
      chair: 'MESA NAILS 1',
      role: 'Directora Nail Artist · Acrílico & Refuerzo',
      specialty: 'Acrílicas Talla S/M/L, Rellenos & Baby Boomer',
      available: true,
    },
    {
      id: 'spa-specialist',
      name: 'Nadia (Manicura, Pedicura & Facial)',
      chair: 'CABINA SPA 2',
      role: 'Especialista Spa & Estética Facial',
      specialty: 'Pedicura Spa, Semipermanente & Higiene Facial',
      available: true,
    },
  ],
  services: [
    { id: 'cn1', name: 'Uñas acrílicas Talla S', durationMinutes: 90, price: 45, priceLabel: '45€', category: 'acrilico', description: 'Esculpido acrílico talla corta con forma a elegir y esmaltado impecable' },
    { id: 'cn2', name: 'Uñas acrílicas Talla M/L', durationMinutes: 105, price: 50, priceLabel: '50€', category: 'acrilico', description: 'Esculpido acrílico talla media/larga: Almendra, Coffin o Stiletto' },
    { id: 'cn3', name: 'Relleno acrílico', durationMinutes: 75, price: 35, priceLabel: '35€', category: 'acrilico', description: 'Mantenimiento completo recomendado cada 18–21 días con refuerzo' },
    { id: 'cn4', name: 'Manicura semipermanente con refuerzo', durationMinutes: 60, price: 25, priceLabel: '25€', category: 'manicura', description: 'Limpieza de cutícula rusa, nivelación con base rubber y color' },
    { id: 'cn5', name: 'Manicura / Limpieza tradicional', durationMinutes: 45, price: 20, priceLabel: '20€', category: 'manicura', description: 'Limado, cutícula, hidratación con aceite de seda y brillo' },
    { id: 'cn6', name: 'Pedicura completa & Spa', durationMinutes: 60, price: 30, priceLabel: '30€', category: 'pedicura', description: 'Exfoliación botánica, durezas, masaje relajante y esmaltado' },
    { id: 'cn7', name: 'Retiro semipermanente', durationMinutes: 15, price: 5, priceLabel: '5€', category: 'retiro', description: 'Retirado cuidadoso protegiendo la lámina natural' },
    { id: 'cn8', name: 'Retiro tradicional', durationMinutes: 15, price: 3, priceLabel: '3€', category: 'retiro', description: 'Retirado suave con aceites nutritivos' },
    { id: 'cn9', name: 'Reparación uña caída', durationMinutes: 15, price: 3, priceLabel: '3€', category: 'retiro', description: 'Reconstrucción rápida de uña acrílica o semipermanente' },
    { id: 'cn10', name: 'Higiene facial profunda', durationMinutes: 60, price: 35, priceLabel: '35€', category: 'facial', description: 'Limpieza profunda en cabina con extracción suave y velo calmante' },
  ],
  schedule: {
    startHour: 9,
    endHour: 20,
    openTime: '09:30',
    closeTime: '19:30',
    slotMinutes: 30,
    slotIntervalMinutes: 30,
    workDays: [1, 2, 3, 4, 5, 6],
    daysOpen: [1, 2, 3, 4, 5, 6],
    hoursByDay: {
      1: { openTime: '09:30', closeTime: '19:30' },
      2: { openTime: '09:30', closeTime: '19:30' },
      3: { openTime: '09:30', closeTime: '19:30' },
      4: { openTime: '09:30', closeTime: '19:30' },
      5: { openTime: '09:30', closeTime: '20:00' },
      6: { openTime: '09:30', closeTime: '15:00' },
    },
  },
  createdAt: 1763500000000,
  updatedAt: 1763500000000,
};

export const SHOP_PELUQUERIA_ESTETICA_CONFIG = {
  slug: 'peluqueria-estetica',
  name: 'Lumina Atelier · Peluquería & Estética',
  subtitle: 'Colorimetría Orgánica, Estilismo & Cabina Facial',
  vertical: 'peluqueria',
  theme: 'quiet-luxury',
  pin: '1234',
  timezone: 'Atlantic/Canary',
  status: 'active',
  walkInOpen: true,
  address: 'Calle León y Castillo 18, 35500 Arrecife, Lanzarote',
  phone: '638 877 945',
  description:
    'Salón de Peluquería Femenina y Centro de Estética Avanzada. Especialistas en colorimetría orgánica, balayage, botox capilar, cabina facial, masaje corporal y diseño de mirada.',
  instagramSalon: 'lumina.atelier.beauty',
  googleReviewUrl: 'https://www.google.com/maps/search/?api=1&query=Lumina+Atelier+Peluqueria+Estetica',
  logo: '/favicon.svg',
  configVersion: 1,
  barbers: [
    {
      id: 'estilista-color',
      name: 'Elena (Colorimetría & Balayage)',
      chair: 'TOCADOR 1',
      role: 'Directora de Color · Mechas & Matices',
      specialty: 'Balayage, Babylights & Tinte Orgánico',
      available: true,
    },
    {
      id: 'estilista-corte',
      name: 'Sofía (Corte, Brushing & Keratina)',
      chair: 'TOCADOR 2',
      role: 'Estilista Capilar · Visagismo & Seda',
      specialty: 'Corte, Brushing & Botox Capilar',
      available: true,
    },
    {
      id: 'cabina-facial',
      name: 'Valeria (Cabina Facial & Mirada)',
      chair: 'CABINA 3',
      role: 'Especialista Estética Facial & Corporal',
      specialty: 'Ultrasonidos, Radiofrecuencia, Masaje & Cejas',
      available: true,
    },
  ],
  services: [
    { id: 'pe1', name: 'Corte y Peinado / Brushing', durationMinutes: 60, price: 32, priceLabel: '32€', category: 'peluqueria', description: 'Diagnóstico de visagismo, lavado ritual, corte y brushing con movimiento' },
    { id: 'pe2', name: 'Color / Tinte de Raíz Orgánico', durationMinutes: 75, price: 38, priceLabel: '38€', category: 'peluqueria', description: 'Coloración orgánica sin amoníaco con aceites botánicos protectores' },
    { id: 'pe3', name: 'Mechas Balayage / Babylights + Matiz', durationMinutes: 120, price: 85, priceLabel: '85€', category: 'peluqueria', description: 'Iluminación a mano alzada, matiz personalizado y sellado de brillo' },
    { id: 'pe4', name: 'Hidratación / Keratina / Botox Capilar', durationMinutes: 75, price: 55, priceLabel: '55€', category: 'peluqueria', description: 'Reconstrucción profunda de fibra capilar con efecto seda anti-frizz' },
    { id: 'pe5', name: 'Higiene Facial Profunda + Ultrasonidos', durationMinutes: 60, price: 45, priceLabel: '45€', category: 'facial', description: 'Limpieza con espátula ultrasónica, activos calmantes y mascarilla' },
    { id: 'pe6', name: 'Radiofrecuencia Facial', durationMinutes: 60, price: 50, priceLabel: '50€', category: 'facial', description: 'Efecto lifting no invasivo y estimulación natural de colágeno' },
    { id: 'pe7', name: 'Peeling Luminosidad & Vitaminas', durationMinutes: 45, price: 48, priceLabel: '48€', category: 'facial', description: 'Renovación suave con Vitamina C pura y ácido hialurónico' },
    { id: 'pe8', name: 'Masaje Relajante / Drenaje Corporal', durationMinutes: 60, price: 40, priceLabel: '40€', category: 'corporal', description: 'Sesión corporal drenante y descontracturante con aceites tibios' },
    { id: 'pe9', name: 'Diseño de Cejas & Lifting de Pestañas', durationMinutes: 45, price: 30, priceLabel: '30€', category: 'mirada', description: 'Arquitectura de cejas con pinza/hilo y curvatura natural de pestañas' },
  ],
  schedule: {
    startHour: 9,
    endHour: 20,
    openTime: '09:30',
    closeTime: '19:30',
    slotMinutes: 30,
    slotIntervalMinutes: 30,
    workDays: [1, 2, 3, 4, 5, 6],
    daysOpen: [1, 2, 3, 4, 5, 6],
    hoursByDay: {
      1: { openTime: '09:30', closeTime: '19:30' },
      2: { openTime: '09:30', closeTime: '19:30' },
      3: { openTime: '09:30', closeTime: '19:30' },
      4: { openTime: '09:30', closeTime: '19:30' },
      5: { openTime: '09:30', closeTime: '20:00' },
      6: { openTime: '09:30', closeTime: '15:00' },
    },
  },
  createdAt: 1763500000000,
  updatedAt: 1763500000000,
};

export function isBlobsConfigured() {
  if (typeof process === 'undefined' || !process.env) return false;
  return Boolean(
    process.env.NETLIFY_BLOBS_CONTEXT ||
      (process.env.NETLIFY_SITE_ID && process.env.NETLIFY_TOKEN) ||
      (process.env.NETLIFY && process.env.NETLIFY_SITE_ID)
  );
}

const shopLocks = new Map();

export function resetShopLocks() {
  shopLocks.clear();
}

export function resetMemoryStore() {
  memoryStore.clear();
  memoryEtags.clear();
  memoryEtagSeq = 0;
  resetShopLocks();
}

export async function withShopLock(shopSlug, fn) {
  const prev = shopLocks.get(shopSlug) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current);
  shopLocks.set(shopSlug, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (shopLocks.get(shopSlug) === chained) {
      shopLocks.delete(shopSlug);
    }
  }
}

export function getBeautyStore() {
  let realStore = null;
  if (isBlobsConfigured()) {
    try {
      realStore = getStore({
        name: STORE_NAME,
        consistency: 'strong',
      });
    } catch (err) {
      console.warn('[BlobsClient] Netlify Blobs init fallback to memory:', err?.message);
    }
  }

  const normalizeWriteResult = (res) => {
    if (res && typeof res === 'object' && 'modified' in res) {
      return { etag: res.etag ?? null, modified: Boolean(res.modified) };
    }
    return { etag: res?.etag ?? null, modified: true };
  };

  const memAdapter = {
    async get(key, options = {}) {
      const val = memoryStore.get(key);
      if (val === undefined || val === null) return null;
      if (options.type === 'json') {
        try {
          return typeof val === 'string' ? JSON.parse(val) : val;
        } catch {
          return null;
        }
      }
      return val;
    },
    async getWithMetadata(key, options = {}) {
      const val = memoryStore.get(key);
      if (val === undefined || val === null) return null;
      let data = val;
      if (options.type === 'json') {
        try {
          data = typeof val === 'string' ? JSON.parse(val) : val;
        } catch {
          return null;
        }
      }
      return { data, etag: memoryEtags.get(key) || null, metadata: {} };
    },
    async getJSON(key) {
      const val = memoryStore.get(key);
      if (val === undefined || val === null) return null;
      try {
        return typeof val === 'string' ? JSON.parse(val) : val;
      } catch {
        return null;
      }
    },
    async set(key, value, options = {}) {
      const exists = memoryStore.has(key);
      const currentEtag = memoryEtags.get(key) || null;
      if (options?.onlyIfNew && exists) {
        return { etag: currentEtag, modified: false };
      }
      if (options?.onlyIfMatch && (!exists || currentEtag !== options.onlyIfMatch)) {
        return { etag: currentEtag, modified: false };
      }
      memoryStore.set(key, typeof value === 'string' ? value : JSON.stringify(value));
      const etag = nextMemEtag();
      memoryEtags.set(key, etag);
      return { etag, modified: true };
    },
    async setJSON(key, value, options = {}) {
      return this.set(key, JSON.stringify(value), options);
    },
    async delete(key) {
      memoryStore.delete(key);
      memoryEtags.delete(key);
    },
    async list(options = {}) {
      const prefix = options.prefix || '';
      const blobs = [];
      for (const [k] of memoryStore.entries()) {
        if (k.startsWith(prefix)) blobs.push({ key: k });
      }
      return { blobs };
    },
  };

  if (!realStore) return memAdapter;

  return {
    async get(key, options = {}) {
      try {
        return await realStore.get(key, options);
      } catch (err) {
        if (isBlobsConfigured()) throw err;
        return memAdapter.get(key, options);
      }
    },
    async getWithMetadata(key, options = {}) {
      if (typeof realStore.getWithMetadata === 'function') {
        return await realStore.getWithMetadata(key, options);
      }
      const data = await this.get(key, options);
      return data === null ? null : { data, etag: null, metadata: {} };
    },
    async getJSON(key) {
      try {
        if (typeof realStore.getJSON === 'function') {
          return await realStore.getJSON(key);
        }
        return await realStore.get(key, { type: 'json' });
      } catch (err) {
        if (isBlobsConfigured()) throw err;
        return memAdapter.getJSON(key);
      }
    },
    async set(key, value, options) {
      const serialized = typeof value === 'string' ? value : JSON.stringify(value);
      try {
        const rawRes = await realStore.set(key, serialized, options);
        const result = normalizeWriteResult(rawRes);
        if (result.modified) {
          memoryStore.set(key, serialized);
          if (result.etag) memoryEtags.set(key, result.etag);
        }
        return result;
      } catch (err) {
        if (options?.onlyIfMatch || options?.onlyIfNew || isBlobsConfigured()) throw err;
        return await memAdapter.set(key, serialized, options);
      }
    },
    async setJSON(key, value, options) {
      const serialized = JSON.stringify(value);
      try {
        const rawRes =
          typeof realStore.setJSON === 'function'
            ? await realStore.setJSON(key, value, options)
            : await realStore.set(key, serialized, options);
        const result = normalizeWriteResult(rawRes);
        if (result.modified) {
          memoryStore.set(key, serialized);
          if (result.etag) memoryEtags.set(key, result.etag);
        }
        return result;
      } catch (err) {
        if (options?.onlyIfMatch || options?.onlyIfNew || isBlobsConfigured()) throw err;
        return await memAdapter.setJSON(key, value, options);
      }
    },
    async delete(key) {
      try {
        await realStore.delete(key);
      } catch (err) {
        if (isBlobsConfigured()) throw err;
      }
      await memAdapter.delete(key);
    },
    async list(options = {}) {
      try {
        return await realStore.list(options);
      } catch (err) {
        if (isBlobsConfigured()) throw err;
        return memAdapter.list(options);
      }
    },
  };
}

export function normalizePhone(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

export function normalizePhoneKey(phone) {
  const norm = normalizePhone(phone);
  return norm.length >= 9 ? norm : '';
}

function isGenericClientName(name) {
  const clean = String(name || '').trim().toLowerCase();
  return !clean || clean === 'cliente' || clean === 'clienta' || clean === 'cliente habitual' || clean === 'clienta habitual' || clean === 'clienta en salón';
}

function mergeClientTreatmentsList(existingList = [], incomingList = []) {
  const byKey = new Map();
  const pushItem = (t, preferIncoming = false) => {
    if (!t || typeof t !== 'object') return;
    const key = t.id ? `id:${String(t.id)}` : `sig:${t.date || ''}|${t.name || ''}|${t.formula || ''}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, { ...t });
    } else {
      const merged = preferIncoming ? { ...prev, ...t } : { ...t, ...prev };
      const mergedBefore = t.beforePhoto || t.photos?.before || prev.beforePhoto || prev.photos?.before || '';
      const mergedAfter = t.afterPhoto || t.photos?.after || prev.afterPhoto || prev.photos?.after || '';
      merged.beforePhoto = mergedBefore;
      merged.afterPhoto = mergedAfter;
      merged.photo = t.photo || prev.photo || '';
      if (t.photos || prev.photos || mergedBefore || mergedAfter) {
        merged.photos = {
          ...(prev.photos || {}),
          ...(t.photos || {}),
          ...(mergedBefore ? { before: mergedBefore } : {}),
          ...(mergedAfter ? { after: mergedAfter } : {}),
        };
      }
      byKey.set(key, merged);
    }
  };
  (Array.isArray(existingList) ? existingList : []).forEach((t) => pushItem(t, false));
  (Array.isArray(incomingList) ? incomingList : []).forEach((t) => pushItem(t, true));
  return Array.from(byKey.values()).sort((a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0));
}

export function normalizeBono(b) {
  if (!b || typeof b !== 'object') return b;
  const label = String(b.title || b.name || 'Bono VIP').trim();
  const total = Math.max(1, Number(b.total ?? b.totalSessions ?? 4) || 4);
  const used = Math.max(0, Math.min(total, Number(b.used ?? b.usedSessions ?? 0) || 0));
  return {
    ...b,
    title: label,
    name: label,
    total,
    used,
    totalSessions: total,
    usedSessions: used,
  };
}

function mergeClientBonosList(existingList = [], incomingList = []) {
  const byKey = new Map();
  const pushBono = (raw) => {
    if (!raw || typeof raw !== 'object') return;
    const b = normalizeBono(raw);
    const key = b.id ? `id:${String(b.id)}` : `title:${String(b.title || b.name || '')}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, b);
    } else {
      const total = Math.max(Number(prev.total || 0), Number(b.total || 0));
      const used = Math.min(total, Math.max(Number(prev.used || 0), Number(b.used || 0)));
      byKey.set(key, {
        ...prev,
        ...b,
        total,
        used,
        totalSessions: total,
        usedSessions: used,
      });
    }
  };
  (Array.isArray(existingList) ? existingList : []).forEach(pushBono);
  (Array.isArray(incomingList) ? incomingList : []).forEach(pushBono);
  return Array.from(byKey.values());
}

function mergeClientConsent(existingConsent, incomingConsent) {
  if (incomingConsent?.revokedAt) return incomingConsent;
  if (existingConsent?.revokedAt && !incomingConsent?.signedAt) return existingConsent;
  if (existingConsent?.signed && !incomingConsent?.signed) return existingConsent;
  return incomingConsent || existingConsent;
}

export function mergeClientRecords(existing, incoming, { isSameId = false } = {}) {
  if (!existing) return incoming;
  if (!incoming) return existing;

  const sameId = isSameId || String(existing.id) === String(incoming.id);
  const now = Date.now();

  if (sameId) {
    return {
      ...existing,
      ...incoming,
      id: String(existing.id),
      name: !isGenericClientName(incoming.name) ? incoming.name : (existing.name || incoming.name || ''),
      phone: incoming.phone || existing.phone || '',
      avatar: incoming.avatar || existing.avatar || '',
      photo: incoming.photo || existing.photo || '',
      treatments: Array.isArray(incoming.treatments) ? incoming.treatments : (existing.treatments || []),
      bonos: Array.isArray(incoming.bonos) ? incoming.bonos : (existing.bonos || []),
      consent: mergeClientConsent(existing.consent, incoming.consent),
      updatedAt: Math.max(Number(existing.updatedAt || 0), Number(incoming.updatedAt || 0), now),
    };
  }

  const existingLast = String(existing.lastVisit || '').trim();
  const incomingLast = String(incoming.lastVisit || '').trim();
  const isWeakLast = (v) => !v || v === 'Alta QR' || v === 'Alta nueva';
  const mergedLastVisit = !isWeakLast(existingLast)
    ? existingLast
    : (!isWeakLast(incomingLast) ? incomingLast : existingLast || incomingLast);

  return {
    ...incoming,
    ...existing,
    id: String(existing.id),
    name: !isGenericClientName(existing.name) ? existing.name : (incoming.name || existing.name || ''),
    phone: existing.phone || incoming.phone || '',
    email: existing.email || incoming.email || '',
    avatar: existing.avatar || incoming.avatar || '',
    photo: existing.photo || incoming.photo || '',
    treatment: existing.treatment || incoming.treatment || '',
    formulaType: existing.formulaType || incoming.formulaType,
    nailShape: existing.nailShape || incoming.nailShape,
    nailColor: existing.nailColor || incoming.nailColor,
    colorFormula: existing.colorFormula || incoming.colorFormula || '',
    cabinProtocol: existing.cabinProtocol || incoming.cabinProtocol || '',
    allergyAlert: existing.allergyAlert || incoming.allergyAlert || '',
    notes: existing.notes || incoming.notes || '',
    lastVisit: mergedLastVisit,
    noShowCount: Math.max(Number(existing.noShowCount || 0), Number(incoming.noShowCount || 0)),
    completedVisits: Math.max(Number(existing.completedVisits || 0), Number(incoming.completedVisits || 0)),
    isWalkInOnly: Boolean(existing.isWalkInOnly || incoming.isWalkInOnly),
    reliabilityScore:
      existing.reliabilityScore !== undefined
        ? Number(existing.reliabilityScore)
        : (incoming.reliabilityScore !== undefined ? Number(incoming.reliabilityScore) : 100),
    bonos: mergeClientBonosList(existing.bonos, incoming.bonos),
    treatments: mergeClientTreatmentsList(existing.treatments, incoming.treatments),
    consent: mergeClientConsent(existing.consent, incoming.consent),
    updatedAt: Math.max(Number(existing.updatedAt || 0), Number(incoming.updatedAt || 0), now),
  };
}

export function dedupeClientsByPhone(list = []) {
  if (!Array.isArray(list)) return [];
  const result = [];
  const idxById = new Map();
  const idxByPhone = new Map();

  for (const item of list) {
    if (!item || !item.id) continue;
    const idStr = String(item.id);
    const phoneKey = normalizePhoneKey(item.phone);

    let matchIdx = idxById.get(idStr);
    let matchedSameId = matchIdx !== undefined;
    if (matchIdx === undefined && phoneKey) {
      matchIdx = idxByPhone.get(phoneKey);
      matchedSameId = false;
    }

    if (matchIdx !== undefined) {
      const merged = mergeClientRecords(result[matchIdx], item, { isSameId: matchedSameId });
      result[matchIdx] = merged;
      idxById.set(String(merged.id), matchIdx);
      const mergedPhoneKey = normalizePhoneKey(merged.phone);
      if (mergedPhoneKey) idxByPhone.set(mergedPhoneKey, matchIdx);
    } else {
      const nextIdx = result.length;
      result.push(item);
      idxById.set(idStr, nextIdx);
      if (phoneKey) idxByPhone.set(phoneKey, nextIdx);
    }
  }
  return result;
}

export function upsertClientRecord(list = [], incomingClient) {
  const cleanList = dedupeClientsByPhone(Array.isArray(list) ? list : []);
  if (!incomingClient || !incomingClient.id) {
    return { clients: cleanList, client: incomingClient || null, merged: false };
  }
  const incomingId = String(incomingClient.id);
  const incomingPhoneKey = normalizePhoneKey(incomingClient.phone);

  let idx = cleanList.findIndex((c) => String(c.id) === incomingId);
  let isSameId = idx !== -1;
  if (idx === -1 && incomingPhoneKey) {
    idx = cleanList.findIndex((c) => normalizePhoneKey(c.phone) === incomingPhoneKey);
    isSameId = false;
  }

  if (idx !== -1) {
    const mergedClient = mergeClientRecords(cleanList[idx], incomingClient, { isSameId });
    const nextList = cleanList.map((c, i) => (i === idx ? mergedClient : c));
    const finalClients = dedupeClientsByPhone(nextList);
    const canonical = finalClients.find((c) => String(c.id) === String(mergedClient.id)) || mergedClient;
    return { clients: finalClients, client: canonical, merged: true };
  }

  const finalClients = dedupeClientsByPhone([incomingClient, ...cleanList]);
  const canonical = finalClients.find((c) => String(c.id) === incomingId) || incomingClient;
  return { clients: finalClients, client: canonical, merged: false };
}

export async function getShopConfig(shopSlug) {
  const store = getBeautyStore();
  const key = `shops/${shopSlug}/config`;
  let config = await store.getJSON(key);
  if (!config && (shopSlug === 'campodonico-nails' || shopSlug === 'default')) {
    config = { ...SHOP_CAMPODONICO_NAILS_CONFIG, slug: shopSlug === 'default' ? 'campodonico-nails' : shopSlug };
    await store.setJSON(key, config);
  } else if (!config && shopSlug === 'peluqueria-estetica') {
    config = { ...SHOP_PELUQUERIA_ESTETICA_CONFIG, slug: 'peluqueria-estetica' };
    await store.setJSON(key, config);
  }
  return config;
}

export async function setShopConfig(shopSlug, config) {
  const store = getBeautyStore();
  await store.setJSON(`shops/${shopSlug}/config`, { ...config, slug: shopSlug, updatedAt: Date.now() });
  await bumpShopVersion(shopSlug);
}

export async function getShopsIndex() {
  const store = getBeautyStore();
  let index = await store.getJSON('platform/shops_index');
  if (!index || !Array.isArray(index.shops)) {
    index = {
      shops: [
        {
          slug: SHOP_CAMPODONICO_NAILS_CONFIG.slug,
          name: SHOP_CAMPODONICO_NAILS_CONFIG.name,
          vertical: 'nails',
          status: 'active',
          pin: SHOP_CAMPODONICO_NAILS_CONFIG.pin,
          phone: SHOP_CAMPODONICO_NAILS_CONFIG.phone,
          address: SHOP_CAMPODONICO_NAILS_CONFIG.address,
          barberCount: SHOP_CAMPODONICO_NAILS_CONFIG.barbers.length,
          servicesCount: SHOP_CAMPODONICO_NAILS_CONFIG.services.length,
          createdAt: SHOP_CAMPODONICO_NAILS_CONFIG.createdAt,
        },
        {
          slug: SHOP_PELUQUERIA_ESTETICA_CONFIG.slug,
          name: SHOP_PELUQUERIA_ESTETICA_CONFIG.name,
          vertical: 'peluqueria',
          status: 'active',
          pin: SHOP_PELUQUERIA_ESTETICA_CONFIG.pin,
          phone: SHOP_PELUQUERIA_ESTETICA_CONFIG.phone,
          address: SHOP_PELUQUERIA_ESTETICA_CONFIG.address,
          barberCount: SHOP_PELUQUERIA_ESTETICA_CONFIG.barbers.length,
          servicesCount: SHOP_PELUQUERIA_ESTETICA_CONFIG.services.length,
          createdAt: SHOP_PELUQUERIA_ESTETICA_CONFIG.createdAt,
        },
      ],
    };
    await store.setJSON('platform/shops_index', index);
  }
  return index;
}

export async function setShopsIndex(index) {
  const store = getBeautyStore();
  await store.setJSON('platform/shops_index', index);
}

export async function getShopAppointments(shopSlug) {
  const store = getBeautyStore();
  const data = await store.getJSON(`shops/${shopSlug}/appointments`);
  return Array.isArray(data) ? data : [];
}

export async function setShopAppointments(shopSlug, appointments) {
  const store = getBeautyStore();
  await store.setJSON(`shops/${shopSlug}/appointments`, Array.isArray(appointments) ? appointments : []);
  await bumpShopVersion(shopSlug);
}

export async function getShopQueue(shopSlug) {
  const store = getBeautyStore();
  const data = await store.getJSON(`shops/${shopSlug}/queue`);
  return Array.isArray(data) ? data : [];
}

export async function setShopQueue(shopSlug, queue) {
  const store = getBeautyStore();
  await store.setJSON(`shops/${shopSlug}/queue`, Array.isArray(queue) ? queue : []);
  await bumpShopVersion(shopSlug);
}

export async function getShopClients(shopSlug) {
  const store = getBeautyStore();
  const data = await store.getJSON(`shops/${shopSlug}/clients`);
  return Array.isArray(data) ? data : [];
}

export async function setShopClients(shopSlug, clients) {
  const store = getBeautyStore();
  const deduped = dedupeClientsByPhone(Array.isArray(clients) ? clients : []);
  await store.setJSON(`shops/${shopSlug}/clients`, deduped);
  await bumpShopVersion(shopSlug);
}

export function hashClientIp(request) {
  let rawIp = 'unknown';
  try {
    if (request?.headers && typeof request.headers.get === 'function') {
      const nfIp = request.headers.get('x-nf-client-connection-ip');
      const xff = request.headers.get('x-forwarded-for');
      const clientIp = request.headers.get('client-ip');
      rawIp = (nfIp || (xff ? xff.split(',')[0] : '') || clientIp || 'unknown').trim();
    }
  } catch {
    rawIp = 'unknown';
  }
  return crypto.createHash('sha256').update(String(rawIp || 'unknown')).digest('hex').slice(0, 16);
}

export async function getRateLimitState(shopSlug, ipHash) {
  const store = getBeautyStore();
  return await store.getJSON(`ratelimit_${shopSlug}_${ipHash}`);
}

export async function setRateLimitState(shopSlug, ipHash, state) {
  const store = getBeautyStore();
  await store.setJSON(`ratelimit_${shopSlug}_${ipHash}`, state);
}

export async function clearRateLimitState(shopSlug, ipHash) {
  const store = getBeautyStore();
  await store.delete(`ratelimit_${shopSlug}_${ipHash}`);
}

export async function getAuditLog(shopSlug) {
  const store = getBeautyStore();
  const entries = await store.getJSON(`audit_${shopSlug}`);
  return Array.isArray(entries) ? entries : [];
}

export async function appendAuditLog(shopSlug, action, detail = {}) {
  const store = getBeautyStore();
  const key = `audit_${shopSlug}`;
  const existing = await store.getJSON(key);
  const list = Array.isArray(existing) ? existing : [];
  const safeDetail = detail && typeof detail === 'object' ? { ...detail } : { info: String(detail || '') };
  delete safeDetail.pin;
  delete safeDetail.providedPin;
  delete safeDetail.password;
  const entry = {
    ts: new Date().toISOString(),
    action: String(action || 'unknown'),
    detail: safeDetail,
  };
  const next = [...list, entry].slice(-100);
  await store.setJSON(key, next);
  return entry;
}

export async function getShopSales(shopSlug) {
  const store = getBeautyStore();
  const data = await store.getJSON(`shops/${shopSlug}/sales`);
  return Array.isArray(data) ? data : [];
}

export async function setShopSales(shopSlug, sales) {
  const store = getBeautyStore();
  await store.setJSON(`shops/${shopSlug}/sales`, Array.isArray(sales) ? sales.slice(0, 500) : []);
  await bumpShopVersion(shopSlug);
}

// ============================================================================
// Distributed Atomic CAS Updates, Monotonic Sync Version, Signed Media & Backups
// ============================================================================

export async function updateJSONAtomic(key, fallbackDefault, mutatorFn, options = {}) {
  const store = options?.store || getBeautyStore();
  const maxAttempts = Math.max(1, Number(options?.maxAttempts) || 6);
  if (typeof store.getWithMetadata === 'function') {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const res = await store.getWithMetadata(key, { type: 'json' });
      const current = res?.data ?? fallbackDefault;
      const nextVal = await mutatorFn(current);
      const writeOpts = res?.etag ? { onlyIfMatch: res.etag } : { onlyIfNew: true };
      try {
        const writeRes = await store.setJSON(key, nextVal, writeOpts);
        if (!writeRes || writeRes.modified !== false) {
          return nextVal;
        }
        if (attempt === maxAttempts - 1) {
          throw new Error(`atomic_cas_conflict:${key}`);
        }
      } catch (err) {
        if (attempt === maxAttempts - 1) throw err;
      }
      const backoffMs = 20 * (attempt + 1) + Math.floor(Math.random() * 15);
      await new Promise((r) => setTimeout(r, backoffMs));
    }
  }
  return await withShopLock(`blob:${key}`, async () => {
    const current = (await store.getJSON(key)) ?? fallbackDefault;
    const nextVal = await mutatorFn(current);
    await store.setJSON(key, nextVal);
    return nextVal;
  });
}

export async function getShopVersion(shopSlug) {
  const store = getBeautyStore();
  const meta = await store.getJSON(`shops/${shopSlug}/meta`);
  return Number(meta?.version) || 0;
}

export async function bumpShopVersion(shopSlug) {
  if (!shopSlug) return 0;
  const store = getBeautyStore();
  const metaKey = `shops/${shopSlug}/meta`;
  const prev = await store.getJSON(metaKey);
  const now = Date.now();
  const nextVersion = Math.max(now, (Number(prev?.version) || 0) + 1);
  await store.setJSON(metaKey, { version: nextVersion, updatedAt: now });
  return nextVersion;
}

function getMediaSigningSecret(shopPin) {
  const serverSecret = (typeof process !== 'undefined' && process.env?.ADMIN_SECRET) || 'local-dev-media-key';
  return crypto.createHmac('sha256', serverSecret).update(String(shopPin || '0000')).digest();
}

export function signMediaToken(shopSlug, mediaId, shopPin) {
  const key = getMediaSigningSecret(shopPin);
  return crypto
    .createHmac('sha256', key)
    .update(`${String(shopSlug)}:${String(mediaId)}`)
    .digest('hex')
    .slice(0, 32);
}

export function verifyMediaToken(shopSlug, mediaId, sig, shopPin) {
  if (!sig || !shopSlug || !mediaId) return false;
  const expected = signMediaToken(shopSlug, mediaId, shopPin);
  const a = Buffer.from(String(sig), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildSignedMediaUrl(shopSlug, mediaId, shopPin) {
  const sig = signMediaToken(shopSlug, mediaId, shopPin);
  return `/api/shops/${encodeURIComponent(shopSlug)}/media/${mediaId}?sig=${sig}`;
}

export async function putMediaDataUrl(shopSlug, dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const base64Clean = match[2].replace(/\s+/g, '');
  const approxBytes = Math.floor((base64Clean.length * 3) / 4);
  if (approxBytes > 2.5 * 1024 * 1024) return null;

  const mediaId = crypto.createHash('sha256').update(base64Clean).digest('hex').slice(0, 24);
  const store = getBeautyStore();
  await store.setJSON(`shops/${shopSlug}/media/${mediaId}`, {
    mimeType,
    base64: base64Clean,
    updatedAt: Date.now(),
  });
  return { mediaId, mimeType };
}

export async function getMediaBlob(shopSlug, mediaId) {
  if (!mediaId || !/^[a-f0-9]{16,64}$/i.test(String(mediaId))) return null;
  const store = getBeautyStore();
  const rec = await store.getJSON(`shops/${shopSlug}/media/${mediaId}`);
  if (!rec || !rec.base64) return null;
  return {
    mimeType: rec.mimeType || 'image/jpeg',
    buffer: Buffer.from(rec.base64, 'base64'),
  };
}

export async function deleteMediaBlob(shopSlug, mediaId) {
  if (!mediaId || !/^[a-f0-9]{16,64}$/i.test(String(mediaId))) return;
  const store = getBeautyStore();
  await store.delete(`shops/${shopSlug}/media/${mediaId}`);
}

const MEDIA_PATH_RE = /^\/api\/shops\/[^/]+\/media\/([a-f0-9]{16,64})/i;

export function extractMediaIdsFromClient(client) {
  const ids = new Set();
  if (!client || typeof client !== 'object') return ids;
  const inspect = (val) => {
    if (typeof val !== 'string') return;
    const m = val.match(MEDIA_PATH_RE);
    if (m?.[1]) ids.add(m[1]);
  };
  inspect(client.avatar);
  inspect(client.photo);
  inspect(client.consent?.signatureDataUrl);
  if (Array.isArray(client.treatments)) {
    for (const t of client.treatments) {
      inspect(t?.beforePhoto);
      inspect(t?.afterPhoto);
      inspect(t?.photo);
      inspect(t?.photos?.before);
      inspect(t?.photos?.after);
    }
  }
  if (Array.isArray(client.gallery)) {
    for (const g of client.gallery) {
      if (typeof g === 'string') inspect(g);
      else if (g && typeof g === 'object') {
        inspect(g.url);
        inspect(g.beforePhoto);
        inspect(g.afterPhoto);
      }
    }
  }
  return ids;
}

export async function offloadClientMedia(shopSlug, clientObj, shopPin) {
  if (!clientObj || typeof clientObj !== 'object') return clientObj;
  const clone = { ...clientObj };
  const convertField = async (val) => {
    if (typeof val !== 'string') return val;
    if (val.startsWith('data:image/')) {
      const saved = await putMediaDataUrl(shopSlug, val);
      if (saved) return buildSignedMediaUrl(shopSlug, saved.mediaId, shopPin);
    }
    const existingMatch = val.match(MEDIA_PATH_RE);
    if (existingMatch?.[1]) {
      return buildSignedMediaUrl(shopSlug, existingMatch[1], shopPin);
    }
    return val;
  };

  if (clone.avatar) clone.avatar = await convertField(clone.avatar);
  if (clone.photo) clone.photo = await convertField(clone.photo);
  if (clone.consent && typeof clone.consent === 'object' && clone.consent.signatureDataUrl) {
    clone.consent = {
      ...clone.consent,
      signatureDataUrl: await convertField(clone.consent.signatureDataUrl),
    };
  }
  if (Array.isArray(clone.treatments)) {
    clone.treatments = await Promise.all(
      clone.treatments.map(async (t) => {
        if (!t || typeof t !== 'object') return t;
        const copy = { ...t };
        if (copy.beforePhoto) copy.beforePhoto = await convertField(copy.beforePhoto);
        if (copy.afterPhoto) copy.afterPhoto = await convertField(copy.afterPhoto);
        if (copy.photo) copy.photo = await convertField(copy.photo);
        if (copy.photos && typeof copy.photos === 'object') {
          const nextPhotos = { ...copy.photos };
          if (nextPhotos.before) nextPhotos.before = await convertField(nextPhotos.before);
          if (nextPhotos.after) nextPhotos.after = await convertField(nextPhotos.after);
          copy.photos = nextPhotos;
        }
        return copy;
      })
    );
  }
  if (Array.isArray(clone.gallery)) {
    clone.gallery = await Promise.all(
      clone.gallery.map(async (g) => {
        if (typeof g === 'string') return await convertField(g);
        if (g && typeof g === 'object') {
          return {
            ...g,
            ...(g.url ? { url: await convertField(g.url) } : {}),
            ...(g.beforePhoto ? { beforePhoto: await convertField(g.beforePhoto) } : {}),
            ...(g.afterPhoto ? { afterPhoto: await convertField(g.afterPhoto) } : {}),
          };
        }
        return g;
      })
    );
  }
  return clone;
}

export function refreshClientMediaSignatures(shopSlug, clients, shopPin) {
  if (!Array.isArray(clients)) return [];
  const resign = (val) => {
    if (typeof val !== 'string') return val;
    const m = val.match(MEDIA_PATH_RE);
    if (!m?.[1]) return val;
    return buildSignedMediaUrl(shopSlug, m[1], shopPin);
  };
  return clients.map((c) => {
    if (!c || typeof c !== 'object') return c;
    const next = { ...c };
    if (next.avatar) next.avatar = resign(next.avatar);
    if (next.photo) next.photo = resign(next.photo);
    if (next.consent && typeof next.consent === 'object' && next.consent.signatureDataUrl) {
      next.consent = {
        ...next.consent,
        signatureDataUrl: resign(next.consent.signatureDataUrl),
      };
    }
    if (Array.isArray(next.treatments)) {
      next.treatments = next.treatments.map((t) =>
        t && typeof t === 'object'
          ? {
              ...t,
              ...(t.beforePhoto ? { beforePhoto: resign(t.beforePhoto) } : {}),
              ...(t.afterPhoto ? { afterPhoto: resign(t.afterPhoto) } : {}),
              ...(t.photo ? { photo: resign(t.photo) } : {}),
              ...(t.photos && typeof t.photos === 'object'
                ? {
                    photos: {
                      ...t.photos,
                      ...(t.photos.before ? { before: resign(t.photos.before) } : {}),
                      ...(t.photos.after ? { after: resign(t.photos.after) } : {}),
                    },
                  }
                : {}),
            }
          : t
      );
    }
    if (Array.isArray(next.gallery)) {
      next.gallery = next.gallery.map((g) => {
        if (typeof g === 'string') return resign(g);
        if (g && typeof g === 'object') {
          return {
            ...g,
            ...(g.url ? { url: resign(g.url) } : {}),
            ...(g.beforePhoto ? { beforePhoto: resign(g.beforePhoto) } : {}),
            ...(g.afterPhoto ? { afterPhoto: resign(g.afterPhoto) } : {}),
          };
        }
        return g;
      });
    }
    return next;
  });
}

export async function cleanupOrphanedClientMedia(shopSlug, deletedClient, remainingClients) {
  const deletedIds = extractMediaIdsFromClient(deletedClient);
  if (deletedIds.size === 0) return [];
  const activeIds = new Set();
  for (const c of Array.isArray(remainingClients) ? remainingClients : []) {
    for (const id of extractMediaIdsFromClient(c)) activeIds.add(id);
  }
  const removed = [];
  for (const id of deletedIds) {
    if (!activeIds.has(id)) {
      await deleteMediaBlob(shopSlug, id);
      removed.push(id);
    }
  }
  return removed;
}

export async function offloadMarketingPromosMedia(shopSlug, promos, shopPin) {
  if (!Array.isArray(promos)) return [];
  const cleanList = promos.filter((p) => p && typeof p === 'object').slice(0, 8);
  const out = [];
  for (const p of cleanList) {
    let imageUrl = typeof p.imageUrl === 'string' ? p.imageUrl.trim() : '';
    if (imageUrl.startsWith('data:image/')) {
      const saved = await putMediaDataUrl(shopSlug, imageUrl);
      if (saved) imageUrl = buildSignedMediaUrl(shopSlug, saved.mediaId, shopPin);
    } else if (imageUrl) {
      const m = imageUrl.match(MEDIA_PATH_RE);
      if (m?.[1]) imageUrl = buildSignedMediaUrl(shopSlug, m[1], shopPin);
    }
    out.push({
      id: String(p.id || `promo-${Date.now()}-${out.length}`).slice(0, 48),
      title: String(p.title || 'Promoción').trim().slice(0, 60),
      price: String(p.price || '').trim().slice(0, 20),
      detail: String(p.detail || '').trim().slice(0, 140),
      cta: String(p.cta || 'Reservar ahora').trim().slice(0, 80),
      serviceId: String(p.serviceId || '').trim().slice(0, 48),
      imageUrl,
      active: p.active !== false,
      createdAt: Number(p.createdAt) || Date.now(),
    });
  }
  return out;
}

export async function cleanupOrphanedPromoMedia(shopSlug, prevPromos, nextPromos) {
  const extract = (list) => {
    const ids = new Set();
    for (const p of Array.isArray(list) ? list : []) {
      const m = typeof p?.imageUrl === 'string' ? p.imageUrl.match(MEDIA_PATH_RE) : null;
      if (m?.[1]) ids.add(m[1]);
    }
    return ids;
  };
  const oldIds = extract(prevPromos);
  const keepIds = extract(nextPromos);
  const removed = [];
  for (const id of oldIds) {
    if (!keepIds.has(id)) {
      await deleteMediaBlob(shopSlug, id);
      removed.push(id);
    }
  }
  return removed;
}

export async function maybeCreateDailySnapshot(shopSlug, { force = false } = {}) {
  if (!shopSlug) return { created: false };
  const store = getBeautyStore();
  const today = new Date().toISOString().slice(0, 10);
  const indexKey = `shops/${shopSlug}/backups/index`;
  const existing = await store.getJSON(indexKey);
  const list = Array.isArray(existing) ? existing : [];

  if (!force && list.some((b) => b.date === today)) {
    return { created: false, date: today };
  }

  const [appointments, queue, clients, dailySales] = await Promise.all([
    getShopAppointments(shopSlug),
    getShopQueue(shopSlug),
    getShopClients(shopSlug),
    getShopSales(shopSlug),
  ]);

  const counts = {
    clients: clients.length,
    appointments: appointments.length,
    queue: queue.length,
    sales: dailySales.length,
  };

  await store.setJSON(`shops/${shopSlug}/backups/${today}`, {
    date: today,
    createdAt: Date.now(),
    appointments,
    queue,
    clients,
    dailySales,
  });

  const filtered = list.filter((b) => b.date !== today);
  const nextIndex = [{ date: today, createdAt: Date.now(), counts }, ...filtered].sort((a, b) =>
    String(b.date).localeCompare(String(a.date))
  );

  const kept = nextIndex.slice(0, 14);
  const pruned = nextIndex.slice(14);
  await store.setJSON(indexKey, kept);
  for (const old of pruned) {
    if (old?.date) await store.delete(`shops/${shopSlug}/backups/${old.date}`);
  }
  return { created: true, date: today, counts };
}

export async function listShopBackups(shopSlug) {
  const store = getBeautyStore();
  const list = await store.getJSON(`shops/${shopSlug}/backups/index`);
  return Array.isArray(list) ? list : [];
}

export async function restoreShopBackup(shopSlug, dateKey) {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey))) return null;
  const store = getBeautyStore();
  const snapshot = await store.getJSON(`shops/${shopSlug}/backups/${dateKey}`);
  if (!snapshot) return null;

  await setShopAppointments(shopSlug, Array.isArray(snapshot.appointments) ? snapshot.appointments : []);
  await setShopQueue(shopSlug, Array.isArray(snapshot.queue) ? snapshot.queue : []);
  await setShopClients(shopSlug, Array.isArray(snapshot.clients) ? snapshot.clients : []);
  await setShopSales(shopSlug, Array.isArray(snapshot.dailySales) ? snapshot.dailySales : []);

  return {
    restored: true,
    date: dateKey,
    counts: {
      clients: Array.isArray(snapshot.clients) ? snapshot.clients.length : 0,
      appointments: Array.isArray(snapshot.appointments) ? snapshot.appointments.length : 0,
      queue: Array.isArray(snapshot.queue) ? snapshot.queue.length : 0,
      sales: Array.isArray(snapshot.dailySales) ? snapshot.dailySales.length : 0,
    },
  };
}
