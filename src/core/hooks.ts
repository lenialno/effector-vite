import type { AstNode } from './scope'
import type { Editor } from './transform'

/** a place of the options among the arguments */
type Hooks = Record<string, number>

/** the short form of `useStoreMap` takes no options, see below */
const reactHooks: Hooks = {
  useUnit: 1,
  useStore: 1,
  useEvent: 1,
  useList: 2,
  useGate: 2,
}

/**
 * The old `scope` entries of React and Solid are not here, their hooks always
 * throw without a scope.
 */
const modules = new Map<string, Hooks>([
  ['effector-react', reactHooks],
  ['effector-react/compat', reactHooks],
  ['effector-solid', { useUnit: 1, useGate: 2 }],
  [
    'effector-vue/composition',
    { useUnit: 1, useStore: 1, useVModel: 1, useGate: 2, useStoreMap: 2 },
  ],
])

const OPTIONS = '{forceScope: true}'

/**
 * Makes a hook throw when there is no scope above the component. Options written
 * in the code stay as they are.
 */
export function addForceScope(
  { source, method }: { source: string; method: string },
  callArguments: AstNode[],
  editor: Editor,
) {
  const hooks = modules.get(source)
  const [first, second] = callArguments
  /** with `...list` the number of arguments is not known */
  if (!hooks || !first) return
  if (callArguments.some(({ type }) => type === 'SpreadElement')) return
  const count = callArguments.length

  if (method === 'useStoreMap' && count === 1) {
    /** a field of the config goes later and wins */
    editor.wrap(first.start, first.end, '{forceScope: true, ...', '}')
    return
  }
  const index: number | undefined = hooks[method]
  if (index !== undefined) {
    if (count > index) return
    /** a gate of Vue sets its state to `{}` when it gets `{}` */
    const skipped = ', undefined'.repeat(index - count)
    editor.after(callArguments[count - 1].end, `${skipped}, ${OPTIONS}`)
  } else if (method === 'useStoreMap' && count === 2) {
    /** `useStoreMap(store, fn)` is the same as `keys: []` */
    editor.wrap(
      first.start,
      second.end,
      '{store: ',
      `, keys: [], forceScope: true}`,
    )
    editor.before(second.start, 'fn: ')
  }
}
