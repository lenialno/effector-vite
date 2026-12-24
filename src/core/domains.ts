import { readFile } from 'fs/promises'
import { isAbsolute } from 'path'
import { stripQuery } from './factories'
import type { Context } from './factories'
import { AstNode, ImportBinding, Scope, findBinding } from './scope'
import {
  Call,
  FindAutoImport,
  isDomain,
  isEffectorModule,
  readCallee,
  unwrap,
} from './transform'

/** a file without it has no stores of a domain */
export const DOMAIN_STORE = /\.\s*(?:createStore|store)\s*(?:\?\.\s*)?[<(]/

type Script = {
  file: string
  code: string
  scope: Scope
  findAutoImport: FindAutoImport
}

type Module = Script & { ast: AstNode }

/** an expression and the place where its names are looked for */
type Value = { node: AstNode; scope: Scope; module: Script }

const DOMAIN = Symbol('domain')

/** `key` or `'key'` */
const readKey = ({ key, computed }: AstNode): string | undefined =>
  computed ? undefined : (key?.name ?? key?.value)

/**
 * The type is not in the tree, so it is read from the text after the name:
 * `domain: Domain`, `domain?: effector.Domain`.
 */
function hasDomainType(id: AstNode, { scope, module }: Omit<Value, 'node'>) {
  const type = /^\??\s*:\s*(?:([\w$]+)\s*\.\s*)?([\w$]+)/.exec(
    module.code.slice(id.end),
  )
  if (!type) return false
  const [, namespace, name] = type
  const binding = findBinding(scope, namespace || name)
  if (binding?.kind !== 'import' || !isEffectorModule(binding.source)) {
    return false
  }
  return namespace
    ? binding.imported === '*' && name === 'Domain'
    : binding.imported === 'Domain'
}

/**
 * A store with its own sid is safe, and one with `serialize: 'ignore'` is not
 * sent to the browser. A config that is not written in place may have both.
 */
function isSidMissing([value, config]: AstNode[] = []) {
  if (!value || value.type === 'SpreadElement') return false
  if (!config) return true
  const object = unwrap(config)
  return (
    object.type === 'ObjectExpression' &&
    object.properties.every((property: AstNode) => {
      const key = readKey(property)
      /** an object has functions for a value that is not JSON */
      if (key === 'serialize') return property.value.type === 'ObjectExpression'
      return key !== undefined && key !== 'sid'
    })
  )
}

/**
 * Finds stores that lose their values without a word. The plugin gives a sid to
 * `domain.createStore()` only if the file itself makes the domain, because
 * `createStore` is a method of redux too. Here other files are read as well, and
 * a store is in the result only when its object is a domain for certain:
 * - the import leads to `createDomain()`, through any number of files
 * - it is a field of an object like `{ app: createDomain() }`
 * - it is declared with the type `Domain` of effector
 */
export function createLostStoreFinder<PluginContext extends Context>(
  /** gives undefined for a file that is not a script */
  parse: (
    context: PluginContext,
    code: string,
    file: string,
  ) => Promise<Module | undefined>,
) {
  /** many files import one domain */
  const modules = new Map<string, Module>()

  async function load(context: PluginContext, source: string, from: string) {
    try {
      const result = await context.resolve(source, from)
      const file = result && stripQuery(result.id)
      if (!file || !isAbsolute(file)) return
      if (/[\\/]node_modules[\\/]/.test(file)) return
      const code = await readFile(file, 'utf8')
      const known = modules.get(file)
      if (known?.code === code) return known
      const module = await parse(context, code, file)
      if (module) modules.set(file, module)
      return module
    } catch {
      /** a missing file and a syntax error are reported by the bundler */
    }
  }

  return async (context: PluginContext, module: Script, calls: Call[]) => {
    /** what is looked at already, files may import each other */
    let seen: Set<AstNode | string>

    /** gives the object or `DOMAIN` that the expression leads to */
    async function trace({
      scope,
      module,
      ...value
    }: Value): Promise<Value | typeof DOMAIN | undefined> {
      const node = unwrap(value.node)
      if (seen.has(node)) return
      seen.add(node)
      const follow = (node: AstNode) => trace({ node, scope, module })
      switch (node.type) {
        case 'ObjectExpression':
          return { node, scope, module }
        case 'Identifier': {
          const binding =
            findBinding(scope, node.name) || module.findAutoImport(node.name)
          if (!binding) return
          if (binding.kind === 'import') return traceExport(binding, module)
          if (hasDomainType(binding.id, { scope, module })) return DOMAIN
          return (
            binding.init &&
            trace({ node: binding.init, scope: binding.scope!, module })
          )
        }
        case 'MemberExpression': {
          if (node.computed) return
          const name = node.property.name
          const object = unwrap(node.object)
          const binding =
            object.type === 'Identifier' && findBinding(scope, object.name)
          if (binding && binding.kind === 'import' && binding.imported === '*')
            return traceExport({ ...binding, imported: name }, module)
          const holder = await follow(object)
          if (!holder || holder === DOMAIN) return
          const field = holder.node.properties.findLast(
            (property: AstNode) => readKey(property) === name,
          )
          return field && trace({ ...holder, node: field.value })
        }
        case 'CallExpression': {
          const callee = readCallee({ node, scope }, module.findAutoImport)
          if (!callee) return
          if (callee.from === 'module') {
            const isMade =
              callee.method === 'createDomain' &&
              isEffectorModule(callee.source)
            return isMade ? DOMAIN : undefined
          }
          if (!/^(createD|d)omain$/.test(callee.method)) return
          return (await follow(callee.object)) === DOMAIN ? DOMAIN : undefined
        }
      }
    }

    async function traceExport(
      { source, imported }: ImportBinding,
      importer: Script,
    ): Promise<Value | typeof DOMAIN | undefined> {
      const module = await load(context, source, importer.file)
      if (!module) return
      const key = `${imported}:${module.file}`
      if (seen.has(key)) return
      seen.add(key)
      const { scope } = module
      const others: ImportBinding[] = []
      for (const statement of module.ast.body) {
        const { type, declaration, specifiers, source } = statement
        if (type === 'ExportDefaultDeclaration' && imported === 'default') {
          return trace({ node: declaration, scope, module })
        }
        if (type === 'ExportAllDeclaration' && !statement.exported) {
          others.push({ kind: 'import', source: source.value, imported })
        }
        if (type !== 'ExportNamedDeclaration') continue
        for (const { id } of declaration?.declarations || []) {
          if (id.name === imported) return trace({ node: id, scope, module })
        }
        for (const { local, exported } of specifiers) {
          if ((exported.name ?? exported.value) !== imported) continue
          if (!source) return trace({ node: local, scope, module })
          const name = local.name ?? local.value
          return traceExport(
            { kind: 'import', source: source.value, imported: name },
            module,
          )
        }
      }
      for (const other of others) {
        const found = await traceExport(other, module)
        if (found) return found
      }
    }

    const lost: Call[] = []
    for (const call of calls) {
      const { node, scope } = call
      const callee = readCallee(call, module.findAutoImport)
      if (callee?.from !== 'object') continue
      if (!/^(createS|s)tore$/.test(callee.method)) continue
      if (!isSidMissing(node.arguments)) continue
      if (isDomain(callee.object, scope, module.findAutoImport)) continue
      seen = new Set()
      const found = await trace({ node: callee.object, scope, module })
      if (found === DOMAIN) lost.push(call)
    }
    return lost
  }
}
