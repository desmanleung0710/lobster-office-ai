import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lobsteroffice.ai',
  appName: 'AI 團隊辦公室',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    backgroundColor: '#090c18',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
