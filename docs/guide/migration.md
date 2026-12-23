# Moving from Babel or SWC

1. Remove `effector/babel-plugin` or `@effector/swc-plugin` from the config. Two transforms in one project give a unit two sids, and one of them is lost.
2. Copy `factories`, `addNames`, `addLoc` and `debugSids`. They mean the same. Drop `hmr: 'es'`: here hot updates are on by default. `forceScope`, `noDefaults` and `importName` do not exist in this plugin.
3. Set `transformLegacyDomainMethods: true` if the project calls `domain.createStore()` on domains imported from another file. Both old plugins do it by default.
4. If the project has `atomic-router`, add it: `factories: ['atomic-router']`. `effector/babel-plugin` has it in its list, this plugin does not. Server rendering needs one more setting, see [Factories](./factories.md).
5. Build the server and the client again. Sids differ from the ones that Babel gave.

## Before and after

```diff
 // vite.config.ts
+import effector from '@lenialno/effector-vite'
 import react from '@vitejs/plugin-react'
-import babel from '@rolldown/plugin-babel'
 import {defineConfig} from 'vite'

 export default defineConfig({
-  plugins: [react(), babel({plugins: ['effector/babel-plugin']})],
+  plugins: [effector(), react()],
 })
```

## If Babel stays

Another plugin may need Babel, React Compiler for example. Then only the plugin of effector has to go. The rest of the Babel config stays.
