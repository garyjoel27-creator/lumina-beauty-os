import React, { useState, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import {
  Sparkles,
  Calendar,
  Clock,
  MapPin,
  Phone,
  AtSign,
  CheckCircle2,
  MessageCircle,
  User,
  AlertCircle,
  ShieldCheck,
  CalendarPlus,
  Bookmark,
  Copy,
  Check,
  Smartphone,
  RotateCcw,
  UserPlus,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react';
import { useShop } from '../context/ShopContext';
import LegalComplianceModal from '../components/LegalComplianceModal';
import {
  buildCustomerPortalUrl,
  buildWhatsAppUrl,
  cancelMyPublicBooking,
  checkPublicClientPhoneStatus,
  clearPublicClientProfile,
  downloadAppointmentIcs,
  downloadSalonVCard,
  getShopLocalDateTime,
  getShopVertical,
  loadSavedPublicBookings,
  loadSavedPublicClientProfile,
  lookupMyPublicBookings,
  normalizeBeautyThemeId,
  normalizePhoneDigits,
  normalizeShopSlug,
  recordSavedPublicBooking,
  removeSavedPublicBooking,
  savePublicClientProfile,
  getActiveBarbers,
} from '../lib/shopUtils';
import { soundFx } from '../lib/soundFx';

const CATEGORY_LABELS = {
  all: 'Todos',
  acrilico: 'Uñas Acrílicas',
  manicura: 'Manicura',
  pedicura: 'Pedicura & Spa',
  retiro: 'Retiros / Reparación',
  facial: 'Cabina Facial',
  peluqueria: 'Peluquería',
  corporal: 'Corporal',
  mirada: 'Cejas & Pestañas',
};

function getNextOpenDates(shop, nowMs, count = 10, requestedDurationMinutes = null) {
  const openDays = shop?.schedule?.workDays || [1, 2, 3, 4, 5, 6];
  const localNow = getShopLocalDateTime(shop, new Date(nowMs));
  const [y, m, d] = localNow.isoDate.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  const serviceDurations = Array.isArray(shop?.services)
    ? shop.services.map((s) => Number(s?.durationMinutes)).filter((n) => !isNaN(n) && n >= 15)
    : [];
  const reqDur = Number(requestedDurationMinutes);
  const minDur = !isNaN(reqDur) && reqDur >= 15
    ? reqDur
    : Math.max(15, serviceDurations.length > 0 ? Math.min(...serviceDurations) : Number(shop?.schedule?.slotMinutes || 30));
  const list = [];
  const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  for (let i = 0; i < 21 && list.length < count; i++) {
    const dt = new Date(base.getTime() + i * 24 * 60 * 60 * 1000);
    const dow = dt.getUTCDay();
    const hbd = shop?.schedule?.hoursByDay?.[dow] || shop?.schedule?.hoursByDay?.[String(dow)] || {};
    if (hbd.closed || !openDays.includes(dow)) continue;
    const dayOpenMins = toMins(hbd.openTime || shop?.schedule?.openTime || '09:30');
    const dayCloseMins = toMins(hbd.closeTime || shop?.schedule?.closeTime || '19:30');
    const dayStep = Math.max(15, Number(shop?.schedule?.slotMinutes || 30));
    if (i === 0) {
      let hasSlotLeftToday = false;
      for (let t = dayOpenMins; t + minDur <= dayCloseMins; t += dayStep) {
        if (t > localNow.totalMinutes) {
          hasSlotLeftToday = true;
          break;
        }
      }
      if (!hasSlotLeftToday) continue;
    }
    const iso = dt.toISOString().split('T')[0];
    list.push({
      iso,
      label: i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : dayNames[dow],
      dayNum: dt.getUTCDate(),
      month: monthNames[dt.getUTCMonth()],
    });
  }
  return list;
}

function toMins(t = '09:30') {
  const [h, m] = String(t).split(':').map(Number);
  return isNaN(h) || isNaN(m) ? 570 : h * 60 + m;
}

const PublicBookingView = () => {
  const { shopSlug: routeSlug } = useParams();
  const { activeShop, activeShopSlug, isPaused } = useShop();

  const slug = normalizeShopSlug(routeSlug || activeShopSlug) || 'campodonico-nails';
  const [remoteShop, setRemoteShop] = useState(null);
  const [busyIntervals, setBusyIntervals] = useState([]);
  const [queueInfo, setQueueInfo] = useState({ count: 0, waitMinutes: 0 });
  const [pausedRemote, setPausedRemote] = useState(false);

  const shop = remoteShop || activeShop;
  const vertical = getShopVertical(shop, slug);
  const isNails = vertical === 'nails';
  const walkInAllowed = shop?.walkInOpen !== false;
  const [nowMs] = useState(() => Date.now());

  const services = useMemo(() => shop?.services || [], [shop?.services]);
  const specialists = useMemo(() => getActiveBarbers(shop, 'Especialista Titular'), [shop]);

  const [bookingMode, setBookingMode] = useState('appointment'); // appointment | walkin
  const effectiveBookingMode = walkInAllowed ? bookingMode : 'appointment';
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const activeSvcDuration = useMemo(() => {
    const match = services.find((s) => s.id === selectedServiceId) || services[0];
    return Number(match?.durationMinutes) || 60;
  }, [services, selectedServiceId]);
  const upcomingDates = useMemo(() => getNextOpenDates(shop, nowMs, 10, activeSvcDuration), [shop, nowMs, activeSvcDuration]);
  const [selectedBarberId, setSelectedBarberId] = useState('any');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');
  const [savedProfile, setSavedProfile] = useState(() => loadSavedPublicClientProfile(slug));
  const [clientName, setClientName] = useState(() => savedProfile?.clientName || '');
  const [clientPhone, setClientPhone] = useState(() => savedProfile?.clientPhone || '');
  const [rememberProfile, setRememberProfile] = useState(true);
  const [phoneStatus, setPhoneStatus] = useState({
    checkedPhone: '',
    recognized: false,
    hasActiveBono: false,
    isWalkInOnly: false,
    checking: false,
  });
  const [notes, setNotes] = useState('');
  // RGPD 1st-Layer Consent — BOTH UNCHECKED BY DEFAULT
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [acceptedWhatsapp, setAcceptedWhatsapp] = useState(false);
  const [isLegalModalOpen, setIsLegalModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const [copiedPortalLink, setCopiedPortalLink] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [currentStep, setCurrentStep] = useState(1); // 1: Servicio, 2: Día y Hora, 3: Tus Datos y Confirmar
  const [selectedPromo, setSelectedPromo] = useState(null);
  const [liveRefreshTick, setLiveRefreshTick] = useState(0);
  const [myBookings, setMyBookings] = useState([]);
  const [confirmCancelId, setConfirmCancelId] = useState('');
  const [cancelBusyId, setCancelBusyId] = useState('');
  const [cancelNotice, setCancelNotice] = useState('');
  const [manualLookupPhone, setManualLookupPhone] = useState('');
  const [manualLookupCode, setManualLookupCode] = useState('');
  const [manualLookupCreds, setManualLookupCreds] = useState(null);
  const [manualLookupMsg, setManualLookupMsg] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!slug) return undefined;
    const savedList = loadSavedPublicBookings(slug);
    const tokens = savedList.map((b) => b.cancelToken).filter(Boolean);
    if (tokens.length === 0 && !manualLookupCreds) {
      return undefined;
    }
    lookupMyPublicBookings(slug, {
      phone: manualLookupCreds?.phone || savedProfile?.clientPhone || '',
      tokens,
      bookingCode: manualLookupCreds?.bookingCode || '',
    }).then((res) => {
      if (!cancelled && res.success) {
        setMyBookings(res.bookings || []);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [slug, liveRefreshTick, savedProfile?.clientPhone, manualLookupCreds, confirmation]);

  const handleManualLookup = async () => {
    setManualLookupMsg('');
    const phone = manualLookupPhone.trim();
    const code = manualLookupCode.trim().toUpperCase().replace(/^#/, '');
    if (normalizePhoneDigits(phone).length < 9 || code.length < 4) {
      setManualLookupMsg('Introduce tu teléfono (9 dígitos) y tu código de reserva (#XXXXXX).');
      return;
    }
    const res = await lookupMyPublicBookings(slug, { phone, bookingCode: code });
    if (res.success && res.bookings.length > 0) {
      setManualLookupCreds({ phone, bookingCode: code });
      setMyBookings(res.bookings);
      setManualLookupMsg('');
    } else {
      setManualLookupMsg(res.error || 'No encontramos ninguna cita activa con ese teléfono y código.');
    }
  };

  const handleSelfCancelBooking = async (booking) => {
    if (!booking) return;
    setCancelNotice('');
    setCancelBusyId(booking.id);
    const saved = loadSavedPublicBookings(slug).find((b) => String(b.id) === String(booking.id));
    const res = await cancelMyPublicBooking(slug, {
      bookingId: booking.id,
      bookingCode: booking.bookingCode || manualLookupCreds?.bookingCode || '',
      phone: manualLookupCreds?.phone || savedProfile?.clientPhone || '',
      cancelToken: saved?.cancelToken || '',
    });
    setCancelBusyId('');
    setConfirmCancelId('');
    if (res.success) {
      removeSavedPublicBooking(slug, booking.id);
      setMyBookings((prev) => prev.filter((b) => String(b.id) !== String(booking.id)));
      setCancelNotice(`✓ Cita del ${booking.date} a las ${booking.timeSlot} cancelada. El hueco ya está disponible.`);
      setLiveRefreshTick((t) => t + 1);
    } else {
      setCancelNotice(res.message || 'No se pudo cancelar en la web.');
      if (res.error === 'cancel_too_late') {
        setMyBookings((prev) =>
          prev.map((b) =>
            String(b.id) === String(booking.id)
              ? { ...b, canSelfCancel: false, minutesUntilStart: res.minutesUntilStart }
              : b
          )
        );
      }
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const bump = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        setLiveRefreshTick((t) => t + 1);
      }
    };
    window.addEventListener('focus', bump);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', bump);
    }
    const timer = setInterval(bump, 30000);
    return () => {
      window.removeEventListener('focus', bump);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', bump);
      }
      clearInterval(timer);
    };
  }, []);

  const marketingPromos = useMemo(
    () =>
      Array.isArray(shop?.marketingPromos)
        ? shop.marketingPromos.filter((p) => p && p.active !== false)
        : [],
    [shop?.marketingPromos]
  );

  const handleSelectPromo = (promo) => {
    if (!promo) return;
    soundFx.playClick();
    setSelectedPromo(promo);
    if (promo.serviceId && services.some((s) => s.id === promo.serviceId)) {
      setSelectedServiceId(promo.serviceId);
    }
    const promoTag = `Promo / Producto: ${promo.title}${promo.price ? ` (${promo.price})` : ''}`;
    setNotes((prev) => {
      const cleanPrev = String(prev || '').trim();
      if (!cleanPrev || cleanPrev.startsWith('Promo / Producto:')) return promoTag;
      return `${promoTag} · ${cleanPrev}`;
    });
    setBookingMode('appointment');
    setCurrentStep(2);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || marketingPromos.length === 0 || selectedPromo) return;
    const promoParam = new URLSearchParams(window.location.search).get('promo');
    if (!promoParam) return;
    const match = marketingPromos.find((p) => String(p.id) === String(promoParam));
    if (match) {
      setSelectedPromo(match);
      if (match.serviceId && services.some((s) => s.id === match.serviceId)) {
        setSelectedServiceId(match.serviceId);
      }
      const promoTag = `Promo / Producto: ${match.title}${match.price ? ` (${match.price})` : ''}`;
      setNotes((prev) => (String(prev || '').trim() ? prev : promoTag));
    }
  }, [marketingPromos, selectedPromo, services]);

  const portalUrl = useMemo(() => buildCustomerPortalUrl('', slug), [slug]);
  const isInAppBrowser = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /Instagram|FBAN|FBAV|WhatsApp|Line\//i.test(navigator.userAgent || '');
  }, []);

  useEffect(() => {
    const profile = loadSavedPublicClientProfile(slug);
    setSavedProfile(profile);
    if (profile?.clientName) setClientName((prev) => prev || profile.clientName);
    if (profile?.clientPhone) setClientPhone((prev) => prev || profile.clientPhone);
  }, [slug]);

  useEffect(() => {
    const norm = normalizePhoneDigits(clientPhone);
    if (!norm || !slug) {
      setPhoneStatus((prev) =>
        prev.recognized || prev.checkedPhone || prev.checking
          ? { checkedPhone: '', recognized: false, hasActiveBono: false, isWalkInOnly: false, checking: false }
          : prev
      );
      return;
    }
    let cancelled = false;
    setPhoneStatus((prev) => ({ ...prev, checking: true }));
    const timer = setTimeout(() => {
      checkPublicClientPhoneStatus(slug, clientPhone).then((status) => {
        if (cancelled) return;
        setPhoneStatus({ ...status, checking: false });
      });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [slug, clientPhone]);

  useEffect(() => {
    const remoteTheme = remoteShop?.themeId || activeShop?.themeId;
    if (remoteTheme && typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', normalizeBeautyThemeId(remoteTheme));
    }
  }, [remoteShop?.themeId, activeShop?.themeId]);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const handleResetSavedProfile = () => {
    clearPublicClientProfile(slug);
    setSavedProfile(null);
    setClientName('');
    setClientPhone('');
    setPhoneStatus({
      checkedPhone: '',
      recognized: false,
      hasActiveBono: false,
      isWalkInOnly: false,
      checking: false,
    });
  };

  const handleCopyPortalLink = async () => {
    try {
      await navigator.clipboard?.writeText(portalUrl);
      setCopiedPortalLink(true);
      setTimeout(() => setCopiedPortalLink(false), 2500);
    } catch {
      setCopiedPortalLink(true);
      setTimeout(() => setCopiedPortalLink(false), 2500);
    }
  };

  const handleTriggerInstall = async () => {
    if (!installPromptEvent) return;
    try {
      await installPromptEvent.prompt();
      setInstallPromptEvent(null);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (services.length > 0 && !services.some((s) => s.id === selectedServiceId)) {
      setSelectedServiceId(services[0].id);
    }
  }, [services, selectedServiceId]);

  useEffect(() => {
    if (upcomingDates.length > 0 && !upcomingDates.some((d) => d.iso === selectedDate)) {
      setSelectedDate(upcomingDates[0].iso);
    }
  }, [upcomingDates, selectedDate]);

  // Fetch public-state ONLY (NEVER calls /sync — 100% isolated!)
  useEffect(() => {
    if (!slug || !selectedDate) return;
    let cancelled = false;
    fetch(`/api/shops/${encodeURIComponent(slug)}/public-state?date=${encodeURIComponent(selectedDate)}`, { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        return { ok: res.ok, status: res.status, data };
      })
      .then(({ ok, status, data }) => {
        if (cancelled) return;
        if (status === 403 && data?.paused) {
          setPausedRemote(true);
          if (data.shop) setRemoteShop(data.shop);
          return;
        }
        if (ok && data?.success) {
          setPausedRemote(false);
          if (data.shop) setRemoteShop(data.shop);
          setBusyIntervals(Array.isArray(data.busyIntervals) ? data.busyIntervals : []);
          if (data.queue) setQueueInfo(data.queue);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug, selectedDate, liveRefreshTick]);

  const categories = useMemo(() => {
    const set = new Set(services.map((s) => s.category).filter(Boolean));
    return ['all', ...Array.from(set)];
  }, [services]);

  const filteredServices = useMemo(() => {
    if (selectedCategory === 'all') return services;
    return services.filter((s) => s.category === selectedCategory);
  }, [services, selectedCategory]);

  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedServiceId) || services[0],
    [services, selectedServiceId]
  );

  // Compute exact available time slots respecting multi-hour service durations (e.g., 90m, 105m, 120m)
  // and per-specialist concurrency (matching backend booking.js)
  const slots = useMemo(() => {
    if (!selectedDate || !shop) return [];
    const parts = selectedDate.split('-').map(Number);
    const dow = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay();
    const hbd = shop.schedule?.hoursByDay?.[dow] || shop.schedule?.hoursByDay?.[String(dow)] || {};
    if (hbd.closed) return [];

    const openM = toMins(hbd.openTime || shop.schedule?.openTime || '09:30');
    const closeM = toMins(hbd.closeTime || shop.schedule?.closeTime || '19:30');
    const step = Number(shop.schedule?.slotMinutes || 30);
    const dur = Number(selectedService?.durationMinutes) || 60;
    const localNow = getShopLocalDateTime(shop, new Date(nowMs));
    const spList = specialists.length > 0 ? specialists : [{ id: 's1' }];

    const overlaps = (b, m, slotEnd) => {
      const bStart = toMins(b.start);
      const bEnd = bStart + (Number(b.durationMinutes) || 30);
      return m < bEnd && slotEnd > bStart;
    };

    const arr = [];
    for (let m = openM; m + dur <= closeM; m += step) {
      const hStr = String(Math.floor(m / 60)).padStart(2, '0');
      const mStr = String(m % 60).padStart(2, '0');
      const time = `${hStr}:${mStr}`;
      const isPast = selectedDate === localNow.isoDate && m <= localNow.totalMinutes;
      const slotEnd = m + dur;

      let collides = false;
      if (selectedBarberId !== 'any' || spList.length <= 1) {
        collides = busyIntervals.some((b) => {
          if (selectedBarberId !== 'any' && b.barberId && b.barberId !== 'any' && b.barberId !== selectedBarberId) {
            return false;
          }
          return overlaps(b, m, slotEnd);
        });
      } else {
        const hasGlobalBlock = busyIntervals.some(
          (b) => (!b.barberId || b.barberId === 'any') && overlaps(b, m, slotEnd)
        );
        if (hasGlobalBlock) {
          collides = true;
        } else {
          const anyFreeSpecialist = spList.some(
            (sp) => !busyIntervals.some((b) => b.barberId === sp.id && overlaps(b, m, slotEnd))
          );
          collides = !anyFreeSpecialist;
        }
      }

      arr.push({ time, available: !isPast && !collides });
    }
    return arr;
  }, [selectedDate, shop, selectedService, busyIntervals, selectedBarberId, specialists, nowMs]);

  useEffect(() => {
    const valid = slots.find((s) => s.time === selectedSlot && s.available);
    if (!valid) {
      const first = slots.find((s) => s.available);
      setSelectedSlot(first ? first.time : '');
    }
  }, [slots, selectedSlot]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanPhoneDigits = clientPhone.replace(/\D/g, '');
    if (!clientPhone.trim() || (!clientName.trim() && !phoneStatus.recognized)) {
      setErrorMsg(
        !clientPhone.trim()
          ? 'Por favor indica tu teléfono WhatsApp.'
          : 'Por favor indica tu nombre y teléfono WhatsApp.'
      );
      return;
    }
    if (cleanPhoneDigits.length < 9) {
      setErrorMsg('Introduce un número de teléfono válido (mínimo 9 dígitos).');
      return;
    }
    if (effectiveBookingMode === 'appointment' && !selectedSlot) {
      setErrorMsg('Selecciona una hora disponible para tu tratamiento.');
      return;
    }
    if (!acceptedPrivacy) {
      setErrorMsg('Debes aceptar la política de privacidad para reservar.');
      return;
    }

    const cleanNameInput = clientName.trim();
    const promoRecord = selectedPromo
      ? { id: selectedPromo.id, title: selectedPromo.title, price: selectedPromo.price || '' }
      : null;
    setSubmitting(true);
    try {
      const spObj = specialists.find((b) => b.id === selectedBarberId);
      const res = await fetch(`/api/shops/${encodeURIComponent(slug)}/booking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: effectiveBookingMode,
          clientName: cleanNameInput,
          clientPhone: clientPhone.trim(),
          serviceId: selectedService?.id,
          serviceName: selectedService?.name,
          durationMinutes: selectedService?.durationMinutes,
          price: selectedService?.price,
          barberId: selectedBarberId,
          barberName: selectedBarberId !== 'any' ? spObj?.name || '' : '',
          date: selectedDate,
          timeSlot: selectedSlot,
          notes: notes.trim(),
          ...(promoRecord ? { promo: promoRecord } : {}),
          rgpdConsent: {
            acceptedPrivacy: true,
            acceptedWhatsapp: Boolean(acceptedWhatsapp),
            acceptedAt: new Date().toISOString(),
            policyVersion: '2026.1',
          },
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.message || 'No pudimos completar la reserva. Prueba otro horario.');
      } else {
        const nextSaved = {
          clientName: cleanNameInput || savedProfile?.clientName || '',
          clientPhone: clientPhone.trim(),
          lastServiceId: selectedService?.id || '',
          lastServiceName: selectedService?.name || '',
        };
        if (rememberProfile) {
          savePublicClientProfile(slug, nextSaved);
          setSavedProfile(nextSaved);
        } else {
          clearPublicClientProfile(slug);
          setSavedProfile(null);
        }
        const resolvedCode = data?.bookingCode || (data?.bookingId ? String(data.bookingId).slice(-6).toUpperCase() : '');
        if (data?.cancelToken && data?.bookingId) {
          recordSavedPublicBooking(slug, {
            id: data.bookingId,
            bookingCode: resolvedCode,
            cancelToken: data.cancelToken,
            date: selectedDate,
            timeSlot: selectedSlot,
            serviceName: selectedService?.name || '',
            promoTitle: promoRecord?.title || '',
          });
        }
        setConfirmation({
          mode: effectiveBookingMode,
          bookingCode: resolvedCode,
          serviceName: selectedService?.name,
          durationMinutes: Number(selectedService?.durationMinutes) || 60,
          date: selectedDate,
          timeSlot: selectedSlot,
          specialist: data?.appointment?.barberName || spObj?.name || 'Especialista disponible',
          promo: promoRecord,
          message: data.message,
          position: data.position,
        });
      }
    } catch {
      const nextSaved = {
        clientName: cleanNameInput || savedProfile?.clientName || '',
        clientPhone: clientPhone.trim(),
        lastServiceId: selectedService?.id || '',
        lastServiceName: selectedService?.name || '',
      };
      if (rememberProfile) {
        savePublicClientProfile(slug, nextSaved);
        setSavedProfile(nextSaved);
      } else {
        clearPublicClientProfile(slug);
        setSavedProfile(null);
      }
      // Offline graceful confirmation
      setConfirmation({
        mode: effectiveBookingMode,
        serviceName: selectedService?.name,
        durationMinutes: Number(selectedService?.durationMinutes) || 60,
        date: selectedDate,
        timeSlot: selectedSlot,
        specialist: 'Equipo del Salón',
        message: 'Solicitud lista. Confírmala también por WhatsApp con el salón.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (isPaused || pausedRemote) {
    return (
      <div className="min-h-[100dvh] bg-[#FAF6F2] text-[#2A201D] flex items-center justify-center p-5">
        <div className="max-w-md w-full pearl-card p-8 text-center">
          <Sparkles size={28} className="text-[#C59B5F] mx-auto" />
          <h1 className="text-3xl font-serif font-bold mt-3">{shop?.name || 'Salón en Pausa'}</h1>
          <p className="text-sm text-[#6E5A54] mt-2">
            Las reservas online están temporalmente pausadas. Contáctanos directamente por teléfono o WhatsApp.
          </p>
          {shop?.phone && (
            <a
              href={buildWhatsAppUrl(shop.phone, 'Hola, me gustaría consultar disponibilidad de cita ✨')}
              className="btn-editorial mt-5"
            >
              <MessageCircle size={16} /> Escribir al salón
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#FAF6F2] text-[#2A201D] relative overflow-x-hidden pb-14">
      {/* Banner Editorial Luminoso */}
      <div className="relative h-52 sm:h-64 overflow-hidden border-b border-[#E9D9CF]">
        <img
          src={
            isNails
              ? 'https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&q=85&w=1600'
              : 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&q=85&w=1600'
          }
          alt={shop?.name || 'Atelier Beauty'}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#FAF6F2] via-[#FAF6F2]/65 to-[#FAF6F2]/30" />
        <div className="absolute inset-x-0 bottom-4 max-w-2xl mx-auto px-4 text-center">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 border border-[#E9D9CF] text-[10px] font-bold uppercase tracking-[0.22em] text-[#B86566]">
            <Sparkles size={11} />
            {isNails ? 'Atelier de Uñas & Spa' : 'Peluquería & Estética'}
          </span>
          <h1 className="text-3xl sm:text-4xl font-serif font-bold text-[#2A201D] mt-2 leading-tight">
            {shop?.name || 'LUMINA BEAUTY'}
          </h1>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[#6E5A54] mt-1.5">
            {shop?.address && (
              <span className="flex items-center gap-1">
                <MapPin size={12} className="text-[#C87A72]" /> {shop.address}
              </span>
            )}
            {shop?.phone && (
              <span className="flex items-center gap-1 font-semibold">
                <Phone size={12} className="text-[#C59B5F]" /> {shop.phone}
              </span>
            )}
            {shop?.instagramSalon && (
              <span className="flex items-center gap-1 text-[#B86566] font-semibold">
                <AtSign size={12} /> {shop.instagramSalon}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 mt-5">
        {confirmation ? (
          <div className="pearl-card p-6 sm:p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-[#EDF5F0] text-[#5C8A74] flex items-center justify-center mx-auto">
              <CheckCircle2 size={30} />
            </div>
            <h2 className="text-3xl font-serif font-bold text-[#2A201D]">¡Solicitud Enviada!</h2>
            <p className="text-sm text-[#6E5A54]">{confirmation.message}</p>

            <div className="p-4 rounded-2xl bg-[#FAF4EE] border border-[#E9D9CF] text-left space-y-1.5 text-xs">
              {confirmation.bookingCode && (
                <p><strong>Código Reserva:</strong> <span className="font-mono font-bold text-[#A65653]">#{confirmation.bookingCode}</span></p>
              )}
              <p><strong>Tratamiento:</strong> {confirmation.serviceName}</p>
              {confirmation.mode === 'appointment' ? (
                <p><strong>Cita:</strong> {confirmation.date} a las {confirmation.timeSlot}</p>
              ) : (
                <p><strong>Turno Express:</strong> Posición #{confirmation.position || 1}</p>
              )}
              <p><strong>Especialista:</strong> {confirmation.specialist}</p>
              {confirmation.promo?.title && (
                <div
                  data-testid="ticket-promo-badge"
                  className="mt-2 p-2.5 rounded-xl bg-[#F7EAE7] border border-[#C87A72] text-[#A65653] font-bold flex items-center justify-between gap-2"
                >
                  <span>🎟️ Oferta reservada contigo: {confirmation.promo.title}</span>
                  {confirmation.promo.price && <span>{confirmation.promo.price}</span>}
                </div>
              )}
              <p className="text-[11px] text-[#6E5A54] pt-1">
                💡 Guarda tu código: puedes ver o cancelar tu cita desde este mismo enlace hasta 2 h antes.
              </p>
            </div>

            <a
              href={buildWhatsAppUrl(
                shop?.phone || '',
                `Hola ${shop?.name || 'el salón'} ✨ Acabo de reservar ${confirmation.serviceName} (${confirmation.date} ${confirmation.timeSlot || 'Turno Hoy'}). Mi contacto es ${clientName || clientPhone}.`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-editorial w-full py-3"
            >
              <MessageCircle size={16} /> Confirmar por WhatsApp
            </a>

            {/* Kit "No Pierdas Tu Acceso" para futuras reservas */}
            <div
              data-testid="repeat-booking-kit"
              className="p-4 rounded-2xl bg-[#FAF4EE] border border-[#E9D9CF] text-left space-y-2.5"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#B86566] flex items-center gap-1.5">
                <Bookmark size={13} />
                <span>Guarda tu acceso para volver en 1 toque</span>
              </p>

              <a
                data-testid="save-link-wa-btn"
                href={buildWhatsAppUrl(
                  '',
                  `✨ Mi enlace directo para repetir cita en ${shop?.name || 'el salón'} en 5 segundos:\n${portalUrl}`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#C87A72] to-[#B86566] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-all"
              >
                <MessageCircle size={17} />
                <span>Guardarme enlace en mi WhatsApp</span>
              </a>

              <details className="pt-1">
                <summary className="text-xs font-bold text-[#6E5A54] hover:text-[#2A201D] cursor-pointer select-none py-1">
                  + Más formas de guardar (Contactos, Calendario, Copiar)
                </summary>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                  <button
                    type="button"
                    data-testid="download-vcard-btn"
                    onClick={() =>
                      downloadSalonVCard(
                        {
                          name: shop?.name || 'Lumina Beauty',
                          phone: shop?.phone || '',
                          address: shop?.address || '',
                          bookingUrl: portalUrl,
                          instagram: shop?.instagramSalon || '',
                        },
                        `contacto-${slug}.vcf`
                      )
                    }
                    className="sm:col-span-2 py-2.5 px-3 rounded-xl bg-white hover:bg-[#F7EAE7] border border-[#E9D9CF] text-xs font-bold text-[#2A201D] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus size={15} className="text-[#C87A72]" />
                    <span>Guardar {shop?.name?.split('·')[0]?.trim() || 'Salón'} en Contactos</span>
                  </button>

                  {confirmation.mode === 'appointment' && (
                    <button
                      type="button"
                      data-testid="download-ics-btn"
                      onClick={() =>
                        downloadAppointmentIcs(
                          {
                            title: `${confirmation.serviceName} · ${shop?.name || 'Salón'}`,
                            description: `Especialista: ${confirmation.specialist}`,
                            location: shop?.address || '',
                            date: confirmation.date,
                            timeSlot: confirmation.timeSlot,
                            durationMinutes: confirmation.durationMinutes || 60,
                            bookingUrl: portalUrl,
                          },
                          `cita-${slug}-${confirmation.date}.ics`
                        )
                      }
                      className="py-2.5 px-3 rounded-xl bg-white hover:bg-[#F7EAE7] border border-[#E9D9CF] text-xs font-bold text-[#2A201D] flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                    >
                      <CalendarPlus size={15} className="text-[#C87A72]" />
                      <span>Guardar en Calendario</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleCopyPortalLink}
                    className="py-2.5 px-3 rounded-xl bg-white border border-[#E9D9CF] text-xs font-bold text-[#4A3934] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedPortalLink ? <Check size={14} className="text-[#5C8A74]" /> : <Copy size={14} />}
                    <span>{copiedPortalLink ? '¡Enlace copiado!' : 'Copiar enlace'}</span>
                  </button>

                  {installPromptEvent && (
                    <button
                      type="button"
                      onClick={handleTriggerInstall}
                      className="sm:col-span-2 py-2.5 px-3 rounded-xl bg-[#2A201D] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Smartphone size={14} />
                      <span>Instalar en mi móvil</span>
                    </button>
                  )}
                </div>
              </details>

              <p className="text-xs text-[#6E5A54] leading-relaxed">
                {isInAppBrowser ? (
                  <>
                    💡 <strong>Abierto desde Instagram/WhatsApp:</strong> Para guardar el icono en tu móvil, toca los 3 puntos <em>(⋯) → Abrir en Safari / Chrome</em>, o guarda el contacto arriba.
                  </>
                ) : (
                  <>
                    💡 <strong>Truco:</strong> Al guardarnos en tus Contactos tendrás nuestro teléfono y este enlace de citas siempre en tu agenda.
                  </>
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setConfirmation(null);
                setCurrentStep(1);
                setAcceptedPrivacy(false);
                setAcceptedWhatsapp(false);
              }}
              className="text-sm font-bold text-[#6E5A54] hover:text-[#2A201D] cursor-pointer py-2"
            >
              Hacer otra reserva
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* MIS CITAS ACTIVAS + AUTO-CANCELACIÓN SEGURA (mín. 2 h antes) */}
            {(myBookings.length > 0 || cancelNotice) && (
              <div
                data-testid="my-bookings-panel"
                className="pearl-card p-4 space-y-2.5 text-left border-[#BDD8C9] bg-[#FAFDFB]"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#2D5744] flex items-center gap-1.5">
                    <Calendar size={14} />
                    <span>Mis Citas Activas ({myBookings.length})</span>
                  </span>
                  <span className="text-[11px] text-[#6E5A54]">Cancelación gratis hasta 2 h antes</span>
                </div>

                {cancelNotice && (
                  <p
                    data-testid="self-cancel-notice"
                    className="text-xs font-bold text-[#2D5744] bg-[#EDF5F0] border border-[#CFE3D6] rounded-xl px-3 py-2"
                  >
                    {cancelNotice}
                  </p>
                )}

                <div className="space-y-2">
                  {myBookings.map((b) => {
                    const isConfirming = confirmCancelId === b.id;
                    return (
                      <div
                        key={b.id}
                        data-testid="my-booking-item"
                        className="p-3 rounded-2xl bg-white border border-[#E9D9CF] space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#2A201D]">
                              📅 {b.date} · {b.timeSlot}{' '}
                              <span className="font-mono text-[#A65653]">#{b.bookingCode}</span>
                            </p>
                            <p className="text-[11px] text-[#6E5A54] truncate">
                              {b.serviceName} {b.barberName ? `· ${b.barberName}` : ''}
                            </p>
                            {b.promo?.title && (
                              <p className="text-[11px] font-bold text-[#A65653] mt-0.5 truncate">
                                🎟️ Oferta: {b.promo.title} {b.promo.price ? `(${b.promo.price})` : ''}
                              </p>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                              b.status === 'confirmed'
                                ? 'bg-[#EDF5F0] text-[#2D5744]'
                                : 'bg-[#F6EFE3] text-[#7A5A28]'
                            }`}
                          >
                            {b.status === 'confirmed' ? 'Confirmada' : 'Pendiente'}
                          </span>
                        </div>

                        {b.canSelfCancel ? (
                          isConfirming ? (
                            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#F2E6DE]">
                              <span className="text-[11px] text-[#9E3836] font-bold">
                                ¿Liberar las {b.timeSlot}?
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  data-testid="confirm-self-cancel-btn"
                                  disabled={cancelBusyId === b.id}
                                  onClick={() => handleSelfCancelBooking(b)}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#C94A4A] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                                >
                                  {cancelBusyId === b.id ? 'Cancelando...' : 'Sí, cancelar'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId('')}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#FAF4EE] border border-[#E9D9CF] text-[#4A3934] text-[11px] font-bold cursor-pointer"
                                >
                                  Volver
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              data-testid="self-cancel-booking-btn"
                              onClick={() => setConfirmCancelId(b.id)}
                              className="w-full py-2 px-3 rounded-xl bg-[#FDECEB] hover:bg-[#FADBD8] border border-[#E8B2AE] text-[#9E3836] text-xs font-bold cursor-pointer transition-all"
                            >
                              ❌ Cancelar esta cita
                            </button>
                          )
                        ) : (
                          <div
                            data-testid="late-cancel-notice"
                            className="pt-1.5 border-t border-[#F2E6DE] flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="text-[11px] text-[#7A5A28] font-bold">
                              ⏱ Faltan menos de 2 h · avisa por WhatsApp
                            </span>
                            <a
                              data-testid="late-cancel-wa-btn"
                              href={buildWhatsAppUrl(
                                shop?.phone || '',
                                `Hola ${shop?.name || 'salón'}, necesito cancelar o cambiar mi cita del ${b.date} a las ${b.timeSlot} (Código #${b.bookingCode}).`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-[#EDF5F0] border border-[#BDD8C9] text-[#2D5744] text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <MessageCircle size={12} />
                              <span>Avisar WhatsApp</span>
                            </a>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <details
              data-testid="lookup-booking-drawer"
              className="pearl-card p-3.5 text-left"
            >
              <summary className="text-xs font-bold text-[#6E5A54] hover:text-[#2A201D] cursor-pointer select-none">
                🔍 ¿Ya reservaste desde otro móvil? Ver o cancelar tu cita
              </summary>
              <div className="mt-2.5 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="tel"
                    data-testid="lookup-phone-input"
                    placeholder="Tu teléfono (ej. 611222333)"
                    value={manualLookupPhone}
                    onChange={(e) => setManualLookupPhone(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-xs text-[#2A201D] focus:outline-none focus:border-[#C87A72]"
                  />
                  <input
                    type="text"
                    data-testid="lookup-code-input"
                    placeholder="Código (ej. #ABC123)"
                    value={manualLookupCode}
                    onChange={(e) => setManualLookupCode(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-xs text-[#2A201D] font-mono uppercase focus:outline-none focus:border-[#C87A72]"
                  />
                </div>
                <button
                  type="button"
                  data-testid="lookup-booking-submit"
                  onClick={handleManualLookup}
                  className="w-full py-2 px-3 rounded-xl bg-[#F7EAE7] hover:bg-[#F2DDD8] border border-[#C87A72] text-[#A65653] text-xs font-bold cursor-pointer transition-all"
                >
                  Buscar mi cita
                </button>
                {manualLookupMsg && (
                  <p className="text-[11px] font-bold text-[#9E3836]">{manualLookupMsg}</p>
                )}
              </div>
            </details>

            <form onSubmit={handleSubmit} className="space-y-5">
            {/* TABLÓN DE OFERTAS Y PROMOCIONES EN DIRECTO (siempre visible en Citas) */}
            <div
              data-testid="public-marketing-promos"
              className="pearl-card p-4 space-y-3 text-left border-[#E5C5BE] bg-gradient-to-b from-[#FFFDFB] to-[#FAF2EC]"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#A65653] flex items-center gap-1.5">
                  <Sparkles size={14} />
                  <span>Tablón de Ofertas y Promociones</span>
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-[#EDF5F0] border border-[#CFE3D6] text-[#2D5744] text-[10px] font-bold uppercase">
                  ● En directo {marketingPromos.length > 0 ? `· ${marketingPromos.length} activas` : ''}
                </span>
              </div>

              {marketingPromos.length === 0 ? (
                <p className="text-xs text-[#6E5A54]">
                  Sin promociones activas hoy · Las nuevas ofertas del salón aparecerán aquí en directo.
                </p>
              ) : currentStep === 1 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {marketingPromos.map((promo) => (
                    <div
                      key={promo.id}
                      className="rounded-2xl overflow-hidden bg-[#FFFDFB] border border-[#E9D9CF] hover:border-[#C87A72] transition-all flex flex-col shadow-xs"
                    >
                      {promo.imageUrl && (
                        <div className="relative h-36 w-full bg-[#FAF6F2] overflow-hidden">
                          <img
                            src={promo.imageUrl}
                            alt={promo.title}
                            className="w-full h-full object-cover"
                          />
                          {promo.price && (
                            <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-[#C87A72] text-white text-xs font-bold shadow-sm">
                              {promo.price}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-serif font-bold text-[#2A201D] leading-snug">{promo.title}</p>
                            {!promo.imageUrl && promo.price && (
                              <span className="px-2 py-0.5 rounded-md bg-[#C87A72] text-white text-xs font-bold shrink-0">
                                {promo.price}
                              </span>
                            )}
                          </div>
                          {promo.detail && (
                            <p className="text-xs text-[#6E5A54] mt-1 line-clamp-2">{promo.detail}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          data-testid="public-promo-book-btn"
                          onClick={() => handleSelectPromo(promo)}
                          className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#C87A72] to-[#B86566] hover:opacity-95 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                        >
                          <span>Reservar esta oferta →</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <details>
                  <summary className="text-xs font-bold text-[#A65653] cursor-pointer select-none">
                    Ver {marketingPromos.length} {marketingPromos.length === 1 ? 'oferta en directo' : 'ofertas en directo'}
                  </summary>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                    {marketingPromos.map((promo) => (
                      <button
                        key={promo.id}
                        type="button"
                        onClick={() => handleSelectPromo(promo)}
                        className="p-2.5 rounded-xl bg-white border border-[#E9D9CF] hover:border-[#C87A72] text-left flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="text-xs font-bold text-[#2A201D] truncate">{promo.title}</span>
                        {promo.price && <span className="text-xs font-bold text-[#A65653] shrink-0">{promo.price}</span>}
                      </button>
                    ))}
                  </div>
                </details>
              )}
            </div>

            {/* Barra Guiada de 3 Pasos */}
            <div
              data-testid="booking-stepper"
              className="pearl-card p-2 grid grid-cols-3 gap-1.5"
            >
              {[
                { num: 1, label: '1. Servicio' },
                { num: 2, label: effectiveBookingMode === 'appointment' ? '2. Día y Hora' : '2. Turno' },
                { num: 3, label: '3. Confirmar' },
              ].map((st) => {
                const isActive = currentStep === st.num;
                const isDone = currentStep > st.num;
                return (
                  <button
                    key={st.num}
                    type="button"
                    data-testid={`booking-step-${st.num}`}
                    onClick={() => {
                      if (effectiveBookingMode === 'walkin' && st.num === 2) {
                        setCurrentStep(3);
                      } else {
                        setCurrentStep(st.num);
                      }
                    }}
                    className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer truncate ${
                      isActive
                        ? 'bg-gradient-to-r from-[#C87A72] to-[#B86566] text-white shadow-sm'
                        : isDone
                        ? 'bg-[#EDF5F0] text-[#2D5744] border border-[#CFE3D6]'
                        : 'bg-[#FAF4EE] text-[#6E5A54]'
                    }`}
                  >
                    {isDone ? `✓ ${st.label.split(' ')[1]}` : st.label}
                  </button>
                );
              })}
            </div>

            {(savedProfile?.clientName || savedProfile?.clientPhone) && (
              <div
                data-testid="returning-client-banner"
                className="pearl-card p-4 space-y-2.5 bg-[#F7EAE7]/85 border-[#E5C8C2]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-left min-w-0">
                    <p className="text-sm font-bold text-[#2A201D]">
                      ✨ ¡Hola de nuevo
                      {savedProfile.clientName ? `, ${savedProfile.clientName.split(' ')[0]}` : ''}!
                    </p>
                    <p className="text-xs text-[#6E5A54]">
                      Tus datos ({savedProfile.clientPhone || savedProfile.clientName}) ya están listos.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetSavedProfile}
                    className="px-3 py-1.5 rounded-lg bg-white border border-[#E9D9CF] text-xs font-bold text-[#4A3934] hover:text-[#2A201D] inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <RotateCcw size={12} />
                    <span>Cambiar datos</span>
                  </button>
                </div>
                {(() => {
                  const lastSvc =
                    savedProfile?.lastServiceId || savedProfile?.lastServiceName
                      ? services.find(
                          (s) =>
                            (savedProfile.lastServiceId && s.id === savedProfile.lastServiceId) ||
                            (savedProfile.lastServiceName && s.name === savedProfile.lastServiceName)
                        ) || null
                      : null;
                  const repeatSvc = lastSvc || (savedProfile?.clientPhone ? selectedService : null);
                  if (!repeatSvc) return null;
                  return (
                    <button
                      type="button"
                      data-testid="repeat-last-service-btn"
                      onClick={() => {
                        soundFx.playClick();
                        setSelectedServiceId(repeatSvc.id);
                        setBookingMode('appointment');
                        setCurrentStep(2);
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#C87A72] to-[#B86566] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-all"
                    >
                      <span>⚡ Repetir &quot;{repeatSvc.name}&quot; → Elegir día y hora</span>
                    </button>
                  );
                })()}
              </div>
            )}

            {selectedPromo && (
              <div
                data-testid="selected-promo-banner"
                className="p-3.5 rounded-2xl bg-[#F7EAE7] border border-[#C87A72] flex items-center justify-between gap-2 text-left"
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#A65653] block">
                    Promo / Producto seleccionado
                  </span>
                  <p className="text-xs font-bold text-[#2A201D] truncate">
                    {selectedPromo.title} {selectedPromo.price ? `· ${selectedPromo.price}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPromo(null)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-[#E5C5BE] text-[11px] font-bold text-[#6E5A54] hover:text-[#2A201D] shrink-0 cursor-pointer"
                >
                  Quitar
                </button>
              </div>
            )}

            {/* PASO 1: Modo + Carta de Tratamientos */}
            {currentStep === 1 && (
              <div className="space-y-4">
                <div className={`pearl-card p-1.5 grid ${walkInAllowed ? 'grid-cols-2' : 'grid-cols-1'} gap-1.5`}>
                  <button
                    type="button"
                    onClick={() => setBookingMode('appointment')}
                    className={`py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      effectiveBookingMode === 'appointment'
                        ? 'bg-gradient-to-r from-[#C87A72] to-[#B86566] text-white shadow-sm'
                        : 'text-[#6E5A54]'
                    }`}
                  >
                    <Calendar size={16} /> Día y Hora {!walkInAllowed && '· Cita Previa'}
                  </button>
                  {walkInAllowed && (
                    <button
                      type="button"
                      onClick={() => setBookingMode('walkin')}
                      className={`py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        effectiveBookingMode === 'walkin'
                          ? 'bg-gradient-to-r from-[#C59B5F] to-[#B86566] text-white shadow-sm'
                          : 'text-[#6E5A54]'
                      }`}
                    >
                      <Clock size={16} /> Turno Hoy ({queueInfo.count})
                    </button>
                  )}
                </div>

                <div className="pearl-card p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-2xl font-serif font-bold text-[#2A201D]">1. ¿Qué te quieres hacer?</h2>
                    <span className="text-xs font-semibold text-[#6E5A54]">{filteredServices.length} opciones</span>
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-3.5 py-2 rounded-full text-xs font-bold shrink-0 border cursor-pointer transition-all ${
                          selectedCategory === cat
                            ? 'bg-[#C87A72] text-white border-[#C87A72]'
                            : 'bg-[#FAF4EE] text-[#4A3934] border-[#E9D9CF]'
                        }`}
                      >
                        {CATEGORY_LABELS[cat] || cat}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filteredServices.map((svc) => {
                      const active = svc.id === selectedServiceId;
                      return (
                        <button
                          key={svc.id}
                          type="button"
                          onClick={() => setSelectedServiceId(svc.id)}
                          className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                            active
                              ? 'bg-[#F7EAE7] border-[#C87A72] shadow-sm'
                              : 'bg-[#FFFDFB] border-[#E9D9CF] hover:border-[#C87A72]/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-bold text-[#2A201D] leading-snug">{svc.name}</span>
                            <span className="text-base font-serif font-bold text-[#B86566] shrink-0">
                              {svc.priceLabel || `${svc.price}€`}
                            </span>
                          </div>
                          <span className="text-xs font-mono text-[#6E5A54] mt-1.5 block">
                            ⏱ {svc.durationMinutes} min
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    data-testid="booking-next-step"
                    onClick={() => setCurrentStep(effectiveBookingMode === 'appointment' ? 2 : 3)}
                    className="btn-editorial w-full py-3.5 text-base cursor-pointer"
                  >
                    <span>
                      {effectiveBookingMode === 'appointment'
                        ? 'Continuar · Elegir Día y Hora'
                        : 'Continuar · Tus Datos'}
                    </span>
                    <ArrowRight size={18} />
                  </button>
                </div>
              </div>
            )}

            {/* PASO 2: Especialista + Fecha y Hora */}
            {currentStep === 2 && effectiveBookingMode === 'appointment' && (
              <div className="pearl-card p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-2xl font-serif font-bold text-[#2A201D]">2. Elige Día y Hora</h2>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#F7EAE7] text-[#8E4742] truncate max-w-[160px]">
                    {selectedService?.name}
                  </span>
                </div>

                {specialists.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedBarberId('any')}
                      className={`px-3.5 py-2.5 rounded-xl text-sm font-bold border cursor-pointer ${
                        selectedBarberId === 'any'
                          ? 'bg-[#C87A72] text-white border-[#C87A72]'
                          : 'bg-[#FAF4EE] text-[#4A3934] border-[#E9D9CF]'
                      }`}
                    >
                      Cualquier Especialista
                    </button>
                    {specialists.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => setSelectedBarberId(sp.id)}
                        className={`px-3.5 py-2.5 rounded-xl text-sm font-bold border flex items-center gap-1.5 cursor-pointer ${
                          selectedBarberId === sp.id
                            ? 'bg-[#C87A72] text-white border-[#C87A72]'
                            : 'bg-[#FAF4EE] text-[#4A3934] border-[#E9D9CF]'
                        }`}
                      >
                        <User size={14} />
                        <span>{sp.name.split('(')[0].trim()}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Días */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                  {upcomingDates.map((d) => (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => setSelectedDate(d.iso)}
                      className={`px-4 py-2.5 rounded-2xl border text-center min-w-[74px] shrink-0 cursor-pointer transition-all ${
                        selectedDate === d.iso
                          ? 'bg-gradient-to-b from-[#C87A72] to-[#B86566] text-white border-[#B86566] shadow-sm'
                          : 'bg-[#FAF4EE] text-[#2A201D] border-[#E9D9CF]'
                      }`}
                    >
                      <span className="text-xs uppercase block opacity-90 font-bold">{d.label}</span>
                      <span className="text-lg font-serif font-bold block leading-tight">{d.dayNum}</span>
                      <span className="text-xs block opacity-85">{d.month}</span>
                    </button>
                  ))}
                </div>

                {/* Horas disponibles reales */}
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {slots.length === 0 ? (
                    <p className="col-span-full text-sm text-[#6E5A54] py-4 text-center">
                      No hay horarios disponibles para esta duración en el día seleccionado. Prueba otro día arriba.
                    </p>
                  ) : (
                    slots.map((s) => (
                      <button
                        key={s.time}
                        type="button"
                        disabled={!s.available}
                        onClick={() => setSelectedSlot(s.time)}
                        className={`py-3 rounded-xl text-sm font-mono font-bold border-2 transition-all ${
                          !s.available
                            ? 'bg-[#F2ECE7] text-[#B8ABA5] border-transparent line-through cursor-not-allowed'
                            : selectedSlot === s.time
                            ? 'bg-[#C87A72] text-white border-[#C87A72] shadow-sm cursor-pointer'
                            : 'bg-white text-[#2A201D] border-[#E9D9CF] hover:border-[#C87A72] cursor-pointer'
                        }`}
                      >
                        {s.time}
                      </button>
                    ))
                  )}
                </div>

                <div className="flex items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setCurrentStep(1)}
                    className="btn-silk py-3 px-4 cursor-pointer"
                  >
                    <ArrowLeft size={16} />
                    <span>Atrás</span>
                  </button>
                  <button
                    type="button"
                    data-testid="booking-next-step"
                    disabled={!selectedSlot}
                    onClick={() => setCurrentStep(3)}
                    className="btn-editorial flex-1 py-3.5 text-base cursor-pointer disabled:opacity-50"
                  >
                    <span>Continuar ({selectedSlot || 'Elige hora'})</span>
                    <ArrowRight size={18} />
                  </button>
                </div>
              </div>
            )}

            {/* PASO 3: Tus Datos y Confirmar */}
            {currentStep === 3 && (
            <div className="pearl-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-2xl font-serif font-bold text-[#2A201D]">
                  3. Confirma tu Reserva
                </h2>
                <button
                  type="button"
                  onClick={() => setCurrentStep(effectiveBookingMode === 'appointment' ? 2 : 1)}
                  className="text-xs font-bold text-[#B86566] underline cursor-pointer"
                >
                  Cambiar hora
                </button>
              </div>

              {/* Resumen claro antes de confirmar */}
              <div className="p-3.5 rounded-2xl bg-[#FAF4EE] border border-[#E9D9CF] text-sm text-[#2A201D] flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">{selectedService?.name}</span>
                <span className="font-mono font-bold text-[#B86566]">
                  {effectiveBookingMode === 'appointment' ? `${selectedDate} · ${selectedSlot}` : 'Turno Hoy'}
                </span>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-[#4A3934] block mb-1">
                    Tu móvil WhatsApp * <span className="font-normal text-[#8E4742]">(si ya tienes ficha, te reconocemos automáticamente)</span>
                  </label>
                  <input
                    type="tel"
                    autoComplete="tel"
                    required
                    data-testid="public-phone-input"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="Ej: 611 222 333"
                    className="w-full px-4 py-3 min-h-[48px] rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-base"
                  />
                  {phoneStatus.checking && (
                    <span className="text-xs text-[#6E5A54] block mt-1.5">
                      Comprobando si ya tienes ficha en el salón...
                    </span>
                  )}
                  {!phoneStatus.checking && phoneStatus.recognized && (
                    <div
                      data-testid="phone-recognized-badge"
                      className="mt-2 p-3 rounded-xl bg-[#EDF5F0] border border-[#CFE3D6] text-xs text-[#2D5744] font-semibold space-y-1 text-left"
                    >
                      <p className="flex items-center gap-1.5">
                        <CheckCircle2 size={14} className="shrink-0" />
                        <span>Número reconocido · Tu reserva irá directa a tu ficha habitual (sin duplicados).</span>
                      </p>
                      {phoneStatus.hasActiveBono && (
                        <p className="text-[11px] text-[#8E4742]">
                          🎟️ Tienes un Bono VIP activo vinculado a este teléfono.
                        </p>
                      )}
                      {effectiveBookingMode === 'appointment' && phoneStatus.isWalkInOnly && (
                        <p className="text-[11px] text-[#9E3836]">
                          ⚠️ Este número solo admite turno presencial en este centro.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-xs font-bold text-[#4A3934] block mb-1">
                    {phoneStatus.recognized
                      ? 'Tu nombre (opcional · ya estás matriculada en este salón)'
                      : 'Tu nombre *'}
                  </label>
                  <input
                    type="text"
                    autoComplete="name"
                    required={!phoneStatus.recognized}
                    data-testid="public-name-input"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder={
                      phoneStatus.recognized
                        ? 'Opcional · ya tenemos tu ficha en el sistema'
                        : 'Tu nombre completo'
                    }
                    className="w-full px-4 py-3 min-h-[48px] rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-base"
                  />
                </div>

                <label className="flex items-center gap-2.5 text-xs text-[#4A3934] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    data-testid="remember-profile-checkbox"
                    checked={rememberProfile}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setRememberProfile(checked);
                      if (!checked) {
                        clearPublicClientProfile(slug);
                        setSavedProfile(null);
                      }
                    }}
                    className="w-4 h-4 accent-[#C87A72] rounded cursor-pointer shrink-0"
                  />
                  <span>Recordar mi número y nombre en este móvil para próximas reservas</span>
                </label>
              </div>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  isNails
                    ? 'Opcional: forma/color deseado (ej. Almendra Milky White)'
                    : 'Opcional: notas sobre tu cabello o piel'
                }
                className="w-full px-4 py-3 min-h-[46px] rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-sm"
              />

              {/* Información Básica RGPD (1ª capa · Art. 13 RGPD) + 2 Checkboxes Desmarcados */}
              <div
                data-testid="rgpd-booking-section"
                className="p-4 rounded-2xl bg-[#FAF4EE] border border-[#E9D9CF] space-y-3 text-left"
              >
                <div className="p-3 rounded-xl bg-white border border-[#EFE3DB] text-xs text-[#4A3934] space-y-1 leading-relaxed">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#B86566] flex items-center gap-1.5">
                    <ShieldCheck size={14} />
                    <span>Protección de Datos (1ª capa · Art. 13 RGPD)</span>
                  </p>
                  <p><strong className="text-[#2A201D]">Responsable:</strong> {shop?.name || 'LUMINA BEAUTY'}</p>
                  <p><strong className="text-[#2A201D]">Finalidad:</strong> Gestión de la cita y atención al cliente.</p>
                  <p><strong className="text-[#2A201D]">Legitimación:</strong> Ejecución del servicio y consentimiento expreso.</p>
                  <p><strong className="text-[#2A201D]">Destinatarios:</strong> No cesión a terceros salvo obligación legal; infraestructura cloud segura (Netlify, EU-US Data Privacy Framework).</p>
                  <p>
                    <strong className="text-[#2A201D]">Derechos:</strong> Acceso, Rectificación, Supresión, Portabilidad y Oposición ante el establecimiento.{' '}
                    <button
                      type="button"
                      onClick={() => setIsLegalModalOpen(true)}
                      className="text-[#B86566] underline hover:text-[#2A201D] font-bold cursor-pointer"
                    >
                      Ver Política de Privacidad y Aviso Legal
                    </button>
                  </p>
                </div>

                <div className="space-y-3">
                  <label className="flex items-start gap-3 text-sm text-[#2A201D] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedPrivacy}
                      onChange={(e) => {
                        setAcceptedPrivacy(e.target.checked);
                        if (e.target.checked) setErrorMsg('');
                      }}
                      className="mt-1 w-5 h-5 accent-[#C87A72] shrink-0 cursor-pointer"
                    />
                    <span className="leading-snug">
                      <strong className="text-[#8E4742]">(Obligatorio)</strong> He leído la información básica de privacidad y acepto el tratamiento de mis datos para gestionar mi cita.
                    </span>
                  </label>

                  <label className="flex items-start gap-3 text-sm text-[#6E5A54] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedWhatsapp}
                      onChange={(e) => setAcceptedWhatsapp(e.target.checked)}
                      className="mt-1 w-5 h-5 accent-[#C87A72] shrink-0 cursor-pointer"
                    />
                    <span className="leading-snug">
                      <strong className="text-[#4A3934]">(Opcional)</strong> Acepto recibir recordatorios de cita o avisos de hueco libre por WhatsApp.
                    </span>
                  </label>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-[#FDECEB] border border-[#E8B2AE] text-[#9E3836] text-sm font-bold flex items-center gap-2">
                  <AlertCircle size={16} /> {errorMsg}
                </div>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setCurrentStep(effectiveBookingMode === 'appointment' ? 2 : 1)}
                  className="btn-silk py-3.5 px-4 cursor-pointer"
                >
                  <ArrowLeft size={16} />
                  <span>Atrás</span>
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-editorial flex-1 py-3.5 text-base cursor-pointer disabled:opacity-60"
                >
                  <Sparkles size={17} />
                  <span>
                    {submitting
                      ? 'Enviando...'
                      : effectiveBookingMode === 'appointment'
                      ? 'Confirmar Reserva'
                      : 'Apuntarme Hoy'}
                  </span>
                </button>
              </div>
            </div>
            )}
          </form>
          </div>
        )}

        <div className="mt-8 pt-4 border-t border-[#E9D9CF] text-center text-[11px] text-[#9A847D] flex flex-wrap items-center justify-center gap-2">
          <span>LUMINA // BEAUTY &amp; SALON · Reserva Online</span>
          <span>·</span>
          <button
            type="button"
            onClick={() => setIsLegalModalOpen(true)}
            className="text-[#8E4742] hover:text-[#2A201D] underline font-semibold cursor-pointer"
          >
            Política de Privacidad y Aviso Legal
          </button>
        </div>
      </div>

      <LegalComplianceModal
        isOpen={isLegalModalOpen}
        onClose={() => setIsLegalModalOpen(false)}
        shop={shop}
        shopSlug={slug}
        publicOnly={true}
      />
    </div>
  );
};

export default PublicBookingView;
