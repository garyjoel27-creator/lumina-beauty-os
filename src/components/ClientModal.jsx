import React, { useState, useRef } from 'react';
import {
  X,
  Sparkles,
  Check,
  Palette,
  FlaskConical,
  ChevronDown,
  ChevronUp,
  Camera,
  Plus,
  Trash2,
} from 'lucide-react';
import { NAIL_SHAPES, NAIL_POLISH_COLORS, COLORIMETRY_PRESETS } from '../lib/shopUtils';
import { NailShapeIcon, NailColorSwatch } from './ClientBentoCard';
import { compressAvatar, getClientPortrait } from '../lib/imageUtils';
import { soundFx } from '../lib/soundFx';

const QUICK_NAIL_STYLES = [
  'Relleno acrílico · Almendra',
  'Acrílicas Talla S · Milky White',
  'Semipermanente con refuerzo',
  'Pedicura Spa + Esmaltado',
];

const QUICK_HAIR_STYLES = [
  'Balayage / Babylights + Matiz',
  'Tinte Raíz Orgánico',
  'Hidratación / Keratina Seda',
  'Higiene Facial Profunda',
];

const ClientModalForm = ({ onClose, onSave, vertical = 'nails', initialClient = null }) => {
  const isNails = vertical === 'nails';
  const avatarInputRef = useRef(null);

  const [avatar, setAvatar] = useState(getClientPortrait(initialClient) || '');
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [name, setName] = useState(initialClient?.name || '');
  const [phone, setPhone] = useState(initialClient?.phone || '');
  const [treatment, setTreatment] = useState(
    initialClient?.treatment || ''
  );
  const [notes, setNotes] = useState(
    initialClient?.notes || initialClient?.treatments?.[0]?.notes || ''
  );

  // Detalles opcionales ("+ Más datos")
  const [nailShape, setNailShape] = useState(initialClient?.nailShape || 'Almendra');
  const [nailColor, setNailColor] = useState(initialClient?.nailColor || 'Milky White');
  const [nailSize, setNailSize] = useState(initialClient?.nailSize || 'Talla M');
  const [formulaType, setFormulaType] = useState(initialClient?.formulaType || 'color');
  const [colorFormula, setColorFormula] = useState(initialClient?.colorFormula || '');
  const [allergyAlert, setAllergyAlert] = useState(initialClient?.allergyAlert || '');
  const [instagram, setInstagram] = useState(initialClient?.instagram || '');
  const [email, setEmail] = useState(initialClient?.email || '');
  const [bonoTitle, setBonoTitle] = useState(initialClient?.bonos?.[0]?.title || '');
  const [bonoTotal, setBonoTotal] = useState(initialClient?.bonos?.[0]?.total || 4);
  const [customFields, setCustomFields] = useState(
    Array.isArray(initialClient?.customFields) ? initialClient.customFields : []
  );
  const [showAdvanced, setShowAdvanced] = useState(false);

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarLoading(true);
    try {
      const compressed = await compressAvatar(file);
      setAvatar(compressed);
      soundFx.playClick();
    } catch {
      // ignore invalid image
    } finally {
      setAvatarLoading(false);
    }
  };

  const handleAddCustomField = () => {
    setCustomFields((prev) => [...prev, { key: '', value: '' }]);
  };

  const handleUpdateCustomField = (idx, field, val) => {
    setCustomFields((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    );
  };

  const handleRemoveCustomField = (idx) => {
    setCustomFields((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    soundFx.playSuccess();

    const now = Date.now();
    const resolvedTreatment =
      treatment.trim() ||
      (isNails
        ? `Uñas ${nailShape} · ${nailColor}`
        : colorFormula.trim()
        ? colorFormula.trim()
        : formulaType === 'cabin'
        ? 'Protocolo Cabina Facial'
        : 'Colorimetría & Estilismo');

    const formulaSummary = isNails
      ? `Forma ${nailShape} · ${nailSize} · ${nailColor}`
      : colorFormula.trim() || resolvedTreatment;

    const cleanCustomFields = customFields
      .map((f) => ({ key: String(f.key || '').trim(), value: String(f.value || '').trim() }))
      .filter((f) => f.key || f.value);

    const clientPayload = {
      ...(initialClient || {}),
      name: name.trim(),
      phone: phone.trim(),
      avatar: avatar || '',
      photo: avatar || '',
      treatment: resolvedTreatment,
      notes: notes.trim(),
      nailShape: isNails ? nailShape : undefined,
      nailColor: isNails ? nailColor : undefined,
      nailSize: isNails ? nailSize : undefined,
      formulaType: !isNails ? formulaType : undefined,
      colorFormula: !isNails ? colorFormula.trim() || resolvedTreatment : undefined,
      allergyAlert: allergyAlert.trim(),
      instagram: instagram.trim(),
      email: email.trim(),
      customFields: cleanCustomFields,
      bonos: bonoTitle.trim()
        ? [
            {
              id: initialClient?.bonos?.[0]?.id || `b-${now}`,
              title: bonoTitle.trim(),
              total: Number(bonoTotal) || 4,
              used: initialClient?.bonos?.[0]?.used || 0,
            },
            ...(initialClient?.bonos?.slice(1) || []),
          ]
        : initialClient?.bonos || [],
      treatments: initialClient?.treatments?.length
        ? initialClient.treatments
        : [
            {
              id: `t-${now}`,
              name: resolvedTreatment,
              formula: formulaSummary,
              notes: notes.trim(),
              nailShape: isNails ? nailShape : undefined,
              nailColor: isNails ? nailColor : undefined,
              date: 'Hoy',
              timestamp: now,
              price: isNails ? 35 : 48,
            },
          ],
    };

    onSave?.(clientPayload);
    onClose?.();
  };

  const quickStyles = isNails ? QUICK_NAIL_STYLES : QUICK_HAIR_STYLES;
  const initials = (name.trim() || 'C')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

  return (
    <div className="fixed inset-0 z-50 bg-[#2A201D]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-[#FFFDFB] border border-[#E9D9CF] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-[#EFE3DB]">
          <h3 className="text-2xl font-serif font-bold text-[#2A201D] flex items-center gap-2">
            <Sparkles size={18} className="text-[#C87A72]" />
            <span>{initialClient ? 'Editar Ficha' : 'Nueva Clienta'}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha"
            className="p-2 rounded-xl bg-[#FAF4EE] text-[#6E5A54] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* 1. FOTO DE FICHA (1 toque) */}
          <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-[#FAF6F2] border border-[#E9D9CF]">
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              className="relative w-16 h-16 rounded-2xl overflow-hidden border-2 border-[#C87A72]/50 bg-[#F7EAE7] flex items-center justify-center shrink-0 cursor-pointer group"
              title="Subir foto de ficha"
            >
              {avatar ? (
                <img src={avatar} alt={name || 'Foto'} className="w-full h-full object-cover" />
              ) : (
                <span className="text-xl font-serif font-bold text-[#8E4742]">{initials}</span>
              )}
              <span className="absolute inset-x-0 bottom-0 py-0.5 bg-[#2A201D]/70 text-white text-[10px] font-semibold flex items-center justify-center">
                <Camera size={11} />
              </span>
            </button>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleAvatarChange}
              className="hidden"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[#2A201D]">1. Foto de ficha</p>
              <p className="text-xs text-[#6E5A54] mt-0.5">
                {avatarLoading
                  ? 'Comprimiendo foto...'
                  : avatar
                  ? 'Foto lista en la ficha de la clienta.'
                  : 'Opcional · Toca para tomar foto o elegir de galería.'}
              </p>
              <div className="flex items-center gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#E9D9CF] text-xs font-semibold text-[#8E4742] cursor-pointer"
                >
                  {avatar ? 'Cambiar foto' : 'Añadir foto'}
                </button>
                {avatar && (
                  <button
                    type="button"
                    onClick={() => setAvatar('')}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#6E5A54] hover:text-[#9E3836] cursor-pointer"
                  >
                    Quitar
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 2. NOMBRE + WHATSAPP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-bold text-[#2A201D] block mb-1.5">
                2. Nombre <span className="text-[#C87A72]">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Valeria Betancor"
                className="w-full px-3.5 py-3 min-h-[46px] rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm text-[#2A201D] focus:outline-none focus:border-[#C87A72]"
              />
            </div>
            <div>
              <label className="text-sm font-bold text-[#2A201D] block mb-1.5">
                WhatsApp
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej. 638 877 945"
                className="w-full px-3.5 py-3 min-h-[46px] rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm text-[#2A201D] tabular-nums focus:outline-none focus:border-[#C87A72]"
              />
            </div>
          </div>

          {/* 3. SERVICIO / FÓRMULA HABITUAL */}
          <div>
            <label className="text-sm font-bold text-[#2A201D] block mb-1.5">
              {isNails ? '3. Diseño o servicio habitual' : '3. Servicio o fórmula habitual'}
            </label>
            <input
              type="text"
              value={treatment}
              onChange={(e) => setTreatment(e.target.value)}
              placeholder={
                isNails
                  ? 'Ej. Relleno acrílico · Almendra Baby Boomer'
                  : 'Ej. Balayage + Matiz 9.21 o Higiene Facial'
              }
              className="w-full px-3.5 py-3 min-h-[46px] rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm text-[#2A201D] focus:outline-none focus:border-[#C87A72]"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {quickStyles.map((pill) => (
                <button
                  key={pill}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setTreatment(pill);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-all ${
                    treatment === pill
                      ? 'bg-[#C87A72] text-white border-[#C87A72]'
                      : 'bg-[#FAF4EE] text-[#4A3934] border-[#E9D9CF] hover:bg-[#F3E6DC]'
                  }`}
                >
                  {pill}
                </button>
              ))}
            </div>
          </div>

          {/* 4. NOTA CORTA / ALERTA */}
          <div>
            <label className="text-sm font-bold text-[#2A201D] block mb-1.5">
              4. Nota rápida o alerta
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isNails
                  ? 'Ej. Cutícula sensible · Prefiere té verde'
                  : 'Ej. Cuero cabelludo sensible · Agua templada'
              }
              className="w-full px-3.5 py-3 min-h-[46px] rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm text-[#2A201D] focus:outline-none focus:border-[#C87A72]"
            />
          </div>

          {/* DESPLEGABLE "+ MÁS DATOS" */}
          <button
            type="button"
            data-testid="toggle-client-details"
            onClick={() => setShowAdvanced((v) => !v)}
            className="w-full px-4 py-3 rounded-xl bg-[#FAF4EE] hover:bg-[#F3E6DC] border border-[#E9D9CF] text-sm font-semibold text-[#4A3934] flex items-center justify-between cursor-pointer transition-all"
          >
            <span>
              {showAdvanced
                ? 'Ocultar datos extra'
                : isNails
                ? '+ Más datos (selector uñas, alergias, bono, campos extra)'
                : '+ Más datos (colorimetría, alergias, bono, campos extra)'}
            </span>
            {showAdvanced ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>

          {showAdvanced && (
            <div className="space-y-4 pt-1">
              {isNails ? (
                <div className="p-4 rounded-2xl bg-[#FAF4EE] border border-[#E9D9CF] space-y-3">
                  <p className="text-xs font-bold text-[#8E4742] flex items-center gap-1.5">
                    <Palette size={14} /> Selector Visual de Uñas y Esmalte
                  </p>

                  <div>
                    <span className="text-xs font-semibold text-[#6E5A54] block mb-1.5">Forma favorita</span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {NAIL_SHAPES.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setNailShape(s.label)}
                          className={`p-2 rounded-xl border flex flex-col items-center gap-1 text-xs font-semibold cursor-pointer transition-all ${
                            nailShape === s.label
                              ? 'bg-white border-[#C87A72] text-[#8E4742] shadow-sm'
                              : 'bg-white/60 border-[#E9D9CF] text-[#6E5A54]'
                          }`}
                        >
                          <NailShapeIcon shapeName={s.label} size={22} />
                          <span className="truncate">{s.short}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-xs font-semibold text-[#6E5A54] block mb-1.5">Tono de esmalte</span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {NAIL_POLISH_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setNailColor(c.name)}
                          className={`px-2.5 py-2 rounded-xl border flex items-center gap-2 text-xs font-semibold cursor-pointer transition-all ${
                            nailColor === c.name
                              ? 'bg-white border-[#C87A72] text-[#2A201D] shadow-sm'
                              : 'bg-white/60 border-[#E9D9CF] text-[#6E5A54]'
                          }`}
                        >
                          <NailColorSwatch colorName={c.name} size={16} />
                          <span className="truncate">{c.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {['Natural', 'Talla S', 'Talla M', 'Talla M/L'].map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setNailSize(sz)}
                        className={`flex-1 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                          nailSize === sz
                            ? 'bg-[#C87A72] text-white border-[#C87A72]'
                            : 'bg-white text-[#6E5A54] border-[#E9D9CF]'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-[#FAF4EE] border border-[#E9D9CF] space-y-3">
                  <p className="text-xs font-bold text-[#8A6732] flex items-center gap-1.5">
                    <FlaskConical size={14} /> Fórmula de Colorimetría / Cabina Facial
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFormulaType('color')}
                      className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        formulaType === 'color'
                          ? 'bg-white border-[#C87A72] text-[#8E4742]'
                          : 'bg-white/60 border-[#E9D9CF] text-[#6E5A54]'
                      }`}
                    >
                      💇‍♀️ Colorimetría Capilar
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormulaType('cabin')}
                      className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        formulaType === 'cabin'
                          ? 'bg-white border-[#C59B5F] text-[#8A6732]'
                          : 'bg-white/60 border-[#E9D9CF] text-[#6E5A54]'
                      }`}
                    >
                      ✨ Protocolo Cabina Facial
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {COLORIMETRY_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setFormulaType(p.kind);
                          setColorFormula(p.formula);
                        }}
                        className="px-2.5 py-1.5 rounded-full bg-white hover:bg-[#F7EAE7] border border-[#E9D9CF] text-xs font-semibold text-[#4A3934] cursor-pointer"
                      >
                        + {p.label}
                      </button>
                    ))}
                  </div>

                  <textarea
                    rows={2}
                    value={colorFormula}
                    onChange={(e) => setColorFormula(e.target.value)}
                    placeholder="Ej. Base 7.1 + 8.3 · 20 vol · Matiz 9.21"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9D9CF] text-xs text-[#2A201D]"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-[#6E5A54] block mb-1">
                  {isNails ? 'Alertas de cutícula / alergias' : 'Alertas de piel / alergias'}
                </label>
                <input
                  type="text"
                  value={allergyAlert}
                  onChange={(e) => setAllergyAlert(e.target.value)}
                  placeholder={
                    isNails
                      ? 'Ej. Cutícula sensible · Usar Primer HEMA-Free'
                      : 'Ej. Cuero cabelludo sensible · Sin amoníaco'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm text-[#2A201D]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-bold text-[#6E5A54] block mb-1">Instagram</label>
                  <input
                    type="text"
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    placeholder="@usuario"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm text-[#2A201D]"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#6E5A54] block mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="clienta@email.com"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm text-[#2A201D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="text-xs font-bold text-[#6E5A54] block mb-1">
                    Bono VIP (opcional)
                  </label>
                  <input
                    type="text"
                    value={bonoTitle}
                    onChange={(e) => setBonoTitle(e.target.value)}
                    placeholder={isNails ? 'Bono 4 Rellenos VIP' : 'Bono 5 Sesiones Facial'}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm text-[#2A201D]"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#6E5A54] block mb-1">Sesiones</label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={bonoTotal}
                    onChange={(e) => setBonoTotal(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm tabular-nums text-[#2A201D]"
                  />
                </div>
              </div>

              {/* Campos personalizados extensibles */}
              <div className="space-y-2 pt-1 border-t border-[#EFE3DB]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#6E5A54]">Campos extra personalizados</span>
                  <button
                    type="button"
                    onClick={handleAddCustomField}
                    className="px-2.5 py-1 rounded-lg bg-[#FAF4EE] border border-[#E9D9CF] text-xs font-semibold text-[#8E4742] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={12} /> Añadir campo
                  </button>
                </div>
                {customFields.map((cf, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={cf.key}
                      onChange={(e) => handleUpdateCustomField(idx, 'key', e.target.value)}
                      placeholder="Etiqueta (ej. Cumpleaños)"
                      className="flex-1 px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-xs text-[#2A201D]"
                    />
                    <input
                      type="text"
                      value={cf.value}
                      onChange={(e) => handleUpdateCustomField(idx, 'value', e.target.value)}
                      placeholder="Valor"
                      className="flex-1 px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-xs text-[#2A201D]"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomField(idx)}
                      className="p-2 rounded-lg text-[#9E3836] hover:bg-[#FDECEB] cursor-pointer"
                      aria-label="Eliminar campo"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-xl bg-[#FAF4EE] border border-[#E9D9CF] text-sm font-bold text-[#6E5A54] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-[2] btn-editorial justify-center !py-3 !text-sm cursor-pointer"
            >
              <Check size={16} />
              <span>{initialClient ? 'Guardar Cambios' : 'Guardar Ficha'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const ClientModal = ({ isOpen, ...props }) => {
  if (!isOpen) return null;
  return (
    <ClientModalForm
      key={props.initialClient?.id || `new-${props.vertical || 'nails'}`}
      {...props}
    />
  );
};

export default ClientModal;
