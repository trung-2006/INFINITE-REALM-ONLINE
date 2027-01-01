import { GuidedHUD } from "./GuidedHUD";

/**
 * Unified entry point preserving backward compatibility with Task 012 imports.
 * Delegates directly to `GuidedHUD` so there are NEVER two overlapping objective panels.
 */
export function QuestTrackerHUD() {
  return <GuidedHUD />;
}
