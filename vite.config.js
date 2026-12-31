import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        main: 'index.html',
        admin: 'admin/index.html',
        carAcRepair: 'car-ac-repair/index.html',
        carAcGasRefill: 'car-ac-gas-refill/index.html',
        carAcCompressorRepair: 'car-ac-compressor-repair/index.html',
        carAcEvaporatorReplacement: 'car-ac-evaporator-replacement/index.html',
        carAcLeakRepair: 'car-ac-leak-repair/index.html',
        contact: 'contact/index.html',
        legacyAutoAcRepair: 'services/auto-ac-repair/index.html',
        legacyAcGasRefilling: 'services/ac-gas-refilling/index.html',
        legacyLeakDetection: 'services/leak-detection/index.html',
        legacyCompressorRepair: 'services/compressor-repair/index.html',
      },
    },
  },
  server: {
    open: true,
    port: 3000,
  },
});
