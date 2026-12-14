import type { FocusEvent, FormEvent, InputHTMLAttributes } from "react";
import { useId, useRef, useState } from "react";
import { needsPhoneRegion } from "./auth.motion";

import type { AuthNotice } from "./auth.hooks";
import { useAuthAction, useDebouncedValue } from "./auth.hooks";
import {
  AuthProblem,
  finishAuthentication,
  getAuthAdapter,
  getResetContext,
  requireAuthAdapter,
  resumeMemberSession,
} from "./auth.service";
import type { AuthDraft, AuthFormMode } from "./auth.types";
import type { FieldErrors } from "./auth.validation";
import {
  COUNTRY_OPTIONS,
  DEFAULT_PASSWORD_POLICY,
  hasErrors,
  identify,
  normalizePhone,
  text,
  validateForm,
} from "./auth.validation";

interface FormProps {
  mode: AuthFormMode;
  active: boolean;
  draft: AuthDraft;
  onDraftChange: (patch: Partial<AuthDraft>) => void;
  onForgot: () => void;
  onQr: () => void;
  preview?: boolean;
  previewFeedback?: "pending" | "long-error" | null;
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  name: string;
  error?: string | undefined;
  secret?: boolean;
}

function Field({
  label,
  name,
  error,
  secret = false,
  type = "text",
  ...props
}: FieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const describedBy =
    [props["aria-describedby"], error ? `${id}-error` : undefined]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>

      <div className="auth-input-wrap">
        <input
          {...props}
          id={id}
          name={name}
          type={secret ? (visible ? "text" : "password") : type}
          data-secret={secret ? "" : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />

        {secret && (
          <button
            type="button"
            className="auth-eye"
            aria-controls={id}
            aria-pressed={visible}
            aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
            disabled={props.disabled}
            onClick={() => setVisible((value) => !value)}
          >
            {visible ? "Hide" : "Show"}
          </button>
        )}
      </div>

      {error && (
        <span id={`${id}-error`} className="auth-field-error">
          {error}
        </span>
      )}
    </div>
  );
}

export function Notice({ notice }: { notice: AuthNotice | null }) {
  if (!notice) return null;

  return (
    <p
      className="auth-notice"
      data-error={notice.kind === "error"}
      role={notice.kind === "error" ? "alert" : "status"}
    >
      {notice.text}
    </p>
  );
}

