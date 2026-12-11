import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.jascasekeeper.app",
  appName: "Wigbook",
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
};

export default config;
