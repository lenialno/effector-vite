# Rolldown and tsdown

The same transform works without Vite. It is useful for a library: it ships with sids inside, and its users do not have to transform it.

If the library exports functions that create units, its users add its name to [`factories`](../guide/factories.md): `effector({factories: ['my-library']})`.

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

Mark `effector` as external and add it to `peerDependencies`. A second copy of effector in a bundle breaks scopes.
