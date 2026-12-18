"use client";
import { useState } from "react";
import type { Appointment, CouponQuote } from "@/lib/types";
import { money } from "@/lib/format";
import { command } from "./provider";
import { CouponInput } from "./coupon-input";
import { Alert } from "./ui";

export function AppointmentCoupon({
  item,
  phone,
  onSaved,
  onBusyChange,
}: {
  item: Appointment;
  phone?: string;
  onSaved: () => Promise<void>;
  onBusyChange: (busy: boolean) => void;
}) {
  const [quote, setQuote] = useState<CouponQuote | null>(null);
  const [busy, setBusy] = useState(false);
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState("");
  return (
    <section
      aria-label="Descuento de la reserva"
      className="appointment-coupon"
    >
      <h3>Aplica un cupón a tu reserva</h3>
      <p className="field-hint">
        {(item.session_count || 1) > 1
          ? "El descuento se aplica una sola vez al total del paquete."
          : "El descuento se calcula sobre el precio que acordaste al reservar."}{" "}
        Tu fecha y horario se conservan.
      </p>
      {!quote && (
        <p>
          Total actual:{" "}
          <strong>{money(item.package_total ?? item.price)}</strong>
        </p>
      )}
      <fieldset disabled={busy} className="coupon-controls">
        <CouponInput
          serviceId={item.service_id}
          appointmentId={item.id}
          phone={phone}
          quote={quote}
          onChange={(v) => {
            setQuote(v);
            setError("");
          }}
          onBusyChange={setValidating}
        />
        {quote && (
          <div className="package-summary" aria-live="polite">
            <p>
              Precio acordado: {money(quote.subtotal)}
              <br />
              Descuento: −{money(quote.discount)}
            </p>
            <strong>Nuevo total a pagar: {money(quote.total)}</strong>
          </div>
        )}
        <Alert message={error} />
        <button
          type="button"
          className="btn full"
          disabled={!quote || busy || validating}
          onClick={async () => {
            if (!quote) return;
            setBusy(true);
            onBusyChange(true);
            setError("");
            try {
              await command("apply_coupon", {
                id: item.id,
                phone,
                coupon_code: quote.code,
                expected_total: quote.total,
              });
              await onSaved();
            } catch (e) {
              setError((e as Error).message);
              setQuote(null);
            } finally {
              setBusy(false);
              onBusyChange(false);
            }
          }}
        >
          {busy ? "Guardando descuento…" : "Confirmar descuento"}
        </button>
      </fieldset>
    </section>
  );
}
