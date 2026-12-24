import type { Config } from 'vike/types'
/** for the types of the settings of vike-react */
import type {} from 'vike-react/config'
import '../types'

const config = {
  /** Vike wants it to be equal to the name in the nearest package.json */
  name: '@lenialno/effector-vite/vike/react',
  require: { vike: '>=0.5.0', 'vike-react': '>=0.6.0' },
  passToClient: ['_effectorValues'],
  /**
   * With `stream: true` Vike sends pageContext after the first part of HTML, and
   * stores changed under a later <Suspense> would be lost. At the end of HTML
   * all of them are known. A page may set it back to `null`, if its stores do
   * not change during the render and it needs progressive hydration.
   */
  injectScriptsAt: 'HTML_END',
  onCreatePageContext:
    'import:@lenialno/effector-vite/__internal/vike/onCreatePageContext:onCreatePageContext',
  Wrapper:
    'import:@lenialno/effector-vite/__internal/vike/react/Wrapper:Wrapper',
  onAfterRenderHtml:
    'import:@lenialno/effector-vite/__internal/vike/react/onAfterRenderHtml:onAfterRenderHtml',
  onBeforeRenderClient:
    'import:@lenialno/effector-vite/__internal/vike/client:onBeforeRenderClient',
  onAfterRenderClient:
    'import:@lenialno/effector-vite/__internal/vike/client:onAfterRenderClient',
} satisfies Config

export default config
