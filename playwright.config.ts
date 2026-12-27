import { defineConfig } from '@playwright/test';
import { join } from 'node:path';
const port=Number(process.env.STUDIO_PORT||5329);
const baseURL=`http://127.0.0.1:${port}`;
export default defineConfig({
  testDir:'./e2e',testMatch:'**/*.spec.ts',timeout:40_000,expect:{timeout:8000},
  workers:3, retries:0,reporter: [['line'],['json',{outputFile:'test-results/browser-report.json'}]],
  outputDir:join(process.env.PI_SCRATCH_DIR||'test-results','studio-browser'),
  use:{baseURL,channel:'chrome',viewport:{width:1600,height:1000},locale:'zh-CN',trace:'retain-on-failure',screenshot:'only-on-failure'},
  webServer:{command:`node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${port} --strictPort`,url:baseURL,reuseExistingServer:false,timeout:60_000}
});
