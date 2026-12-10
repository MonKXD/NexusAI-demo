import type { CapacitorConfig } from '@capacitor/cli';

// App id is a placeholder you can change before publishing to the Play Store (it is permanent after that).
const config: CapacitorConfig = {
  appId: 'app.nexusai.society',
  appName: 'Nexus AI',
  webDir: 'dist',
  android: {
    // Plain http is allowed only to the ESP32 hotspot address, by android/app/src/main/res/xml/network_security_config.xml.
    // The app page is https://localhost; reading http://192.168.4.1 is mixed content. The OS-level network
    // security config still blocks http to every other host.
    allowMixedContent: true,
  },
};

export default config;
