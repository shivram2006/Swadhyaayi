import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=(self)',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' https://checkout.razorpay.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' blob: http://localhost:5000 http://127.0.0.1:5000 https://swadhyayi-backend.onrender.com https://swadhyayi-voice.onrender.com; connect-src 'self' http://localhost:5000 http://127.0.0.1:5000 https://swadhyayi-backend.onrender.com https://swadhyayi-voice.onrender.com https://api.razorpay.com; frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'",
};

const API_PROXY = {
  '/api': {
    target: 'http://127.0.0.1:5000',
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 3000,
    headers: SECURITY_HEADERS,
    proxy: API_PROXY,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    headers: SECURITY_HEADERS,
    proxy: API_PROXY,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          icons: ['lucide-react'],
          http: ['axios'],
        },
      },
    },
  },
});
