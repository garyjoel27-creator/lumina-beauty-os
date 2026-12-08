import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useOutletContext, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Calendar,
  Sparkles,
  Check,
  X,
  MessageCircle,
  Euro,
  ShoppingBag,
  Star,
  Clock,
  Sliders,
  QrCode,
  Users,
  Plus,
  Trash2,
  AlertTriangle,
  Lock,
  History,
  RotateCcw,
} from 'lucide-react';
import { useShop } from '../context/ShopContext';
import { useClients } from '../context/ClientContext';
import VisualAgendaTimeline from '../components/VisualAgendaTimeline';
import ScheduleAndServicesModal from '../components/ScheduleAndServicesModal';
import {
  RETAIL_COSMETICS,
  buildAppointmentWhatsAppConfirmationUrl,
  buildCustomerPortalUrl,
  buildWhatsAppUrl,
  extractBookingPromoInfo,
  getShopLocalDateTime,
  getActiveBarbers,
} from '../lib/shopUtils';
import {
  loadLocalShopState,
  saveLocalShopState,
  dispatchSalonAction,
  calculateHoldExpiration,
  getShopStorageKeys,
  recordLocalDeletion,
  verifyOwnerPin,
  updateOwnerPin,
  listCloudBackups,
  restoreCloudBackup,
} from '../lib/syncService';
import { soundFx } from '../lib/soundFx';

