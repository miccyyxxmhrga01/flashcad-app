import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.flippyy.study",
  appName: "Flippyy",
  webDir: "out",
  android: {
    backgroundColor: "#E5ECF7",
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: "LIGHT",
      backgroundColor: "#E5ECF7",
    },
  },
};

export default config;
