import type { Scope } from 'effector'
import type { ServerValues } from '../scope/values'

declare global {
  namespace Vike {
    interface PageContext {
      /**
       * On the server it is a new scope for each request. In the browser it is
       * one scope for all pages.
       */
      effectorScope: Scope
      _effectorValues?: ServerValues
    }
  }
}
