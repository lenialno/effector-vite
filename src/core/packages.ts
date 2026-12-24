import { readFileSync } from 'fs'
import { dirname, isAbsolute, join, relative } from 'path'

type Package = { name: string; folder: string }

/**
 * undefined is for a folder without the file, `{"type": "module"}` has no name.
 * Two versions of a dependency may be in one application.
 */
function readName(folder: string): string | undefined {
  try {
    const manifest = readFileSync(join(folder, 'package.json'), 'utf8')
    const { name, version } = JSON.parse(manifest)
    const isDependency = /[\\/]node_modules[\\/]/.test(folder)
    return name && version && isDependency ? `${name}@${version}` : name || ''
  } catch {}
}

/**
 * Returns a function that gives the place of a file in its package. The place
 * is a part of a sid, so it must not depend on the root of the build: a client
 * and a server may be two packages in folders of different depth, and a store
 * that both of them import has to get one sid.
 */
export function createPackageFinder(root: string) {
  const packages = new Map<string, Package | undefined>()

  /** the closest package with a name, or the outermost one without it */
  function find(folder: string): Package | undefined {
    if (packages.has(folder)) return packages.get(folder)
    const name = readName(folder)
    const parent = dirname(folder)
    const outer = name || parent === folder ? undefined : find(parent)
    const found = outer || (name === undefined ? undefined : { name, folder })
    packages.set(folder, found)
    return found
  }

  return (file: string) => {
    /** `virtual:model.ts`, it has no folder */
    if (!isAbsolute(file)) return { name: '', path: `/${file}` }
    const { name, folder } = find(dirname(file)) || { name: '', folder: root }
    /**
     * Without package.json it is the path from the closest folder that has both
     * the file and the root. It does not hold the place of the project on the
     * disk, and `/src/main.ts` of a virtual module stays as it is.
     */
    const path = relative(folder, file).replace(/\\/g, '/')
    return { name, path: `/${path.replace(/^(\.\.\/)+/, '')}` }
  }
}
