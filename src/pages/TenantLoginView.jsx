import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, Lock, ArrowRight } from 'lucide-react';
import { useShop } from '../context/ShopContext';
import { normalizeShopSlug, sanitizeSlugInput } from '../lib/shopUtils';
import { soundFx } from '../lib/soundFx';

export default function TenantLoginView() {
  const navigate = useNavigate();
  const { switchShop } = useShop();

  const [slugInput, setSlugInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    soundFx.playClick();
    setErrorMsg('');

    const cleanSlug = normalizeShopSlug(slugInput);
    const cleanPin = pinInput.trim();
    if (!cleanSlug) {
      setErrorMsg('Introduce el código de tu salón (ej. mi-salon).');
      return;
    }
    if (!/^\d{4}$/.test(cleanPin)) {
      setErrorMsg('El PIN debe tener exactamente 4 dígitos numéricos.');
      return;
    }

    setChecking(true);
    try {
      const res = await fetch(`/api/shops/${encodeURIComponent(cleanSlug)}/sync`, {
        method: 'GET',
        headers: {
          'x-shop-pin': cleanPin,
          Accept: 'application/json',
        },
      });

      if (res.status === 404) {
        setErrorMsg('No existe ningún salón con ese código.');
        setChecking(false);
        return;
      }
      if (res.status === 429) {
        const errData = await res.json().catch(() => null);
        setErrorMsg(
          errData?.message || 'Demasiados intentos fallidos. Espera 15 minutos antes de volver a intentarlo.'
        );
        setChecking(false);
        return;
      }
      if (!res.ok) {
        setErrorMsg('PIN incorrecto para este salón.');
        setChecking(false);
        return;
      }

      const data = await res.json().catch(() => null);
      try {
        localStorage.setItem(`lumina_beauty_${cleanSlug}_verified_pin`, cleanPin);
        if (data?.config) {
          localStorage.setItem(
            `lumina_beauty_${cleanSlug}_config`,
            JSON.stringify({ ...data.config, pin: cleanPin })
          );
        }
      } catch {
        // ignore storage quota errors
      }

      soundFx.playSuccess();
      if (switchShop) switchShop(cleanSlug, cleanPin);
      navigate(`/?shop=${encodeURIComponent(cleanSlug)}`);
    } catch {
      setErrorMsg('Error de conexión con el servidor. Comprueba tu red.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#FAF6F2] text-[#2A201D] flex items-center justify-center p-4">
      <div className="w-full max-w-md pearl-card p-6 sm:p-8 shadow-xl space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#C87A72] to-[#C59B5F] text-white flex items-center justify-center shadow-md">
            <Sparkles size={24} />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#C59B5F]">
            LUMINA // BEAUTY &amp; SALON
          </p>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#2A201D]">
            Acceder a mi salón
          </h1>
          <p className="text-xs text-[#6E5A54]">
            Entra directo al panel de tu centro con tu código y PIN de 4 dígitos.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6E5A54] mb-1.5">
              Código de tu salón
            </label>
            <input
              type="text"
              data-testid="tenant-slug-input"
              value={slugInput}
              onChange={(e) => {
                setErrorMsg('');
                setSlugInput(sanitizeSlugInput(e.target.value));
              }}
              onBlur={(e) => setSlugInput(normalizeShopSlug(e.target.value))}
              placeholder="ej. mi-salon"
              autoCapitalize="none"
              autoCorrect="off"
              className="w-full px-4 py-3 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] focus:border-[#C87A72] focus:outline-none text-sm font-mono text-[#2A201D]"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#6E5A54] mb-1.5">
              PIN de acceso (4 dígitos)
            </label>
            <div className="relative">
              <Lock size={16} className="absolute left-3.5 top-3.5 text-[#9A847D]" />
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                data-testid="tenant-pin-input"
                value={pinInput}
                onChange={(e) => {
                  setErrorMsg('');
                  setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                }}
                placeholder="••••"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#FAF6F2] border border-[#E9D9CF] focus:border-[#C87A72] focus:outline-none text-base font-mono tracking-[0.35em] text-[#2A201D]"
                required
              />
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#FDECEB] border border-[#E8B2AE] text-xs font-bold text-[#9E3836]">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            data-testid="tenant-login-submit"
            disabled={checking}
            className="btn-editorial w-full py-3.5 justify-center cursor-pointer disabled:opacity-50"
          >
            <span>{checking ? 'Verificando acceso...' : 'Entrar a mi negocio'}</span>
            <ArrowRight size={16} />
          </button>
        </form>

        <div className="pt-4 border-t border-[#EFE3DB] text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E5A54] hover:text-[#B86566] transition-colors"
          >
            <Sparkles size={13} />
            <span>Explorar demo interactiva →</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
