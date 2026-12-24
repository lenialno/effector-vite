/**
 * The app may have been created by a page without this extension, if only a part
 * of the pages extends it. The hook also puts the values from the server into the
 * scope before the render.
 */
export { installScope as onBeforeRenderClient } from './installScope'
