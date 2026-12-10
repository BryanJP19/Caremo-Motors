/**
 * Envío de correo transaccional.
 * Proveedor soportado: Resend (API HTTP). Se activa con RESEND_API_KEY y EMAIL_FROM.
 * Sin credenciales NO se simula el envío: se registra en el log del servidor y se devuelve false.
 */
export function emailConfigured() {
  return !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail(msg: { to: string; subject: string; text: string }): Promise<boolean> {
  if (!emailConfigured()) {
    if (process.env.NODE_ENV !== "production") console.info(`[email no configurado] para=${msg.to} asunto="${msg.subject}"`);
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [msg.to], subject: msg.subject, text: msg.text }),
    });
    if (!res.ok) console.error("[email] error", res.status, await res.text());
    return res.ok;
  } catch (err) {
    console.error("[email] error", err);
    return false;
  }
}
