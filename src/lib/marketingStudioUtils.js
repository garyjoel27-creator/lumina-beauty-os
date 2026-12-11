/**
 * src/lib/marketingStudioUtils.js
 * Generador 100% local en HTML5 Canvas para Estudio Marketing 9:16 y 1:1 (LUMINA Beauty).
 * Estética Quiet Luxury (Marfil Seda, Oro Rosa y Champán), adaptación estricta por vertical
 * (nails vs peluqueria — cero vocabulario de uñas en edición peluquería/estética).
 */

import { buildCustomerPortalUrl, normalizeShopSlug, DEFAULT_SHOP_SLUG } from './shopUtils.js';
import { generateQrDataUrl } from './qrGenerator.js';

export const MARKETING_RATIOS = {
  story: {
    id: 'story',
    label: '9:16 Stories / TikTok',
    shortLabel: '9:16',
    width: 1080,
    height: 1920,
  },
  post: {
    id: 'post',
    label: '1:1 Feed / WhatsApp',
    shortLabel: '1:1',
    width: 1080,
    height: 1080,
  },
};

export const MARKETING_TEMPLATES = [
  {
    id: 'before_after',
    label: 'Antes / Después',
    badge: 'ATELIER EDITORIAL',
    subtitle: 'Resultado listo para Stories, TikTok o WhatsApp',
  },
  {
    id: 'bono_promo',
    label: 'Promo / Producto',
    badge: 'PROMO ATELIER',
    subtitle: 'Sube foto de producto o bono y publícala para reservar',
  },
  {
    id: 'free_slot',
    label: 'Hueco Libre',
    badge: 'DISPONIBLE HOY',
    subtitle: 'Cubre una cancelación al instante con QR',
  },
];

export function getBeautyMarketingPresets(vertical = 'nails') {
  if (vertical === 'peluqueria') {
    return {
      defaultService: 'Balayage & Brushing Seda',
      defaultDetail: 'Iluminación suave + tratamiento hidratante sin amoníaco',
      bonoPresets: [
        {
          id: 'bono-4-brushing',
          title: 'Bono 4 Sesiones Brushing',
          price: '110€',
          detail: '4 lavados ritual + peinado editorial · Válido 6 meses',
          cta: 'Reserva tu bono en recepción o por WhatsApp',
        },
        {
          id: 'pack-balayage-spa',
          title: 'Pack Balayage & Spa',
          price: '95€',
          detail: 'Color personalizado + mascarilla keratina + corte de puntas',
          cta: 'Plazas limitadas esta semana · Reserva online',
        },
        {
          id: 'bono-cabina-facial',
          title: 'Bono 3 Cabinas Faciales',
          price: '135€',
          detail: 'Limpieza profunda + vitamina C + velo calmante',
          cta: 'Ideal para regalo o rutina mensual de luminosidad',
        },
      ],
      slotPresets: [
        {
          id: 'hoy-tarde',
          slotLabel: 'HOY · 17:30',
          serviceName: 'Color, Brushing o Cabina Facial',
          note: 'Último hueco libre de la tarde en el salón. Reserva en 10 segundos.',
        },
        {
          id: 'manana-manana',
          slotLabel: 'MAÑANA · 11:00',
          serviceName: 'Tratamiento Capilar o Estética',
          note: 'Hueco recién liberado en agenda. Resérvalo directo sin llamar.',
        },
      ],
    };
  }

  return {
    defaultService: 'Manicura Rusa & Cover Pink',
    defaultDetail: 'Nivelación con goma base + acabado brillo cristal',
    bonoPresets: [
      {
        id: 'bono-4-manicuras',
        title: 'Bono 4 Manicuras Spa',
        price: '90€',
        detail: '4 sesiones semipermanente o refuerzo · Ahorra 20€',
        cta: 'Pide tu bono en recepción o reserva online',
      },
      {
        id: 'pack-mani-pedi',
        title: 'Ritual Mani + Pedi Luxe',
        price: '58€',
        detail: 'Manicura completa + pedicura spa exfoliante con hidratación',
        cta: 'Plazas limitadas esta semana · Reserva en 10 seg',
      },
      {
        id: 'gift-atelier',
        title: 'Tarjeta Regalo Atelier',
        price: '50€',
        detail: 'Un momento de cuidado para sus manos y pies en nuestro salón',
        cta: 'Disponible en el salón o por WhatsApp',
      },
    ],
    slotPresets: [
      {
        id: 'hoy-tarde',
        slotLabel: 'HOY · 17:30',
        serviceName: 'Manicura Rusa o Pedicura Spa',
        note: 'Último hueco libre de hoy en el atelier. Reserva en 10 segundos.',
      },
      {
        id: 'manana-manana',
        slotLabel: 'MAÑANA · 11:00',
        serviceName: 'Refuerzo Soft Gel o Esmaltado',
        note: 'Hueco recién liberado en agenda. Resérvalo al instante sin llamar.',
      },
    ],
  };
}