const Dashboard = () => {
  const outlet = useOutletContext() || {};
  const location = useLocation();
  const navigate = useNavigate();
  const {
    activeShop,
    activeShopSlug,
    activeVertical,
    resolvedPin,
    lastSyncTime,
    updateLocalShopSchedule,
    forceSyncNow,
  } = useShop();
  const { clients, walkInQueue, radarDueClients, addToWalkInQueue, removeFromWalkInQueue } = useClients();

  const isNails = activeVertical === 'nails';
  const todayIso = useMemo(() => getShopLocalDateTime(activeShop, new Date()).isoDate, [activeShop]);
  const [selectedDate, setSelectedDate] = useState(todayIso);

  const [appointments, setAppointments] = useState([]);
  const [dailySales, setDailySales] = useState([]);
  const [cashierPeriod, setCashierPeriod] = useState('today'); // 'today' | 'week' | 'month'
  const [reviewQueue, setReviewQueue] = useState([]);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [commissionRate, setCommissionRate] = useState(50); // 50/50, 60/40, 40/60
  const [isCashierUnlocked, setIsCashierUnlocked] = useState(false);
  const [unlockedOwnerPin, setUnlockedOwnerPin] = useState('');
  const [cashPinInput, setCashPinInput] = useState('');
  const [cashPinError, setCashPinError] = useState('');
  const [cashPinChecking, setCashPinChecking] = useState(false);
  const [showBackupsPanel, setShowBackupsPanel] = useState(false);
  const [cloudBackups, setCloudBackups] = useState([]);
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [confirmRestoreDate, setConfirmRestoreDate] = useState('');
  const [backupNotice, setBackupNotice] = useState('');
  const [waConfirmPrompt, setWaConfirmPrompt] = useState(null);

  useEffect(() => {
    setIsCashierUnlocked(false);
    setUnlockedOwnerPin('');
    setCashPinInput('');
    setCashPinError('');
    setShowBackupsPanel(false);
    setCloudBackups([]);
    setConfirmRestoreDate('');
    setBackupNotice('');
    setWaConfirmPrompt(null);
  }, [activeShopSlug]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const quick = params.get('quick');
    if (quick === 'walkin' || quick === 'appointment') {
      const targetId = quick === 'walkin' ? 'beauty-walkin-section' : 'beauty-agenda-section';
      setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
      navigate('/', { replace: true });
    }
  }, [location.search, navigate]);

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [scheduleToast, setScheduleToast] = useState('');

  // Quick charge form
  const [chargeForm, setChargeForm] = useState({
    clientName: '',
    clientPhone: '',
    serviceId: '',
    specialistName: '',
    productId: '',
    method: 'tarjeta',
  });

  // Walk-in form
  const [walkInName, setWalkInName] = useState('');
  const [walkInService, setWalkInService] = useState('');

  const cosmeticsCatalog = isNails ? RETAIL_COSMETICS.nails : RETAIL_COSMETICS.peluqueria;
  const services = useMemo(() => activeShop?.services || [], [activeShop?.services]);
  const specialists = useMemo(() => getActiveBarbers(activeShop, 'Especialista'), [activeShop]);

  // Sync defaults when edition/shop changes
  useEffect(() => {
    setChargeForm((prev) => ({
      ...prev,
      serviceId: services[0]?.id || '',
      specialistName: specialists[0]?.name || 'Especialista',
      productId: '',
    }));
    setWalkInService(services[0]?.name || '');
  }, [activeShopSlug, services, specialists]);

  // Load appointments, sales, and review queue per tenant
  useEffect(() => {
    const state = loadLocalShopState(activeShopSlug);
    const keys = getShopStorageKeys(activeShopSlug);
    let list = Array.isArray(state.appointments) ? state.appointments : [];
    const seedKey = `lumina_beauty_apts_seeded_${activeShopSlug}_v1`;
    let seeded = false;
    try {
      seeded = localStorage.getItem(seedKey) === '1';
    } catch {
      seeded = false;
    }

    if (list.length === 0 && !seeded) {
      const now = Date.now();
      if (activeShopSlug === 'campodonico-nails') {
        list = [
          {
            id: `apt-nails-1-${now}`,
            shopSlug: activeShopSlug,
            clientName: 'Valeria Betancor',
            clientPhone: '638 877 945',
            barberId: 'nails-master',
            barberName: 'Camila (Uñas & Nail Art)',
            serviceId: 'cn3',
            serviceName: 'Relleno acrílico',
            durationMinutes: 75,
            price: 35,
            date: todayIso,
            timeSlot: '10:30',
            status: 'confirmed',
            isDemo: true,
            createdAt: now,
          },
          {
            id: `apt-nails-2-${now + 1}`,
            shopSlug: activeShopSlug,
            clientName: 'Lucía Perdomo',
            clientPhone: '628 441 122',
            barberId: 'spa-specialist',
            barberName: 'Nadia (Manicura, Pedicura & Facial)',
            serviceId: 'cn6',
            serviceName: 'Pedicura completa & Spa',
            durationMinutes: 60,
            price: 30,
            date: todayIso,
            timeSlot: '12:30',
            status: 'pending',
            isDemo: true,
            createdAt: now,
            holdExpiresAt: calculateHoldExpiration(now, 10),
          },
          {
            id: `apt-nails-3-${now + 2}`,
            shopSlug: activeShopSlug,
            clientName: 'Camila Cabrera',
            clientPhone: '655 912 308',
            barberId: 'nails-master',
            barberName: 'Camila (Uñas & Nail Art)',
            serviceId: 'cn2',
            serviceName: 'Uñas acrílicas Talla M/L',
            durationMinutes: 105,
            price: 50,
            date: todayIso,
            timeSlot: '16:00',
            status: 'confirmed',
            isDemo: true,
            createdAt: now,
          },
        ];
        saveLocalShopState(activeShopSlug, { appointments: list });
        try {
          localStorage.setItem(seedKey, '1');
        } catch {
          // ignore
        }
      } else if (activeShopSlug === 'peluqueria-estetica') {
        list = [
          {
            id: `apt-pelu-1-${now}`,
            shopSlug: activeShopSlug,
            clientName: 'Sofía Cabrera',
            clientPhone: '638 877 945',
            barberId: 'estilista-color',
            barberName: 'Elena (Colorimetría & Balayage)',
            serviceId: 'pe3',
            serviceName: 'Mechas Balayage / Babylights + Matiz',
            durationMinutes: 120,
            price: 85,
            date: todayIso,
            timeSlot: '10:00',
            status: 'confirmed',
            isDemo: true,
            createdAt: now,
          },
          {
            id: `apt-pelu-2-${now + 1}`,
            shopSlug: activeShopSlug,
            clientName: 'Martina Estévez',
            clientPhone: '645 991 200',
            barberId: 'cabina-facial',
            barberName: 'Valeria (Cabina Facial & Mirada)',
            serviceId: 'pe6',
            serviceName: 'Radiofrecuencia Facial',
            durationMinutes: 60,
            price: 50,
            date: todayIso,
            timeSlot: '13:00',
            status: 'pending',
            isDemo: true,
            createdAt: now,
            holdExpiresAt: calculateHoldExpiration(now, 10),
          },
          {
            id: `apt-pelu-3-${now + 2}`,
            shopSlug: activeShopSlug,
            clientName: 'Elena Domínguez',
            clientPhone: '672 110 495',
            barberId: 'estilista-corte',
            barberName: 'Sofía (Corte, Brushing & Keratina)',
            serviceId: 'pe4',
            serviceName: 'Hidratación / Keratina / Botox Capilar',
            durationMinutes: 75,
            price: 55,
            date: todayIso,
            timeSlot: '16:30',
            status: 'confirmed',
            isDemo: true,
            createdAt: now,
          },
        ];
        saveLocalShopState(activeShopSlug, { appointments: list });
        try {
          localStorage.setItem(seedKey, '1');
        } catch {
          // ignore
        }
      }
    }

    setAppointments(list);

    try {
      const rawSales = localStorage.getItem(keys.sales);
      setDailySales(rawSales ? JSON.parse(rawSales) : []);
      const rawReviews = localStorage.getItem(keys.reviews);
      setReviewQueue(rawReviews ? JSON.parse(rawReviews) : []);
    } catch {
      setDailySales([]);
      setReviewQueue([]);
    }
  }, [activeShopSlug, todayIso, lastSyncTime]);

  const persistAppointments = (nextList) => {
    setAppointments(nextList);
    saveLocalShopState(activeShopSlug, { appointments: nextList });
  };

  const handleApproveAppointment = async (apt) => {
    soundFx.playSuccess();
    const next = appointments.map((a) =>
      a.id === apt.id ? { ...a, status: 'confirmed', holdExpiresAt: null } : a
    );
    persistAppointments(next);
    let serverWaUrl = '';
    let matchedServerClient = null;
    if (!apt.isDemo) {
      const res = await dispatchSalonAction(activeShopSlug, resolvedPin, 'approve', { appointmentId: apt.id });
      serverWaUrl = res?.whatsappUrl || '';
      matchedServerClient = res?.matchedClient || null;
      if (res?.success && typeof forceSyncNow === 'function') {
        forceSyncNow();
      }
    }
    const localMatched =
      (apt.matchedClientId && clients.find((c) => String(c.id) === String(apt.matchedClientId))) ||
      clients.find((c) => String(c.name || '').toLowerCase().trim() === String(apt.clientName || '').toLowerCase().trim());
    const effectivePhone = apt.clientPhone || apt.phone || matchedServerClient?.phone || localMatched?.phone || '';
    const effectiveName = apt.clientName || matchedServerClient?.name || localMatched?.name || 'Clienta';
    const aptPromo = extractBookingPromoInfo(apt);
    setWaConfirmPrompt({
      clientName: effectiveName,
      phone: effectivePhone,
      date: apt.date || '',
      timeSlot: apt.timeSlot || apt.time || '',
      serviceName: apt.serviceName || 'Tratamiento Beauty',
      whatsappUrl:
        serverWaUrl ||
        buildAppointmentWhatsAppConfirmationUrl({
          shop: activeShop,
          shopSlug: activeShopSlug,
          clientName: effectiveName,
          phone: effectivePhone,
          serviceName: apt.serviceName || 'Tratamiento Beauty',
          date: apt.date || '',
          timeSlot: apt.timeSlot || apt.time || '',
          barberName: apt.barberName || '',
          promoTitle: aptPromo.title,
          notes: apt.notes || '',
        }),
    });
  };

  const handleRejectAppointment = (apt) => {
    soundFx.playAlert();
    const next = appointments.map((a) =>
      a.id === apt.id ? { ...a, status: 'rejected', holdExpiresAt: null } : a
    );
    persistAppointments(next);
    if (!apt.isDemo) {
      dispatchSalonAction(activeShopSlug, resolvedPin, 'reject', { appointmentId: apt.id });
    }
  };

  const handleAddAppointment = (payload) => {
    const created = {
      ...payload,
      id: `apt-man-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      shopSlug: activeShopSlug,
      time: payload.timeSlot || payload.time,
      createdAt: Date.now(),
    };
    persistAppointments([...appointments, created]);
    dispatchSalonAction(activeShopSlug, resolvedPin, 'add_appointment', created);
    if (!created.isBlock) {
      const matched =
        (created.matchedClientId && clients.find((c) => String(c.id) === String(created.matchedClientId))) ||
        clients.find((c) => String(c.name || '').toLowerCase().trim() === String(created.clientName || '').toLowerCase().trim());
      const effectivePhone = created.clientPhone || created.phone || matched?.phone || '';
      setWaConfirmPrompt({
        clientName: created.clientName || 'Clienta',
        phone: effectivePhone,
        date: created.date || '',
        timeSlot: created.timeSlot || created.time || '',
        serviceName: created.serviceName || 'Tratamiento Beauty',
        whatsappUrl: buildAppointmentWhatsAppConfirmationUrl({
          shop: activeShop,
          shopSlug: activeShopSlug,
          clientName: created.clientName || 'Clienta',
          phone: effectivePhone,
          serviceName: created.serviceName || 'Tratamiento Beauty',
          date: created.date || '',
          timeSlot: created.timeSlot || created.time || '',
          barberName: created.barberName || '',
          promoTitle: extractBookingPromoInfo(created).title,
          notes: created.notes || '',
        }),
      });
    }
  };

  const handleRescheduleAppointment = (aptId, patch) => {
    const target = appointments.find((a) => a.id === aptId);
    const syncedPatch = patch.timeSlot ? { ...patch, time: patch.timeSlot } : patch;
    const next = appointments.map((a) => (a.id === aptId ? { ...a, ...syncedPatch } : a));
    persistAppointments(next);
    if (!target?.isDemo) {
      dispatchSalonAction(activeShopSlug, resolvedPin, 'reschedule', { appointmentId: aptId, ...syncedPatch });
    }
  };

  const handleDeleteAppointment = (aptId) => {
    const target = appointments.find((a) => a.id === aptId);
    recordLocalDeletion(activeShopSlug, aptId);
    persistAppointments(appointments.filter((a) => a.id !== aptId));
    if (!target?.isDemo) {
      dispatchSalonAction(activeShopSlug, resolvedPin, 'delete_appointment', { appointmentId: aptId });
    }
  };

  const handleRegisterSale = (e) => {
    e.preventDefault();
    const svc = services.find((s) => s.id === chargeForm.serviceId) || services[0];
    const prod = cosmeticsCatalog.find((p) => p.id === chargeForm.productId);
    const now = Date.now();
    const sale = {
      id: `sale-${now}`,
      clientName: chargeForm.clientName.trim() || 'Clienta en Salón',
      clientPhone: chargeForm.clientPhone.trim(),
      serviceName: svc?.name || 'Tratamiento',
      amount: Number(svc?.price) || 35,
      productName: prod?.name || '',
      productAmount: prod ? Number(prod.price) : 0,
      specialist: chargeForm.specialistName || specialists[0]?.name || 'Especialista',
      method: chargeForm.method,
      timestamp: now,
    };

    const nextSales = [sale, ...dailySales];
    setDailySales(nextSales);
    const keys = getShopStorageKeys(activeShopSlug);
    try {
      localStorage.setItem(keys.sales, JSON.stringify(nextSales));
    } catch {
      // ignore
    }
    dispatchSalonAction(activeShopSlug, resolvedPin, 'record_sale', { sale });

    // Programar recordatorio automático de Reseña Google 5⭐ a los 30 minutos
    const reviewItem = {
      id: `rev-${now}`,
      clientName: sale.clientName,
      clientPhone: sale.clientPhone || '',
      serviceName: sale.serviceName,
      createdAt: now,
      sendAfter: now + 30 * 60 * 1000, // 30 minutos
    };
    const nextReviews = [reviewItem, ...reviewQueue].slice(0, 8);
    setReviewQueue(nextReviews);
    try {
      localStorage.setItem(keys.reviews, JSON.stringify(nextReviews));
    } catch {
      // ignore
    }

    soundFx.playSuccess();
    setChargeForm((prev) => ({ ...prev, clientName: '', clientPhone: '', productId: '' }));
  };

  const handleRemoveReview = (id) => {
    const next = reviewQueue.filter((r) => r.id !== id);
    setReviewQueue(next);
    const keys = getShopStorageKeys(activeShopSlug);
    try {
      localStorage.setItem(keys.reviews, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleSaveScheduleAndServices = async ({ schedule: nextSchedule, services: nextServices, barbers: nextBarbers }) => {
    soundFx.playSuccess();
    const fullSchedule = {
      ...(activeShop?.schedule || {}),
      ...nextSchedule,
      daysOpen: nextSchedule.workDays,
    };
    const hasBarbers = Array.isArray(nextBarbers) && nextBarbers.length > 0;
    updateLocalShopSchedule(fullSchedule, nextServices, hasBarbers ? nextBarbers : null);
    const res = await dispatchSalonAction(activeShopSlug, resolvedPin, 'update_shop_schedule', {
      schedule: fullSchedule,
      services: nextServices,
      ...(hasBarbers ? { barbers: nextBarbers } : {}),
    });
    setIsScheduleOpen(false);
    setScheduleToast(
      res?.success && !res?.queued
        ? 'Horarios, tarifas y equipo guardados en la nube y en tu portal QR'
        : 'Guardado en este dispositivo · pendiente de PIN o conexión para subir a la web QR'
    );
    setTimeout(() => setScheduleToast(''), 3600);
  };

  const handleUpdateOwnerPin = async ({ currentOwnerPin, newOwnerPin }) => {
    const res = await updateOwnerPin(activeShopSlug, currentOwnerPin, newOwnerPin, resolvedPin);
    if (res?.success) {
      setIsCashierUnlocked(false);
      setUnlockedOwnerPin('');
      if (forceSyncNow) await forceSyncNow().catch(() => {});
    }
    return res;
  };

  const handleCashPinUnlock = async (e) => {
    e.preventDefault();
    soundFx.playClick();
    setCashPinError('');
    const cleanPin = cashPinInput.trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      setCashPinError('Introduce un PIN de 4 dígitos.');
      return;
    }
    setCashPinChecking(true);
    const res = await verifyOwnerPin(activeShopSlug, cleanPin, resolvedPin);
    setCashPinChecking(false);
    if (res?.success) {
      soundFx.playSuccess();
      setIsCashierUnlocked(true);
      setUnlockedOwnerPin(cleanPin);
      setCashPinInput('');
    } else {
      soundFx.playAlert();
      setCashPinError(res?.error || 'PIN de caja incorrecto.');
    }
  };

  const handleLockCashbox = () => {
    soundFx.playClick();
    setIsCashierUnlocked(false);
    setUnlockedOwnerPin('');
    setCashPinInput('');
    setCashPinError('');
    setShowBackupsPanel(false);
    setConfirmRestoreDate('');
  };

  const handleToggleBackupsPanel = async () => {
    soundFx.playClick();
    const nextOpen = !showBackupsPanel;
    setShowBackupsPanel(nextOpen);
    setConfirmRestoreDate('');
    setBackupNotice('');
    if (nextOpen) {
      setBackupsLoading(true);
      const res = await listCloudBackups(activeShopSlug, unlockedOwnerPin || resolvedPin, resolvedPin);
      setBackupsLoading(false);
      if (res?.success && Array.isArray(res.backups)) {
        setCloudBackups(res.backups);
      } else {
        setBackupNotice(res?.error || 'No hay copias disponibles todavía.');
      }
    }
  };

  const handleRestoreBackup = async (dateKey) => {
    soundFx.playClick();
    setBackupsLoading(true);
    setBackupNotice('');
    const res = await restoreCloudBackup(activeShopSlug, dateKey, unlockedOwnerPin || resolvedPin, resolvedPin);
    if (res?.success) {
      if (forceSyncNow) await forceSyncNow().catch(() => {});
      setConfirmRestoreDate('');
      setBackupNotice(`✅ Copia del ${dateKey} restaurada correctamente.`);
      setScheduleToast(`✅ Datos restaurados a la copia del ${dateKey}`);
      setTimeout(() => setScheduleToast(''), 3600);
    } else {
      setBackupNotice(res?.error || 'Error al restaurar la copia.');
    }
    setBackupsLoading(false);
  };

  const handleAddWalkIn = (e) => {
    e.preventDefault();
    if (!walkInName.trim()) return;
    soundFx.playSuccess();
    addToWalkInQueue({
      name: walkInName.trim(),
      service: walkInService || services[0]?.name || 'Servicio Express',
      barber: specialists[0]?.name || 'Especialista',
    });
    setWalkInName('');
  };

  // Cash Close + Team Commissions Calculation with Hoy / Semana / Mes period filter
  const cashierSummary = useMemo(() => {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const nowMs = Date.now();
    const filteredSales = dailySales.filter((s) => {
      if (cashierPeriod === 'today') {
        const sDate = s.date || (s.timestamp ? getShopLocalDateTime(activeShop, new Date(s.timestamp)).isoDate : todayIso);
        return sDate === todayIso;
      }
      const ts = Number(s.timestamp) || nowMs;
      if (cashierPeriod === 'week') return nowMs - ts <= 7 * DAY_MS;
      if (cashierPeriod === 'month') return nowMs - ts <= 30 * DAY_MS;
      return true;
    });

    let totalServices = 0;
    let totalProducts = 0;
    let cashTotal = 0;
    let cardBizumTotal = 0;
    const bySpecialist = {};

    specialists.forEach((sp) => {
      bySpecialist[sp.name] = { count: 0, servicesRev: 0, productsRev: 0 };
    });

    filteredSales.forEach((s) => {
      const srv = Number(s.amount) || 0;
      const prd = Number(s.productAmount) || 0;
      totalServices += srv;
      totalProducts += prd;
      if (s.method === 'efectivo') cashTotal += srv + prd;
      else cardBizumTotal += srv + prd;

      const spName = s.specialist || specialists[0]?.name || 'Especialista';
      if (!bySpecialist[spName]) bySpecialist[spName] = { count: 0, servicesRev: 0, productsRev: 0 };
      bySpecialist[spName].count += 1;
      bySpecialist[spName].servicesRev += srv;
      bySpecialist[spName].productsRev += prd;
    });

    const rows = Object.entries(bySpecialist).map(([name, d]) => {
      const teamShare = Math.round((d.servicesRev * commissionRate) / 100);
      const retailBonus = Math.round(d.productsRev * 0.2);
      const payout = teamShare + retailBonus;
      const salonNet = d.servicesRev + d.productsRev - payout;
      return { name, count: d.count, total: d.servicesRev + d.productsRev, payout, salonNet };
    });

    return {
      grandTotal: totalServices + totalProducts,
      totalServices,
      totalProducts,
      cashTotal,
      cardBizumTotal,
      salesCount: filteredSales.length,
      rows,
    };
  }, [dailySales, cashierPeriod, todayIso, activeShop, commissionRate, specialists]);

  const pendingQr = useMemo(
    () => appointments.filter((a) => a.status === 'pending'),
    [appointments]
  );

  const [dismissedPendingIds, setDismissedPendingIds] = useState([]);
  const clientCancelledAlerts = useMemo(
    () =>
      appointments.filter(
        (a) => a.status === 'cancelled' && a.cancelledBy === 'client' && !a.cancelAlertSeen
      ),
    [appointments]
  );
  const pendingLiveAlerts = useMemo(
    () => pendingQr.filter((a) => !dismissedPendingIds.includes(a.id)),
    [pendingQr, dismissedPendingIds]
  );

  const seenAlertIdsRef = useRef(null);
  useEffect(() => {
    const liveIds = [
      ...clientCancelledAlerts.filter((a) => !a.isDemo).map((a) => `cancel:${a.id}`),
      ...pendingLiveAlerts.filter((a) => !a.isDemo).map((a) => `pending:${a.id}`),
    ];
    if (seenAlertIdsRef.current === null) {
      seenAlertIdsRef.current = new Set(liveIds);
      return;
    }
    const hasFresh = liveIds.some((id) => !seenAlertIdsRef.current.has(id));
    liveIds.forEach((id) => seenAlertIdsRef.current.add(id));
    if (hasFresh) {
      soundFx.playAlert?.();
    }
  }, [clientCancelledAlerts, pendingLiveAlerts]);

  const handleAckCancelAlert = async (apt) => {
    soundFx.playClick();
    const next = appointments.map((a) =>
      a.id === apt.id ? { ...a, cancelAlertSeen: true } : a
    );
    persistAppointments(next);
    if (!apt.isDemo) {
      const res = await dispatchSalonAction(activeShopSlug, resolvedPin, 'ack_cancel', {
        appointmentId: apt.id,
      });
      if (res?.appointments) {
        persistAppointments(res.appointments);
      }
    }
  };

  const todayCount = useMemo(
    () =>
      appointments.filter(
        (a) =>
          a.date === selectedDate &&
          !a.isBlock &&
          a.status !== 'rejected' &&
          a.status !== 'expired' &&
          a.status !== 'cancelled'
      ).length,
    [appointments, selectedDate]
  );

  return (
    <div className="space-y-6">
      {/* Cabecera Editorial */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#C59B5F]">
            <Sparkles size={13} />
            {isNails ? 'Edición Uñas, Manicura & Pedicura' : 'Edición Peluquería & Estética (Sin Uñas)'}
          </span>
          <h2 className="text-3xl sm:text-4xl font-serif font-bold text-[#2A201D] leading-tight mt-0.5">
            {activeShop?.name || 'LUMINA BEAUTY'}
          </h2>
          <p className="text-xs text-[#6E5A54] mt-1">
            {activeShop?.address} · Tel. {activeShop?.phone}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="open-schedule-services-btn"
            onClick={() => {
              soundFx.playClick();
              setIsScheduleOpen(true);
            }}
            className="btn-silk cursor-pointer"
          >
            <Sliders size={14} className="text-[#C87A72]" />
            <span>Horarios y Tarifas</span>
          </button>

          <button
            type="button"
            onClick={() => outlet.openQRPoster?.()}
            className="btn-editorial cursor-pointer"
          >
            <QrCode size={15} />
            <span>Mi Cartel QR</span>
          </button>
        </div>
      </div>

      {/* Avisos en directo para la dirección (Cancelaciones + Nuevas Reservas/Ofertas QR) */}
      {(clientCancelledAlerts.length > 0 || pendingLiveAlerts.length > 0) && (
        <section
          data-testid="owner-live-alerts"
          aria-label="Avisos de agenda en directo"
          className="space-y-2.5"
        >
          {clientCancelledAlerts.map((apt) => {
            const promoInfo = extractBookingPromoInfo(apt);
            const digits = String(apt.clientPhone || apt.phone || '').replace(/\D/g, '');
            const waPhone = digits.length === 9 ? `34${digits}` : digits;
            const waHref =
              waPhone.length >= 9
                ? buildWhatsAppUrl(
                    apt.clientPhone || apt.phone,
                    `¡Hola ${apt.clientName || 'clienta'}! Hemos recibido la cancelación de tu cita del ${apt.date || ''} a las ${apt.timeSlot || apt.time || ''} en ${activeShop?.name || 'nuestro salón'}. Si deseas reagendar otro horario, escríbenos por aquí.`
                  )
                : null;
            return (
              <div
                key={`cancel-${apt.id}`}
                data-testid={`cancelled-alert-${apt.id}`}
                className="pearl-card p-3.5 border-[#E8B2AE] bg-[#FDECEB] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#9E3836] flex items-center gap-1.5 flex-wrap">
                    <span>
                      🔴 Hueco liberado: {apt.clientName} canceló ({apt.date || 'Hoy'} · {apt.timeSlot || apt.time})
                    </span>
                    {promoInfo.hasPromo && (
                      <span className="px-2 py-0.5 rounded-full bg-[#FFFDF8] border border-[#DFB98A] text-[#9E4E4D] text-[10px]">
                        🏷️ {promoInfo.title}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#6E5A54] mt-0.5 truncate">
                    {apt.serviceName || 'Tratamiento Beauty'}
                    {apt.barberName ? ` · Con ${apt.barberName}` : ''} · El horario vuelve a estar disponible para reservar.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => soundFx.playClick()}
                      className="px-3 py-2 rounded-xl bg-white border border-[#BDD8C9] text-[#2B5944] text-xs font-bold flex items-center gap-1"
                    >
                      <MessageCircle size={13} />
                      <span>WhatsApp</span>
                    </a>
                  )}
                  <button
                    type="button"
                    data-testid={`ack-cancel-btn-${apt.id}`}
                    onClick={() => handleAckCancelAlert(apt)}
                    className="px-3.5 py-2 rounded-xl bg-[#9E3836] hover:bg-[#822B29] text-white text-xs font-bold cursor-pointer"
                  >
                    ✓ Enterado
                  </button>
                </div>
              </div>
            );
          })}

          {pendingLiveAlerts.slice(0, 3).map((apt) => {
            const promoInfo = extractBookingPromoInfo(apt);
            return (
              <div
                key={`pending-${apt.id}`}
                data-testid={`pending-alert-${apt.id}`}
                className="pearl-card p-3.5 border-[#DFB98A] bg-[#FDF6F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#8C5B21] flex items-center gap-1.5 flex-wrap">
                    <span>
                      🔔 Nueva reserva QR: {apt.clientName} · {apt.date || 'Hoy'} {apt.timeSlot || apt.time}
                    </span>
                    {promoInfo.hasPromo && (
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#DFB98A] text-[#9E4E4D] text-[10px]">
                        🏷️ OFERTA DEL TABLÓN: {promoInfo.title}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#6E5A54] mt-0.5 truncate">
                    {apt.serviceName || 'Tratamiento Beauty'}
                    {apt.notes ? ` · 📝 ${apt.notes}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleApproveAppointment(apt)}
                    className="px-3.5 py-2 rounded-xl bg-[#5C8A74] hover:bg-[#4C7863] text-white text-xs font-bold cursor-pointer"
                  >
                    ✓ Aceptar ahora
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedPendingIds((prev) => [...prev, apt.id])}
                    aria-label="Ocultar aviso superior"
                    className="p-2 rounded-xl bg-white border border-[#E9D9CF] text-[#6E5A54] cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="pearl-card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A847D]">Citas Hoy</p>
          <p className="text-2xl sm:text-3xl font-serif font-bold text-[#2A201D] mt-1">{todayCount}</p>
          <p className="text-[11px] text-[#6E5A54] mt-0.5">{pendingQr.length} pendientes QR</p>
        </div>

        <div className="pearl-card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A847D] flex items-center gap-1">
            {!isCashierUnlocked && <Lock size={11} className="text-[#C87A72]" />}
            <span>Caja Hoy</span>
          </p>
          <p className="text-2xl sm:text-3xl font-serif font-bold text-[#B86566] mt-1">
            {isCashierUnlocked ? `${cashierSummary.grandTotal}€` : 'Protegida'}
          </p>
          <p className="text-[11px] text-[#6E5A54] mt-0.5">
            {isCashierUnlocked ? `Cosmética: ${cashierSummary.totalProducts}€` : 'PIN de Dirección requerido'}
          </p>
        </div>

        <div className="pearl-card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A847D]">Clientas 3D</p>
          <p className="text-2xl sm:text-3xl font-serif font-bold text-[#2A201D] mt-1">{clients.length}</p>
          <Link to="/clients" className="text-[11px] font-bold text-[#C87A72] hover:underline mt-0.5 inline-block">
            Abrir directorio →
          </Link>
        </div>

        <div className="pearl-card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A847D]">
            {isNails ? 'Radar Relleno' : 'Radar Retoque'}
          </p>
          <p className="text-2xl sm:text-3xl font-serif font-bold text-[#C59B5F] mt-1">
            {radarDueClients.length}
          </p>
          <p className="text-[11px] text-[#6E5A54] mt-0.5">
            {isNails ? 'Ciclo 18–21 días' : 'Ciclo 21–28 días'}
          </p>
        </div>
      </div>

      {scheduleToast && (
        <div className="px-4 py-3 rounded-2xl bg-[#EDF5F0] border border-[#BDD8C9] text-[#2B5944] text-sm font-semibold flex items-center gap-2 shadow-sm">
          <Check size={16} />
          <span>{scheduleToast}</span>
        </div>
      )}

      {/* Modal Visual de Horarios y Carta de Precios */}
      <ScheduleAndServicesModal
        isOpen={isScheduleOpen}
        shop={activeShop}
        vertical={activeVertical}
        onClose={() => setIsScheduleOpen(false)}
        onSave={handleSaveScheduleAndServices}
        onUpdateOwnerPin={handleUpdateOwnerPin}
      />

      {waConfirmPrompt && (
        <div
          data-testid="whatsapp-confirm-banner"
          className="pearl-card p-4 border-[#BDD8C9] bg-[#EDF5F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#2D5744] flex items-center gap-1.5">
              <MessageCircle size={14} />
              <span>Confirmación por WhatsApp lista</span>
            </p>
            <p className="text-sm font-bold text-[#2A201D] truncate mt-0.5">
              {waConfirmPrompt.clientName} · {waConfirmPrompt.date || 'Hoy'} {waConfirmPrompt.timeSlot}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={waConfirmPrompt.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="send-whatsapp-confirm-link"
              onClick={() => soundFx.playClick()}
              className="px-4 py-2.5 min-h-[42px] rounded-xl bg-[#2D5744] hover:bg-[#224334] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
            >
              <MessageCircle size={14} />
              <span>Enviar Confirmación WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => setWaConfirmPrompt(null)}
              aria-label="Cerrar aviso WhatsApp"
              className="p-2 min-h-[42px] min-w-[42px] rounded-xl bg-white border border-[#CFE3D6] text-[#4A3934] flex items-center justify-center cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {/* Bandeja 1-Toque de Reservas QR Pendientes */}
      {pendingQr.length > 0 && (
        <div className="pearl-card p-4 sm:p-5 border-[#DFC79C] bg-[#FFFDF8]/92">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xl font-serif font-bold text-[#2A201D] flex items-center gap-2">
              <Clock size={17} className="text-[#C59B5F]" />
              <span>Solicitudes QR por Aprobar ({pendingQr.length})</span>
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingQr.map((apt) => {
              const promoInfo = extractBookingPromoInfo(apt);
              const confirmWa = buildAppointmentWhatsAppConfirmationUrl({
                shop: activeShop,
                shopSlug: activeShopSlug,
                clientName: apt.clientName,
                phone: apt.clientPhone || apt.phone || '',
                serviceName: apt.serviceName || 'Tratamiento Beauty',
                date: apt.date || '',
                timeSlot: apt.timeSlot || apt.time || '',
                barberName: apt.barberName || '',
                promoTitle: promoInfo.title,
                notes: apt.notes || '',
              });
              return (
                <div
                  key={apt.id}
                  className="p-3.5 rounded-2xl bg-[#FAF4EE] border border-[#E9D9CF] flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#2A201D]">{apt.clientName}</span>
                      <span className="text-xs font-mono font-bold text-[#9E4E4D]">
                        {apt.date} · {apt.timeSlot}
                      </span>
                    </div>
                    <p className="text-xs text-[#6E5A54] mt-0.5">
                      {apt.serviceName} ({apt.durationMinutes || 60} min)
                      {apt.barberName ? ` · ${apt.barberName}` : ''}
                    </p>
                    {promoInfo.hasPromo && (
                      <span className="inline-flex items-center gap-1 mt-1.5 px-2.5 py-0.5 rounded-full bg-[#FDF6F0] border border-[#DFB98A] text-[#9E4E4D] text-[10px] font-extrabold uppercase">
                        🏷️ OFERTA DEL TABLÓN: {promoInfo.title}
                      </span>
                    )}
                    {apt.notes && (
                      <p className="text-[11px] text-[#6E5A54] mt-1">📝 {apt.notes}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleApproveAppointment(apt)}
                      className="flex-1 py-2 px-3 rounded-xl bg-[#5C8A74] hover:bg-[#4C7863] text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Check size={14} />
                      <span>Aceptar</span>
                    </button>
                    <a
                      href={confirmWa}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-3 rounded-xl bg-white border border-[#BDD8C9] text-[#2B5944] text-xs font-bold flex items-center gap-1"
                    >
                      <MessageCircle size={14} />
                      <span>WA</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleRejectAppointment(apt)}
                      className="py-2 px-2.5 rounded-xl bg-[#FDECEB] text-[#9E3836] border border-[#E8B2AE] text-xs font-bold cursor-pointer"
                      aria-label="Rechazar"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Agenda Visual Táctil Booksy-Style */}
      <div id="beauty-agenda-section">
        <VisualAgendaTimeline
          appointments={appointments}
          services={services}
          clients={clients}
          specialists={specialists}
          schedule={activeShop?.schedule}
          shop={activeShop}
          shopSlug={activeShopSlug}
          selectedDate={selectedDate}
          onChangeDate={setSelectedDate}
          onAddAppointment={handleAddAppointment}
          onRescheduleAppointment={handleRescheduleAppointment}
          onDeleteAppointment={handleDeleteAppointment}
        />
      </div>

      {/* Cierre de Caja + Comisiones del Equipo + Cosmética + Recordatorio Reseñas 5⭐ */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Cobro Rápido + Venta de Cosmética */}
        <div className="pearl-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xl font-serif font-bold text-[#2A201D] flex items-center gap-2">
                <Euro size={18} className="text-[#C87A72]" />
                <span>Caja, Comisiones &amp; Cosmética</span>
              </h3>
              <p className="text-xs text-[#6E5A54] tabular-nums mt-0.5">
                {isCashierUnlocked ? (
                  <>
                    Total ({cashierPeriod === 'today' ? 'Hoy' : cashierPeriod === 'week' ? '7 días' : '30 días'}):{' '}
                    <strong className="text-[#2A201D]">{cashierSummary.grandTotal}€</strong> · {cashierSummary.salesCount} cobros
                  </>
                ) : (
                  <>Totales ocultos (Solo Dirección) · {cashierSummary.salesCount} cobros hoy</>
                )}
              </p>
            </div>
            {isCashierUnlocked && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <div className="flex items-center gap-1 bg-[#FAF4EE] p-1 rounded-xl border border-[#E9D9CF]">
                  {[
                    { id: 'today', label: 'Hoy' },
                    { id: 'week', label: 'Semana' },
                    { id: 'month', label: 'Mes' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setCashierPeriod(p.id)}
                      className={`px-2 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                        cashierPeriod === p.id
                          ? 'bg-[#2A201D] text-white'
                          : 'text-[#6E5A54] hover:text-[#2A201D]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1 bg-[#FAF4EE] p-1 rounded-xl border border-[#E9D9CF]">
                  {[
                    { rate: 50, label: '50/50' },
                    { rate: 60, label: '60/40' },
                    { rate: 40, label: '40/60' },
                  ].map((opt) => (
                    <button
                      key={opt.rate}
                      type="button"
                      onClick={() => setCommissionRate(opt.rate)}
                      className={`px-2 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        commissionRate === opt.rate
                          ? 'bg-[#C87A72] text-white'
                          : 'text-[#6E5A54] hover:text-[#2A201D]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  data-testid="lock-cashbox-btn"
                  onClick={handleLockCashbox}
                  className="px-2.5 py-1 rounded-lg bg-[#FDECEB] text-[#9E3836] border border-[#E8B2AE] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Lock size={12} /> Bloquear
                </button>
              </div>
            )}
          </div>

          <div
            data-testid="verifactu-shield-banner"
            className="px-3.5 py-2.5 rounded-xl bg-[#FFF6F2] border border-[#E8B2AE] text-[#8E4742] text-[11px] font-bold flex items-center gap-2"
          >
            <AlertTriangle size={14} className="text-[#C87A72] shrink-0" />
            <span>
              Control interno de servicios y comisiones · No válido como ticket fiscal ni factura (VeriFactu)
            </span>
          </div>

          <form onSubmit={handleRegisterSale} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={chargeForm.clientName}
                onChange={(e) => setChargeForm((f) => ({ ...f, clientName: e.target.value }))}
                placeholder="Nombre clienta"
                className="px-3 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-xs text-[#2A201D]"
              />
              <input
                type="tel"
                value={chargeForm.clientPhone}
                onChange={(e) => setChargeForm((f) => ({ ...f, clientPhone: e.target.value }))}
                placeholder="Móvil (para reseña 5⭐)"
                className="px-3 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-xs text-[#2A201D]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={chargeForm.serviceId}
                onChange={(e) => setChargeForm((f) => ({ ...f, serviceId: e.target.value }))}
                className="px-3 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-xs text-[#2A201D]"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.price}€)
                  </option>
                ))}
              </select>

              <select
                value={chargeForm.specialistName}
                onChange={(e) => setChargeForm((f) => ({ ...f, specialistName: e.target.value }))}
                className="px-3 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-xs text-[#2A201D]"
              >
                {specialists.map((sp) => (
                  <option key={sp.id} value={sp.name}>
                    {sp.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={chargeForm.productId}
                onChange={(e) => setChargeForm((f) => ({ ...f, productId: e.target.value }))}
                className="px-3 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-xs text-[#2A201D]"
              >
                <option value="">+ Cosmética en {isNails ? 'mesa' : 'tocador'} (opcional)</option>
                {cosmeticsCatalog.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (+{c.price}€)
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-3 gap-1">
                {['tarjeta', 'efectivo', 'bizum'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setChargeForm((f) => ({ ...f, method: m }))}
                    className={`py-2 rounded-xl text-[11px] font-bold uppercase border cursor-pointer ${
                      chargeForm.method === m
                        ? 'bg-[#F7EAE7] border-[#C87A72] text-[#8E4742]'
                        : 'bg-white border-[#E9D9CF] text-[#6E5A54]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <button type="submit" className="btn-editorial w-full py-2.5 cursor-pointer">
              <ShoppingBag size={15} />
              <span>Cobrar Servicio &amp; Programar Reseña 5⭐</span>
            </button>
          </form>

          {/* Reparto de Comisiones & Totales (Protegidos por PIN de Dirección) */}
          {!isCashierUnlocked ? (
            <form
              data-testid="cashbox-pin-gate"
              onSubmit={handleCashPinUnlock}
              className="pt-3 border-t border-[#EFE3DB] space-y-2.5 text-center"
            >
              <div className="p-4 rounded-2xl bg-[#FAF4EE] border border-[#E9D9CF] space-y-2.5">
                <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#8E4742]">
                  <Lock size={14} />
                  <span>Resumen de Caja y Comisiones bloqueado</span>
                </div>
                <p className="text-[11px] text-[#6E5A54]">
                  El equipo puede registrar cobros arriba. Introduce el PIN de Dirección (4 dígitos) para consultar arqueo, comisiones y copias en la nube.
                </p>
                <div className="flex items-center justify-center gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    data-testid="cashbox-pin-input"
                    value={cashPinInput}
                    onChange={(e) => {
                      setCashPinError('');
                      setCashPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                    }}
                    placeholder="••••"
                    aria-label="PIN de Caja"
                    className="w-28 px-3 py-2 rounded-xl bg-white border border-[#E9D9CF] text-center text-base font-mono tracking-[0.35em] text-[#2A201D]"
                    required
                  />
                  <button
                    type="submit"
                    data-testid="cashbox-pin-submit"
                    disabled={cashPinChecking || cashPinInput.length !== 4}
                    className="btn-silk !py-2 !px-3.5 text-xs cursor-pointer disabled:opacity-50"
                  >
                    {cashPinChecking ? 'Verificando...' : 'Desbloquear'}
                  </button>
                </div>
                {cashPinError && <p className="text-xs font-bold text-[#9E3836]">{cashPinError}</p>}
              </div>
            </form>
          ) : (
            <div className="pt-3 border-t border-[#EFE3DB] space-y-2">
              <div className="flex items-center justify-between text-xs text-[#6E5A54]">
                <span>Efectivo: <strong className="text-[#2A201D]">{cashierSummary.cashTotal}€</strong></span>
                <span>Tarjeta/Bizum: <strong className="text-[#2A201D]">{cashierSummary.cardBizumTotal}€</strong></span>
              </div>
              {cashierSummary.rows.map((r) => (
                <div
                  key={r.name}
                  className="px-3 py-2 rounded-xl bg-[#FAF4EE] border border-[#E9D9CF] flex items-center justify-between text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-[#2A201D] truncate block">{r.name.split('(')[0]}</span>
                    <span className="text-[10px] text-[#6E5A54]">{r.count} servicios · {r.total}€ bruto</span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-bold text-[#8E4742] block">Equipo: {r.payout}€</span>
                    <span className="text-[10px] text-[#5C8A74]">Salón: {r.salonNet}€</span>
                  </div>
                </div>
              ))}

              <div className="pt-2">
                <button
                  type="button"
                  data-testid="cloud-backups-btn"
                  onClick={handleToggleBackupsPanel}
                  className="btn-silk w-full justify-center text-xs py-2 cursor-pointer"
                >
                  <History size={14} className="text-[#C87A72]" />
                  <span>Copias en la nube (últimos 14 días)</span>
                </button>

                {showBackupsPanel && (
                  <div
                    data-testid="cloud-backups-panel"
                    className="mt-2 p-3 rounded-xl bg-[#FAF4EE] border border-[#E9D9CF] space-y-2 text-xs"
                  >
                    {backupNotice && <p className="font-bold text-[#8E4742]">{backupNotice}</p>}
                    {backupsLoading ? (
                      <p className="text-[#6E5A54]">Cargando copias...</p>
                    ) : cloudBackups.length === 0 ? (
                      <p className="text-[#6E5A54]">Se guardará la primera copia tras el próximo movimiento.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {cloudBackups.map((bk) => (
                          <div
                            key={bk.date}
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E9D9CF] flex items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-mono font-bold text-[#2A201D]">{bk.date}</span>
                              <span className="text-[#6E5A54] ml-2">
                                {bk.counts?.clients ?? 0}f · {bk.counts?.appointments ?? 0}c
                              </span>
                            </div>
                            {confirmRestoreDate === bk.date ? (
                              <button
                                type="button"
                                onClick={() => handleRestoreBackup(bk.date)}
                                className="px-2 py-1 rounded-lg bg-[#C87A72] text-white font-bold cursor-pointer"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmRestoreDate(bk.date)}
                                className="px-2 py-1 rounded-lg bg-[#FAF4EE] border border-[#E9D9CF] text-[#2A201D] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw size={11} /> Restaurar
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Columna Derecha: Radar de Relleno/Retoque + Reseñas Google 5⭐ + Lista Express */}
        <div className="space-y-5">
          {/* Recordatorio Reseñas Google 5⭐ a los 30 min */}
          <div className="pearl-card p-5 space-y-3">
            <h3 className="text-xl font-serif font-bold text-[#2A201D] flex items-center gap-2">
              <Star size={17} className="text-[#C59B5F] fill-[#C59B5F]" />
              <span>Reseñas Google 5⭐ (Recordatorio 30m)</span>
            </h3>
            {reviewQueue.length === 0 ? (
              <p className="text-xs text-[#6E5A54]">
                Al cobrar un servicio, aparecerá aquí el envío de WhatsApp programado a los 30 min con tu enlace de reseñas Google.
              </p>
            ) : (
              <div className="space-y-2">
                {reviewQueue.slice(0, 3).map((entry) => {
                  const reviewUrl = activeShop?.googleReviewUrl || 'https://g.page/r/';
                  const portalUrl = buildCustomerPortalUrl('', activeShopSlug);
                  const waLink = buildWhatsAppUrl(
                    entry.clientPhone,
                    `¡Hola ${entry.clientName}! ✨ Gracias por tu visita hoy en ${activeShop?.name}. Si te ha encantado tu ${entry.serviceName}, nos haría muchísima ilusión tu reseña 5⭐ aquí: ${reviewUrl}\n\nPara tu próxima cita, reserva directo en 10 seg aquí 👉 ${portalUrl}`
                  );
                  const remainingMins = entry.sendAfter
                    ? Math.max(0, Math.ceil((entry.sendAfter - nowTick) / 60000))
                    : 0;
                  const readyTimeLabel = entry.sendAfter
                    ? remainingMins <= 0
                      ? '¡Listo para enviar!'
                      : `En ${remainingMins}m (${new Date(entry.sendAfter).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })})`
                    : '30m';
                  return (
                    <div
                      key={entry.id}
                      className="p-3 rounded-xl bg-[#FAF4EE] border border-[#E9D9CF] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#2A201D] truncate">{entry.clientName}</p>
                        <p className="text-[11px] text-[#6E5A54] truncate">
                          {entry.serviceName} · <span className={remainingMins <= 0 ? 'text-[#5C8A74] font-bold' : ''}>{readyTimeLabel}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={waLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-[#EDF5F0] text-[#2B5944] border border-[#BDD8C9] text-[11px] font-bold flex items-center gap-1"
                        >
                          <MessageCircle size={12} /> Enviar 5⭐
                        </a>
                        <button
                          type="button"
                          onClick={() => handleRemoveReview(entry.id)}
                          className="p-1.5 rounded-lg text-[#9A847D] hover:text-[#9E3836] cursor-pointer"
                          aria-label="Descartar"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Radar de Relleno / Retoque con WhatsApp Directo */}
          <div className="pearl-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-serif font-bold text-[#2A201D] flex items-center gap-2">
                <Users size={17} className="text-[#C87A72]" />
                <span>{isNails ? 'Radar de Relleno (18–21 días)' : 'Radar de Retoque (21–28 días)'}</span>
              </h3>
              <Link to="/clients" className="text-xs font-bold text-[#B86566] hover:underline">
                Ver todas
              </Link>
            </div>
            {radarDueClients.length === 0 ? (
              <p className="text-xs text-[#6E5A54]">Todas tus clientas están al día ✨</p>
            ) : (
              <div className="space-y-2">
                {radarDueClients.slice(0, 4).map(({ client, radar }) => (
                  <div
                    key={client.id}
                    className="p-3 rounded-xl bg-[#FAF4EE] border border-[#E9D9CF] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#2A201D] truncate">{client.name}</p>
                      <p className="text-[11px] text-[#8E4742] truncate">
                        {radar.label} · {isNails ? `${client.nailShape} (${client.nailColor})` : client.treatment}
                      </p>
                    </div>
                    <a
                      href={radar.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-xl bg-[#EDF5F0] hover:bg-[#DFF0E6] border border-[#BDD8C9] text-[#2B5944] text-[11px] font-bold flex items-center gap-1 shrink-0"
                    >
                      <MessageCircle size={13} />
                      <span>Avisar</span>
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Lista Express Sin Cita */}
          <div id="beauty-walkin-section" className="pearl-card p-5 space-y-3">
            <h3 className="text-lg font-serif font-bold text-[#2A201D]">Lista Express Hoy ({walkInQueue.length})</h3>
            <form onSubmit={handleAddWalkIn} className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                  placeholder="Clienta sin cita..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-xs"
                />
                <button type="submit" className="btn-editorial !py-2 !px-3 cursor-pointer shrink-0">
                  <Plus size={14} /> Añadir
                </button>
              </div>
              {services.length > 0 && (
                <select
                  value={walkInService}
                  onChange={(e) => setWalkInService(e.target.value)}
                  aria-label="Tratamiento lista express"
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] text-xs text-[#2A201D]"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name} ({s.price}€)
                    </option>
                  ))}
                </select>
              )}
            </form>
            {walkInQueue.length > 0 && (
              <div className="space-y-1.5">
                {walkInQueue.map((q) => (
                  <div
                    key={q.id}
                    className="px-3 py-2 rounded-xl bg-[#FAF4EE] border border-[#E9D9CF] flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-[#2A201D] truncate">
                      {q.name} <span className="font-normal text-[#6E5A54]">· {q.service}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFromWalkInQueue(q.id)}
                      className="text-[11px] font-bold text-[#5C8A74] hover:underline shrink-0 ml-2 cursor-pointer"
                    >
                      Atender ✓
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
