// A soft darkening towards the screen's corners that draws the eye to the
// middle of the view, like an old photograph. Done as a CSS layer over the
// canvas, so it costs the GPU nothing on any quality tier.

export function addVignette(container: HTMLElement): () => void {
  const vignette = document.createElement('div');
  vignette.setAttribute('aria-hidden', 'true');
  Object.assign(vignette.style, {
    position: 'absolute',
    inset: '0',
    pointerEvents: 'none',
    background: 'radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(40,28,12,0.28) 100%)',
  });
  if (getComputedStyle(container).position === 'static') {
    container.style.position = 'relative';
  }
  container.appendChild(vignette);
  return () => vignette.remove();
}