export function AuthForm({
  mode,
  active,
  draft,
  onDraftChange,
  onForgot,
  onQr,
  preview = false,
  previewFeedback = null,
}: FormProps) {
  const form = useRef<HTMLFormElement>(null);
  const touched = useRef(new Set<string>());
  const [errors, setErrors] = useState<FieldErrors>({});
  const [mfaChallenge, setMfaChallenge] = useState<string | null>(null);
  const action = useAuthAction(active);
  const pending =
    action.pending ||
    (import.meta.env.DEV && preview && previewFeedback === "pending");

  const countryId = useId();
  const identifierHintId = useId();
  const termsErrorId = useId();
  const countrySearchId = useId();
  const [countrySearchOpen, setCountrySearchOpen] = useState(false);
  const [countryQuery, setCountryQuery] = useState("");
  const [regionOverride, setRegionOverride] = useState<{ phone: boolean; open: boolean } | null>(null);
  const phoneIdentifier = needsPhoneRegion(draft.identifier);
  const regionOpen = regionOverride?.phone === phoneIdentifier ? regionOverride.open : phoneIdentifier;

  const policy = getAuthAdapter()?.passwordPolicy ?? DEFAULT_PASSWORD_POLICY;

  const delayedIdentifier = useDebouncedValue(draft.identifier);
  const detected = identify(delayedIdentifier, draft.country);

  const newPassword = mode === "signup" || mode === "reset";
  const isAdmin = mode === "admin";

  function currentErrors(): FieldErrors {
    return form.current
      ? validateForm(new FormData(form.current), mode, draft.country, policy)
      : {};
  }

  function handleBlur(event: FocusEvent<HTMLFormElement>) {
    if (pending) return;

    const target = event.target;

    if (
      !(target instanceof HTMLInputElement) &&
      !(target instanceof HTMLSelectElement)
    ) {
      return;
    }

    if (!target.name) return;

    touched.current.add(target.name);
    const next = currentErrors();

    setErrors((previous) => ({
      ...previous,
      [target.name]: next[target.name],
    }));
  }

  function handleInput(event: FormEvent<HTMLFormElement>) {
    action.clearNotice();

    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;

    if (
      touched.current.has(target.name) ||
      errors[target.name] ||
      (target.name === "password" && touched.current.has("confirmation"))
    ) {
      const next = currentErrors();

      setErrors((previous) => ({
        ...previous,
        [target.name]: next[target.name],
        ...(target.name === "password"
          ? { confirmation: next.confirmation }
          : {}),
      }));
    }
  }

  function clearSecrets(node: HTMLFormElement) {
    node
      .querySelectorAll<HTMLInputElement>("input[data-secret]")
      .forEach((input) => {
        input.value = "";
      });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || pending) return;

    const node = event.currentTarget;
    const data = new FormData(node);

    const nextErrors = validateForm(data, mode, draft.country, policy);

    setErrors(nextErrors);

    if (hasErrors(nextErrors)) {
      Object.keys(nextErrors).forEach((key) => {
        touched.current.add(key);
      });

      requestAnimationFrame(() => {
        node.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });

      return;
    }

    if (import.meta.env.DEV && preview) {
      clearSecrets(node);
      void action.run(
        async () =>
          "Preview only: validation passed. No authentication request was sent.",
      );
      return;
    }

    void action.run(async (signal) => {
      try {
        const adapter = requireAuthAdapter();

        if (mode === "signin") {
          const identifier = identify(text(data, "identifier"), draft.country);

          if (!identifier) {
            throw new AuthProblem(
              "Enter a valid email address or phone number.",
            );
          }

          await adapter.memberSignIn(
            {
              identifier,
              password: text(data, "password"),
            },
            signal,
          );

          await finishAuthentication("member", signal);
          return;
        }

        if (mode === "signup") {
          const phoneE164 = normalizePhone(text(data, "phone"), draft.country);

          if (!phoneE164 || data.get("terms") !== "on") {
            throw new AuthProblem("Check your details and accept the terms.");
          }

          await adapter.register(
            {
              fullName: text(data, "fullName").trim(),
              email: text(data, "email").trim(),
              phoneE164,
              password: text(data, "password"),
              acceptedTerms: true,
            },
            signal,
          );

          return (
            "Check your email for the next step. " +
            "Phone sign-in becomes available after ownership verification."
          );
        }

        if (mode === "forgot") {
          await adapter.requestPasswordReset(
            { email: text(data, "email").trim() },
            signal,
          );

          return (
            "If an account matches that email, " +
            "you’ll receive password-reset instructions."
          );
        }

        if (mode === "reset") {
          const context = getResetContext();

          if (!context) {
            throw new AuthProblem(
              "This reset link is unavailable. Request a new reset link.",
            );
          }

          await adapter.resetPassword(
            {
              context,
              newPassword: text(data, "password"),
            },
            signal,
          );

          return "Password updated. Sign in with your new password.";
        }

        const result = await adapter.adminSignIn(
          {
            email: text(data, "email").trim(),
            password: text(data, "password"),
          },
          signal,
        );

        if (signal.aborted) return;

        if (result.next === "mfa") {
          if (!result.challengeId) {
            throw new AuthProblem("Your security check could not be started.");
          }

          setMfaChallenge(result.challengeId);
          return;
        }

        if (result.next !== "session") {
          throw new AuthProblem(
            "Administrator sign-in could not be confirmed.",
          );
        }

        await finishAuthentication("admin", signal);
      } finally {
        clearSecrets(node);
      }
    });
  }

  if (isAdmin && mfaChallenge) {
    const canContinue = Boolean(getAuthAdapter()?.continueAdminMfa);

    return (
      <section className="auth-mfa" aria-label="Administrator verification">
        <p role="status">
          An additional security check is required. Access remains locked until
          it is completed.
        </p>

        <button
          type="button"
          className="auth-submit"
          disabled={!canContinue || pending}
          onClick={() => {
            void action.run(async (signal) => {
              const adapter = requireAuthAdapter();

              if (!adapter.continueAdminMfa) {
                throw new AuthProblem(
                  "Additional verification is currently unavailable.",
                );
              }

              await adapter.continueAdminMfa(mfaChallenge, signal);

              await finishAuthentication("admin", signal);
            });
          }}
        >
          {pending ? "Verifying…" : "Continue verification"}
        </button>

        {!canContinue && (
          <p className="auth-help">
            Additional verification is currently unavailable. Contact your
            administrator.
          </p>
        )}

        <button
          type="button"
          className="auth-text-button"
          disabled={pending}
          onClick={() => {
            setMfaChallenge(null);
            action.clearNotice();
          }}
        >
          Back to administrator sign-in
        </button>

        <Notice
          notice={
            import.meta.env.DEV && preview && previewFeedback === "long-error"
              ? {
                  kind: "error",
                  text: "Preview only: this deliberately long validation message checks wrapping and reachability at browser zoom and on small screens. No account request was sent. Please review your details and try again after checking your connection.",
                }
              : action.notice
          }
        />
      </section>
    );
  }

  const submitLabel = {
    signin: "Sign in",
    signup: "Create account",
    forgot: "Send reset instructions",
    reset: "Update password",
    admin: "Sign in as administrator",
  }[mode];

  const countrySelector = (
    <div className="auth-field auth-country">
      <label htmlFor={countryId}>Country code</label>

      <select
        id={countryId}
        name="country"
        value={draft.country}
        onChange={(event) => {
          const country = COUNTRY_OPTIONS.find(
            (option) => option.country === event.currentTarget.value,
          )?.country;

          if (country) {
            onDraftChange({ country });
            setErrors((previous) => ({
              ...previous,
              phone: undefined,
              identifier: undefined,
            }));
          }
        }}
      >
        {COUNTRY_OPTIONS.filter(
          (option) =>
            option.country === draft.country ||
            !countrySearchOpen ||
            option.label
              .toLocaleLowerCase()
              .includes(countryQuery.trim().toLocaleLowerCase()),
        ).map((option) => (
          <option key={option.country} value={option.country}>
            {option.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="auth-text-button auth-country-toggle"
        aria-expanded={countrySearchOpen}
        aria-controls={countrySearchId}
        onClick={() => setCountrySearchOpen((value) => !value)}
      >
        {countrySearchOpen ? "Close country search" : "Find a country"}
      </button>
      {countrySearchOpen && (
        <div className="auth-country-filter" id={countrySearchId}>
          <label htmlFor={`${countrySearchId}-input`}>
            Filter country list
          </label>
          <input
            id={`${countrySearchId}-input`}
            className="auth-country-search"
            type="search"
            value={countryQuery}
            autoComplete="off"
            onChange={(event) => setCountryQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.preventDefault();
              event.stopPropagation();
              setCountrySearchOpen(false);
              document.getElementById(countryId)?.focus();
            }}
          />
          <p className="auth-help" role="status">
            Matching countries appear in the country-code selector above. Your
            current selection is retained.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <>
      <form
        ref={form}
        className="auth-form"
        noValidate
        aria-label={submitLabel}
        aria-busy={pending}
        onSubmit={submit}
        onBlur={handleBlur}
        onInput={handleInput}
      >
        <fieldset disabled={pending}>
          {mode === "signup" && (
            <Field
              label="Full name"
              name="fullName"
              autoComplete="name"
              autoCapitalize="words"
              required
              value={draft.fullName}
              error={errors.fullName}
              onChange={(event) => {
                onDraftChange({
                  fullName: event.currentTarget.value,
                });
              }}
            />
          )}

          {mode === "signin" && (
            <>
              <Field
                label="Email or phone number"
                name="identifier"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={draft.identifier}
                aria-describedby={identifierHintId}
                error={errors.identifier}
                onChange={(event) => {
                  onDraftChange({
                    identifier: event.currentTarget.value,
                  });
                }}
              />

              <div className="auth-identifier-context">
              <p
                id={identifierHintId}
                className="auth-help auth-live-hint"
                aria-live="polite"
              >
                {detected
                  ? detected.kind === "email"
                    ? "Email address detected."
                    : "Phone number detected."
                  : "Use your email or a verified phone number."}
              </p>

              <details
                className="auth-phone-region"
                open={regionOpen}
                onToggle={(event) => {
                  const open = event.currentTarget.open;
                  if (open !== regionOpen) setRegionOverride({ phone: phoneIdentifier, open });
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && event.currentTarget.open) {
                    event.preventDefault();
                    event.stopPropagation();
                    event.currentTarget.open = false;
                    setRegionOverride({ phone: phoneIdentifier, open: false });
                    event.currentTarget.querySelector("summary")?.focus();
                  }
                }}
              >
                <summary>
                  Phone region ·{" "}
                  {
                    COUNTRY_OPTIONS.find(
                      (option) => option.country === draft.country,
                    )?.label
                  }
                </summary>
                {countrySelector}
                <p className="auth-help">
                  Applies to numbers without an international + prefix.
                </p>
              </details>
              </div>
            </>
          )}

          {(mode === "signup" || mode === "forgot" || isAdmin) && (
            <Field
              label={isAdmin ? "Administrator email" : "Email address"}
              name="email"
              type="email"
              autoComplete={isAdmin ? "username" : "email"}
              autoCapitalize="none"
              spellCheck={false}
              required
              value={draft.email}
              error={errors.email}
              onChange={(event) => {
                onDraftChange({ email: event.currentTarget.value });
              }}
            />
          )}

          {mode === "signup" && (
            <>
              <div className="auth-phone-row">
                {countrySelector}

                <Field
                  label="Phone number"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  required
                  value={draft.phone}
                  error={errors.phone}
                  onChange={(event) => {
                    onDraftChange({
                      phone: event.currentTarget.value,
                    });
                  }}
                />
              </div>

              <p className="auth-help">
                India (+91) is selected initially. An international + prefix
                overrides the selected country.
              </p>
            </>
          )}

          {mode !== "forgot" && (
            <div className={newPassword ? "auth-pair" : undefined}>
              <Field
                label={newPassword ? "New password" : "Password"}
                name="password"
                secret
                required
                autoComplete={newPassword ? "new-password" : "current-password"}
                error={errors.password}
              />

              {newPassword && (
                <Field
                  label="Confirm password"
                  name="confirmation"
                  secret
                  required
                  autoComplete="new-password"
                  error={errors.confirmation}
                />
              )}
            </div>
          )}

          {newPassword && (
            <p className="auth-help">
              {policy.minLength}–{policy.maxLength} characters. Spaces and
              Unicode are allowed.
            </p>
          )}

          {mode === "signin" && (
            <div className="auth-options">
              <span className="auth-help">
                Your account. Either identifier.
              </span>

              <button
                type="button"
                className="auth-text-button"
                onClick={onForgot}
              >
                Forgot password?
              </button>
            </div>
          )}

          {mode === "signup" && (
            <div>
              <label className="auth-check">
                <input
                  type="checkbox"
                  name="terms"
                  required
                  aria-invalid={errors.terms ? true : undefined}
                  aria-describedby={errors.terms ? termsErrorId : undefined}
                />

                <span>
                  I accept the{" "}
                  {getAuthAdapter() ? (
                    <a
                      href={getAuthAdapter()?.termsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      terms of use
                    </a>
                  ) : (
                    "terms of use"
                  )}
                  .
                </span>
              </label>

              {errors.terms && (
                <p id={termsErrorId} className="auth-field-error">
                  {errors.terms}
                </p>
              )}

              {!getAuthAdapter() && (
                <p className="auth-help">
                  Account creation and published terms are not available yet.
                </p>
              )}
            </div>
          )}

          {mode === "reset" && !getResetContext() && (
            <p className="auth-help">
              Open a valid password-reset link from your email to continue.
            </p>
          )}

          <button type="submit" className="auth-submit">
            <span>{pending ? "Please wait…" : submitLabel}</span>
            <span aria-hidden="true">→</span>
          </button>
        </fieldset>
      </form>

      <Notice
        notice={
          import.meta.env.DEV && preview && previewFeedback === "long-error"
            ? {
                kind: "error",
                text: "Preview only: this deliberately long validation message checks wrapping and reachability at browser zoom and on small screens. No account request was sent. Please review your details and try again after checking your connection.",
              }
            : action.notice
        }
      />

      {mode === "signin" && (
        <>
          <div className="auth-divider">or continue with</div>

          <button
            type="button"
            className="auth-secondary"
            disabled={pending}
            onClick={() => {
              void action.run(async (signal) => {
                if (import.meta.env.DEV && preview)
                  return "Preview only. Google sign-in was not started.";
                await requireAuthAdapter().beginGoogle(signal);

                const resumed = await resumeMemberSession(signal);

                if (!resumed) {
                  return "Complete sign-in with Google, then return here.";
                }
              });
            }}
          >
            Continue with Google
          </button>

          <button
            type="button"
            className="auth-text-button auth-qr-entry"
            onClick={onQr}
          >
            Scan a QR code instead <span aria-hidden="true">↗</span>
          </button>
        </>
      )}
    </>
  );
}

export function AdminAuthForm(props: Omit<FormProps, "mode">) {
  return <AuthForm {...props} mode="admin" />;
}
