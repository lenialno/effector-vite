import type { Config } from 'vike/types'
/** for the types of the settings of vike-vue */
import type {} from 'vike-vue/config'
import '../types'

const config = {
  /** Vike wants it to be equal to the name in the nearest package.json */
  name: '@lenialno/effector-vite/vike/vue',
  require: { vike: '>=0.5.0', 'vike-vue': '>=0.9.0' },
  passToClient: ['_effectorValues'],
  onCreatePageContext:
    'import:@lenialno/effector-vite/__internal/vike/onCreatePageContext:onCreatePageContext',
  onCreateApp:
    'import:@lenialno/effector-vite/__internal/vike/vue/onCreateApp:onCreateApp',
  onBeforeRenderClient:
    'import:@lenialno/effector-vite/__internal/vike/vue/onBeforeRenderClient:onBeforeRenderClient',
  /** the type before vike-vue 0.9.6 has no import string, the code takes it */
  onAfterRenderClient:
    'import:@lenialno/effector-vite/__internal/vike/client:onAfterRenderClient' as unknown as () => void,
} satisfies Config

export default config
