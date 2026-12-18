'use strict';

(() => {
  const section = document.querySelector('.atelier-entry');
  const photo = section.querySelector('.atelier-feature-image');
  const cue = section.querySelector('[data-atelier-jump]');
  const lookbook = document.querySelector('#saree-edit');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const rail = document.querySelector('#atelier-rail');
  const buttons = [...document.querySelectorAll('[data-rail-step]')];

  section.addEventListener('click', event => {
    const button = event.target.closest('[data-feature-view]');
    if (!button || button.getAttribute('aria-pressed') === 'true') return;
    section.querySelectorAll('[data-feature-view]').forEach(view => {
      view.setAttribute('aria-pressed', String(view === button));
    });
    photo.querySelectorAll('[data-atelier-photo]').forEach(image => {
      const current = image.dataset.atelierPhoto === button.dataset.featureView;
      image.classList.toggle('is-current', current);
      image.setAttribute('aria-hidden', String(!current));
    });
  });

  cue.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    lookbook.focus({ preventScroll: true });
    lookbook.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  });

  function updateRailControls() {
    buttons[0].disabled = rail.scrollLeft <= 1;
    buttons[1].disabled = Math.ceil(rail.scrollLeft + rail.clientWidth) >= rail.scrollWidth - 1;
  }

  buttons.forEach(button => button.addEventListener('click', () => {
    const item = rail.firstElementChild;
    const step = item.nextElementSibling.offsetLeft - item.offsetLeft;
    rail.scrollBy({
      left: step * Number(button.dataset.railStep),
      behavior: reducedMotion.matches ? 'instant' : 'smooth'
    });
  }));

  rail.addEventListener('scroll', updateRailControls, { passive: true });
  const railSize = new ResizeObserver(updateRailControls);
  railSize.observe(rail);
  updateRailControls();
})();
