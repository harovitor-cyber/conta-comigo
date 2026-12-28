import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

// A aba mantém sua versão no HTML. A consulta remota lê só o JSON pequeno.
function appVersion(): Plugin {
  return {
    name: 'conta-comigo-version',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const html = bundle['index.html']
        if (html?.type !== 'asset' || typeof html.source !== 'string') {
          throw new Error('O HTML do Conta Comigo não foi gerado.')
        }
        const digest = createHash('sha256')
        for (const name of Object.keys(bundle).sort()) {
          const file = bundle[name]
          digest.update(name).update(file.type === 'asset' ? file.source : file.code)
        }
        // Os arquivos de public são copiados sem passar pelo bundle.
        for (const name of readdirSync('public', { recursive: true, encoding: 'utf8' }).sort()) {
          const path = join('public', name)
          if (statSync(path).isFile()) digest.update(name.replaceAll('\\', '/')).update(readFileSync(path))
        }
        const version = digest.digest('hex').slice(0, 24)
        html.source = html.source.replace('</head>', '<meta name="app-version" content="' + version + '">\n  </head>')
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) })
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), appVersion()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'firestore', test: /node_modules[\\/]@firebase[\\/]firestore[\\/]/, priority: 20 },
            { name: 'firebase', test: /node_modules[\\/]@firebase[\\/]/, priority: 10 },
            { name: 'transport', test: /node_modules[\\/]@firebase[\\/]webchannel-wrapper[\\/]/, priority: 30 },
          ],
        },
      },
    },
  },
})
