import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Sparkles,
  MessageCircle,
  AlertTriangle,
  Crown,
  Check,
  Plus,
  Edit3,
  Trash2,
  ShieldCheck,
  Download,
  PenTool,
  ShieldAlert,
  Camera,
  Image as ImageIcon,
  Share2,
  UserCheck,
} from 'lucide-react';
import { useClients, getRetentionRadarAlert } from '../context/ClientContext';
import { useShop } from '../context/ShopContext';
import { NailShapeIcon, NailColorSwatch } from '../components/ClientBentoCard';
import PhotoCompare from '../components/PhotoCompare';
import ClientModal from '../components/ClientModal';
import RGPDConsentModal from '../components/RGPDConsentModal';
import { NAIL_SHAPES, NAIL_POLISH_COLORS, COLORIMETRY_PRESETS } from '../lib/shopUtils';
import {
  compressImageToDataUrl,
  compressAvatar,
  getClientPortrait,
  downloadOrShareBeforeAfterCard,
} from '../lib/imageUtils';
import { soundFx } from '../lib/soundFx';

const SessionRecorderForm = ({ client, isNails, onSaveSession }) => {
  const [newName, setNewName] = useState(
    client?.treatment || (isNails ? 'Relleno acrílico' : 'Retoque Color Orgánico')
  );
  const [newFormula, setNewFormula] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newShape, setNewShape] = useState(client?.nailShape || 'Almendra');
  const [newColor, setNewColor] = useState(client?.nailColor || 'Milky White');
  const [beforePhoto, setBeforePhoto] = useState('');
  const [afterPhoto, setAfterPhoto] = useState('');
  const [useAfterAsAvatar, setUseAfterAsAvatar] = useState(true);
  const [uploadingKind, setUploadingKind] = useState('');

  const beforeRef = useRef(null);
  const afterRef = useRef(null);

  const handlePhotoPick = async (kind, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingKind(kind);
    try {
      const compressed = await compressImageToDataUrl(file, 1080, 0.82);
      if (kind === 'before') setBeforePhoto(compressed);
      else setAfterPhoto(compressed);
      soundFx.playClick();
    } catch {
      // ignore
    } finally {
      setUploadingKind('');
      e.target.value = '';
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const formulaText =
      newFormula.trim() ||
      (isNails
        ? `Forma ${newShape} · Esmalte ${newColor}`
        : client.colorFormula || 'Protocolo habitual');

    onSaveSession({
      name: newName,
      formula: formulaText,
      notes: newNotes.trim(),
      nailShape: isNails ? newShape : undefined,
      nailColor: isNails ? newColor : undefined,
      colorFormula: !isNails ? formulaText : undefined,
      beforePhoto: beforePhoto || undefined,
      afterPhoto: afterPhoto || undefined,
      setAsAvatar: Boolean(afterPhoto && useAfterAsAvatar),
    });
    setNewFormula('');
    setNewNotes('');
    setBeforePhoto('');
    setAfterPhoto('');
  };

  return (
    <form onSubmit={handleSubmit} className="pearl-card p-5 space-y-3.5">
      <h3 className="text-xl font-serif font-bold text-[#2A201D] flex items-center gap-2">
        <Plus size={17} className="text-[#C87A72]" />
        <span>Registrar Visita y Fotos</span>
      </h3>

      <input
        type="text"
        value={newName}
        onChange={(e) => setNewName(e.target.value)}
        placeholder="Nombre del servicio"
        className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm text-[#2A201D]"
      />

      {isNails ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {NAIL_SHAPES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setNewShape(s.label)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                  newShape === s.label
                    ? 'bg-[#F7EAE7] border-[#C87A72] text-[#8E4742]'
                    : 'bg-white border-[#E9D9CF] text-[#6E5A54]'
                }`}
              >
                <NailShapeIcon shapeName={s.label} size={16} />
                <span>{s.short}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {NAIL_POLISH_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setNewColor(c.name)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                  newColor === c.name
                    ? 'bg-[#F7EAE7] border-[#C87A72] text-[#2A201D]'
                    : 'bg-white border-[#E9D9CF] text-[#6E5A54]'
                }`}
              >
                <NailColorSwatch colorName={c.name} size={14} />
                <span>{c.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {COLORIMETRY_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setNewFormula(p.formula)}
              className="px-2.5 py-1.5 rounded-full bg-[#FAF4EE] hover:bg-[#F7EAE7] border border-[#E9D9CF] text-xs font-semibold text-[#4A3934] cursor-pointer"
            >
              + {p.label}
            </button>
          ))}
        </div>
      )}

      <input
        type="text"
        value={newFormula}
        onChange={(e) => setNewFormula(e.target.value)}
        placeholder={
          isNails
            ? 'Detalles extra (ej. Refuerzo Rubber + Top Coat Glass)'
            : 'Fórmula exacta (ej. Base 7.1 + 8.3 · 20 vol · Matiz 9.21)'
        }
        className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm text-[#2A201D]"
      />

      <input
        type="text"
        value={newNotes}
        onChange={(e) => setNewNotes(e.target.value)}
        placeholder="Notas personales para la próxima visita..."
        className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm text-[#2A201D]"
      />

      {/* Fotos directas en la sesión */}
      <div className="p-3.5 rounded-2xl bg-[#FAF6F2] border border-[#E9D9CF] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#4A3934] flex items-center gap-1.5">
            <Camera size={14} className="text-[#C87A72]" />
            Fotos de la sesión (opcional)
          </span>
          {(beforePhoto || afterPhoto) && (
            <span className="text-xs font-semibold text-[#5C8A74]">Listas para guardar</span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => beforeRef.current?.click()}
            className="p-2.5 rounded-xl bg-white hover:bg-[#FAF4EE] border border-[#E9D9CF] flex items-center justify-center gap-2 text-xs font-semibold text-[#4A3934] cursor-pointer min-h-[44px]"
          >
            {beforePhoto ? (
              <>
                <img src={beforePhoto} alt="Antes" className="w-7 h-7 rounded-lg object-cover" />
                <span>Cambiar Antes</span>
              </>
            ) : (
              <>
                <Camera size={15} className="text-[#9A847D]" />
                <span>{uploadingKind === 'before' ? 'Cargando...' : 'Foto Antes'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => afterRef.current?.click()}
            className="p-2.5 rounded-xl bg-white hover:bg-[#FAF4EE] border border-[#C87A72]/50 flex items-center justify-center gap-2 text-xs font-semibold text-[#8E4742] cursor-pointer min-h-[44px]"
          >
            {afterPhoto ? (
              <>
                <img src={afterPhoto} alt="Después" className="w-7 h-7 rounded-lg object-cover" />
                <span>Cambiar Después</span>
              </>
            ) : (
              <>
                <Camera size={15} className="text-[#C87A72]" />
                <span>{uploadingKind === 'after' ? 'Cargando...' : 'Foto Después'}</span>
              </>
            )}
          </button>
        </div>

        <input
          ref={beforeRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => handlePhotoPick('before', e)}
          className="hidden"
        />
        <input
          ref={afterRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => handlePhotoPick('after', e)}
          className="hidden"
        />

        {afterPhoto && (
          <label className="flex items-center gap-2 text-xs font-medium text-[#4A3934] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={useAfterAsAvatar}
              onChange={(e) => setUseAfterAsAvatar(e.target.checked)}
              className="rounded border-[#C87A72] accent-[#C87A72]"
            />
            <span>Usar también esta foto como foto de ficha</span>
          </label>
        )}
      </div>

      <button type="submit" className="btn-editorial cursor-pointer">
        <Check size={15} />
        <span>Guardar en Historial</span>
      </button>
    </form>
  );
};

const ClientProfile = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    clients,
    updateClient,
    setClientPortrait,
    deleteClient,
    addTreatment,
    addPhotoToTreatment,
    repeatLastSessionToday,
    consumeBonoSession,
  } = useClients();
  const { activeShop, activeShopSlug, activeVertical } = useShop();

  const client = clients.find((c) => String(c.id) === String(id));
  const isNails = activeVertical === 'nails';

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isConsentOpen, setIsConsentOpen] = useState(false);
  const [consentTab, setConsentTab] = useState('form');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savedToast, setSavedToast] = useState('');
  const [exportingCardId, setExportingCardId] = useState('');
  const [pendingPhotoTarget, setPendingPhotoTarget] = useState(null);

  const portraitInputRef = useRef(null);
  const treatmentPhotoInputRef = useRef(null);

  if (!client) {
    return (
      <div className="pearl-card p-10 text-center">
        <p className="text-xl font-serif text-[#6E5A54]">No encontramos esta ficha de clienta.</p>
        <button type="button" onClick={() => navigate('/clients')} className="btn-editorial mt-4 cursor-pointer">
          Volver al Directorio 3D
        </button>
      </div>
    );
  }

  const radar = getRetentionRadarAlert(client, activeVertical, Date.now(), activeShopSlug);
  const photoTreatment = client.treatments?.find((t) => t.beforePhoto && t.afterPhoto);
  const portraitSrc = getClientPortrait(client);
  const initials = (client.name || 'C')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

  const showToastMsg = (msg) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(''), 3400);
  };

  const handlePortraitUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressAvatar(file);
      setClientPortrait(client.id, compressed);
      soundFx.playSuccess();
      showToastMsg('Foto de ficha actualizada.');
    } catch {
      showToastMsg('No se pudo leer la imagen seleccionada.');
    } finally {
      e.target.value = '';
    }
  };

  const handleTriggerTreatmentPhoto = (treatmentId, kind) => {
    setPendingPhotoTarget({ treatmentId, kind });
    setTimeout(() => treatmentPhotoInputRef.current?.click(), 10);
  };

  const handleTreatmentPhotoChange = async (e) => {
    const file = e.target.files?.[0];
    const target = pendingPhotoTarget;
    if (!file || !target) return;
    try {
      const compressed = await compressImageToDataUrl(file, 1080, 0.82);
      addPhotoToTreatment(client.id, target.treatmentId, target.kind, compressed, {
        setAsAvatar: target.kind === 'after' && !portraitSrc,
      });
      soundFx.playSuccess();
      showToastMsg(
        target.kind === 'after'
          ? 'Foto Después guardada en el historial.'
          : 'Foto Antes guardada en el historial.'
      );
    } catch {
      showToastMsg('No se pudo procesar la foto.');
    } finally {
      setPendingPhotoTarget(null);
      e.target.value = '';
    }
  };

  const handleExport916Card = async (treatment, preferShare = false) => {
    if (!treatment?.beforePhoto && !treatment?.afterPhoto) return;
    setExportingCardId(treatment.id);
    try {
      const res = await downloadOrShareBeforeAfterCard(
        {
          beforePhoto: treatment.beforePhoto,
          afterPhoto: treatment.afterPhoto,
          shopName: activeShop?.name || 'LUMINA Beauty',
          instagramHandle: activeShop?.instagramSalon || '',
          serviceName: treatment.name || client.treatment || 'Resultado Atelier',
          formula: treatment.formula || '',
        },
        preferShare
      );
      soundFx.playSuccess();
      showToastMsg(
        res.shared
          ? 'Tarjeta 9:16 compartida.'
          : 'Tarjeta 9:16 PNG descargada lista para Stories.'
      );
    } catch {
      showToastMsg('No se pudo generar la tarjeta PNG (revisa que las fotos sean locales).');
    } finally {
      setExportingCardId('');
    }
  };

  const handleAddSession = (treatmentPayload) => {
    addTreatment(client.id, treatmentPayload);
    soundFx.playSuccess();
    showToastMsg(`Sesión guardada en el historial de ${client.name}.`);
  };

  const handleSaveConsent = (clientId, consentRecord) => {
    updateClient(clientId, { consent: consentRecord });
    soundFx.playSuccess();
    showToastMsg('Consentimiento RGPD firmado y sincronizado.');
  };

  const handleExportPortability = () => {
    const safeSlug =
      String(client.name || 'clienta')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'clienta';
    const exportPayload = {
      legalBasis: 'Art. 20 RGPD — Derecho a la Portabilidad de Datos',
      exportedAt: new Date().toISOString(),
      policyVersion: '2026.1',
      responsible: {
        shopName: activeShop?.name || 'LUMINA BEAUTY',
        shopSlug: activeShopSlug || 'campodonico-nails',
        address: activeShop?.address || '',
        phone: activeShop?.phone || '',
      },
      personalData: {
        id: client.id,
        name: client.name,
        phone: client.phone || '',
        instagram: client.instagram || '',
        email: client.email || '',
        nailShape: client.nailShape || null,
        nailColor: client.nailColor || null,
        colorFormula: client.colorFormula || null,
        allergyAlert: client.allergyAlert || '',
        customFields: client.customFields || [],
        lastVisit: client.lastVisit || '',
      },
      serviceHistory: client.treatments || [],
      bonos: client.bonos || [],
      consent: client.consent || { signed: false },
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeSlug}-datos-rgpd.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToastMsg(`Portabilidad descargada: ${safeSlug}-datos-rgpd.json`);
  };

  const handleRevokeOptionalConsent = () => {
    const revokedAt = new Date().toISOString();
    const nextConsent = {
      ...(client.consent || { signed: false, policyVersion: '2026.1' }),
      revokedAt,
      permissions: {
        ...(client.consent?.permissions || {}),
        photosMarketing: false,
        whatsappReminders: false,
      },
    };
    updateClient(client.id, { consent: nextConsent });
    soundFx.playClick();
    showToastMsg('Permisos opcionales (Redes/Reels y WhatsApp) revocados y sincronizados.');
  };

  return (
    <div className="space-y-6">
      {/* Input oculto para subir fotos a visitas */}
      <input
        ref={treatmentPhotoInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleTreatmentPhotoChange}
        className="hidden"
      />

      {/* Navegación superior */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => navigate('/clients')}
          className="btn-silk cursor-pointer"
        >
          <ArrowLeft size={15} />
          <span>Directorio</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setConsentTab(client.consent?.signed ? 'document' : 'form');
              setIsConsentOpen(true);
            }}
            className="btn-silk cursor-pointer"
          >
            <ShieldCheck size={14} className={client.consent?.signed ? 'text-[#5C8A74]' : 'text-[#C87A72]'} />
            <span>Firmar / Ver RGPD</span>
          </button>
          <button
            type="button"
            onClick={() => setIsEditOpen(true)}
            className="btn-silk cursor-pointer"
          >
            <Edit3 size={14} />
            <span>Editar</span>
          </button>
          <button
            type="button"
            data-testid="delete-client-header-btn"
            onClick={() => {
              soundFx.playClick();
              setConfirmDelete(true);
            }}
            className="px-3 py-2 rounded-xl bg-[#FDECEB] hover:bg-[#FADBD8] border border-[#E8B2AE] text-[#9E3836] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            title="Derecho de Supresión (Eliminar ficha)"
            aria-label="Eliminar ficha"
          >
            <Trash2 size={14} />
            <span>Eliminar</span>
          </button>
        </div>
      </div>

      {/* Hero Ficha con Foto Clicable Directa a EMR */}
      <div className="pearl-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => portraitInputRef.current?.click()}
            className="relative w-18 h-18 rounded-3xl overflow-hidden border-2 border-[#E9D9CF] hover:border-[#C87A72] bg-[#F7EAE7] shadow-sm shrink-0 cursor-pointer group flex items-center justify-center"
            title="Toca para cambiar la foto de ficha"
          >
            {portraitSrc ? (
              <img src={portraitSrc} alt={client.name} className="w-full h-full object-cover" />
            ) : (
              <span className="text-2xl font-serif font-bold text-[#8E4742]">{initials}</span>
            )}
            <span className="absolute inset-x-0 bottom-0 py-0.5 bg-[#2A201D]/70 text-white text-[10px] font-semibold flex items-center justify-center gap-0.5">
              <Camera size={11} />
            </span>
          </button>
          <input
            ref={portraitInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePortraitUpload}
            className="hidden"
          />

          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-1.5 mb-1">
              <span className="text-xs font-bold text-[#8A6732]">{radar.label}</span>
              <span
                className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${
                  client.consent?.signed
                    ? 'bg-[#EDF5F0] text-[#2B5944] border-[#BDD8C9]'
                    : 'bg-[#FFF6F2] text-[#9E3836] border-[#E8B2AE]'
                }`}
              >
                {client.consent?.signed ? '✅ RGPD Firmado' : '⚠️ Pendiente RGPD'}
              </span>
            </div>
            <h2 className="text-3xl font-serif font-bold text-[#2A201D] truncate">{client.name}</h2>
            <p className="text-sm text-[#6E5A54] tabular-nums mt-0.5">{client.phone || 'Sin teléfono'}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              soundFx.playSuccess();
              repeatLastSessionToday(client.id);
              showToastMsg(`Sesión guardada en el historial de ${client.name}.`);
            }}
            className="btn-editorial cursor-pointer"
          >
            <Sparkles size={15} />
            <span>{isNails ? 'Repetir su diseño hoy' : 'Repetir su fórmula hoy'}</span>
          </button>

          {client.phone && (
            <a
              href={radar.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-xl bg-[#EDF5F0] border border-[#BDD8C9] text-[#2B5944] text-xs font-bold flex items-center gap-1.5"
            >
              <MessageCircle size={15} />
              <span>WhatsApp</span>
            </a>
          )}
        </div>
      </div>

      {savedToast && (
        <div className="p-3 rounded-2xl bg-[#EDF5F0] border border-[#BDD8C9] text-[#2B5944] text-xs font-bold flex items-center gap-2">
          <Check size={15} /> {savedToast}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Columna Izquierda: Diseño / Fórmula + Alertas + Bono VIP + Antes & Después 9:16 */}
        <div className="space-y-5">
          {isNails ? (
            <div className="pearl-card p-5 space-y-3">
              <h3 className="text-lg font-serif font-bold text-[#2A201D]">Diseño de Uñas Actual</h3>
              {client.treatment && (
                <p className="text-sm font-semibold text-[#4A3934]">{client.treatment}</p>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-[#FAF4EE] border border-[#E9D9CF] flex items-center gap-2.5">
                  <NailShapeIcon shapeName={client.nailShape} size={24} />
                  <div>
                    <span className="text-xs text-[#6E5A54] block">Forma</span>
                    <span className="text-sm font-bold text-[#2A201D]">{client.nailShape || 'Almendra'}</span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF4EE] border border-[#E9D9CF] flex items-center gap-2.5">
                  <NailColorSwatch colorName={client.nailColor} size={22} />
                  <div>
                    <span className="text-xs text-[#6E5A54] block">Esmalte</span>
                    <span className="text-sm font-bold text-[#2A201D]">{client.nailColor || 'Milky White'}</span>
                  </div>
                </div>
              </div>
              {client.notes && (
                <p className="text-xs text-[#6E5A54] pt-1 border-t border-[#EFE3DB]">
                  Nota: {client.notes}
                </p>
              )}
            </div>
          ) : (
            <div className="pearl-card p-5 space-y-2.5">
              <h3 className="text-lg font-serif font-bold text-[#2A201D]">
                {client.formulaType === 'cabin' ? 'Protocolo de Cabina' : 'Fórmula Habitual'}
              </h3>
              <p className="text-sm font-semibold text-[#2A201D] bg-[#FAF4EE] p-3 rounded-xl border border-[#E9D9CF]">
                {client.colorFormula || client.treatment || client.treatments?.[0]?.formula || 'Sin fórmula guardada aún'}
              </p>
              {client.notes && (
                <p className="text-xs text-[#6E5A54]">Nota: {client.notes}</p>
              )}
            </div>
          )}

          {Array.isArray(client.customFields) && client.customFields.length > 0 && (
            <div className="pearl-card p-4 space-y-2">
              <h4 className="text-sm font-serif font-bold text-[#2A201D]">Datos adicionales</h4>
              <div className="space-y-1.5">
                {client.customFields.map((cf, i) => (
                  <div key={i} className="flex items-center justify-between text-xs gap-2">
                    <span className="text-[#6E5A54] font-medium">{cf.key}:</span>
                    <span className="text-[#2A201D] font-bold">{cf.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {client.allergyAlert && (
            <div className="pearl-card p-4 bg-[#FFF6F2] border-[#F0D5C8] flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-[#C87A72] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-[#8E4742]">Alerta Sensibilidad / Alergias</p>
                <p className="text-xs text-[#4A3934] mt-0.5">{client.allergyAlert}</p>
              </div>
            </div>
          )}

          {/* Bonos VIP */}
          {(client.bonos || []).map((b) => {
            const rem = Math.max(0, b.total - b.used);
            return (
              <div key={b.id} className="vip-silk-card p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#2A201D] flex items-center gap-1.5">
                    <Crown size={15} className="text-[#C59B5F]" />
                    {b.title}
                  </span>
                  <span className="text-xs font-bold tabular-nums text-[#8A6732]">
                    {rem} / {b.total} libres
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/80 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#C87A72] to-[#C59B5F]"
                    style={{ width: `${Math.round((b.used / b.total) * 100)}%` }}
                  />
                </div>
                <button
                  type="button"
                  disabled={rem === 0}
                  onClick={() => {
                    soundFx.playClick();
                    const res = consumeBonoSession(client.id, b.id);
                    if (res) {
                      showToastMsg(`Sesión sellada en ${b.title} (${b.total - res.used} restantes).`);
                    }
                  }}
                  className="w-full py-2.5 rounded-xl bg-white hover:bg-[#FAF4EE] disabled:opacity-50 border border-[#E9D9CF] text-xs font-bold text-[#8E4742] cursor-pointer"
                >
                  {rem > 0 ? 'Sellar 1 sesión del Bono VIP' : 'Bono completado ✨'}
                </button>
              </div>
            );
          })}

          {photoTreatment && (
            <div className="pearl-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-base font-serif font-bold text-[#2A201D]">Antes y Después</h4>
                <button
                  type="button"
                  disabled={exportingCardId === photoTreatment.id}
                  onClick={() => handleExport916Card(photoTreatment, false)}
                  className="px-3 py-1.5 rounded-xl bg-[#F7EAE7] hover:bg-[#F3DFDA] border border-[#E5C5BE] text-xs font-bold text-[#8E4742] flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={13} />
                  <span>{exportingCardId === photoTreatment.id ? 'Creando...' : 'Tarjeta 9:16 PNG'}</span>
                </button>
              </div>
              <PhotoCompare
                beforePhoto={photoTreatment.beforePhoto}
                afterPhoto={photoTreatment.afterPhoto}
              />
            </div>
          )}

          {/* Panel Privacidad & Derechos ARSOPOL */}
          <div data-testid="arsopol-panel" className="pearl-card p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-serif font-bold text-[#2A201D] flex items-center gap-1.5">
                <ShieldCheck size={16} className="text-[#5C8A74]" />
                <span>Privacidad &amp; Derechos ARSOPOL</span>
              </h3>
              <span
                className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                  client.consent?.signed
                    ? 'bg-[#EDF5F0] text-[#2B5944]'
                    : 'bg-[#FFF6F2] text-[#9E3836]'
                }`}
              >
                {client.consent?.signed ? '✅ RGPD Firmado' : '⚠️ Pendiente'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#FAF4EE] border border-[#E9D9CF] text-xs text-[#4A3934] space-y-1">
              <div className="flex justify-between">
                <span>Firma RGPD:</span>
                <strong className="text-[#2A201D]">{client.consent?.formattedDate || 'Pendiente'}</strong>
              </div>
              <div className="flex justify-between">
                <span>Redes / Galería:</span>
                <strong>{client.consent?.permissions?.photosMarketing ? 'Autorizado' : 'No autorizado'}</strong>
              </div>
              <div className="flex justify-between">
                <span>Avisos WhatsApp:</span>
                <strong>{client.consent?.permissions?.whatsappReminders ? 'Autorizado' : 'No autorizado'}</strong>
              </div>
              {client.consent?.revokedAt && (
                <p className="text-xs text-[#9E3836] pt-1 border-t border-[#EFE3DB]">
                  Revocado el {new Date(client.consent.revokedAt).toLocaleString('es-ES')}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setConsentTab('form');
                  setIsConsentOpen(true);
                }}
                className="btn-editorial w-full !py-2.5 !text-xs cursor-pointer"
              >
                <PenTool size={13} />
                <span>{client.consent?.signed ? 'Ver / Actualizar Firma RGPD' : 'Firmar RGPD (4 Capas)'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportPortability}
                className="btn-silk w-full !py-2.5 !text-xs justify-center cursor-pointer"
              >
                <Download size={13} className="text-[#C87A72]" />
                <span>Portabilidad: Descargar datos JSON</span>
              </button>

              <button
                type="button"
                onClick={handleRevokeOptionalConsent}
                className="w-full py-2.5 px-3 rounded-xl bg-[#F6EFE3] hover:bg-[#EFE2CE] border border-[#DFC79C] text-[#7A5A28] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShieldAlert size={13} />
                <span>Revocar permisos opcionales</span>
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#FDECEB] hover:bg-[#FADAD8] border border-[#E8B2AE] text-[#9E3836] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 size={13} />
                  <span>Derecho de Supresión (Borrar datos)</span>
                </button>
              ) : (
                <div className="p-3 rounded-xl bg-[#FDECEB] border border-[#E8B2AE] space-y-2">
                  <p className="text-xs text-[#7A2D2B] leading-snug">
                    <strong>Confirmación (Art. 17 RGPD):</strong> ¿Eliminar permanentemente los datos personales, historial y firma de <strong>{client.name}</strong>?
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="flex-1 py-2 rounded-lg bg-white border border-[#E9D9CF] text-xs font-bold text-[#4A3934] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteClient(client.id);
                        navigate('/clients');
                      }}
                      className="flex-1 py-2 rounded-lg bg-[#9E3836] text-white text-xs font-bold cursor-pointer"
                    >
                      Confirmar Borrado
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Columna Derecha: Registrar Nueva Sesión + Historial con Fotos Inline y Export 9:16 */}
        <div className="lg:col-span-2 space-y-5">
          <SessionRecorderForm
            key={`${client.id}-${activeVertical}`}
            client={client}
            isNails={isNails}
            onSaveSession={handleAddSession}
          />

          {/* Historial */}
          <div className="pearl-card p-5 space-y-3">
            <h3 className="text-xl font-serif font-bold text-[#2A201D]">
              Historial de Visitas ({client.treatments?.length || 0})
            </h3>
            <div className="space-y-3">
              {(client.treatments || []).map((t) => {
                const hasPhotos = Boolean(t.beforePhoto || t.afterPhoto);
                return (
                  <div key={t.id} className="p-4 rounded-2xl bg-[#FAF4EE] border border-[#E9D9CF] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#2A201D]">{t.name}</span>
                      <span className="text-xs font-medium tabular-nums text-[#6E5A54]">{t.date}</span>
                    </div>
                    {t.formula && <p className="text-xs text-[#4A3934] font-medium">{t.formula}</p>}
                    {t.notes && <p className="text-xs italic text-[#8E4742]">“{t.notes}”</p>}

                    {/* Fotos inline */}
                    {hasPhotos && (
                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        {t.beforePhoto && (
                          <div className="space-y-1.5">
                            <div className="relative rounded-xl overflow-hidden border border-[#E9D9CF] aspect-[4/3] bg-white">
                              <img src={t.beforePhoto} alt="Antes" className="w-full h-full object-cover" />
                              <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#2A201D]/75 text-white text-[10px] font-bold">
                                Antes
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setClientPortrait(client.id, t.beforePhoto);
                                soundFx.playSuccess();
                                showToastMsg('Foto fijada como foto de ficha.');
                              }}
                              className="w-full py-1.5 px-2 rounded-lg bg-white hover:bg-[#F7EAE7] border border-[#E9D9CF] text-xs font-semibold text-[#4A3934] flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <UserCheck size={12} className="text-[#C87A72]" />
                              <span>Fijar como foto de ficha</span>
                            </button>
                          </div>
                        )}
                        {t.afterPhoto && (
                          <div className="space-y-1.5">
                            <div className="relative rounded-xl overflow-hidden border border-[#C87A72]/40 aspect-[4/3] bg-white">
                              <img src={t.afterPhoto} alt="Después" className="w-full h-full object-cover" />
                              <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#C87A72] text-white text-[10px] font-bold">
                                Después
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setClientPortrait(client.id, t.afterPhoto);
                                soundFx.playSuccess();
                                showToastMsg('Foto fijada como foto de ficha.');
                              }}
                              className="w-full py-1.5 px-2 rounded-lg bg-white hover:bg-[#F7EAE7] border border-[#E9D9CF] text-xs font-semibold text-[#8E4742] flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <UserCheck size={12} className="text-[#C87A72]" />
                              <span>Fijar como foto de ficha</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Acciones rápidas de foto y exportación 9:16 */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {!t.beforePhoto && (
                        <button
                          type="button"
                          onClick={() => handleTriggerTreatmentPhoto(t.id, 'before')}
                          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FAF6F2] border border-[#E9D9CF] text-xs font-semibold text-[#4A3934] flex items-center gap-1 cursor-pointer"
                        >
                          <ImageIcon size={12} className="text-[#9A847D]" />
                          <span>+ Foto Antes</span>
                        </button>
                      )}
                      {!t.afterPhoto && (
                        <button
                          type="button"
                          onClick={() => handleTriggerTreatmentPhoto(t.id, 'after')}
                          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F7EAE7] border border-[#C87A72]/40 text-xs font-semibold text-[#8E4742] flex items-center gap-1 cursor-pointer"
                        >
                          <Camera size={12} className="text-[#C87A72]" />
                          <span>+ Foto Después</span>
                        </button>
                      )}
                      {hasPhotos && (
                        <>
                          <button
                            type="button"
                            disabled={exportingCardId === t.id}
                            onClick={() => handleExport916Card(t, false)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#F7EAE7] hover:bg-[#F3DFDA] border border-[#E5C5BE] text-xs font-bold text-[#8E4742] flex items-center gap-1 cursor-pointer"
                          >
                            <Download size={12} />
                            <span>{exportingCardId === t.id ? 'Creando...' : 'Descargar 9:16 PNG'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={exportingCardId === t.id}
                            onClick={() => handleExport916Card(t, true)}
                            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FAF6F2] border border-[#E9D9CF] text-xs font-semibold text-[#4A3934] flex items-center gap-1 cursor-pointer"
                          >
                            <Share2 size={12} className="text-[#C59B5F]" />
                            <span>Compartir</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <ClientModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        onSave={(payload) => {
          updateClient(client.id, payload);
          soundFx.playSuccess();
          showToastMsg('Datos de ficha actualizados y sincronizados.');
        }}
        vertical={activeVertical}
        initialClient={client}
      />

      <RGPDConsentModal
        isOpen={isConsentOpen}
        onClose={() => setIsConsentOpen(false)}
        client={client}
        shop={activeShop}
        initialTab={consentTab}
        onSaveConsent={handleSaveConsent}
      />

      {confirmDelete &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setConfirmDelete(false)}
            className="fixed inset-0 z-[95] bg-[#2A201D]/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              data-testid="delete-client-confirm-modal"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#FFFDFB] border border-[#E8B2AE] rounded-3xl p-6 shadow-2xl space-y-4 text-[#2A201D]"
            >
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#FDECEB] border border-[#E8B2AE] text-[#9E3836] flex items-center justify-center shrink-0">
                  <Trash2 size={20} />
                </div>
                <div>
                  <h3 className="text-lg font-serif font-bold text-[#2A201D]">Eliminar clienta</h3>
                  <p className="text-xs text-[#6E5A54]">Borrado definitivo (Art. 17 RGPD)</p>
                </div>
              </div>

              <p className="text-sm text-[#4A3934] leading-relaxed">
                ¿Seguro que quieres eliminar permanentemente la ficha, historial, fotos y firma de <strong className="text-[#2A201D]">{client.name}</strong>?
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#EFE3DB]">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#FAF4EE] hover:bg-[#F3E6DD] border border-[#E9D9CF] text-sm font-bold text-[#4A3934] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  data-testid="confirm-delete-client-btn"
                  onClick={() => {
                    soundFx.playClick();
                    deleteClient(client.id);
                    setConfirmDelete(false);
                    navigate('/clients');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#B83B39] hover:bg-[#9E312F] text-white text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 size={15} />
                  <span>Sí, eliminar</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default ClientProfile;
