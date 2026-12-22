import { parsePhoneNumberFromString } from 'libphonenumber-js/mobile';
export { normalizeEmail } from './email-policy.js';

export const defaultCountry = 'IN';
export const contactErrors = {
  email: 'Enter a valid email address.',
  mobile: 'Enter a valid mobile number.',
};

export function normalizeMobile(value) {
  if (typeof value !== 'string') return null;
  const input = value.trim();
  if (input.length > 40 || !/^\+?[0-9().\s-]+$/.test(input)) return null;
  const number = parsePhoneNumberFromString(input.replace(/^00/, '+'), { defaultCountry, extract: false });
  return number?.isValid() ? number.number : null;
}
