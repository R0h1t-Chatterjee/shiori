import type { CountryCode } from "libphonenumber-js";
import { getCountries, getCountryCallingCode } from "libphonenumber-js";
import { parsePhoneNumberWithError } from "libphonenumber-js/max";

import type {
  AuthFormMode,
  AuthIdentifier,
  PasswordPolicy,
} from "./auth.types";

export type FieldErrors = Record<string, string | undefined>;

export const DEFAULT_PASSWORD_POLICY: PasswordPolicy = {
  minLength: 8,
  maxLength: 72,
};

const regionNames =
  typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

export const COUNTRY_OPTIONS = getCountries()
  .map((country) => ({
    country,
    label:
      `${regionNames?.of(country) ?? country} ` +
      `(+${getCountryCallingCode(country)})`,
  }))
  .sort((a, b) => a.label.localeCompare(b.label));

export function text(data: FormData, key: string): string {
  const value = data.get(key);
  return typeof value === "string" ? value : "";
}

export function validEmail(value: string): boolean {
  const email = value.trim();

  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function normalizePhone(
  value: string,
  country: CountryCode,
): string | null {
  try {
    const phone = parsePhoneNumberWithError(value.trim(), {
      defaultCountry: country,
      extract: false,
    });

    if (!phone.isValid() || phone.ext) return null;

    return phone.number;
  } catch {
    return null;
  }
}

export function identify(
  value: string,
  country: CountryCode,
): AuthIdentifier | null {
  const identifier = value.trim();

  if (!identifier) return null;

  if (identifier.includes("@")) {
    return validEmail(identifier) ? { kind: "email", value: identifier } : null;
  }

  const phone = normalizePhone(identifier, country);

  return phone ? { kind: "phone", value: phone } : null;
}

export function passwordIssue(
  password: string,
  policy: PasswordPolicy,
): string | undefined {
  const length = Array.from(password).length;

  if (length < policy.minLength) {
    return `Use at least ${policy.minLength} characters.`;
  }

  if (new TextEncoder().encode(password).length > 72) {
    return "Use no more than 72 UTF-8 bytes.";
  }

  if (!password.trim()) {
    return "Use a password containing more than spaces.";
  }

  return undefined;
}

export function validateForm(
  data: FormData,
  mode: AuthFormMode,
  _country: CountryCode,
  policy: PasswordPolicy,
): FieldErrors {
  const errors: FieldErrors = {};

  if (mode === "signin") {
    if (!validEmail(text(data, "identifier"))) {
      errors.identifier = "Enter a valid email address.";
    }
  }

  if (mode === "signup" || mode === "forgot" || mode === "admin") {
    if (!validEmail(text(data, "email"))) {
      errors.email = "Enter a valid email address.";
    }
  }

  if (mode === "signup") {
    const name = text(data, "fullName").trim();

    if (!name) {
      errors.fullName = "Enter your full name.";
    } else if (Array.from(name).length > 120) {
      errors.fullName = "Use no more than 120 characters.";
    }


    if (data.get("terms") !== "on") {
      errors.terms = "Accept the terms before continuing.";
    }
  }

  if (mode === "signin" || mode === "admin") {
    if (!text(data, "password")) {
      errors.password = "Enter your password.";
    }
  }

  if (mode === "signup" || mode === "reset") {
    errors.password = passwordIssue(text(data, "password"), policy);

    if (
      !text(data, "confirmation") ||
      text(data, "confirmation") !== text(data, "password")
    ) {
      errors.confirmation = "The passwords must match.";
    }
  }

  return errors;
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.values(errors).some(Boolean);
}
