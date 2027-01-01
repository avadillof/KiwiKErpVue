import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import vue from '@vitejs/plugin-vue';
import Components from 'unplugin-vue-components/vite';
import { PrimeVueResolver } from '@primevue/auto-import-resolver';


// El worker clásico de Open CASCADE carga sus propios recursos, siempre del mismo origen.
function cadEngine(): Plugin {
  const assets = ['occt-import-js.js', 'occt-import-js.wasm', 'license.occt-import-js.txt', 'license.occt.txt']
  const content = (name: string) => readFileSync(new URL('./node_modules/occt-import-js/dist/' + name, import.meta.url))
  return {
    name: 'cad-engine-local',
    configureServer(server) {
      server.middlewares.use('/cad-engine', (req, res, next) => {
        const name = req.url?.slice(1) || ''
        if (!assets.includes(name)) return next()
        res.setHeader('Content-Type', name.endsWith('.wasm') ? 'application/wasm' :
          name.endsWith('.js') ? 'application/javascript' : 'text/plain')
        res.end(content(name))
      })
    },
    generateBundle() {
      for (const name of assets) this.emitFile({ type: 'asset', fileName: 'cad-engine/' + name, source: content(name) })
    }
  }
}

export default defineConfig({
  worker: { format: 'es' },
  plugins: [
    vue(),
    cadEngine(),
    Components({
      resolvers: [
        PrimeVueResolver()
      ]
    })
  ],
  
  resolve: {
    alias: {
      // Esto le dice a Vite que @ apunta a la carpeta src
      '@': fileURLToPath(new URL('./src', import.meta.url))
    },
    extensions: ['.mjs', '.js', '.ts', '.jsx', '.tsx', '.json', '.vue']
  },

  optimizeDeps: {
    include: ['wnumb'] 
  },
  
  build: {
    commonjsOptions: {
      transformMixedEsModules: true,
    }
  }
});
