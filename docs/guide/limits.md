# Limits

- Units in `.mdx` and `.svx` files get no sid. Keep them in `.ts` files.
- After an edit of a model in dev its stores and stores of the modules that import it go back to their defaults. More about dev is in [Hot updates](./hot-updates.md).
- Workers get sids too. If the project has its own `worker.plugins`, add the plugin there: `worker: {plugins: () => [effector()]}`.
- `effector/compat` needs an alias, or libraries bring a second copy of effector. They import `effector/effector.mjs` too, so the alias covers both:

  ```ts
  // vite.config.ts
  export default defineConfig({
    resolve: {
      alias: [
        {
          find: /^effector(\/effector\.mjs)?$/,
          replacement: 'effector/compat',
        },
      ],
    },
  })
  ```

- Preact is not checked.

Limits of one framework are on its page: [TanStack Start](../frameworks/react-router.md), [Vue](../frameworks/vue.md), [Solid](../frameworks/solid.md), [Astro](../frameworks/astro.md), [Vike](../frameworks/vike.md).

Something else does not work? [Open an issue](https://github.com/lenialno/effector-vite/issues/new/choose).
