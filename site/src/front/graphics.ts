/** Names that browsers give to 3D worked out by the processor, without a graphics card. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
export const isSoftware = (name: string): boolean => SOFTWARE.test(name);

export interface Graphics { context: WebGL2RenderingContext; weak: boolean }

/** Gets a canvas ready for 3D, or null when the device has none. */
export function graphicsFor(canvas: HTMLCanvasElement): Graphics | null {
  // Whether edges are smoothed has to be said before anything can be asked, so ask on a canvas nobody sees.
  const trial = document.createElement('canvas').getContext('webgl2');
  if (!trial) return null;
  const info = trial.getExtension('WEBGL_debug_renderer_info');
  const weak = isSoftware(String(trial.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : trial.RENDERER)));
  trial.getExtension('WEBGL_lose_context')?.loseContext();
  // Without a graphics card, smoothing the edges takes longer than everything else together.
  const context = canvas.getContext('webgl2', { antialias: !weak, alpha: true, powerPreference: 'high-performance' });
  return context && { context, weak };
}