export function getCanvasDimensions(ratioId = 'story') {
  const ratio = MARKETING_RATIOS[ratioId] || MARKETING_RATIOS.story;
  return { width: ratio.width, height: ratio.height };
}

export function normalizeInstagramHandle(shop) {
  const raw = shop?.instagramSalon || shop?.instagram || shop?.instagramBarber || '';
  const clean = String(raw).trim().replace(/^@+/, '');
  return clean ? `@${clean}` : '';
}

export function buildPublicBookingLink(shopSlug, origin = '') {
  const cleanSlug = normalizeShopSlug(shopSlug) || DEFAULT_SHOP_SLUG;
  const resolvedOrigin =
    origin || (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://lumina-beauty-gary.netlify.app');
  return buildCustomerPortalUrl(resolvedOrigin, cleanSlug);
}

export function buildPromoBookingLink(shopSlug, promoId = '', origin = '') {
  const base = buildPublicBookingLink(shopSlug, origin);
  const cleanId = String(promoId || '').trim();
  return cleanId ? `${base}?promo=${encodeURIComponent(cleanId)}` : base;
}

/**
 * Extrae las fotos y consentimiento RGPD de marketing de una clienta.
 */
export function getClientMarketingPhotos(client, vertical = 'nails') {
  const presets = getBeautyMarketingPresets(vertical);
  if (!client || typeof client !== 'object') {
    return {
      beforeUrl: '',
      afterUrl: '',
      serviceName: presets.defaultService,
      formula: '',
      hasMarketingConsent: false,
      hasAnyPhoto: false,
    };
  }
  const treatments = Array.isArray(client.treatments) ? client.treatments : [];
  let beforeUrl = '';
  let afterUrl = '';
  let serviceName = '';
  let formula = '';

  for (const t of treatments) {
    const b = t?.beforePhoto || t?.photos?.before || '';
    const a = t?.afterPhoto || t?.photos?.after || '';
    if (b || a) {
      beforeUrl = String(b || '').trim();
      afterUrl = String(a || '').trim();
      serviceName = String(t?.name || t?.service || t?.serviceName || '').trim();
      formula = String(t?.formula || t?.notes || '').trim();
      break;
    }
  }

  if (!afterUrl && !beforeUrl) {
    const portrait = String(client.avatar || client.photo || '').trim();
    if (portrait) afterUrl = portrait;
  }

  const hasMarketingConsent = Boolean(
    client.consent?.permissions?.photosMarketing === true ||
      client.rgpdConsent?.photosMarketing === true ||
      client.marketingConsent === true
  );

  return {
    beforeUrl,
    afterUrl,
    serviceName: serviceName || presets.defaultService,
    formula,
    hasMarketingConsent,
    hasAnyPhoto: Boolean(beforeUrl || afterUrl),
  };
}

/**
 * Genera el texto (caption) listo para pegar en Instagram, TikTok o WhatsApp Status.
 * NUNCA incluye PINs ni enlaces internos con ?shop=.
 */
export function buildMarketingCaption({
  templateId = 'before_after',
  shop = {},
  shopSlug = '',
  origin = '',
  vertical = 'nails',
  data = {},
} = {}) {
  const presets = getBeautyMarketingPresets(vertical);
  const shopName = String(shop?.name || 'LUMINA Beauty').trim();
  const ig = normalizeInstagramHandle(shop);
  const bookingUrl = buildPublicBookingLink(shopSlug || shop?.slug, origin);

  if (templateId === 'bono_promo') {
    const title = String(data.title || presets.bonoPresets[0].title).trim();
    const price = String(data.price || presets.bonoPresets[0].price).trim();
    const detail = String(data.detail || '').trim();
    return [
      `✨ ${title} · ${price} en ${shopName}`,
      detail ? `🤍 ${detail}` : '',
      `📲 Reserva tu cita en 10 segundos: ${bookingUrl}`,
      ig ? `📸 Síguenos: ${ig}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (templateId === 'free_slot') {
    const slotLabel = String(data.slotLabel || 'HOY · 17:30').trim();
    const serviceName = String(data.serviceName || presets.slotPresets[0].serviceName).trim();
    const note = String(data.note || '').trim();
    return [
      `✨ ¡HUECO LIBRE ${slotLabel}! (${shopName})`,
      `🌸 Disponible para: ${serviceName}`,
      note || '',
      `📲 Resérvalo al instante aquí: ${bookingUrl}`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  const serviceName = String(data.serviceName || presets.defaultService).trim();
  const detail = String(data.detail || '').trim();
  return [
    `✨ Antes y Después en ${shopName}: ${serviceName}`,
    detail ? `🤍 ${detail}` : '',
    `📲 Reserva online sin esperas: ${bookingUrl}`,
    ig ? `📸 ${ig}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildMarketingFilename(templateId = 'before_after', ratioId = 'story', shopSlug = 'lumina') {
  const cleanSlug =
    String(shopSlug || 'lumina')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'lumina';
  const ratioTag = ratioId === 'post' ? '1x1' : '9x16';
  const tplTag = String(templateId || 'promo').replace(/[^a-z0-9_-]/gi, '-');
  return `${cleanSlug}-${tplTag}-${ratioTag}.png`;
}

function loadCanvasImage(src, timeoutMs = 4500) {
  return new Promise((resolve) => {
    if (!src || typeof Image === 'undefined') return resolve(null);
    let settled = false;
    const done = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    const img = new Image();
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      clearTimeout(timer);
      done(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      done(null);
    };
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverImage(ctx, img, x, y, w, h) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 3) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) break;
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function stripUrlProtocol(url) {
  return String(url || '').replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

/**
 * Renderiza el cartel publicitario HD en Canvas HTML5 (1080×1920 o 1080×1080)
 * con estética Quiet Luxury (Marfil Seda, Oro Rosa y Champán).
 */
export async function renderMarketingPosterCanvas({
  templateId = 'before_after',
  ratioId = 'story',
  shop = {},
  shopSlug = '',
  origin = '',
  vertical = 'nails',
  data = {},
  includeQr = true,
} = {}) {
  if (typeof document === 'undefined') {
    throw new Error('Canvas no disponible en este entorno');
  }

  const presets = getBeautyMarketingPresets(vertical);
  const { width: W, height: H } = getCanvasDimensions(ratioId);
  const isPost = ratioId === 'post';
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const rose = '#C87A72';
  const roseDeep = '#A65653';
  const champagne = '#C59B5F';
  const ink = '#2A201D';
  const muted = '#6E5A54';
  const shopName = String(shop?.name || 'LUMINA Beauty').trim();
  const ig = normalizeInstagramHandle(shop);
  const bookingUrl = buildPublicBookingLink(shopSlug || shop?.slug, origin);
  const shortUrl = stripUrlProtocol(bookingUrl);

  // Fondo Quiet Luxury Silk Cream
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#FCF9F6');
  bg.addColorStop(0.55, '#F6EDE6');
  bg.addColorStop(1, '#EFE2DA');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Veladura cálida superior
  const halo = ctx.createRadialGradient(W * 0.5, H * 0.14, 40, W * 0.5, H * 0.14, W * 0.72);
  halo.addColorStop(0, 'rgba(200, 122, 114, 0.18)');
  halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H * 0.65);

  // Marco editorial champán
  ctx.strokeStyle = 'rgba(197, 155, 95, 0.48)';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 32, 32, W - 64, H - 64, 36);
  ctx.stroke();

  if (templateId === 'before_after') {
    const [beforeImg, afterImg] = await Promise.all([
      loadCanvasImage(data.beforeUrl),
      loadCanvasImage(data.afterUrl),
    ]);

    ctx.textAlign = 'center';
    ctx.fillStyle = rose;
    ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('ANTES & DESPUÉS · ATELIER', W / 2, 98);

    ctx.fillStyle = ink;
    ctx.font = '700 50px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(shopName.slice(0, 32), W / 2, 156);

    if (ig) {
      ctx.fillStyle = muted;
      ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(ig, W / 2, 194);
    }

    const padX = 64;
    const areaW = W - padX * 2;
    const topY = ig ? 228 : 196;
    const footerH = isPost ? 185 : 230;
    const areaH = H - topY - footerH - 56;
    const hasBoth = Boolean(beforeImg && afterImg);

    const drawPhotoBox = (img, x, y, w, h, label, isHighlight) => {
      ctx.save();
      drawRoundedRect(ctx, x, y, w, h, 30);
      ctx.clip();
      if (img) {
        drawCoverImage(ctx, img, x, y, w, h);
      } else {
        ctx.fillStyle = '#F2E5DC';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = muted;
        ctx.textAlign = 'center';
        ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText('Sube o elige una foto del resultado', x + w / 2, y + h / 2);
      }
      ctx.restore();

      ctx.strokeStyle = isHighlight ? rose : 'rgba(197, 155, 95, 0.45)';
      ctx.lineWidth = isHighlight ? 5 : 2.5;
      drawRoundedRect(ctx, x, y, w, h, 30);
      ctx.stroke();

      const pillW = isHighlight ? 196 : 156;
      ctx.fillStyle = isHighlight ? rose : 'rgba(42, 32, 29, 0.78)';
      drawRoundedRect(ctx, x + 22, y + 22, pillW, 50, 25);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 23px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, x + 22 + pillW / 2, y + 55);
    };

    if (hasBoth) {
      if (isPost) {
        const gap = 20;
        const boxW = (areaW - gap) / 2;
        drawPhotoBox(beforeImg, padX, topY, boxW, areaH, 'ANTES', false);
        drawPhotoBox(afterImg, padX + boxW + gap, topY, boxW, areaH, 'DESPUÉS', true);
      } else {
        const gap = 24;
        const boxH = (areaH - gap) / 2;
        drawPhotoBox(beforeImg, padX, topY, areaW, boxH, 'ANTES', false);
        drawPhotoBox(afterImg, padX, topY + boxH + gap, areaW, boxH, 'DESPUÉS', true);
      }
    } else {
      const single = afterImg || beforeImg;
      drawPhotoBox(single, padX, topY, areaW, areaH, afterImg ? 'RESULTADO' : 'ANTES', true);
    }

    const footerY = H - footerH - 40;
    ctx.fillStyle = 'rgba(255, 253, 251, 0.94)';
    drawRoundedRect(ctx, padX, footerY, areaW, footerH, 28);
    ctx.fill();
    ctx.strokeStyle = '#E6D5CA';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = ink;
    ctx.font = '700 40px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(String(data.serviceName || presets.defaultService).slice(0, 38), W / 2, footerY + 60);

    if (data.detail) {
      ctx.fillStyle = muted;
      ctx.font = '600 23px "Plus Jakarta Sans", system-ui, sans-serif';
      const detailLines = wrapTextLines(ctx, data.detail, areaW - 64, 2);
      detailLines.forEach((line, i) => {
        ctx.fillText(line, W / 2, footerY + 102 + i * 32);
      });
    }

    ctx.fillStyle = roseDeep;
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`Reserva 24h: ${shortUrl}`.slice(0, 58), W / 2, footerY + footerH - 28);
  } else if (templateId === 'bono_promo') {
    const centerX = W / 2;
    ctx.textAlign = 'center';
    const promoImg = data.promoImageUrl ? await loadCanvasImage(data.promoImageUrl) : null;

    ctx.fillStyle = '#F7EAE7';
    drawRoundedRect(ctx, centerX - 245, isPost ? 60 : 108, 490, 54, 27);
    ctx.fill();
    ctx.strokeStyle = '#E5C5BE';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = roseDeep;
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      promoImg ? '✦  PROMOCIÓN & PRODUCTO DESTACADO  ✦' : '✦  BONO EXCLUSIVO ATELIER  ✦',
      centerX,
      isPost ? 95 : 144
    );

    ctx.fillStyle = ink;
    ctx.font = '700 40px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(shopName.slice(0, 34), centerX, isPost ? 162 : 228);

    const cardX = 72;
    const cardW = W - 144;
    const cardY = isPost ? 194 : 276;
    const cardH = isPost ? 640 : 1220;

    ctx.fillStyle = '#FFFDFB';
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 40);
    ctx.fill();
    ctx.strokeStyle = champagne;
    ctx.lineWidth = 3;
    ctx.stroke();

    if (promoImg) {
      const imgPad = 28;
      const imgW = cardW - imgPad * 2;
      const imgH = isPost ? 315 : 620;
      const imgX = cardX + imgPad;
      const imgY = cardY + imgPad;

      ctx.save();
      drawRoundedRect(ctx, imgX, imgY, imgW, imgH, 28);
      ctx.clip();
      drawCoverImage(ctx, promoImg, imgX, imgY, imgW, imgH);
      ctx.restore();
      ctx.strokeStyle = '#E5C5BE';
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, imgX, imgY, imgW, imgH, 28);
      ctx.stroke();

      if (String(data.price || '').trim()) {
        const pW = 240;
        const pH = 88;
        const pX = imgX + imgW - pW - 22;
        const pY = imgY + imgH - pH - 22;
        const pGrad = ctx.createLinearGradient(pX, pY, pX + pW, pY + pH);
        pGrad.addColorStop(0, rose);
        pGrad.addColorStop(1, roseDeep);
        ctx.fillStyle = pGrad;
        drawRoundedRect(ctx, pX, pY, pW, pH, 24);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 48px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(String(data.price).slice(0, 12), pX + pW / 2, pY + 61);
      }

      const textStartY = imgY + imgH + (isPost ? 72 : 112);
      ctx.fillStyle = ink;
      ctx.font = isPost ? '700 50px "Cormorant Garamond", Georgia, serif' : '700 68px "Cormorant Garamond", Georgia, serif';
      const titleLines = wrapTextLines(ctx, data.title || presets.bonoPresets[0].title, cardW - 84, 2);
      titleLines.forEach((line, idx) => {
        ctx.fillText(line, centerX, textStartY + idx * (isPost ? 56 : 74));
      });

      const detY = textStartY + titleLines.length * (isPost ? 56 : 74) + (isPost ? 18 : 34);
      ctx.fillStyle = muted;
      ctx.font = isPost ? '600 25px "Plus Jakarta Sans", system-ui, sans-serif' : '600 31px "Plus Jakarta Sans", system-ui, sans-serif';
      const detailLines = wrapTextLines(ctx, data.detail || '', cardW - 96, 3);
      detailLines.forEach((line, idx) => {
        ctx.fillText(line, centerX, detY + idx * (isPost ? 34 : 44));
      });

      const ctaY = cardY + cardH - (isPost ? 32 : 56);
      ctx.fillStyle = roseDeep;
      ctx.font = '700 25px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(String(data.cta || 'Toca el enlace y resérvalo al instante').slice(0, 50), centerX, ctaY);
    } else {
      ctx.fillStyle = ink;
      ctx.font = isPost ? '700 62px "Cormorant Garamond", Georgia, serif' : '700 80px "Cormorant Garamond", Georgia, serif';
      const titleLines = wrapTextLines(ctx, data.title || presets.bonoPresets[0].title, cardW - 96, 2);
      const titleStartY = isPost ? cardY + 125 : cardY + 220;
      titleLines.forEach((line, idx) => {
        ctx.fillText(line, centerX, titleStartY + idx * (isPost ? 72 : 88));
      });

      const priceY = isPost ? cardY + 295 : cardY + 510;
      const pillW = 360;
      const pillH = isPost ? 124 : 156;
      const priceGrad = ctx.createLinearGradient(centerX - pillW / 2, priceY, centerX + pillW / 2, priceY + pillH);
      priceGrad.addColorStop(0, rose);
      priceGrad.addColorStop(1, roseDeep);
      ctx.fillStyle = priceGrad;
      drawRoundedRect(ctx, centerX - pillW / 2, priceY, pillW, pillH, 32);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = isPost ? '800 74px "Plus Jakarta Sans", system-ui, sans-serif' : '800 92px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(String(data.price || presets.bonoPresets[0].price).slice(0, 12), centerX, priceY + (isPost ? 88 : 110));

      ctx.fillStyle = muted;
      ctx.font = isPost ? '600 28px "Plus Jakarta Sans", system-ui, sans-serif' : '600 34px "Plus Jakarta Sans", system-ui, sans-serif';
      const detailLines = wrapTextLines(
        ctx,
        data.detail || presets.bonoPresets[0].detail,
        cardW - 110,
        3
      );
      const detailY = priceY + pillH + (isPost ? 62 : 95);
      detailLines.forEach((line, idx) => {
        ctx.fillText(line, centerX, detailY + idx * (isPost ? 40 : 48));
      });

      const ctaY = cardY + cardH - (isPost ? 42 : 76);
      ctx.fillStyle = roseDeep;
      ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(String(data.cta || presets.bonoPresets[0].cta).slice(0, 50), centerX, ctaY);
    }

    const footerBaseY = isPost ? H - 150 : H - 275;
    ctx.fillStyle = ink;
    drawRoundedRect(ctx, 110, footerBaseY, W - 220, 74, 22);
    ctx.fill();
    ctx.fillStyle = '#FAF6F2';
    ctx.font = '700 25px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`RESERVA ONLINE · ${shortUrl}`.slice(0, 48), centerX, footerBaseY + 46);

    if (ig || shop?.phone) {
      ctx.fillStyle = muted;
      ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
      const meta = [ig, shop?.phone ? `Tel: ${shop.phone}` : ''].filter(Boolean).join('  ·  ');
      ctx.fillText(meta.slice(0, 56), centerX, footerBaseY + 124);
    }
  } else {
    const centerX = W / 2;
    ctx.textAlign = 'center';

    let qrImg = null;
    if (includeQr) {
      const localQrDataUrl = await generateQrDataUrl(bookingUrl, { width: 280, margin: 2 });
      if (localQrDataUrl) {
        qrImg = await loadCanvasImage(localQrDataUrl, 2200);
      }
    }

    ctx.fillStyle = '#EDF5F0';
    drawRoundedRect(ctx, centerX - 245, isPost ? 66 : 128, 490, 58, 29);
    ctx.fill();
    ctx.strokeStyle = '#5C8A74';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#2D5744';
    ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('●  HUECO LIBRE DISPONIBLE', centerX, isPost ? 104 : 166);

    ctx.fillStyle = ink;
    ctx.font = '700 42px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(shopName.slice(0, 34), centerX, isPost ? 182 : 258);

    const slotBoxY = isPost ? 216 : 318;
    const slotBoxH = isPost ? 290 : 420;
    ctx.fillStyle = '#FFFDFB';
    drawRoundedRect(ctx, 76, slotBoxY, W - 152, slotBoxH, 38);
    ctx.fill();
    ctx.strokeStyle = '#E5C5BE';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = roseDeep;
    ctx.font = isPost ? '800 80px "Plus Jakarta Sans", system-ui, sans-serif' : '800 96px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(String(data.slotLabel || 'HOY · 17:30').slice(0, 18), centerX, slotBoxY + (isPost ? 126 : 178));

    ctx.fillStyle = ink;
    ctx.font = isPost ? '700 36px "Cormorant Garamond", Georgia, serif' : '700 44px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(String(data.serviceName || presets.slotPresets[0].serviceName).slice(0, 38), centerX, slotBoxY + (isPost ? 196 : 264));

    ctx.fillStyle = muted;
    ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
    const noteLines = wrapTextLines(
      ctx,
      data.note || presets.slotPresets[0].note,
      W - 220,
      2
    );
    noteLines.forEach((line, idx) => {
      ctx.fillText(line, centerX, slotBoxY + (isPost ? 242 : 330) + idx * 34);
    });

    const lowerY = slotBoxY + slotBoxH + (isPost ? 42 : 76);
    if (qrImg) {
      const qrSize = isPost ? 240 : 340;
      const qrBoxPad = 24;
      const boxSize = qrSize + qrBoxPad * 2;
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, centerX - boxSize / 2, lowerY, boxSize, boxSize, 28);
      ctx.fill();
      ctx.strokeStyle = '#E6D5CA';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.drawImage(qrImg, centerX - qrSize / 2, lowerY + qrBoxPad, qrSize, qrSize);

      ctx.fillStyle = muted;
      ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Escanea para reservar este hueco al instante', centerX, lowerY + boxSize + 48);
    } else {
      ctx.fillStyle = '#FFFDFB';
      drawRoundedRect(ctx, 96, lowerY + 20, W - 192, isPost ? 160 : 240, 32);
      ctx.fill();
      ctx.strokeStyle = champagne;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = '700 38px "Cormorant Garamond", Georgia, serif';
      ctx.fillText('RESERVA ONLINE EN 10 SEGUNDOS', centerX, lowerY + (isPost ? 88 : 124));
      ctx.fillStyle = roseDeep;
      ctx.font = '700 27px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(shortUrl.slice(0, 44), centerX, lowerY + (isPost ? 142 : 186));
    }

    const footY = H - (isPost ? 72 : 126);
    ctx.fillStyle = roseDeep;
    ctx.font = '700 25px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(shortUrl.slice(0, 52), centerX, footY);

    if (ig || shop?.address) {
      ctx.fillStyle = muted;
      ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
      const bottomLine = [ig, shop?.address ? String(shop.address).split(',')[0] : ''].filter(Boolean).join('  ·  ');
      ctx.fillText(bottomLine.slice(0, 62), centerX, footY + 38);
    }
  }

  const filename = buildMarketingFilename(templateId, ratioId, shopSlug || shop?.slug);
  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

  return { blob, dataUrl, filename, width: W, height: H };
}

export async function shareOrDownloadMarketingPoster({
  blob,
  dataUrl,
  filename = 'promo-lumina.png',
  title = 'LUMINA Beauty',
  text = '',
  preferShare = true,
} = {}) {
  if (preferShare && blob && typeof navigator !== 'undefined' && typeof File !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], filename, { type: 'image/png' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({
          title,
          text,
          files: [file],
        });
        return { shared: true, downloaded: false, cancelled: false, filename };
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { shared: false, downloaded: false, cancelled: true, filename };
      }
    }
  }

  const downloadUrl = blob ? URL.createObjectURL(blob) : dataUrl;
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (blob) {
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500);
  }
  return { shared: false, downloaded: true, cancelled: false, filename };
}
