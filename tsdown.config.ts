import { defineConfig } from 'tsdown'
import manifest from './package.json' with { type: 'json' }

const vikeExtensions = ['react', 'vue', 'solid']

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    rolldown: 'src/rolldown.ts',
    nuxt: 'src/nuxt.ts',
    'nuxt/runtime': 'src/nuxt/runtime.ts',
    'vike/index': 'src/vike/index.ts',
    'vike/onCreatePageContext': 'src/vike/onCreatePageContext.ts',
    'vike/client': 'src/vike/client.ts',
    'vike/react/+config': 'src/vike/react/+config.ts',
    'vike/react/Wrapper': 'src/vike/react/Wrapper.ts',
    'vike/react/onAfterRenderHtml': 'src/vike/react/onAfterRenderHtml.ts',
    'vike/vue/+config': 'src/vike/vue/+config.ts',
    'vike/vue/onCreateApp': 'src/vike/vue/onCreateApp.ts',
    'vike/vue/onBeforeRenderClient': 'src/vike/vue/onBeforeRenderClient.ts',
    'vike/solid/+config': 'src/vike/solid/+config.ts',
    'vike/solid/Wrapper': 'src/vike/solid/Wrapper.ts',
  },
  platform: 'node',
  /** Vike knows an extension by the name of its file, `+config.js` */
  fixedExtension: false,
  outputOptions: { sanitizeFileName: false },
  dts: true,
  plugins: [
    {
      /** TypeScript before 5.6 does not parse a string as the name of an export */
      name: 'old-typescript',
      renderChunk: {
        order: 'post',
        handler(code, { fileName }) {
          if (!fileName.endsWith('.d.ts')) return
          const result = code.replace(', effector as "module.exports"', '')
          if (result.includes('"module.exports"')) {
            this.error(`${fileName} exports "module.exports"`)
          }
          return result
        },
      },
    },
    {
      /** Vike takes the name of an extension from the nearest package.json */
      name: 'vike-packages',
      generateBundle() {
        for (const name of vikeExtensions) {
          const file = {
            name: `@lenialno/effector-vite/vike/${name}`,
            version: manifest.version,
            type: 'module',
          }
          this.emitFile({
            type: 'asset',
            fileName: `vike/${name}/package.json`,
            source: `${JSON.stringify(file, null, 2)}\n`,
          })
        }
      },
    },
  ],
})
