import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.flippyy.study",
  appName: "Flippyy",
  webDir: "out",
  android: {
    backgroundColor: "#E8EDF5",
    allowMixedContent: true,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: "LIGHT",
      backgroundColor: "#E8EDF5",
    },
  },
};

export default config;
