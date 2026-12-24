import { fork, launch } from 'effector'
import { createClientScope } from '../scope/clientScope'

export const { getClientScope, notifyComponents } = createClientScope({
  fork,
  launch,
})
