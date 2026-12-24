/**
 * Configs from the docs with the types of the build. TypeScript takes the type
 * of a setting from the framework that it reads first, and types of the build
 * depended on that. `npm run lint:package` runs it after `npm run build`.
 */
import type { Config } from 'vike/types'
import vikeReact from 'vike-react/config'
import vikeVue from 'vike-vue/config'
import vikeSolid from 'vike-solid/config'
import effectorReact from '@lenialno/effector-vite/vike/react/config'
import effectorVue from '@lenialno/effector-vite/vike/vue/config'
import effectorSolid from '@lenialno/effector-vite/vike/solid/config'

export const react = { extends: [vikeReact, effectorReact] } satisfies Config
export const vue = { extends: [vikeVue, effectorVue] } satisfies Config
export const solid = { extends: [vikeSolid, effectorSolid] } satisfies Config
