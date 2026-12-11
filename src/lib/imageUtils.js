/**
 * src/lib/imageUtils.js
 * Client-side Canvas JPEG compression, unified EMR portrait resolution,
 * and genuine 1080×1920 (9:16) Quiet Luxury Before/After PNG card exporter.
 */

export async function compressImageToDataUrl(file, maxWidth = 1080, quality = 0.82, maxHeight = maxWidth) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen inválido'));
      img.onload = () => {
        const scaleW = img.width > maxWidth ? maxWidth / img.width : 1;
        const scaleH = img.height > maxHeight ? maxHeight / img.height : 1;
        const scale = Math.min(scaleW, scaleH);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export async function compressAvatar(file) {
  return compressImageToDataUrl(file, 480, 0.8);
}

/**
 * Resolves the single authoritative EMR portrait for a client:
 * client.avatar -> client.photo -> latest session afterPhoto -> latest session beforePhoto -> ''
 */
export function getClientPortrait(client) {
  if (!client || typeof client !== 'object') return '';
  if (typeof client.avatar === 'string' && client.avatar.trim()) return client.avatar.trim();
  if (typeof client.photo === 'string' && client.photo.trim()) return client.photo.trim();

  const treatments = Array.isArray(client.treatments) ? client.treatments : [];
  for (const t of treatments) {
    if (typeof t?.afterPhoto === 'string' && t.afterPhoto.trim()) return t.afterPhoto.trim();
  }
  for (const t of treatments) {
    if (typeof t?.beforePhoto === 'string' && t.beforePhoto.trim()) return t.beforePhoto.trim();
  }
  return '';
}

function loadImageForCanvas(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!String(src).startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la foto para la tarjeta'));
    img.src = src;
  });
}

function drawCoverImage(ctx, img, x, y, w, h, radius = 32) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.clip();

  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;
  let drawX = x;
  let drawY = y;

  if (imgRatio > boxRatio) {
    drawW = h * imgRatio;
    drawX = x - (drawW - w) / 2;
  } else {
    drawH = w / imgRatio;
    drawY = y - (drawH - h) / 2;
  }
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();
}

/**
 * Generates a real 1080×1920 (9:16) Quiet Luxury Before/After PNG card for Instagram Stories / WhatsApp.
 */
export async function generateBeforeAfterCardPng({
  beforePhoto,
  afterPhoto,
  shopName = 'LUMINA Beauty',
  instagramHandle = '',
  serviceName = 'Transformación Editorial',
  formula = '',
}) {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Quiet Luxury Silk Cream background
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#FAF6F2');
  grad.addColorStop(0.5, '#F5ECE5');
  grad.addColorStop(1, '#EFE3DB');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative border
  ctx.strokeStyle = '#DFC79C';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  // Header branding
  ctx.fillStyle = '#C87A72';
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ANTES & DESPUÉS · ATELIER', W / 2, 118);

  ctx.fillStyle = '#2A201D';
  ctx.font = '700 54px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(String(shopName || 'LUMINA Beauty').slice(0, 32), W / 2, 188);

  const hasBefore = Boolean(beforePhoto);
  const hasAfter = Boolean(afterPhoto);

  if (hasBefore && hasAfter) {
    const [bImg, aImg] = await Promise.all([
      loadImageForCanvas(beforePhoto),
      loadImageForCanvas(afterPhoto),
    ]);
    drawCoverImage(ctx, bImg, 72, 240, W - 144, 670, 32);
    drawCoverImage(ctx, aImg, 72, 945, W - 144, 670, 32);

    // Pills
    const drawPill = (label, px, py, bg, fg) => {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(px, py, 210, 56, 28);
      ctx.fill();
      ctx.fillStyle = fg;
      ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, px + 105, py + 37);
    };
    drawPill('ANTES', 104, 272, 'rgba(42, 32, 29, 0.78)', '#FAF6F2');
    drawPill('DESPUÉS', 104, 977, '#C87A72', '#FFFFFF');
  } else {
    const singleSrc = afterPhoto || beforePhoto;
    if (singleSrc) {
      const img = await loadImageForCanvas(singleSrc);
      drawCoverImage(ctx, img, 72, 245, W - 144, 1365, 36);
      ctx.fillStyle = '#C87A72';
      ctx.beginPath();
      ctx.roundRect(104, 277, 250, 56, 28);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(hasAfter ? 'RESULTADO' : 'SESIÓN', 229, 314);
    }
  }

  // Footer info
  ctx.fillStyle = '#2A201D';
  ctx.font = '700 40px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(serviceName || 'Resultado Atelier').slice(0, 42), W / 2, 1700);

  if (formula) {
    ctx.fillStyle = '#6E5A54';
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(String(formula).slice(0, 60), W / 2, 1752);
  }

  const ig = instagramHandle ? `@${String(instagramHandle).replace(/^@/, '')}` : '';
  ctx.fillStyle = '#B86566';
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(ig || shopName, W / 2, 1826);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const dataUrl = canvas.toDataURL('image/png');
  return { blob, dataUrl };
}

export async function downloadOrShareBeforeAfterCard(options, preferShare = false) {
  const { blob, dataUrl } = await generateBeforeAfterCardPng(options);
  const safeName =
    String(options?.serviceName || 'resultado-atelier')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'resultado-atelier';
  const filename = `${safeName}-9x16.png`;

  if (
    preferShare &&
    blob &&
    typeof navigator !== 'undefined' &&
    typeof File !== 'undefined' &&
    typeof navigator.share === 'function'
  ) {
    const file = new File([blob], filename, { type: 'image/png' });
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: options?.shopName || 'LUMINA Beauty',
        });
        return { shared: true, downloaded: false, dataUrl };
      } catch {
        // Fallback to direct download if share dismissed
      }
    }
  }

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return { shared: false, downloaded: true, dataUrl };
}
