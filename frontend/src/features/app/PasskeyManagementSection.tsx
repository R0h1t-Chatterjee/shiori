import { useEffect, useId, useRef, useState } from "react";
import { getAuthAdapter } from "../auth/auth.service";
import type { AuthAdapter } from "../auth/auth.types";
import {
  createPasskeyManagementController,
  MAX_CREDENTIAL_LABEL_LENGTH,
  type PasskeyCredentialSummary,
  type PasskeyManagementAdapter,
  type PasskeyManagementController,
  type PasskeyManagementSnapshot,
} from "../auth/passkeyManagement";
import {
  getPasskeyManagementAdapter,
  notifyMemberSessionChanged,
} from "./app.services";

function formatTimestamp(value: string): string {
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return value;
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(parsed));
  } catch {
    return new Date(parsed).toISOString();
  }
}

function initialManagementSnapshot(
  userId: string | null,
  preview: boolean,
  authAdapter?: AuthAdapter | null,
  managementAdapter?: PasskeyManagementAdapter | null,
): PasskeyManagementSnapshot {
  const probe = createPasskeyManagementController({
    userId,
    preview,
    ...(authAdapter !== undefined ? { getAuthAdapter: () => authAdapter } : {}),
    ...(managementAdapter !== undefined
      ? { getManagementAdapter: () => managementAdapter }
      : {}),
  });
  const snap = probe.getSnapshot();
  probe.dispose();
  return snap;
}

function recoveryPostureSummary(snapshot: PasskeyManagementSnapshot): string {
  const posture = snapshot.recoveryPosture;
  if (!posture) return "";
  const methods: string[] = [];
  if (posture.hasPassword) methods.push("Password");
  if (posture.hasGoogle) methods.push("Google");
  if (snapshot.credentials.length > 0) methods.push("Passkeys");
  return methods.length > 0
    ? `Sign-in methods on file: ${methods.join(" · ")}`
    : "";
}

