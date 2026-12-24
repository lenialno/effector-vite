/**
 * `nuxt/kit` for the test: remembers what the module asks for. The list is
 * global, since tsx loads this file twice, for `import` and for `require`.
 */
export const calls: Record<string, any[]> = ((globalThis as any).kitCalls ||=
  {})

const remember =
  (name: string) =>
  (...parameters: any[]) => {
    ;(calls[name] ||= []).push(parameters[0])
  }

export const addImports = remember('addImports')
export const addTypeTemplate = remember('addTypeTemplate')
export const addPluginTemplate = ({ filename, getContents }: any) =>
  remember('addPluginTemplate')({ filename, code: getContents() })
export const addTemplate = ({ filename, getContents }: any) => {
  remember('addTemplate')({ filename, code: getContents() })
  return { dst: `/${filename}` }
}
export const addVitePlugin = remember('addVitePlugin')

export const defineNuxtModule = (module: any) => module

export const resolveModule = (name: string) => `/${name}`

export const importModule = (name: string) => import(name)

export const getLayerDirectories = ({ options }: any) =>
  [options.rootDir, ...options.layers].map(root => ({
    root: `${root}/`,
    shared: `${root}/shared/`,
  }))
