/**
 * Public barrel export for the mobile theme feature module.
 */

export { useMobileTheme } from "./hooks/useMobileTheme";
export type { MobileThemeMode } from "./storage/theme-storage";
export { default as BackgroundSettingsSection } from "./components/BackgroundSettingsSection";
export {
    hasNativeImageBridge,
    pickMobileBackgroundImageNative,
    processWebBackgroundImageFile,
} from "./services/pick-background-image";
export { buildCssBackgroundUrl } from "./storage/background-validation";
