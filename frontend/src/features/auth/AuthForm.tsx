import type { FocusEvent, FormEvent, InputHTMLAttributes } from "react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import type { AuthNotice } from "./auth.hooks";
import { useAuthAction } from "./auth.hooks";
import {
  AuthProblem,
  finishAuthentication,
  getAuthAdapter,
  getResetContext,
  requireAuthAdapter,
  resumeMemberSession,
  publicAuthError,
} from "./auth.service";
import type { AuthDraft, AuthFormMode } from "./auth.types";
import type { FieldErrors } from "./auth.validation";
import {
  DEFAULT_PASSWORD_POLICY,
  hasErrors,
  text,
  validateForm,
} from "./auth.validation";

interface FormProps {
  mode: AuthFormMode;
  active: boolean;
  draft: AuthDraft;
  onDraftChange: (patch: Partial<AuthDraft>) => void;
  onForgot: () => void;
  onPasskey: (source: DOMRect, element: HTMLButtonElement) => void;
  onPasskeyAnchor?: (element: HTMLButtonElement | null) => void;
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
    <div className="prism-field">
      <label htmlFor={id}>{label}</label>

      <div className="prism-input-wrap">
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
            className="prism-eye"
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
        <span id={`${id}-error`} className="prism-field-error">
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
      className="prism-notice"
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
  onPasskey,
  onPasskeyAnchor,
  preview = false,
  previewFeedback = null,
}: FormProps) {
  const form = useRef<HTMLFormElement>(null);
  const passkeyButton = useRef<HTMLButtonElement>(null);
  const touched = useRef(new Set<string>());
  const [errors, setErrors] = useState<FieldErrors>({});
  const [mfaChallenge, setMfaChallenge] = useState<string | null>(null);
  const [termsVersion, setTermsVersion] = useState<string | null>(null);
  const [termsNotice, setTermsNotice] = useState<string | null>(null);
  const [termsLoading, setTermsLoading] = useState(false);
  const [termsFailure, setTermsFailure] = useState<string | null>(null);
  const action = useAuthAction(active);
  const pending =
    action.pending ||
    (import.meta.env.DEV && preview && previewFeedback === "pending");

  const termsErrorId = useId();

  const policy = DEFAULT_PASSWORD_POLICY;

  useEffect(() => {
    if (mode !== "signup" || !active || preview) {
      setTermsVersion(null);
      setTermsNotice(null);
      setTermsFailure(null);
      setTermsLoading(false);
      return;
    }

    const controller = new AbortController();
    const loadTerms = getAuthAdapter()?.getRegistrationTerms;
    setTermsVersion(null);
    setTermsNotice(null);
    setTermsFailure(null);
    if (!loadTerms) {
      setTermsFailure("Account creation is unavailable until current terms are configured.");
      return () => controller.abort();
    }
    setTermsLoading(true);
    void loadTerms(controller.signal).then((terms) => {
      if (controller.signal.aborted) return;
      setTermsVersion(terms.version);
      setTermsNotice(terms.notice);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setTermsFailure(publicAuthError(error));
    }).finally(() => {
      if (!controller.signal.aborted) setTermsLoading(false);
    });
    return () => controller.abort();
  }, [active, mode, preview]);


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

  useLayoutEffect(() => {
    if (!active && form.current) clearSecrets(form.current);
  }, [active]);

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
        clearSecrets(node);
        const adapter = requireAuthAdapter();

        if (mode === "signin") {
          const identifier = { kind: "email" as const, value: text(data, "identifier").trim() };

          await adapter.memberSignIn(
            {
              identifier,
              password: text(data, "password"),
            },
            signal,
          );

          signal.throwIfAborted();
          await finishAuthentication("member", signal);
          return;
        }

        if (mode === "signup") {
          if (data.get("terms") !== "on") {
            throw new AuthProblem("Check your details and accept the terms.");
          }
          if (!preview && !termsVersion) {
            throw new AuthProblem(termsFailure ?? "The current terms could not be verified.");
          }

          await adapter.register(
            {
              fullName: text(data, "fullName").trim(),
              email: text(data, "email").trim(),
              password: text(data, "password"),
              acceptedTerms: true,
              termsVersion: termsVersion ?? "development-preview",
            },
            signal,
          );

          return "Account created. Sign in with your email address and password.";
        }

        if (mode === "forgot") {
          await adapter.requestPasswordReset(
            { email: text(data, "email").trim() },
            signal,
          );

          return (
            "If an account matches that email, " +
            "the service may send password-reset instructions."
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
    });
  }

  if (isAdmin && mfaChallenge) {
    const canContinue = Boolean(getAuthAdapter()?.continueAdminMfa);

    return (
      <section className="prism-mfa" aria-label="Administrator verification">
        <p role="status">
          An additional security check is required. Access remains locked until
          it is completed.
        </p>

        <button
          type="button"
          className="prism-submit"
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
          <p className="prism-help">
            Additional verification is currently unavailable. Contact your
            administrator.
          </p>
        )}

        <button
          type="button"
          className="prism-text-button"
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


  return (
    <>
      <form
        ref={form}
        className="prism-form"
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
                label="Email address"
                name="identifier"
                type="email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={draft.identifier}
                error={errors.identifier}
                onChange={(event) => {
                  onDraftChange({
                    identifier: event.currentTarget.value,
                  });
                }}
              />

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


          {mode !== "forgot" && (
            <div className={newPassword ? "prism-pair" : undefined}>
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
            <p className="prism-help">
              At least {policy.minLength} characters and at most 72 UTF-8 bytes.
              Longer passwords offer more protection; spaces and Unicode are allowed.
            </p>
          )}

          {mode === "signin" && (
            <div className="prism-options">
              <span className="prism-help">
                Sign in with your email address.
              </span>

              <button
                type="button"
                className="prism-text-button"
                onClick={onForgot}
              >
                Forgot password?
              </button>
            </div>
          )}

          {mode === "signup" && (
            <div>
              <label className="prism-check">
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
                <p id={termsErrorId} className="prism-field-error">
                  {errors.terms}
                </p>
              )}

              {termsLoading && !preview && <p className="prism-help" role="status">Loading the current terms…</p>}
              {termsNotice && !preview && <p className="prism-help" role="note">{termsNotice}</p>}
              {termsFailure && !preview && <p className="prism-field-error" role="alert">{termsFailure}</p>}

              {!getAuthAdapter() && (
                <p className="prism-help">
                  Account creation and published terms are not available yet.
                </p>
              )}
            </div>
          )}

          {mode === "reset" && !getResetContext() && (
            <p className="prism-help">
              Open a valid password-reset link from your email to continue.
            </p>
          )}

          <button type="submit" className="prism-submit" disabled={mode === "signup" && !preview && (termsLoading || !termsVersion)}>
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
          <div className="prism-divider">or continue with</div>

          <button
            type="button"
            className="prism-secondary"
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
            className="prism-text-button prism-passkey-entry"
            ref={(element) => {
              passkeyButton.current = element;
              onPasskeyAnchor?.(element);
            }}
            onClick={() => {
              const element = passkeyButton.current;
              if (element) onPasskey(element.getBoundingClientRect(), element);
            }}
          >
            Sign in with passkey <span aria-hidden="true">↗</span>
          </button>
        </>
      )}
    </>
  );
}

export function AdminAuthForm(props: Omit<FormProps, "mode">) {
  return <AuthForm {...props} mode="admin" />;
}
