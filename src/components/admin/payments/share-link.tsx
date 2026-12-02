"use client";

import { useState } from "react";
import { Check, Copy, Mail, MessageCircle } from "lucide-react";

export function CopyButton({ text, label = "Copy link", className = "btn btn-outline" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          window.prompt("Copy this link:", text);
        }
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }}
    >
      {done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {done ? "Copied" : label}
    </button>
  );
}

/** Copy / WhatsApp / email buttons for a customer payment link. */
export function ShareLink({
  url,
  message,
  whatsapp,
  email,
  subject,
  compact,
}: {
  url: string;
  message: string;
  whatsapp: string | null;
  email: string | null;
  subject: string;
  compact?: boolean;
}) {
  const wa = `https://wa.me/${(whatsapp ?? "").replace(/[^0-9]/g, "")}?text=${encodeURIComponent(message)}`;
  const mail = `mailto:${email ?? ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
  const cls = compact ? "btn btn-ghost px-2 py-1 text-xs" : "btn btn-outline";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <CopyButton text={url} className={cls} label={compact ? "Copy" : "Copy link"} />
      <a className={cls} href={wa} target="_blank" rel="noopener noreferrer" title={whatsapp ? `WhatsApp ${whatsapp}` : "Choose a WhatsApp contact"}>
        <MessageCircle className="h-4 w-4 text-whatsapp" /> WhatsApp
      </a>
      <a className={cls} href={mail} title={email ? `Email ${email}` : "Email"}>
        <Mail className="h-4 w-4" /> Email
      </a>
    </div>
  );
}
