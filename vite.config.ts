import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({base:'./',plugins:[react()],build:{target:'chrome125',outDir:'dist/runtime/views',emptyOutDir:true,cssCodeSplit:false,rollupOptions:{output:{format:'iife',inlineDynamicImports:true,entryFileNames:'assets/editor.js',assetFileNames:'assets/[name][extname]'}}}});
