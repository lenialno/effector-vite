import { existsSync, readFileSync, realpathSync, statSync } from 'fs'
import { dirname, join } from 'path'

const DEPENDENCIES = [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
]

const EXTENSIONS = ['ts', 'js', 'tsx', 'jsx', 'mts', 'mjs', 'cts', 'cjs']

export const stripExtension = (path: string) =>
  path.replace(/\.[cm]?[jt]sx?$/, '')

const isFile = (path: string) =>
  !!statSync(path, { throwIfNoEntry: false })?.isFile()

/** the path has no extension and no `/index` */
export const hasFile = (path: string) =>
  isFile(path) ||
  EXTENSIONS.some(
    extension =>
      isFile(`${path}.${extension}`) || isFile(`${path}/index.${extension}`),
  )

function readManifest(folder: string): Record<string, any> {
  try {
    return JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
  } catch {
    return {}
  }
}

/** the folder itself goes first */
function listParents(folder: string): string[] {
  const parent = dirname(folder)
  return parent === folder ? [folder] : [folder, ...listParents(parent)]
}

const findInstalled = (parents: string[], name: string) =>
  parents
    .map(parent => join(parent, 'node_modules', name))
    .find(folder => existsSync(join(folder, 'package.json')))

/** looks in the folder and above it, as Vite does */
export const isInstalled = (folder: string, name: string) =>
  !!findInstalled(listParents(folder), name)

/** files of a key, `./forms.js` or `{ "node": "./forms.js" }` */
const listTargets = (value: unknown): string[] =>
  typeof value === 'string'
    ? [value]
    : Object.values(value || {}).flatMap(listTargets)

/** a key of `exports` is `./forms`, `./forms.js` or `./features/*` */
function isExported(
  folder: string,
  [key, value]: [string, unknown],
  path: string,
) {
  const [start, end] = stripExtension(key).split('*')
  if (end === undefined) return path === start && value !== null
  if (!path.startsWith(start) || !path.endsWith(end)) return false
  /** `*` fits a wrong name too, so the file has to be there */
  const name = path.slice(start.length, path.length - end.length)
  return listTargets(value).some(target =>
    hasFile(join(folder, stripExtension(target.replaceAll('*', name)))),
  )
}

/** the path is `.` or `./forms`, a folder may have a package.json of its own */
function hasPath(folder: string, path: string) {
  const { exports } = readManifest(folder)
  if (exports) {
    const entries = Object.entries(exports)
    /** without paths it is `./index.js` or `{ "import": "./index.js" }` */
    if (entries[0]?.[0][0] !== '.') return path === '.'
    return entries.some(entry => isExported(folder, entry, path))
  }
  const file = join(folder, path)
  return hasFile(file) || existsSync(join(file, 'package.json'))
}

/**
 * The root and linked packages that it depends on, directly or through each
 * other.
 */
function findLinkedPackages(root: string) {
  /** the loop gets to the items that it adds, and to each of them once */
  const folders = new Set([root])
  for (const folder of folders) {
    const parents = listParents(folder)
    const names = parents.flatMap(parent => {
      const manifest = readManifest(parent)
      return DEPENDENCIES.flatMap(key => Object.keys(manifest[key] || {}))
    })
    for (const name of names) {
      const link = findInstalled(parents, name)
      const target = link && realpathSync(link)
      if (target && !/[\\/]node_modules[\\/]/.test(target)) folders.add(target)
    }
  }
  return folders
}

/**
 * Tells about the name of a package, `@acme/kit` or `@acme/kit/forms`. The
 * resolver of a build does not suit: a client does not see a package whose
 * `exports` are only for `node`.
 */
export function createInstalledCheck(root: string) {
  let folders: Set<string>
  return (source: string) => {
    const [, name, path] = /^((?:@[^/]+\/)?[^/]+)(.*)$/.exec(source) || []
    if (!name) return false
    folders ||= findLinkedPackages(root)
    return [...folders].some(folder => {
      const installed = findInstalled(listParents(folder), name)
      return !!installed && hasPath(installed, stripExtension(`.${path}`))
    })
  }
}
