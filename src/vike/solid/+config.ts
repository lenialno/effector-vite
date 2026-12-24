import type { Config } from 'vike/types'
/** for the types of the settings of vike-solid */
import type {} from 'vike-solid/config'
import '../types'

const config = {
  /** Vike wants it to be equal to the name in the nearest package.json */
  name: '@lenialno/effector-vite/vike/solid',
  require: { vike: '>=0.5.0', 'vike-solid': '>=0.8.0' },
  passToClient: ['_effectorValues'],
  onCreatePageContext:
    'import:@lenialno/effector-vite/__internal/vike/onCreatePageContext:onCreatePageContext',
  Wrapper:
    'import:@lenialno/effector-vite/__internal/vike/solid/Wrapper:Wrapper',
  /** the type in vike-solid 0.8.11 has no import string, the code takes it */
  onAfterRenderClient:
    'import:@lenialno/effector-vite/__internal/vike/client:onAfterRenderClient' as unknown as () => void,
} satisfies Config

export default config
