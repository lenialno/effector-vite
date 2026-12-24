/** Globs are relative to the root of the project */
export type FilePattern = string | RegExp | readonly (string | RegExp)[]

/** Options of the plugins for Vite, Nuxt and Rolldown */
export type TransformOptions = {
  /** Files to transform. By default these are all scripts and components. */
  include?: FilePattern
  /**
   * Files to leave as is, `/\/node_modules\//` by default. A value replaces the
   * default one.
   */
  exclude?: FilePattern
  /**
   * Modules that export functions creating units: names of packages and paths
   * from the root of the project, like `./src/shared/createCounter`. Each
   * place of a call gets its own sids, and calls in a loop share them.
   * These are in the list already: `patronum`,
   * `@farfetched/core`, `@withease/factories`, `effector-action`,
   * `@effector/router`, `@effector-reform/core` and `@effector/reflect`.
   */
  factories?: string[]
  /**
   * Set it when a tool adds imports of effector, so files call `createStore`
   * without an import statement. A factory still has to be imported.
   *
   * Give the list of names that the tool takes from effector. With `true` every
   * `merge`, `split` or `sample` without an import is taken for a function of
   * effector, even if the tool imports it from lodash.
   *
   * @default false
   */
  autoImports?: boolean | readonly string[]
  /**
   * Add names of variables to units. To hide them in production, turn it off
   * and leave `addLoc` and `debugSids` off too.
   * `persist` of effector-storage takes its key from the name of a store.
   *
   * @default true
   */
  addNames?: boolean
  /**
   * Add the place in the code to units, for tools like effector-inspector.
   *
   * @default false
   */
  addLoc?: boolean
  /**
   * Add the path of the file in its package and the name of the unit to its sid.
   *
   * @default false
   */
  debugSids?: boolean
  /**
   * Transform `anything.createStore()`, `anything.event()` and other methods
   * of a domain. Without it these are only the methods of a domain held in a
   * variable of the same file, `const domain = createDomain()`. Stores of other
   * domains get no sid. A warning tells about such a store only if the plugin
   * can see that its object is a domain.
   * effector/babel-plugin and @effector/swc-plugin have it on by default.
   *
   * @default false
   */
  transformLegacyDomainMethods?: boolean
  /**
   * Add `forceScope: true` to `useUnit` and other hooks. A component that has no
   * scope above it throws then, and does not read global values. A call with
   * options of its own is left as is.
   *
   * It works for effector-react, effector-solid and `effector-vue/composition`
   * 23.3 or newer. Hooks have to be imported, or come from Nuxt.
   *
   * @default false
   */
  forceScope?: boolean
}

export type EffectorPluginOptions = TransformOptions & {
  /**
   * Remove subscriptions of the previous version of a module on hot update. It
   * works in the browser and in dev. In components it covers `<script module>`
   * of Svelte only: other scripts run once for each instance.
   *
   * @default true
   */
  hmr?: boolean
}
