import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: './',
  plugins: [vue()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    emptyOutDir: true,
    sourcemap: false,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/hellas-[hash].js',
        chunkFileNames: 'assets/hellas-[name]-[hash].js',
        assetFileNames: 'assets/hellas-[hash][extname]'
      }
    }
  }
})
