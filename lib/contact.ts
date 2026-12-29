// The optional number on the contact form. US numbers are tidied as they are
// typed; anything else is left as it was written, never cut short.
const digits = (s: string) => {
  const d = s.replace(/\D/g, '');
  return d.length === 11 && d[0] === '1' ? d.slice(1) : d;
};
const abroad = (s: string) => /^\s*\+(?!1)/.test(s);

export function formatPhone(raw: string): string {
  const d = digits(raw);
  // A leading + is still being typed until the number is complete.
  if (abroad(raw) || d.length > 10 || (raw.trim().startsWith('+') && d.length < 10)) return raw;
  if (raw.trim().startsWith('+') && raw.replace(/\D/g, '').length < 11) return raw;
  if (!d) return '';
  return '(' + d.slice(0, 3) + (d.length > 3 ? ') ' + d.slice(3, 6) : '') + (d.length > 6 ? '-' + d.slice(6) : '');
}

export function validPhone(raw: string): boolean {
  const d = digits(raw);
  // No US area code or exchange starts with 0 or 1.
  return abroad(raw) ? d.length >= 7 && d.length <= 15 : /^[2-9]\d{2}[2-9]\d{6}$/.test(d);
}

/** The browser accepts sam@example, which can't get a reply. */
export const validEmail = (email: string) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email.trim());
