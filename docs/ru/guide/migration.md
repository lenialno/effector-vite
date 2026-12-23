# Переход с Babel или SWC

1. Уберите из конфига `effector/babel-plugin` или `@effector/swc-plugin`. Две трансформации в одном проекте дают юниту два sid, и один из них теряется.
2. Перенесите `factories`, `addNames`, `addLoc` и `debugSids`. Они значат то же самое. Уберите `hmr: 'es'`: здесь горячие обновления включены по умолчанию. Опций `forceScope`, `noDefaults` и `importName` в этом плагине нет.
3. Поставьте `transformLegacyDomainMethods: true`, если в проекте вызывают `domain.createStore()` у домена, импортированного из другого файла. В обоих старых плагинах это включено по умолчанию.
4. Если в проекте есть `atomic-router`, добавьте его: `factories: ['atomic-router']`. В списке `effector/babel-plugin` он есть, здесь его нет. Для серверного рендеринга нужна ещё одна настройка, она описана на странице [Фабрики](./factories.md).
5. Соберите заново и сервер, и клиент. Sid будут не такими, как у Babel.

## До и после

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

## Если Babel остаётся

Babel может быть нужен другому плагину, например React Compiler. Тогда уберите только плагин effector, остальной конфиг Babel не меняйте.
