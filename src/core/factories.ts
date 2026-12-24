import { isAbsolute, join, normalize, relative } from 'path'
import { createInstalledCheck, hasFile, stripExtension } from './linked'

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

/** `@/model`, `~/model` and `#model` */
const isAlias = (source: string) => /^(?:[~#]|@\/)/.test(source)

/** `./src/model`, `/src/model`, `C:/src/model` or an alias */
const isPath = (source: string) =>
  source[0] === '.' || isAbsolute(source) || isAlias(source)

export const isInside = (root: string, file: string) =>
  !/^(?:\.\.[\\/]|\w:)/.test(relative(root, file))

const isInModules = (file: string) => /[\\/]node_modules[\\/]/.test(file)

async function resolveId(context: Context, source: string, importer: string) {
  try {
    const result = await context.resolve(source, importer)
    return result && stripQuery(result.id)
  } catch {
    /** a broken import is reported by Vite, with the place in the code */
    return null
  }
}

/**
 * A path without an extension and `/index`. Nuxt answers for an import of
 * `#shared/model` with an external `<root>//shared/model`, and for the same file
 * imported by a path with its full name.
 */
const toPath = (id: string) =>
  stripExtension(normalize(id)).replace(/[\\/]index$/, '')

export async function resolveFile(
  context: Context,
  source: string,
  importer: string,
) {
  const id = await resolveId(context, source, importer)
  return id && toPath(id)
}

/**
 * For `./model` there is an answer only if such a module exists. An alias of
 * Vite gives a path for any name.
 */
const isExisting = (source: string, id: string) =>
  source[0] === '.' || !isAbsolute(id) || isInModules(id) || hasFile(toPath(id))

/**
 * A factory is a module, given by the name of a package or by a path. A file
 * can be imported by a relative path or by an alias, so for a path the files
 * are compared and not the way they are written.
 */
export function createFactories(entries: string[], reported: Set<string>) {
  /** `./model` and `@/model` lead to another file from another folder */
  const packages = entries.filter(entry => !isPath(entry))
  const names = new Set([...DEFAULT_FACTORIES, ...packages].map(stripExtension))

  const isKnown = (source: string) =>
    source.startsWith('patronum/') || names.has(stripExtension(source))
  /** names and files whose functions are called, and names that are always right */
  const used = new Set(DEFAULT_FACTORIES)

  return {
    /**
     * `find` gives files of the entries. An entry without a file is looked for
     * again from the next module: the file may be created later, and an alias of
     * tsconfig.json works only from the modules that this tsconfig.json covers.
     */
    createFinder(root: string) {
      const files = new Set<string>()
      const missing = new Set(entries)
      /** paths without a file, another plugin may make these modules */
      const generated = new Map<string, string>()
      let isStarted = false
      /**
       * Only the folder of the importer matters, the file may be absent. From
       * `index.html` Vite would take `forms` for a file of this folder first
       * and only then for a package.
       */
      const importer = join(root, 'package.json')

      /** the client and the server are built apart, and one message is enough */
      function report(context: Context, entry: string, reason = '') {
        const key = `${root}:${entry}`
        if (reported.has(key)) return
        reported.add(key)
        context.warn(`factory "${entry}" is not found from ${root}${reason}`)
      }

      async function findEntry(
        context: Context,
        entry: string,
        module: string,
      ) {
        /** gives true if the entry leads to a module */
        async function add(source: string, from: string) {
          const id = await resolveId(context, source, from)
          if (!id) return false
          /**
           * A package is found by its name and its file is not needed: with a
           * file in the list every module has to be parsed. A layer of Nuxt is
           * found by its path.
           */
          const isPackage = !isPath(entry) && isInModules(id)
          if (isAbsolute(id) && !isPackage) files.add(toPath(id))
          if (!isExisting(source, id)) {
            /** an alias of a folder adds no extension, and leads nowhere */
            if (stripExtension(id) === id) return false
            generated.set(entry, toPath(id))
          }
          missing.delete(entry)
          return true
        }

        if (await add(entry, importer)) return
        if (isAlias(entry)) {
          /** `@/model` of a linked package is another file */
          if (!isInside(root, module) || (await add(entry, module))) return
          /** an alias that leads nowhere, or one that needs another importer */
          if (await resolveId(context, entry, importer)) report(context, entry)
        } else if (isPath(entry)) report(context, entry)
        /** `src/model` is a path too, this is how it is written for Babel */
        else await add(`./${entry}`, importer)
      }

      return {
        async find(context: Context, module: string) {
          isStarted = true
          await Promise.all(
            [...missing].map(entry => findEntry(context, entry, module)),
          )
          return files
        },
        /**
         * Goes after a build, when all imports are known. A package that only a
         * linked package has is not found from the root, and its name works. If
         * only the server imports it, a build of the client does not see that.
         */
        finish(context: Context) {
          if (!isStarted) return
          const isInstalled = createInstalledCheck(root)
          for (const entry of [...missing, ...generated.keys()]) {
            const names = [stripExtension(entry), generated.get(entry) || '']
            if (!names.some(name => used.has(name)) && !isInstalled(entry)) {
              report(
                context,
                entry,
                ', and this build calls nothing from it. If another build ' +
                  'does, ignore this message',
              )
            }
          }
        },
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
          if (isKnown(source)) {
            matched.add(source)
            used.add(stripExtension(source))
          } else if (files.size > 0) {
            const file = await resolveFile(context, source, importer)
            if (file && files.has(file)) {
              matched.add(source)
              used.add(file)
            }
          }
        }),
      )
      return matched
    },
  }
}
