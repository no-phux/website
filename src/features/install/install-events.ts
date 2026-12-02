/**
 * How the device-aware hero (src/features/install/platform.ts) picks the install
 * dock's target (src/features/install/install-dock.ts): a document event whose
 * detail is the target id. The dock may still be hydrating when the hero is
 * clicked, so the request is also left for the island's first read.
 */
export const INSTALL_TARGET_EVENT = "phux:install-target";

let pendingTarget: string | null = null;

export function requestInstallTarget(target: string) {
  pendingTarget = target;
  document.dispatchEvent(new CustomEvent(INSTALL_TARGET_EVENT, { detail: target }));
}

/** Reads and clears a target request made before the island was listening. */
export function takeInstallTarget(): string | null {
  const target = pendingTarget;
  pendingTarget = null;
  return target;
}
