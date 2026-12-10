export const PASSWORD_RULES = "Mínimo 10 caracteres, con mayúsculas, minúsculas y números.";

/** Devuelve el mensaje de requisitos si la contraseña es débil, o null si es aceptable. */
export function validatePasswordStrength(pw: string): string | null {
  if (pw.length < 10) return PASSWORD_RULES;
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw)) return PASSWORD_RULES;
  return null;
}
