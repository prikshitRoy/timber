/**
 * React hook managing the mobile app's System / Light / Dark theme preference,
 * custom background image persistence, and document root flags ("dark", "data-has-bg").
 */

import { useCallback, useEffect, useState } from "react";
import {
  loadMobileBackgroundImage,
  saveMobileBackgroundImage,
} from "../storage/background-storage";
import { validateBackgroundImageValue } from "../storage/background-validation";
import {
  loadMobileThemeMode,
  resolveEffectiveTheme,
  saveMobileThemeMode,
  type MobileThemeMode,
} from "../storage/theme-storage";

/**
 * Apply the resolved light/dark theme class and color-scheme to the document root.
 */
function applyDocumentTheme(mode: MobileThemeMode): void {
  if (typeof window === "undefined") return;

  const prefersDark = window.matchMedia(
    "(prefers-color-scheme: dark)"
  ).matches;
  const resolved = resolveEffectiveTheme(mode, prefersDark);
  const root = document.documentElement;

  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
}

/**
 * Sync the `data-has-bg` attribute on <html> so frosted-glass CSS surfaces activate only when a background is set.
 */
function applyDocumentBackgroundFlag(hasBackground: boolean): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute(
    "data-has-bg",
    hasBackground ? "true" : "false"
  );
}

/**
 * Provide persisted theme mode, custom background image state, and live OS appearance sync.
 */
export function useMobileTheme() {
  const [themeMode, setThemeModeState] = useState<MobileThemeMode>("system");
  const [backgroundImage, setBackgroundImageState] = useState<string | null>(
    null
  );

  useEffect(() => {
    const initialMode = loadMobileThemeMode();
    const initialBackground = loadMobileBackgroundImage();

    setThemeModeState(initialMode);
    setBackgroundImageState(initialBackground);
    applyDocumentTheme(initialMode);
    applyDocumentBackgroundFlag(Boolean(initialBackground));
  }, []);

  useEffect(() => {
    applyDocumentTheme(themeMode);

    if (themeMode !== "system" || typeof window === "undefined") return;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemThemeChange = () => applyDocumentTheme("system");

    mediaQuery.addEventListener("change", handleSystemThemeChange);
    return () => {
      mediaQuery.removeEventListener("change", handleSystemThemeChange);
    };
  }, [themeMode]);

  useEffect(() => {
    applyDocumentBackgroundFlag(Boolean(backgroundImage));
  }, [backgroundImage]);

  const setThemeMode = useCallback((nextMode: MobileThemeMode) => {
    setThemeModeState(nextMode);
    saveMobileThemeMode(nextMode);
    applyDocumentTheme(nextMode);
  }, []);

  /**
   * Validate and persist a custom background image URL or base64 raster data URL.
   */
  const setBackgroundImage = useCallback((rawValue: string): string => {
    const validated = validateBackgroundImageValue(rawValue);
    saveMobileBackgroundImage(validated);
    setBackgroundImageState(validated);
    applyDocumentBackgroundFlag(true);
    return validated;
  }, []);

  /**
   * Remove the custom background image and restore the default solid theme surfaces.
   */
  const clearBackgroundImage = useCallback(() => {
    saveMobileBackgroundImage(null);
    setBackgroundImageState(null);
    applyDocumentBackgroundFlag(false);
  }, []);

  return {
    themeMode,
    setThemeMode,
    backgroundImage,
    setBackgroundImage,
    clearBackgroundImage,
  };
}
