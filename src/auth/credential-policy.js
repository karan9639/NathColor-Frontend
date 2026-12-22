// Shared with the browser.
// All credential writes must still validate on the server.

export const minimumPinLength = 6;
export const minimumFactoryPasswordLength = 6;
export const minimumPortablePasswordLength = 6;
export const maximumCredentialLength = 128;

const commonSecrets = new Set([
  "admin",
  "admin123",
  "administrator",
  "letmein",
  "password",
  "password1",
  "password123",
  "password123456",
  "passwordpassword",
  "qwerty",
  "qwerty123",
  "qwertyuiop",
  "abc123",
  "123abc",
  "abcd1234",
  "welcome",
  "welcome1",
  "welcome123",
  "welcome123456",
  "nathcolor",
  "nathcolor123",
  "nathcolorpassword",
]);

function predictablePin(pin) {
  if (
    /^(\d+)\1+$/.test(pin) ||
    [
      "112233",
      "123123",
      "121212",
      "101010",
      "654321",
      "789012",
      "696969",
    ].includes(pin)
  ) {
    return true;
  }

  const ascending = "01234567890123456789";
  const descending = "98765432109876543210";

  return ascending.includes(pin) || descending.includes(pin);
}

export function credentialPolicy(value, { administrator = false } = {}) {
  // Validate credential input.
  if (typeof value !== "string" || !value.trim()) {
    return {
      error: "Enter a new password or PIN.",
    };
  }

  const length = [...value].length;

  // Maximum credential length.
  if (length > maximumCredentialLength) {
    return {
      error: `Use up to ${maximumCredentialLength} characters.`,
    };
  }

  // Numeric-only credentials are treated as PINs.
  if (/^\d+$/.test(value)) {
    if (administrator) {
      return {
        error: "Administrator passwords cannot contain only numbers.",
      };
    }

    if (length < minimumPinLength) {
      return {
        error: `Enter at least ${minimumPinLength} digits.`,
      };
    }

    if (predictablePin(value)) {
      return {
        error: "Choose a less predictable PIN.",
      };
    }

    return {
      kind: "pin",
      requiresDevice: true,
    };
  }

  const minimum = administrator ? minimumPortablePasswordLength : minimumFactoryPasswordLength;
  if (length < minimum) return {error:`Enter at least ${minimum} characters.`};

  // Reject common and repetitive passwords.
  if (
    commonSecrets.has(value.trim().toLowerCase()) ||
    /^(.{1,4})\1+$/u.test(value)
  ) {
    return {
      error: "Choose a less predictable password.",
    };
  }

  // All valid passwords of 6 or more characters
  // are portable for both administrators and users.
  return {
    kind: "password",
    requiresDevice: false,
  };
}

// Keep compatibility with existing trusted-device credentials.
export const requiresTrustedDevice = (value) =>
  ["pin", "device-password"].includes(value);
