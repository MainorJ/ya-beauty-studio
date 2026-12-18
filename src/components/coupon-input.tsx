"use client";
import { useState } from "react";
import { api } from "./provider";
import { money } from "@/lib/format";
import type { CouponQuote } from "@/lib/types";
export function CouponInput({
  serviceId,
  quote,
  onChange,
  appointmentId,
  phone,
  onBusyChange,
}: {
  serviceId: string;
  quote: CouponQuote | null;
  onChange: (v: CouponQuote | null) => void;
  appointmentId?: string;
  phone?: string;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <details className="coupon-input">
      <summary>¿Tienes un cupón?</summary>
      <label className="field">
        Código promocional
        <input
          value={code}
          maxLength={30}
          autoCapitalize="characters"
          autoComplete="off"
          disabled={busy}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            onChange(null);
            setError("");
          }}
        />
      </label>
      <div className="button-row">
        <button
          type="button"
          className="btn btn-soft"
          disabled={busy || !code.trim()}
          onClick={async () => {
            setBusy(true);
            onBusyChange?.(true);
            setError("");
            onChange(null);
            try {
              onChange(
                await api<CouponQuote>("coupon", {
                  ...(appointmentId
                    ? { appointment_id: appointmentId, phone }
                    : { service_id: serviceId }),
                  code,
                }),
              );
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
              onBusyChange?.(false);
            }
          }}
        >
          {busy
            ? "Validando…"
            : appointmentId
              ? "Revisar cupón"
              : "Aplicar cupón"}
        </button>
        {quote && (
          <button
            type="button"
            className="text-link"
            onClick={() => {
              onChange(null);
              setCode("");
            }}
          >
            Quitar
          </button>
        )}
      </div>
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {quote && !appointmentId && (
        <p className="success-notice" role="status">
          {quote.code}: ahorras {money(quote.discount)}.
        </p>
      )}
    </details>
  );
}
