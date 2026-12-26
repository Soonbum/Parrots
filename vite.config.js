import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages 하위 경로(/Parrots/)에서도 열리도록 상대 경로를 쓴다
export default defineConfig({ base: './', plugins: [react()], build: { chunkSizeWarningLimit: 1200 } });
