import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' lets the built app run from any sub-folder on a static host
export default defineConfig({ base: './', plugins: [react()] });
