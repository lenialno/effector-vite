import { cpSync } from 'node:fs'
import { Module } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build, createServer } from 'vite'
import { afterEach, beforeAll, expect, test } from 'vitest'
import effector from '../src/index'
import { createLinks, createProject } from './run'

const files = {
  'package.json': '{"name": "app", "type": "module"}',
  'main.ts': `import { allSettled, createEvent, createStore, fork } from 'effector'
import { $language, $theme, languageChanged } from 'kit'
const loggedIn = createEvent<string>()
const $user = createStore('nobody').on(loggedIn, (_, name) => name)
const $cart = createStore('empty')
export async function read() {
  const scope = fork()
  await allSettled(loggedIn, { scope, params: 'Ann' })
  await allSettled(languageChanged, { scope, params: 'en' })
  return [$user, $cart, $theme, $language].map(store => scope.getState(store))
}
`,
  'packages/kit/package.json':
    '{"name": "kit", "type": "module", "main": "index.ts"}',
  'packages/kit/index.ts': `import { createEvent, createStore } from 'effector'
export const languageChanged = createEvent<string>()
export const $theme = createStore('dark')
export const $language = createStore('none').on(languageChanged, (_, name) => name)
`,
}

function installEffector(folder: string) {
  const source = resolve(import.meta.dirname, '../node_modules/effector')
  for (const file of ['package.json', 'effector.mjs', 'effector.cjs.js']) {
    cpSync(join(source, file), join(folder, 'node_modules/effector', file))
  }
}

let root: string

/** both copies are of one version, so they give stores the same numbers */
beforeAll(() => {
  root = createProject(files)
  installEffector(root)
  installEffector(join(root, 'packages/kit'))
  createLinks(root, { 'node_modules/kit': 'packages/kit' })
})

const createConfig = (folder = root) => ({
  root: folder,
  configFile: false as const,
  logLevel: 'silent' as const,
  plugins: [effector()],
})

test('a linked package takes effector of the application in a build', async () => {
  await build({
    ...createConfig(),
    build: {
      minify: false,
      rolldownOptions: {
        input: join(root, 'main.ts'),
        preserveEntrySignatures: 'strict',
        output: { entryFileNames: 'index.js' },
      },
    },
  })
  const { read } = await import(pathToFileURL(join(root, 'dist/index.js')).href)

  expect(await read()).toEqual(['Ann', 'empty', 'dark', 'en'])
})

test('a linked package takes effector of the application on a dev server', async () => {
  const server = await createServer({
    ...createConfig(),
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, ws: false },
  })
  const { read } = await server.ssrLoadModule('/main.ts')
  await server.close()

  expect(await read()).toEqual(['Ann', 'empty', 'dark', 'en'])
})

const { NODE_PATH } = process.env
const readNodePath = (path = '') => {
  process.env.NODE_PATH = path
  ;(Module as any)._initPaths()
}
afterEach(() => readNodePath(NODE_PATH))

/**
 * pnpm shows a package only to those who depend on it. Its scripts set
 * `NODE_PATH` to a folder with all packages, and Vite does not look there.
 */
test.each(['', 'node_modules/.pnpm/node_modules'])(
  'only a linked package has effector, NODE_PATH is "%s"',
  async path => {
    const project = createProject({
      'package.json': '{"name": "app", "type": "module"}',
      'main.ts': `export { copies } from 'kit'`,
      'packages/kit/package.json':
        '{"name": "kit", "type": "module", "main": "index.ts"}',
      'packages/kit/index.ts': `import { createStore } from 'effector'
import { createStore as external } from 'library'
export const copies = new Set([createStore, external]).size
`,
      'node_modules/.pnpm/node_modules/library/package.json':
        '{"name": "library", "type": "module", "main": "index.js"}',
      'node_modules/.pnpm/node_modules/library/index.js': `export { createStore } from 'effector'`,
    })
    const store = 'node_modules/.pnpm'
    installEffector(join(project, store))
    createLinks(project, {
      'node_modules/kit': 'packages/kit',
      'packages/kit/node_modules/effector': `${store}/node_modules/effector`,
      'packages/kit/node_modules/library': `${store}/node_modules/library`,
    })
    readNodePath(path && join(project, path))
    const server = await createServer({
      ...createConfig(project),
      appType: 'custom',
      optimizeDeps: { noDiscovery: true, include: [] },
      server: { middlewareMode: true, ws: false },
    })
    const { copies } = await server.ssrLoadModule('/main.ts')
    await server.close()

    expect(copies).toBe(1)
  },
)
