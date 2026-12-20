import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.example.shgapp',
  appName: 'SHG App',
  webDir: 'dist',
  android: {
    backgroundColor: '#0F6B4F',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
