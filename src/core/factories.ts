import { isAbsolute, join, normalize, relative } from 'path'

/**
 * Libraries whose calls need a sid of their own. The first part is the list of
 * effector/babel-plugin without `atomic-router`, `@effector/router` is here
 * instead of it.
 */
export const DEFAULT_FACTORIES = [
  '@farfetched/core',
  '@effector/reflect',
  '@effector/reflect/ssr',
  '@effector/reflect/scope',
  '@withease/factories',
  'effector-action',
  'patronum',
  '@effector/router',
  '@effector-reform/core',
]

/** the part of the plugin context in use */
export type Context = {
  resolve(source: string, importer: string): Promise<{ id: string } | null>
  warn(message: string): void
}

/** `model.ts?v=1` or `model.ts#x`, and not `C#/model.ts` */
export const stripQuery = (id: string) =>
  id.replace(/\?.*$|(?<=\.\w+)#[^\\/]*$/, '')

const stripExtension = (path: string) => path.replace(/\.[cm]?[jt]sx?$/, '')

/** `@/model`, `~/model` and `#model` */
const isAlias = (source: string) => /^(?:[~#]|@\/)/.test(source)

/** `./src/model`, `/src/model`, `C:/src/model` or an alias */
const isPath = (source: string) =>
  source[0] === '.' || isAbsolute(source) || isAlias(source)

export const isInside = (root: string, file: string) =>
  !/^(?:\.\.[\\/]|\w:)/.test(relative(root, file))

/**
 * Returns a path without an extension and `/index`. Nuxt answers for an import
 * of `#shared/model` with an external `<root>//shared/model`, and for the same
 * file imported by a path with its full name.
 */
export async function resolveFile(
  context: Context,
  source: string,
  importer: string,
) {
  try {
    const result = await context.resolve(source, importer)
    if (!result) return null
    const file = stripExtension(normalize(stripQuery(result.id)))
    return file.replace(/[\\/]index$/, '')
  } catch {
    /** a broken import is reported by Vite, with the place in the code */
    return null
  }
}

/**
 * A factory is a module, given by the name of a package or by a path. A file
 * can be imported by a relative path or by an alias, so for a path the files
 * are compared and not the way they are written.
 */
export function createFactories(entries: string[]) {
  /** `./model` and `@/model` lead to another file from another folder */
  const packages = entries.filter(entry => !isPath(entry))
  const names = new Set([...DEFAULT_FACTORIES, ...packages].map(stripExtension))

  const isKnown = (source: string) =>
    source.startsWith('patronum/') || names.has(stripExtension(source))

  return {
    /**
     * Returns a function that gives files of the entries. An entry without a
     * file is looked for again from the next module: the file may be created
     * later, and an alias of tsconfig.json works only from the modules that
     * this tsconfig.json covers.
     */
    createFinder(root: string) {
      const files = new Set<string>()
      const missing = new Set(entries)
      const reported = new Set<string>()
      /**
       * Only the folder of the importer matters, the file may be absent. From
       * `index.html` Vite would take `forms` for a file of this folder first
       * and only then for a package.
       */
      const importer = join(root, 'package.json')

      async function find(context: Context, entry: string, module: string) {
        let file = await resolveFile(context, entry, importer)
        if (!file && isAlias(entry)) {
          /**
           * `@/model` of a linked package is another file.
           */
          if (!isInside(root, module)) return
          file = await resolveFile(context, entry, module)
        }
        /** `src/model` is a path too, this is how it is written for Babel */
        if (!file && !isPath(entry)) {
          file = await resolveFile(context, `./${entry}`, importer)
        }
        if (file) {
          missing.delete(entry)
          /**
           * A package is found by its name and its file is not needed: with a
           * file in the list every module has to be parsed. A layer of Nuxt is
           * found by its path.
           */
          const isPackage =
            !isPath(entry) && /[\\/]node_modules[\\/]/.test(file)
          if (isAbsolute(file) && !isPackage) files.add(file)
        } else if (isPath(entry) && !isAlias(entry) && !reported.has(entry)) {
          reported.add(entry)
          context.warn(`factory "${entry}" is not found from ${root}`)
        }
      }

      return async (context: Context, module: string) => {
        await Promise.all(
          [...missing].map(entry => find(context, entry, module)),
        )
        return files
      }
    },
    /** returns those of the imports that lead to a factory */
    async match(
      context: Context,
      sources: Set<string>,
      importer: string,
      files: Set<string>,
    ) {
      const matched = new Set<string>()
      await Promise.all(
        [...sources].map(async source => {
          if (isKnown(source)) matched.add(source)
          else if (files.size > 0) {
            const file = await resolveFile(context, source, importer)
            if (file && files.has(file)) matched.add(source)
          }
        }),
      )
      return matched
    },
  }
}
