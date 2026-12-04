import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Clock,
  Sparkles,
  Check,
  Plus,
  Minus,
  Trash2,
  Copy,
  Calendar,
  Tag,
  Users,
  Lock,
} from 'lucide-react';
import { soundFx } from '../lib/soundFx';

const DAYS_OF_WEEK = [
  { dow: 1, short: 'L', name: 'Lunes' },
  { dow: 2, short: 'M', name: 'Martes' },
  { dow: 3, short: 'X', name: 'Miércoles' },
  { dow: 4, short: 'J', name: 'Jueves' },
  { dow: 5, short: 'V', name: 'Viernes' },
  { dow: 6, short: 'S', name: 'Sábado' },
  { dow: 0, short: 'D', name: 'Domingo' },
];

const DURATION_PRESETS = [15, 30, 45, 60, 90, 120];

const TIME_OPTIONS = [];
for (let h = 8; h <= 22; h++) {
  const hh = String(h).padStart(2, '0');
  TIME_OPTIONS.push(`${hh}:00`);
  TIME_OPTIONS.push(`${hh}:30`);
}

function buildInitialScheduleDraft(shop) {
  const sched = shop?.schedule || {};
  const workDays = Array.isArray(sched.workDays) ? [...sched.workDays] : [1, 2, 3, 4, 5, 6];
  const baseOpen = sched.openTime || '09:30';
  const baseClose = sched.closeTime || '19:30';
  const hoursByDay = {};
  for (const d of DAYS_OF_WEEK) {
    const existing = sched.hoursByDay?.[d.dow] || sched.hoursByDay?.[String(d.dow)];
    hoursByDay[d.dow] = {
      openTime: existing?.openTime || baseOpen,
      closeTime: existing?.closeTime || baseClose,
      closed: existing?.closed !== undefined ? Boolean(existing.closed) : !workDays.includes(d.dow),
    };
  }
  return {
    workDays,
    slotMinutes: Number(sched.slotMinutes) || 30,
    hoursByDay,
  };
}

function buildInitialServicesDraft(shop) {
  const list = Array.isArray(shop?.services) ? shop.services : [];
  return list.map((s, idx) => {
    const parsedPrice = Number.isFinite(Number(s.price)) ? Number(s.price) : 25;
    return {
      ...s,
      id: s.id || `svc-${idx + 1}`,
      name: s.name || 'Tratamiento',
      price: parsedPrice,
      _initialPrice: parsedPrice,
      _initialPriceLabel: s.priceLabel || '',
      durationMinutes: Number(s.durationMinutes) || 60,
      category: s.category || 'general',
    };
  });
}

function buildInitialBarbersDraft(shop, vertical = 'nails') {
  const defaultRole = vertical === 'nails' ? 'Nail Artist' : 'Estilista & Estética';
  const list = Array.isArray(shop?.barbers) && shop.barbers.length > 0
    ? shop.barbers
    : [{ id: 's1', name: 'Especialista Titular', role: defaultRole, specialty: defaultRole, available: true }];
  return list.map((b, idx) => ({
    ...b,
    id: b.id || `s-${idx + 1}`,
    name: b.name || `Especialista ${idx + 1}`,
    specialty: b.specialty || b.role || defaultRole,
    available: b.available !== false,
  }));
}

