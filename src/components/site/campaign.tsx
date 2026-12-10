"use client";

import { useEffect, useState } from "react";

const KEY = "cm_campaign";

/** Guarda el código de campaña (?c=) durante la visita para atribuir el prospecto aunque se navegue. */
export function CampaignCapture() {
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("c");
    if (c && /^[a-z0-9-]{2,40}$/.test(c)) sessionStorage.setItem(KEY, c);
  }, []);
  return null;
}

/** Campo oculto con el código de campaña guardado, si lo hay. */
export function CampaignField() {
  const [code, setCode] = useState("");
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("c");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage solo existe en el navegador
    setCode((fromUrl && /^[a-z0-9-]{2,40}$/.test(fromUrl) ? fromUrl : null) ?? sessionStorage.getItem(KEY) ?? "");
  }, []);
  return <input type="hidden" name="campaignCode" value={code} />;
}

/** Campo trampa para bots: oculto a personas y lectores de pantalla. */
export function Honeypot() {
  return (
    <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
      <label>Sitio web<input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
    </div>
  );
}
