export function formatWebAuthnError(err: unknown, mode: "login" | "register" = "register"): string {
  const name = err instanceof Error ? err.name : "";
  const message = err instanceof Error ? err.message : String(err ?? "");
  const lower = message.toLowerCase();

  if (
    name === "NotAllowedError" ||
    name === "AbortError" ||
    lower.includes("timed out or was not allowed") ||
    lower.includes("not allowed") ||
    lower.includes("abort") ||
    lower.includes("cancel")
  ) {
    return mode === "login"
      ? "Passkey sign-in was cancelled. Click Continue to try again."
      : "Passkey setup was cancelled. You can try again anytime.";
  }

  if (name === "InvalidStateError" || lower.includes("already registered")) {
    return "This device already has a passkey for this Coords space.";
  }

  if (name === "NotSupportedError") {
    return "Passkeys are not supported in this browser or device.";
  }

  if (name === "SecurityError") {
    return "Passkeys are unavailable on this origin.";
  }

  return message || (mode === "login" ? "Could not sign in with passkey." : "Could not add passkey.");
}
