'use strict';

(() => {
  const section = document.querySelector('#saree-edit');
  if (!section) return;
  const tabList = section.querySelector('.saree-dock');
  const tabs = [...tabList.querySelectorAll('a.saree-tab')];
  const film = section.querySelector('.saree-film');
  const panels = tabs.map(tab => {
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    return {
      panel,
      frames: [...panel.querySelectorAll('[data-frame]')],
      buttons: [...panel.querySelectorAll('[data-chapter]')],
      notes: [...panel.querySelectorAll('.film-note')],
      active: -1,
      position: 0
    };
  });
  let selected = 0;
  let filmFrame = 0;
  let top = 0;
  const scrollMotion = matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 550px)');
  const storeHeader = document.querySelector('.header');
  const announcement = document.querySelector('.announcement');

  function paintFilm(position) {
    const entry = panels[selected];
    const chapter = Math.round(position);
    entry.position = position;
    for (const [index, card] of entry.frames.entries()) {
      const offset = index - position;
      const distance = Math.abs(offset);
      card.style.setProperty('--film-x', `${offset * 69}%`);
      card.style.setProperty('--film-z', `${-165 * distance}px`);
      card.style.setProperty('--film-yaw', `${-32 * offset}deg`);
      card.style.setProperty('--card-opacity', Math.max(0, 1 - .37 * distance));
      card.style.setProperty('--card-visibility', distance < 1.65 ? 'visible' : 'hidden');
      card.style.setProperty('--card-order', Math.round(100 - 10 * distance));
    }
    if (entry.active === chapter) return;
    entry.active = chapter;
    entry.frames.forEach((card, index) => card.setAttribute('aria-hidden', String(index !== chapter)));
    entry.buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === chapter)));
    entry.notes.forEach((note, index) => note.setAttribute('aria-hidden', String(index !== chapter)));
  }

  function filmBounds() {
    return {
      start: film.getBoundingClientRect().top - top,
      travel: Math.max(1, film.offsetHeight - panels[selected].panel.offsetHeight)
    };
  }

  function syncFilm() {
    filmFrame = 0;
    if (!scrollMotion.matches || !film.getClientRects().length) return;
    const { start, travel } = filmBounds();
    const progress = Math.max(0, Math.min(1, -start / travel));
    const position = progress * (panels[selected].frames.length - 1);
    if (Math.abs(panels[selected].position - position) > .002) paintFilm(position);
  }

  function scheduleFilm() {
    if (!filmFrame && scrollMotion.matches) filmFrame = requestAnimationFrame(syncFilm);
  }

  function updateFilmMode() {
    const scrolls = scrollMotion.matches;
    film.classList.toggle('is-scroll-film', scrolls);
    top = storeHeader.offsetHeight + announcement.offsetHeight;
    film.style.setProperty('--film-top', `${top}px`);
    if (scrolls) scheduleFilm();
    else paintFilm(Math.round(panels[selected].position));
  }

  const viewport = new ResizeObserver(updateFilmMode);
  viewport.observe(storeHeader);
  viewport.observe(announcement);
  window.addEventListener('scroll', scheduleFilm, { passive: true });
  window.addEventListener('resize', updateFilmMode, { passive: true });
  window.addEventListener('hashchange', updateFilmMode);
  scrollMotion.addEventListener('change', updateFilmMode);
  paintFilm(0);
  updateFilmMode();

  function select(index, focus = false) {
    if (index !== selected) {
      tabs[selected].removeAttribute('data-featured');
      panels[selected].panel.hidden = true;
      selected = index;
      tabs[selected].setAttribute('data-featured', '');
      const { panel } = panels[selected];
      panel.hidden = false;
      section.dataset.material = panel.dataset.world;
      paintFilm(0);
      updateFilmMode();
      if (scrollMotion.matches) {
        const { start } = filmBounds();
        if (start < 0) window.scrollTo({ top: window.scrollY + start, behavior: 'instant' });
      }
    }
    if (focus) tabs[selected].focus();
  }

  tabs.forEach((tab, index) => {
    // Preview the weave in the scrolling gallery. Follow the actual link on click or Enter.
    tab.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') select(index);
    });
    tab.addEventListener('focus', () => select(index));
    tab.addEventListener('click', () => select(index));
  });

  tabList.addEventListener('keydown', event => {
    const edges = { Home: 0, End: tabs.length - 1 };
    const steps = { ArrowLeft: -1, ArrowRight: 1 };
    if (Object.hasOwn(edges, event.key)) {
      event.preventDefault();
      select(edges[event.key], true);
    } else if (Object.hasOwn(steps, event.key)) {
      event.preventDefault();
      select((selected + steps[event.key] + tabs.length) % tabs.length, true);
    }
  });

  film.addEventListener('click', event => {
    const button = event.target.closest('[data-chapter]');
    if (!button || !panels[selected].panel.contains(button)) return;
    const chapter = Number(button.dataset.chapter);
    if (!scrollMotion.matches) {
      paintFilm(chapter);
      return;
    }
    const { start, travel } = filmBounds();
    const index = chapter / (panels[selected].frames.length - 1);
    const target = Math.round(window.scrollY + start + travel * index);
    window.scrollTo({ top: target, behavior: 'smooth' });
  });
})();
