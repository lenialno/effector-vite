/** ESTree node as `this.parse` of Rolldown returns it */
export type AstNode = {
  type: string
  start: number
  end: number
  [field: string]: any
}

/** `imported` is `*` for a namespace and `default` for a default import */
export type ImportBinding = { kind: 'import'; source: string; imported: string }

/** where an identifier comes from, `id` is the place where a name is declared */
export type Binding =
  { kind: 'local'; id: AstNode; init?: AstNode; scope?: Scope } | ImportBinding

export type Scope = {
  parent: Scope | null
  /** `var` is lifted to the closest such scope */
  isFunction: boolean
  names: Map<string, Binding>
}

export const createScope = (
  parent: Scope | null,
  isFunction: boolean,
): Scope => ({ parent, isFunction, names: new Map() })

/** undefined means a global */
export function findBinding(scope: Scope | null, name: string) {
  for (; scope; scope = scope.parent) {
    const binding = scope.names.get(name)
    if (binding) return binding
  }
}

const isNode = (value: any): value is AstNode =>
  value && typeof value === 'object' && typeof value.type === 'string'

/** adds every name of a binding pattern: `a`, `{ b: c }`, `[d = 1]`, `...e` */
function declarePattern(scope: Scope, pattern: AstNode | null) {
  if (!pattern) return
  switch (pattern.type) {
    case 'Identifier':
      scope.names.set(pattern.name, { kind: 'local', id: pattern })
      break
    case 'ObjectPattern':
      pattern.properties.forEach((property: AstNode) =>
        declarePattern(
          scope,
          property.type === 'Property' ? property.value : property,
        ),
      )
      break
    case 'ArrayPattern':
      pattern.elements.forEach((item: AstNode) => declarePattern(scope, item))
      break
    case 'AssignmentPattern':
      declarePattern(scope, pattern.left)
      break
    case 'RestElement':
      declarePattern(scope, pattern.argument)
  }
}

function functionScope(scope: Scope) {
  while (!scope.isFunction && scope.parent) scope = scope.parent
  return scope
}

function declareImport(scope: Scope, node: AstNode) {
  for (const specifier of node.specifiers) {
    let imported = '*'
    if (specifier.type === 'ImportDefaultSpecifier') imported = 'default'
    if (specifier.type === 'ImportSpecifier') {
      /** `import { 'string name' as local }` keeps the name in `value` */
      imported = specifier.imported.name || specifier.imported.value
    }
    scope.names.set(specifier.local.name, {
      kind: 'import',
      source: node.source.value,
      imported,
    })
  }
}

/** adds the names a node declares and returns the scope of its children */
function enterScope(node: AstNode, scope: Scope): Scope {
  switch (node.type) {
    case 'ImportDeclaration':
      declareImport(scope, node)
      return scope
    case 'VariableDeclaration': {
      const target = node.kind === 'var' ? functionScope(scope) : scope
      for (const { id, init } of node.declarations) {
        if (id.type === 'Identifier' && init) {
          target.names.set(id.name, { kind: 'local', id, init, scope })
        } else {
          declarePattern(target, id)
        }
      }
      return scope
    }
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression': {
      const inner = createScope(scope, true)
      if (node.id) {
        declarePattern(
          node.type === 'FunctionDeclaration' ? scope : inner,
          node.id,
        )
      }
      node.params.forEach((parameter: AstNode) =>
        declarePattern(inner, parameter),
      )
      return inner
    }
    case 'ClassDeclaration':
    case 'TSEnumDeclaration':
      declarePattern(scope, node.id)
      return scope
    case 'ClassExpression': {
      const inner = createScope(scope, false)
      declarePattern(inner, node.id)
      return inner
    }
    case 'CatchClause': {
      const inner = createScope(scope, false)
      declarePattern(inner, node.param)
      return inner
    }
    case 'StaticBlock':
    case 'TSModuleBlock':
      return createScope(scope, true)
    case 'BlockStatement':
    case 'ForStatement':
    case 'ForInStatement':
    case 'ForOfStatement':
    case 'SwitchStatement':
      return createScope(scope, false)
  }
  return scope
}

/**
 * Visits every node before its children. A binding is looked up after the
 * walk, when all declarations are known: a call may precede a `var` or a
 * function that shadows its name.
 */
export function walk(
  node: AstNode,
  scope: Scope,
  visit: (node: AstNode, scope: Scope, parents: AstNode[]) => void,
  parents: AstNode[] = [],
) {
  visit(node, scope, parents)
  const inner = enterScope(node, scope)
  parents.push(node)
  for (const field in node) {
    const value = node[field]
    if (Array.isArray(value)) {
      for (const item of value) {
        if (isNode(item)) walk(item, inner, visit, parents)
      }
    } else if (isNode(value)) {
      walk(value, inner, visit, parents)
    }
  }
  parents.pop()
}
