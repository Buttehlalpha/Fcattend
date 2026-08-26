import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "ng.edu.atbu.attenscan",
  appName: "FCAttend",                        // ✅ New name
  webDir: "dist",
  server: {
    // "https" (a normal secure-origin scheme) instead of the default
    // "capacitor" custom scheme. Some Android WebView versions can't
    // correctly enumerate camera devices under a custom URL scheme, which
    // shows up as "No camera was found on this device" even though the
    // phone has one — this is Capacitor's own documented fix for that.
    androidScheme: "https",
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: "#0A2540",
      showSpinner: false,
    },
  },
};

export default config;