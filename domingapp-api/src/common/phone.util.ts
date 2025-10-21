// src/common/phone.util.ts
/** Normaliza números chilenos a E.164. Ej: "9 1234 5678" -> "+56912345678" */
export function normalizeCLPhone(raw: string | undefined | null): string | null {
  const digits = String(raw ?? '').replace(/\D/g, '');

  // Casos típicos (móvil):
  //  9XXXXXXXX (9 + 8 dígitos) -> +56 + 9XXXXXXXX
  if (/^9\d{8}$/.test(digits)) return `+56${digits}`;

  // 569XXXXXXXX -> +569XXXXXXXX
  if (/^569\d{8}$/.test(digits)) return `+${digits}`;

  // 56 9XXXXXXXX -> +56 9XXXXXXXX
  if (/^56\d{9}$/.test(digits)) return `+${digits}`;

  // (Opcional) Si quieres aceptar "09XXXXXXXX"
  if (/^09\d{8}$/.test(digits)) return `+56${digits.slice(1)}`;

  return null;
}