const ScheduleAndServicesModalInner = ({ shop, vertical = 'nails', initialTab = 'schedule', onClose, onSave, onUpdateOwnerPin = null }) => {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [schedule, setSchedule] = useState(() => buildInitialScheduleDraft(shop));
  const [services, setServices] = useState(() => buildInitialServicesDraft(shop));
  const [barbers, setBarbers] = useState(() => buildInitialBarbersDraft(shop, vertical));
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('25');
  const [newDuration, setNewDuration] = useState(60);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showAddBarberForm, setShowAddBarberForm] = useState(false);
  const [newBarberName, setNewBarberName] = useState('');
  const [newBarberRole, setNewBarberRole] = useState('');
  const [copiedWeekdays, setCopiedWeekdays] = useState(false);
  const [saving, setSaving] = useState(false);
  const [currentOwnerPin, setCurrentOwnerPin] = useState('');
  const [newOwnerPin, setNewOwnerPin] = useState('');
  const [ownerPinStatus, setOwnerPinStatus] = useState(null);
  const [savingOwnerPin, setSavingOwnerPin] = useState(false);

  const toggleDay = (dow) => {
    soundFx.playClick();
    setSchedule((prev) => {
      const isOpen = prev.workDays.includes(dow);
      const nextDays = isOpen ? prev.workDays.filter((d) => d !== dow) : [...prev.workDays, dow];
      return {
        ...prev,
        workDays: nextDays,
        hoursByDay: {
          ...prev.hoursByDay,
          [dow]: {
            ...(prev.hoursByDay[dow] || { openTime: '09:30', closeTime: '19:30' }),
            closed: isOpen,
          },
        },
      };
    });
  };

  const updateDayTime = (dow, field, value) => {
    setSchedule((prev) => ({
      ...prev,
      hoursByDay: {
        ...prev.hoursByDay,
        [dow]: {
          ...(prev.hoursByDay[dow] || { openTime: '09:30', closeTime: '19:30', closed: false }),
          [field]: value,
        },
      },
    }));
  };

  const copyMondayToWeekdays = () => {
    soundFx.playClick();
    const mon = schedule.hoursByDay[1] || { openTime: '09:30', closeTime: '19:30' };
    setSchedule((prev) => {
      const nextHours = { ...prev.hoursByDay };
      const nextWorkDays = new Set(prev.workDays);
      [1, 2, 3, 4, 5].forEach((dow) => {
        nextWorkDays.add(dow);
        nextHours[dow] = { openTime: mon.openTime, closeTime: mon.closeTime, closed: false };
      });
      return {
        ...prev,
        workDays: Array.from(nextWorkDays),
        hoursByDay: nextHours,
      };
    });
    setCopiedWeekdays(true);
    setTimeout(() => setCopiedWeekdays(false), 2000);
  };

  const updateServiceField = (id, patch) => {
    setServices((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const adjustPrice = (id, delta) => {
    soundFx.playClick();
    setServices((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const base = Number(s.price) || 1;
        const nextPrice = Math.max(1, Math.round((base + delta) * 2) / 2);
        return { ...s, price: nextPrice };
      })
    );
  };

  const removeService = (id) => {
    soundFx.playClick();
    setServices((prev) => (prev.length <= 1 ? prev : prev.filter((s) => s.id !== id)));
  };

  const handleAddService = (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    soundFx.playSuccess();
    const parsedPrice = Math.max(1, Number(newPrice) || 25);
    setServices((prev) => [
      ...prev,
      {
        id: `svc-${Date.now().toString(36)}`,
        name: newName.trim(),
        price: parsedPrice,
        durationMinutes: Number(newDuration) || 60,
        category: vertical === 'nails' ? 'manicura' : 'peluqueria',
      },
    ]);
    setNewName('');
    setNewPrice('25');
    setNewDuration(60);
    setShowAddForm(false);
  };

  const activeBarbersCount = barbers.filter((b) => b.available !== false).length;

  const updateBarberField = (id, patch) => {
    setBarbers((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const toggleBarberAvailable = (id) => {
    soundFx.playClick();
    setBarbers((prev) => {
      const target = prev.find((b) => b.id === id);
      const currentActive = prev.filter((b) => b.available !== false).length;
      if (target?.available !== false && currentActive <= 1) return prev;
      return prev.map((b) => (b.id === id ? { ...b, available: b.available === false } : b));
    });
  };

  const removeBarber = (id) => {
    soundFx.playClick();
    setBarbers((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((b) => b.id !== id);
      if (next.every((b) => b.available === false)) {
        next[0] = { ...next[0], available: true };
      }
      return next;
    });
  };

  const handleAddBarber = (e) => {
    e.preventDefault();
    if (!newBarberName.trim()) return;
    soundFx.playSuccess();
    const spec = newBarberRole.trim() || (vertical === 'nails' ? 'Nail Artist' : 'Estilista & Estética');
    setBarbers((prev) => [
      ...prev,
      {
        id: `sp-${Date.now().toString(36)}`,
        name: newBarberName.trim(),
        role: spec,
        specialty: spec,
        available: true,
      },
    ]);
    setNewBarberName('');
    setNewBarberRole('');
    setShowAddBarberForm(false);
  };

  const handleConfirmSave = async () => {
    soundFx.playSuccess();
    setSaving(true);
    try {
      const firstOpenDow = schedule.workDays.find((d) => schedule.hoursByDay[d]) ?? 1;
      const fallbackCfg = schedule.hoursByDay[firstOpenDow] || { openTime: '09:30', closeTime: '19:30' };
      const openHours = schedule.workDays
        .map((d) => schedule.hoursByDay[d]?.openTime)
        .filter(Boolean)
        .map((t) => parseInt(String(t).split(':')[0], 10))
        .filter((h) => !isNaN(h));
      const closeHours = schedule.workDays
        .map((d) => schedule.hoursByDay[d]?.closeTime)
        .filter(Boolean)
        .map((t) => {
          const [h, m] = String(t).split(':').map(Number);
          return isNaN(h) ? null : m > 0 ? h + 1 : h;
        })
        .filter((h) => h !== null);
      const startHour = openHours.length > 0 ? Math.min(...openHours) : 9;
      const endHour = closeHours.length > 0 ? Math.max(...closeHours) : 20;

      const cleanSchedule = {
        startHour,
        endHour,
        openTime: fallbackCfg.openTime,
        closeTime: fallbackCfg.closeTime,
        slotMinutes: Number(schedule.slotMinutes) || 30,
        workDays: schedule.workDays,
        hoursByDay: schedule.hoursByDay,
      };
      const cleanServices = services
        .filter((s) => s.name.trim())
        .map(({ _initialPrice, _initialPriceLabel, ...rest }) => {
          const cleanPrice = Math.max(1, Number(rest.price) || 1);
          const priceChanged = _initialPrice === undefined || cleanPrice !== _initialPrice;
          return {
            ...rest,
            name: rest.name.trim(),
            price: cleanPrice,
            priceLabel: !priceChanged && _initialPriceLabel ? _initialPriceLabel : `${cleanPrice}€`,
            durationMinutes: Math.max(15, Number(rest.durationMinutes) || 30),
          };
        });
      const defaultRole = vertical === 'nails' ? 'Nail Artist' : 'Estilista & Estética';
      const sanitizedBarbers = barbers
        .filter((b) => String(b.name || '').trim())
        .map((b) => ({
          ...b,
          name: String(b.name).trim(),
          role: String(b.specialty || b.role || defaultRole).trim(),
          specialty: String(b.specialty || b.role || defaultRole).trim(),
          available: b.available !== false,
        }));
      if (sanitizedBarbers.length > 0 && sanitizedBarbers.every((b) => b.available === false)) {
        sanitizedBarbers[0].available = true;
      }
      await onSave({
        schedule: cleanSchedule,
        services: cleanServices,
        ...(sanitizedBarbers.length > 0 ? { barbers: sanitizedBarbers } : {}),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[90] bg-[#2A201D]/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
      <div
        data-testid="schedule-services-modal"
        className="w-full sm:max-w-xl bg-[#FFFDFB] border border-[#E9D9CF] rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 bg-[#FAF4EE] border-b border-[#E9D9CF] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-serif font-bold text-[#2A201D] flex items-center gap-2 truncate">
              <Sparkles size={18} className="text-[#C87A72] shrink-0" />
              <span className="truncate">Horarios y Tarifas</span>
            </h2>
            <p className="text-xs text-[#6E5A54] mt-0.5 truncate">
              Actualiza al instante tu Agenda, Caja y Portal QR de clientas
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar horarios y tarifas"
            className="w-9 h-9 rounded-xl bg-white border border-[#E9D9CF] text-[#6E5A54] hover:text-[#2A201D] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* 3 Pestañas Visuales */}
        <div className="p-2.5 bg-white border-b border-[#EFE3DB] grid grid-cols-3 gap-1.5">
          <button
            type="button"
            data-testid="tab-schedule"
            onClick={() => {
              soundFx.playClick();
              setActiveTab('schedule');
            }}
            className={`py-2 px-1.5 sm:px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all text-center leading-tight ${
              activeTab === 'schedule'
                ? 'bg-gradient-to-r from-[#C87A72] to-[#B86566] text-white shadow-sm'
                : 'bg-[#FAF4EE] text-[#4A3934]'
            }`}
          >
            <Calendar size={14} className="shrink-0" />
            <span className="truncate">Horarios ({schedule.workDays.length}d)</span>
          </button>
          <button
            type="button"
            data-testid="tab-services"
            onClick={() => {
              soundFx.playClick();
              setActiveTab('services');
            }}
            className={`py-2 px-1.5 sm:px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all text-center leading-tight ${
              activeTab === 'services'
                ? 'bg-gradient-to-r from-[#C87A72] to-[#B86566] text-white shadow-sm'
                : 'bg-[#FAF4EE] text-[#4A3934]'
            }`}
          >
            <Tag size={14} className="shrink-0" />
            <span className="truncate">Carta y Precios ({services.length})</span>
          </button>
          <button
            type="button"
            data-testid="tab-team"
            onClick={() => {
              soundFx.playClick();
              setActiveTab('team');
            }}
            className={`py-2 px-1.5 sm:px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all text-center leading-tight ${
              activeTab === 'team'
                ? 'bg-gradient-to-r from-[#C87A72] to-[#B86566] text-white shadow-sm'
                : 'bg-[#FAF4EE] text-[#4A3934]'
            }`}
          >
            <Users size={14} className="shrink-0" />
            <span className="truncate">Equipo ({activeBarbersCount})</span>
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-5 bg-[#FAF6F2]/50">
          {activeTab === 'schedule' ? (
            <>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#2A201D]">Días abiertos</span>
                  <button
                    type="button"
                    onClick={copyMondayToWeekdays}
                    className="text-xs font-bold text-[#B86566] hover:text-[#2A201D] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedWeekdays ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedWeekdays ? 'Copiado a L–V' : 'Copiar Lunes a L–V'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {DAYS_OF_WEEK.map((d) => {
                    const open = schedule.workDays.includes(d.dow);
                    return (
                      <button
                        key={d.dow}
                        type="button"
                        data-testid={`day-toggle-${d.dow}`}
                        title={open ? `${d.name}: Abierto` : `${d.name}: Cerrado`}
                        onClick={() => toggleDay(d.dow)}
                        className={`py-2.5 rounded-2xl text-sm font-bold border-2 transition-all cursor-pointer flex flex-col items-center justify-center ${
                          open
                            ? 'bg-gradient-to-b from-[#C87A72] to-[#B86566] text-white border-[#B86566] shadow-sm'
                            : 'bg-white text-[#9A847D] border-[#E9D9CF]'
                        }`}
                      >
                        <span>{d.short}</span>
                        <span className="text-[10px] font-semibold opacity-85">
                          {open ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                {DAYS_OF_WEEK.filter((d) => schedule.workDays.includes(d.dow)).map((d) => {
                  const cfg = schedule.hoursByDay[d.dow] || { openTime: '09:30', closeTime: '19:30' };
                  return (
                    <div
                      key={d.dow}
                      className="p-3 rounded-2xl bg-white border border-[#E9D9CF] flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="text-sm font-bold text-[#2A201D] min-w-[92px]">{d.name}</span>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Apertura ${d.name}`}
                          value={cfg.openTime}
                          onChange={(e) => updateDayTime(d.dow, 'openTime', e.target.value)}
                          className="px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm font-bold tabular-nums text-[#2A201D]"
                        >
                          {TIME_OPTIONS.map((t) => (
                            <option key={`o-${d.dow}-${t}`} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        <span className="text-xs font-bold text-[#9A847D]">→</span>
                        <select
                          aria-label={`Cierre ${d.name}`}
                          value={cfg.closeTime}
                          onChange={(e) => updateDayTime(d.dow, 'closeTime', e.target.value)}
                          className="px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm font-bold tabular-nums text-[#2A201D]"
                        >
                          {TIME_OPTIONS.map((t) => (
                            <option key={`c-${d.dow}-${t}`} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-4 rounded-2xl bg-white border border-[#E9D9CF] space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-bold text-[#2A201D]">
                  <Clock size={16} className="text-[#C87A72]" />
                  <span>Intervalo de huecos libres en la web</span>
                </div>
                <p className="text-xs text-[#6E5A54] leading-relaxed">
                  Estilo <strong className="text-[#2A201D]">Booksy</strong>: usa <strong className="text-[#8E4742]">Cada 15 min</strong> o <strong className="text-[#8E4742]">Cada 30 min</strong> para encajar cada cita según la duración real de su servicio (ej. 45m deja libre justo a los 45m). Usa <strong className="text-[#2A201D]">45 / 60 min</strong> para bloques fijos.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[15, 30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setSchedule((prev) => ({ ...prev, slotMinutes: mins }));
                      }}
                      className={`py-2.5 rounded-xl text-sm font-bold tabular-nums border cursor-pointer transition-all ${
                        Number(schedule.slotMinutes) === mins
                          ? 'bg-[#C87A72] text-white border-[#C87A72]'
                          : 'bg-[#FAF6F2] text-[#4A3934] border-[#E9D9CF]'
                      }`}
                    >
                      Cada {mins} min
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : activeTab === 'services' ? (
            <>
              {!showAddForm ? (
                <button
                  type="button"
                  data-testid="add-service-btn"
                  onClick={() => {
                    soundFx.playClick();
                    setShowAddForm(true);
                  }}
                  className="w-full py-3 px-4 rounded-2xl bg-[#F7EAE7] hover:bg-[#F3DFDA] border border-dashed border-[#C87A72] text-sm font-bold text-[#8E4742] flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <Plus size={17} />
                  <span>Añadir nuevo tratamiento o tarifa</span>
                </button>
              ) : (
                <form
                  onSubmit={handleAddService}
                  className="p-4 rounded-2xl bg-white border border-[#C87A72] space-y-3"
                >
                  <p className="text-sm font-bold text-[#8E4742]">Nuevo servicio</p>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={vertical === 'nails' ? 'Ej. Manicura Rusa + Nivelación' : 'Ej. Hidratación Capilar Botox'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-base text-[#2A201D]"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-xs font-bold text-[#6E5A54] block mb-1">Precio (€)</label>
                      <input
                        type="number"
                        min="1"
                        step="0.5"
                        required
                        value={newPrice}
                        onChange={(e) => setNewPrice(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-base font-bold tabular-nums text-[#2A201D]"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-[#6E5A54] block mb-1">Duración</label>
                      <select
                        value={newDuration}
                        onChange={(e) => setNewDuration(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-base font-bold tabular-nums text-[#2A201D]"
                      >
                        {DURATION_PRESETS.map((m) => (
                          <option key={m} value={m}>
                            {m} min
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold text-[#6E5A54] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="btn-editorial py-2 px-4 cursor-pointer"
                    >
                      Añadir a la carta
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-3">
                {services.map((srv) => (
                  <div
                    key={srv.id}
                    className="p-4 rounded-2xl bg-white border border-[#E9D9CF] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={srv.name}
                        onChange={(e) => updateServiceField(srv.id, { name: e.target.value })}
                        className="flex-1 min-w-0 bg-transparent text-sm sm:text-base font-bold text-[#2A201D] border-b border-transparent focus:border-[#C87A72] focus:outline-none py-0.5"
                      />
                      <button
                        type="button"
                        disabled={services.length <= 1}
                        onClick={() => removeService(srv.id)}
                        aria-label={`Eliminar ${srv.name}`}
                        title={services.length <= 1 ? 'Debe quedar al menos 1 tratamiento activo' : `Eliminar ${srv.name}`}
                        className="p-2 rounded-lg text-[#9A847D] hover:text-[#9E3836] hover:bg-[#FDECEB] cursor-pointer shrink-0 disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5 bg-[#FAF4EE] p-1 rounded-xl border border-[#E9D9CF]">
                        <button
                          type="button"
                          onClick={() => adjustPrice(srv.id, -1)}
                          aria-label="Bajar precio"
                          className="w-8 h-8 rounded-lg bg-white hover:bg-[#F7EAE7] text-[#2A201D] border border-[#E9D9CF] flex items-center justify-center cursor-pointer"
                        >
                          <Minus size={14} />
                        </button>
                        <div className="flex items-center px-1.5">
                          <input
                            type="number"
                            min="1"
                            step="0.5"
                            aria-label={`Precio de ${srv.name}`}
                            value={srv.price}
                            onChange={(e) => {
                              const raw = e.target.value;
                              updateServiceField(srv.id, {
                                price: raw === '' ? '' : Math.max(0, Number(raw)),
                              });
                            }}
                            onBlur={(e) => {
                              if (e.target.value === '' || Number(e.target.value) < 1) {
                                updateServiceField(srv.id, { price: 1 });
                              }
                            }}
                            className="w-14 text-center bg-transparent text-base font-bold tabular-nums text-[#8E4742] focus:outline-none"
                          />
                          <span className="text-sm font-bold text-[#8E4742]">€</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => adjustPrice(srv.id, 1)}
                          aria-label="Subir precio"
                          className="w-8 h-8 rounded-lg bg-[#C87A72] text-white flex items-center justify-center cursor-pointer"
                        >
                          <Plus size={14} />
                        </button>
                      </div>

                      <div className="flex items-center gap-1 flex-wrap">
                        {DURATION_PRESETS.map((mins) => {
                          const active = Number(srv.durationMinutes) === mins;
                          return (
                            <button
                              key={mins}
                              type="button"
                              onClick={() => {
                                soundFx.playClick();
                                updateServiceField(srv.id, { durationMinutes: mins });
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold tabular-nums border cursor-pointer transition-all ${
                                active
                                  ? 'bg-[#C87A72] text-white border-[#C87A72]'
                                  : 'bg-[#FAF6F2] text-[#4A3934] border-[#E9D9CF]'
                              }`}
                            >
                              {mins}m
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="text-xs text-[#6E5A54]">
                Gestiona tus especialistas o cabinas activas. Al guardar se actualizan tu Agenda, Caja y Portal QR.
              </p>

              {!showAddBarberForm ? (
                <button
                  type="button"
                  data-testid="add-barber-btn"
                  onClick={() => {
                    soundFx.playClick();
                    setShowAddBarberForm(true);
                  }}
                  className="w-full py-3 px-4 rounded-2xl bg-[#F7EAE7] hover:bg-[#F3DFDA] border border-dashed border-[#C87A72] text-sm font-bold text-[#8E4742] flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <Plus size={17} />
                  <span>Añadir especialista o cabina</span>
                </button>
              ) : (
                <form
                  onSubmit={handleAddBarber}
                  className="p-4 rounded-2xl bg-white border border-[#C87A72]/60 space-y-3"
                >
                  <p className="text-sm font-bold text-[#8E4742]">Nueva especialista o cabina</p>
                  <input
                    type="text"
                    required
                    data-testid="new-barber-name-input"
                    value={newBarberName}
                    onChange={(e) => setNewBarberName(e.target.value)}
                    placeholder={vertical === 'nails' ? 'Ej. Lucía · Cabina 2' : 'Ej. Sofía · Colorimetría'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-base text-[#2A201D]"
                  />
                  <input
                    type="text"
                    data-testid="new-barber-role-input"
                    value={newBarberRole}
                    onChange={(e) => setNewBarberRole(e.target.value)}
                    placeholder="Especialidad (ej. Acrílicas, Nivelación)"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm text-[#4A3934]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddBarberForm(false)}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold text-[#6E5A54] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      data-testid="confirm-add-barber-btn"
                      className="btn-editorial py-2 px-4 cursor-pointer"
                    >
                      Añadir al equipo
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-3">
                {barbers.map((b, idx) => {
                  const isActive = b.available !== false;
                  const canPause = !isActive || activeBarbersCount > 1;
                  return (
                    <div
                      key={b.id}
                      data-testid={`barber-row-${b.id}`}
                      className={`p-4 rounded-2xl bg-white border space-y-2.5 ${
                        isActive ? 'border-[#E9D9CF]' : 'border-[#DFC79C] opacity-80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#8E4742] uppercase tracking-wider shrink-0">
                          Cabina {idx + 1}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            data-testid={`toggle-barber-${b.id}`}
                            disabled={!canPause}
                            onClick={() => toggleBarberAvailable(b.id)}
                            title={canPause ? (isActive ? 'Pausar temporalmente' : 'Reactivar en agenda') : 'Debe quedar al menos 1 especialista activa'}
                            className={`px-3 py-1 rounded-xl text-xs font-bold border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              isActive
                                ? 'bg-[#ECF5EF] text-[#2B5944] border-[#BDD8C9]'
                                : 'bg-[#F6EFE3] text-[#7A5A28] border-[#DFC79C]'
                            }`}
                          >
                            {isActive ? 'Activa' : 'En pausa'}
                          </button>
                          {barbers.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeBarber(b.id)}
                              aria-label={`Eliminar ${b.name}`}
                              className="p-1.5 rounded-lg text-[#9A847D] hover:text-[#9E3836] hover:bg-[#FDECEB] cursor-pointer shrink-0"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </div>

                      <input
                        type="text"
                        aria-label={`Nombre de ${b.name}`}
                        value={b.name}
                        onChange={(e) => updateBarberField(b.id, { name: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm sm:text-base font-bold text-[#2A201D] focus:border-[#C87A72] focus:outline-none"
                      />
                      <input
                        type="text"
                        aria-label={`Especialidad de ${b.name}`}
                        value={b.specialty || b.role || ''}
                        onChange={(e) => updateBarberField(b.id, { specialty: e.target.value, role: e.target.value })}
                        placeholder="Especialidad..."
                        className="w-full px-3 py-1.5 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-xs text-[#6E5A54] focus:border-[#C87A72] focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>

              {typeof onUpdateOwnerPin === 'function' && (
                <div
                  data-testid="owner-pin-section"
                  className="p-4 rounded-2xl bg-white border border-[#DFC79C] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Lock size={15} className="text-[#C87A72]" />
                      <span className="text-sm font-bold text-[#2A201D]">PIN Privado de Caja (Solo Dirección)</span>
                    </div>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#FAF4EE] border border-[#E9D9CF] text-[#8E4742]">
                      {shop?.hasOwnerPin ? 'PIN independiente activo' : 'Usando PIN del salón'}
                    </span>
                  </div>
                  <p className="text-xs text-[#6E5A54]">
                    Protege facturación, comisiones y copias en la nube con un PIN distinto al del equipo.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      data-testid="current-owner-pin-input"
                      value={currentOwnerPin}
                      onChange={(e) => setCurrentOwnerPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="PIN actual de caja (4 dígitos)"
                      className="px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm font-mono text-[#2A201D]"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      data-testid="new-owner-pin-input"
                      value={newOwnerPin}
                      onChange={(e) => setNewOwnerPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="Nuevo PIN (vacío = igual que salón)"
                      className="px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm font-mono text-[#2A201D]"
                    />
                  </div>
                  {ownerPinStatus && (
                    <p className={`text-xs font-bold ${ownerPinStatus.ok ? 'text-[#2B5944]' : 'text-[#9E3836]'}`}>
                      {ownerPinStatus.text}
                    </p>
                  )}
                  <button
                    type="button"
                    data-testid="save-owner-pin-btn"
                    disabled={savingOwnerPin || currentOwnerPin.length !== 4 || (newOwnerPin.length > 0 && newOwnerPin.length !== 4)}
                    onClick={async () => {
                      soundFx.playClick();
                      setSavingOwnerPin(true);
                      setOwnerPinStatus(null);
                      const res = await onUpdateOwnerPin({ currentOwnerPin, newOwnerPin });
                      setSavingOwnerPin(false);
                      if (res?.success) {
                        setCurrentOwnerPin('');
                        setNewOwnerPin('');
                        setOwnerPinStatus({
                          ok: true,
                          text: newOwnerPin
                            ? '✅ PIN privado de caja actualizado.'
                            : '✅ Caja vinculada de nuevo al PIN general del salón.',
                        });
                      } else {
                        setOwnerPinStatus({ ok: false, text: res?.error || 'No se pudo actualizar el PIN.' });
                      }
                    }}
                    className="btn-silk text-xs py-2 px-4 cursor-pointer disabled:opacity-50"
                  >
                    {savingOwnerPin ? 'Actualizando...' : 'Actualizar PIN de Caja'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <div className="p-4 bg-white border-t border-[#EFE3DB] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="btn-silk py-3 px-4 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            data-testid="save-schedule-services-btn"
            disabled={saving}
            onClick={handleConfirmSave}
            className="btn-editorial flex-1 sm:flex-none py-3 px-6 cursor-pointer disabled:opacity-60"
          >
            <Check size={17} />
            <span>{saving ? 'Guardando...' : 'Guardar Cambios'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

const ScheduleAndServicesModal = ({ isOpen, shop, vertical = 'nails', initialTab = 'schedule', onClose, onSave, onUpdateOwnerPin = null }) => {
  if (!isOpen) return null;
  return (
    <ScheduleAndServicesModalInner
      key={`${shop?.slug || 'default'}-${initialTab}`}
      shop={shop}
      vertical={vertical}
      initialTab={initialTab}
      onClose={onClose}
      onSave={onSave}
      onUpdateOwnerPin={onUpdateOwnerPin}
    />
  );
};

export default ScheduleAndServicesModal;
