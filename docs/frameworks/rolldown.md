---
description: 'How to ship an effector library with sids inside: the plugin for Rolldown and tsdown.'
---

# Rolldown and tsdown

Stores of a library need sids too, and the plugin for Vite skips `node_modules` by default. Build the library with this plugin, and the package ships with sids inside. Its users do not have to transform it.

The transform is the same as in the plugin for Vite, and Vite is not needed here.

If the library exports functions that create units, its users add its name to [`factories`](../guide/factories.md): `effector({ factories: ['my-library'] })`.

::: code-group

```ts [rolldown.config.ts]
import effector from '@lenialno/effector-vite/rolldown'

export default {
  input: 'src/index.ts',
  external: ['effector'],
  plugins: [effector()],
}
```

```ts [tsdown.config.ts]
import effector from '@lenialno/effector-vite/rolldown'
import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: 'src/index.ts',
  plugins: [effector()],
})
```

:::

All [options](../guide/options.md) work here, except `hmr`.

Add `effector` to `peerDependencies`. This is enough for tsdown, and Rolldown also needs `external`, as in the example. A second copy of effector in a bundle breaks scopes.
