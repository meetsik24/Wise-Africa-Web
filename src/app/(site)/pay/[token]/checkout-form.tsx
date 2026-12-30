"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { CreditCard, Smartphone } from "lucide-react";
import { startCheckoutAction, type CheckoutState } from "../actions";

function PayButton({ label, provider }: { label: string; provider: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn btn-gold w-full py-3 text-base">
      {pending ? `Connecting to ${provider}…` : label}
    </button>
  );
}

function Input({
  name,
  label,
  error,
  ...rest
}: { name: string; label: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="label" htmlFor={name}>
        {label}
      </label>
      <input id={name} name={name} className="input" aria-invalid={!!error} {...rest} />
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

export function CheckoutForm({
  token,
  provider,
  hosted,
  amountLabel,
  allowMobile,
  mobileNote,
  countries,
  defaults,
}: {
  token: string;
  provider: string;
  /** The provider's page offers card and mobile money itself. */
  hosted: boolean;
  amountLabel: string;
  allowMobile: boolean;
  mobileNote: string | null;
  countries: { code: string; name: string }[];
  defaults: { firstname: string; lastname: string; email: string; phone: string; country: string };
}) {
  const [state, action] = useActionState<CheckoutState, FormData>(startCheckoutAction, {});
  const [method, setMethod] = useState<"card" | "mobile" | "online">(hosted ? "online" : "card");
  const fe = state.fieldErrors ?? {};
  const v = (k: keyof typeof defaults | "address" | "city" | "state" | "postcode") =>
    state.values?.[k] ?? (k in defaults ? defaults[k as keyof typeof defaults] : "");

  return (
    <form action={action} className="mt-5 space-y-4">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="method" value={method} />

      {allowMobile ? (
        <div role="radiogroup" aria-label="Payment method" className="grid grid-cols-2 gap-2">
          {(
            [
              ["card", "Card", CreditCard],
              ["mobile", "Mobile money", Smartphone],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={method === m}
              onClick={() => setMethod(m)}
              className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${
                method === m ? "border-navy-900 bg-navy-900 text-white" : "border-slate-300 bg-white text-slate-700"
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
      ) : (
        mobileNote && <p className="text-xs text-slate-500">{mobileNote}</p>
      )}

      {state.error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="firstname" label="First name" defaultValue={v("firstname")} autoComplete="given-name" required error={fe.firstname} />
        <Input name="lastname" label="Last name" defaultValue={v("lastname")} autoComplete="family-name" required error={fe.lastname} />
        <Input name="email" type="email" label="Email" defaultValue={v("email")} autoComplete="email" required error={fe.email} />
        <Input
          name="phone"
          type="tel"
          label={method === "mobile" ? "Mobile money number" : "Phone (with country code)"}
          placeholder={method === "mobile" ? "0712 345 678" : "+44 7700 900123"}
          defaultValue={v("phone")}
          autoComplete="tel"
          required
          error={fe.phone}
        />
      </div>

      {method === "card" && (
        <fieldset className="space-y-4">
          <legend className="text-sm font-semibold text-navy-900">Card billing address</legend>
          <Input name="address" defaultValue={v("address")} label="Street address" autoComplete="street-address" required error={fe.address} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input name="city" defaultValue={v("city")} label="City / town" autoComplete="address-level2" required error={fe.city} />
            <Input name="state" defaultValue={v("state")} label="State / region / county" autoComplete="address-level1" required error={fe.state} />
            <Input name="postcode" defaultValue={v("postcode")} label="Postcode / ZIP" autoComplete="postal-code" required error={fe.postcode} />
            <div>
              <label className="label" htmlFor="country">
                Country
              </label>
              <select id="country" name="country" className="input" defaultValue={v("country")} autoComplete="country" required aria-invalid={!!fe.country}>
                <option value="">Choose…</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
              {fe.country && <p className="mt-1 text-xs text-red-600">{fe.country}</p>}
            </div>
          </div>
        </fieldset>
      )}

      {method === "mobile" && (
        <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
          After you press Pay, you&apos;ll receive a prompt on your phone (M-Pesa, Mixx by Yas, Airtel Money, Halopesa or T-Pesa). Enter your PIN to approve {amountLabel}.
        </p>
      )}

      <PayButton provider={provider} label={`Pay ${amountLabel} securely`} />
      <p className="text-center text-xs text-slate-500">
        {method !== "mobile" ? `You'll be redirected to ${provider}'s secure payment page.` : "Keep this page open. We'll confirm automatically."}
      </p>
    </form>
  );
}