export function PasskeyManagementSection({
  userId,
  preview = false,
  authAdapter,
  managementAdapter,
}: {
  userId: string | null;
  preview?: boolean;
  authAdapter?: AuthAdapter | null;
  managementAdapter?: PasskeyManagementAdapter | null;
}) {
  const sectionHeadingId = useId();
  const enrollLabelId = useId();
  const reauthPasswordId = useId();
  const renameInputId = useId();

  const controllerRef = useRef<PasskeyManagementController | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const revokeCancelRef = useRef<HTMLButtonElement>(null);
  const reauthInputRef = useRef<HTMLInputElement>(null);

  function restoreCredentialFocus(
    credentialId: string,
    action: "rename" | "remove",
  ) {
    requestAnimationFrame(() => {
      const items = listRef.current?.querySelectorAll<HTMLButtonElement>(
        `button[data-passkey-action="${action}"]`,
      );
      if (!items) return;
      for (const btn of items) {
        if (btn.dataset.credentialId === credentialId) {
          btn.focus({ preventScroll: true });
          break;
        }
      }
    });
  }

  const [snapshot, setSnapshot] = useState<PasskeyManagementSnapshot>(() =>
    initialManagementSnapshot(userId, preview, authAdapter, managementAdapter),
  );
  const [enrollLabel, setEnrollLabel] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [reauthPassword, setReauthPassword] = useState("");

  useEffect(() => {
    setEnrollLabel("");
    setEditingId(null);
    setRenameValue("");
    setConfirmRevokeId(null);
    setReauthPassword("");

    const controller = createPasskeyManagementController({
      userId,
      preview,
      getAuthAdapter:
        authAdapter !== undefined ? () => authAdapter : () => getAuthAdapter(),
      getManagementAdapter:
        managementAdapter !== undefined
          ? () => managementAdapter
          : () => getPasskeyManagementAdapter(),
      onSessionInvalidated: notifyMemberSessionChanged,
    });
    controllerRef.current = controller;
    setSnapshot(controller.getSnapshot());
    const unsubscribe = controller.subscribe((next) => setSnapshot(next));

    if (!preview && userId) {
      void controller.loadCredentials();
    }

    return () => {
      unsubscribe();
      controller.dispose();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, [userId, preview, authAdapter, managementAdapter]);

  useEffect(() => {
    if (editingId) {
      renameInputRef.current?.focus({ preventScroll: true });
    }
  }, [editingId]);

  useEffect(() => {
    if (confirmRevokeId) {
      revokeCancelRef.current?.focus({ preventScroll: true });
    }
  }, [confirmRevokeId]);

  useEffect(() => {
    if (snapshot.state === "reauthentication-required") {
      reauthInputRef.current?.focus({ preventScroll: true });
    }
  }, [snapshot.state]);

  const busy = snapshot.busy;
  const isError = snapshot.state === "failed" ||
    (snapshot.state === "reauthentication-required" &&
      snapshot.errorCode !== "REAUTH_REQUIRED" &&
      snapshot.errorCode !== null);
  const postureText = recoveryPostureSummary(snapshot);

  async function handleEnrollSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !snapshot.canEnroll) return;
    setEditingId(null);
    setConfirmRevokeId(null);
    const label = enrollLabel;
    const ok = await controllerRef.current?.enroll(label);
    if (ok) {
      setEnrollLabel("");
    }
  }

  async function handleRenameSubmit(
    event: React.FormEvent,
    credential: PasskeyCredentialSummary,
  ) {
    event.preventDefault();
    if (busy) return;
    const ok = await controllerRef.current?.renameCredential(
      credential.id,
      renameValue,
    );
    if (ok) {
      setEditingId(null);
      setRenameValue("");
    }
  }

  async function handleConfirmRevoke(credentialId: string) {
    if (busy) return;
    const ok = await controllerRef.current?.revokeCredential(credentialId);
    if (ok) {
      setConfirmRevokeId(null);
    }
  }

  async function handlePasswordReauthSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const secret = reauthPassword;
    setReauthPassword("");
    await controllerRef.current?.submitPasswordReauth(secret);
  }

  const effectiveManagementAdapter =
    managementAdapter !== undefined
      ? managementAdapter
      : getPasskeyManagementAdapter();
  const canStepUpPassword =
    snapshot.pendingReauth?.methods.includes("password") &&
    typeof effectiveManagementAdapter?.reauthenticateWithPassword === "function";
  const canStepUpPasskey =
    snapshot.pendingReauth?.methods.includes("passkey") &&
    typeof effectiveManagementAdapter?.reauthenticateWithPasskey === "function";

  return (
    <section
      className="aura-passkeys"
      aria-labelledby={sectionHeadingId}
      data-passkey-management-state={snapshot.state}
    >
      <div className="aura-passkeys-header">
        <div>
          <h3 id={sectionHeadingId}>Passkeys &amp; account security</h3>
          <p className="aura-small">
            Passkeys sign you in without typing a password. Only SHIORI-confirmed
            passkeys appear here.
          </p>
        </div>
        {snapshot.canManage && (
          <button
            type="button"
            className="aura-subtle-button"
            disabled={busy}
            onClick={() => {
              void controllerRef.current?.loadCredentials();
            }}
          >
            {snapshot.activeMutation === "load" ? "Refreshing…" : "Refresh list"}
          </button>
        )}
      </div>

      {postureText && <p className="aura-small">{postureText}</p>}

      {snapshot.message && (
        <p
          className={`aura-passkeys-status ${isError ? "is-error" : ""}`}
          role={isError ? "alert" : "status"}
        >
          {snapshot.message}
        </p>
      )}

      {snapshot.state === "reauthentication-required" && snapshot.pendingReauth && (
        <div
          className="aura-passkey-reauth"
          role="region"
          aria-label="Recent authentication verification"
        >
          <h4>Confirm your identity</h4>
          <p className="aura-small">
            Recent authentication is required before completing this passkey change.
          </p>
          {canStepUpPassword && (
            <form
              className="aura-passkey-reauth-form"
              onSubmit={(event) => {
                void handlePasswordReauthSubmit(event);
              }}
            >
              <label htmlFor={reauthPasswordId}>Current password</label>
              <input
                ref={reauthInputRef}
                id={reauthPasswordId}
                type="password"
                autoComplete="current-password"
                required
                disabled={busy}
                value={reauthPassword}
                onChange={(event) => setReauthPassword(event.currentTarget.value)}
              />
              <div className="aura-passkey-row-actions">
                <button
                  type="submit"
                  className="aura-primary-button"
                  disabled={busy || !reauthPassword}
                >
                  {snapshot.activeMutation === "reauth"
                    ? "Verifying…"
                    : "Verify & continue"}
                </button>
                {canStepUpPasskey && (
                  <button
                    type="button"
                    className="aura-subtle-button"
                    disabled={busy}
                    onClick={() => {
                      setReauthPassword("");
                      void controllerRef.current?.submitPasskeyReauth();
                    }}
                  >
                    Verify with passkey
                  </button>
                )}
                <button
                  type="button"
                  className="aura-subtle-button"
                  disabled={busy}
                  onClick={() => {
                    setReauthPassword("");
                    controllerRef.current?.cancelReauth();
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
          {!canStepUpPassword && canStepUpPasskey && (
            <div className="aura-passkey-row-actions">
              <button
                type="button"
                className="aura-primary-button"
                disabled={busy}
                onClick={() => {
                  void controllerRef.current?.submitPasskeyReauth();
                }}
              >
                Verify with existing passkey
              </button>
              <button
                type="button"
                className="aura-subtle-button"
                disabled={busy}
                onClick={() => controllerRef.current?.cancelReauth()}
              >
                Cancel
              </button>
            </div>
          )}
          {!canStepUpPassword && !canStepUpPasskey && (
            <div className="aura-passkey-row-actions">
              <p className="aura-small">
                Sign out and sign in again to refresh your security verification.
              </p>
              <button
                type="button"
                className="aura-subtle-button"
                onClick={() => controllerRef.current?.cancelReauth()}
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
      )}

      <form
        className="aura-passkey-add"
        onSubmit={(event) => {
          void handleEnrollSubmit(event);
        }}
      >
        <div className="aura-passkey-add-field">
          <label htmlFor={enrollLabelId}>New passkey name (optional)</label>
          <input
            id={enrollLabelId}
            type="text"
            maxLength={MAX_CREDENTIAL_LABEL_LENGTH}
            placeholder="e.g. Laptop or Security key"
            disabled={!snapshot.canEnroll || busy}
            value={enrollLabel}
            onChange={(event) => setEnrollLabel(event.currentTarget.value)}
          />
        </div>
        <button
          type="submit"
          className="aura-primary-button"
          disabled={!snapshot.canEnroll || busy}
          aria-busy={snapshot.activeMutation === "enroll" || undefined}
        >
          {snapshot.activeMutation === "enroll"
            ? "Adding passkey…"
            : !snapshot.canManage
              ? "Add passkey · unavailable"
              : !snapshot.capability.supported
                ? "Add passkey · unsupported"
                : snapshot.credentials.length > 0
                  ? "Add another passkey"
                  : "Add a passkey"}
        </button>
      </form>

      {snapshot.canManage && (
        <>
          {snapshot.activeMutation === "load" && !snapshot.credentialsLoaded ? (
            <p className="aura-small" role="status">
              Checking registered passkeys…
            </p>
          ) : snapshot.credentialsLoaded && snapshot.credentials.length === 0 ? (
            <p className="aura-small">
              No passkeys are registered on this SHIORI account yet.
            </p>
          ) : snapshot.credentials.length > 0 ? (
            <ul
              ref={listRef}
              className="aura-passkey-list"
              aria-label="Registered passkeys"
            >
              {snapshot.credentials.map((credential) => {
                const isEditing = editingId === credential.id;
                const isConfirmingRevoke = confirmRevokeId === credential.id;
                const isLastPasskey = snapshot.credentials.length === 1;

                return (
                  <li key={credential.id} className="aura-passkey-item">
                    <div className="aura-passkey-meta">
                      <strong>{credential.label}</strong>
                      <span className="aura-small">
                        Added: {formatTimestamp(credential.createdAt)}
                        {credential.lastUsedAt !== undefined
                          ? ` · Last used: ${
                              credential.lastUsedAt
                                ? formatTimestamp(credential.lastUsedAt)
                                : "Not recorded yet"
                            }`
                          : ""}
                      </span>
                      {typeof credential.backedUp === "boolean" && (
                        <span className="aura-small">
                          {credential.backedUp
                            ? "Synced passkey (may be available across signed-in devices)"
                            : "Device-bound passkey"}
                        </span>
                      )}
                    </div>

                    {isEditing ? (
                      <form
                        className="aura-passkey-rename"
                        onSubmit={(event) => {
                          void handleRenameSubmit(event, credential);
                        }}
                      >
                        <label htmlFor={renameInputId} className="aura-sr-only">
                          New name for {credential.label}
                        </label>
                        <input
                          ref={renameInputRef}
                          id={renameInputId}
                          type="text"
                          required
                          maxLength={MAX_CREDENTIAL_LABEL_LENGTH}
                          disabled={busy}
                          value={renameValue}
                          onChange={(event) =>
                            setRenameValue(event.currentTarget.value)
                          }
                        />
                        <div className="aura-passkey-row-actions">
                          <button
                            type="submit"
                            className="aura-primary-button"
                            disabled={busy || !renameValue.trim()}
                          >
                            {snapshot.activeMutation === "rename"
                              ? "Saving…"
                              : "Save name"}
                          </button>
                          <button
                            type="button"
                            className="aura-subtle-button"
                            disabled={busy}
                            onClick={() => {
                              setEditingId(null);
                              setRenameValue("");
                              restoreCredentialFocus(credential.id, "rename");
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : isConfirmingRevoke ? (
                      <div
                        className="aura-passkey-confirm"
                        role="region"
                        aria-label={`Confirm removing ${credential.label}`}
                      >
                        <p className="aura-small">
                          Removing <strong>{credential.label}</strong> stops it from
                          signing in to your SHIORI account. It does not remove the
                          passkey from your device, browser, or password manager.
                        </p>
                        {isLastPasskey && (
                          <p className="aura-small">
                            {snapshot.recoveryPosture?.canRevokeLastPasskey === false
                              ? "Your server reports no alternative sign-in method on file; SHIORI will reject removing the final passkey if it would lock out your account."
                              : "This is the only passkey listed in SHIORI. The server verifies that another sign-in or recovery method remains before removing it."}
                          </p>
                        )}
                        <div className="aura-passkey-row-actions">
                          <button
                            ref={revokeCancelRef}
                            type="button"
                            className="aura-subtle-button"
                            disabled={busy}
                            onClick={() => {
                              setConfirmRevokeId(null);
                              restoreCredentialFocus(credential.id, "remove");
                            }}
                          >
                            Keep passkey
                          </button>
                          <button
                            type="button"
                            className="aura-danger-button"
                            disabled={busy}
                            onClick={() => {
                              void handleConfirmRevoke(credential.id);
                            }}
                          >
                            {snapshot.activeMutation === "revoke"
                              ? "Removing…"
                              : "Confirm remove"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="aura-passkey-row-actions">
                        <button
                          type="button"
                          className="aura-subtle-button"
                          data-passkey-action="rename"
                          data-credential-id={credential.id}
                          disabled={busy}
                          onClick={() => {
                            setConfirmRevokeId(null);
                            setEditingId(credential.id);
                            setRenameValue(credential.label);
                          }}
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          className="aura-subtle-button"
                          data-passkey-action="remove"
                          data-credential-id={credential.id}
                          disabled={busy}
                          onClick={() => {
                            setEditingId(null);
                            setConfirmRevokeId(credential.id);
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
