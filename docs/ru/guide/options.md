# Опции

```ts
// vite.config.ts
export default defineConfig({
  plugins: [
    effector({
      factories: ['./src/shared/createCounter'],
      addLoc: true,
    }),
  ],
})
```

| Опция                          | По умолчанию         | Что делает                                                                                                            |
| ------------------------------ | -------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `factories`                    | `[]`                 | Модули с функциями, которые создают юниты. См. [Фабрики](./factories.md).                                             |
| `include`                      | скрипты и компоненты | Какие файлы обрабатывать                                                                                              |
| `exclude`                      | `/\/node_modules\//` | Какие файлы пропускать. Ваше значение заменяет значение по умолчанию.                                                 |
| `hmr`                          | `true`               | Убирает подписки прошлой версии модуля, только в dev и только в браузере. См. [Горячие обновления](./hot-updates.md). |
| `addNames`                     | `true`               | Добавляет юнитам имена переменных                                                                                     |
| `addLoc`                       | `false`              | Добавляет юнитам место в коде, для effector-inspector                                                                 |
| `debugSids`                    | `false`              | Добавляет к sid путь и имя юнита                                                                                      |
| `autoImports`                  | `false`              | Для проектов, где импорты effector добавляет инструмент                                                               |
| `transformLegacyDomainMethods` | `false`              | Обрабатывает `anything.createStore()`, а не только методы домена из того же файла                                     |

## `include` и `exclude`

Glob от корня проекта, регулярное выражение или массив из них:

```ts
effector({
  exclude: [/\/node_modules\//, 'src/generated/**'],
})
```

## `addNames`

Имена видны в production-сборке. Чтобы их скрыть, выключите опцию. Сначала задайте `key` каждому `persist` из effector-storage: без него ключом служит имя стора, а без имени `persist` падает с ошибкой `Key or name is not defined`.

## `autoImports`

Нужна, если unplugin-auto-import или другой инструмент позволяет вызывать `createStore` без импорта. Перечислите имена, которые он берёт из effector:

```ts
effector({
  autoImports: ['createStore', 'createEvent', 'createEffect', 'sample'],
})
```

Со значением `true` любой `merge`, `split` или `sample` без импорта считается функцией effector, даже если инструмент берёт его из lodash. Список надёжнее. Фабрику всё равно нужно импортировать.

[Модуль для Nuxt](../frameworks/nuxt.md) включает эту опцию сам.

## `transformLegacyDomainMethods`

По умолчанию плагин узнаёт домен только в файле, где он создан: `const app = createDomain()`, затем `app.createStore(0)`. Включите опцию, если домены импортируются из других файлов. Тогда любой `something.createStore()` считается вызовом домена.
