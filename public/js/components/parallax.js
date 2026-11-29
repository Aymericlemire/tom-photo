// Calcule et initialise les effets de parallaxe des medias.
export function parallaxOffset(top, height, viewportHeight, depth = 0.12) {
  if (height <= 0 || viewportHeight <= 0) return 0;
  const progress = (viewportHeight / 2 - (top + height / 2)) / ((viewportHeight + height) / 2);
  return Math.max(-1, Math.min(1, progress)) * height * depth;
}

export function setupParallax(root) {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const visible = new Set();
  let elements = [];
  let frame = 0;
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    schedule();
  }, { rootMargin: '100px 0px' }) : null;

  function update() {
    frame = 0;
    if (preference.matches) return;
    const offsets = [...visible].map((element) => {
      const rect = element.getBoundingClientRect();
      const depth = element.dataset.parallaxDepth === 'immersive' ? 0.42 : 0.12;
      return [element, parallaxOffset(rect.top, rect.height, window.innerHeight, depth)];
    });
    for (const [element, offset] of offsets) {
      element.querySelector('[data-parallax-media]').style.setProperty('--parallax-offset', `${offset.toFixed(2)}px`);
    }
  }

  function schedule() {
    if (!preference.matches && !frame) frame = requestAnimationFrame(update);
  }

  function refresh() {
    if (observer) observer.disconnect();
    visible.clear();
    elements = [...root.querySelectorAll('[data-parallax]')];
    for (const element of elements) {
      if (observer) observer.observe(element);
      else visible.add(element);
    }
    schedule();
  }

  function applyPreference() {
    root.classList.toggle('parallax-active', !preference.matches);
    if (preference.matches) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      for (const element of elements) {
        element.querySelector('[data-parallax-media]').style.removeProperty('--parallax-offset');
      }
    } else {
      schedule();
    }
  }

  preference.addEventListener('change', applyPreference);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  refresh();
  applyPreference();
  return { refresh };
}
