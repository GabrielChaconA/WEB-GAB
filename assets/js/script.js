/**
 * Gabriel Chacón — Portfolio
 * Header, navegación, aparición al hacer scroll, carruseles de capturas,
 * visor ampliado y botones de copiar.
 */

document.documentElement.classList.add('js');

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad2 = (n) => String(n).padStart(2, '0');

document.addEventListener('DOMContentLoaded', () => {
    initScrollPosition();
    initHeader();
    initMobileNav();
    initActiveNav();
    initReveal();
    document.querySelectorAll('[data-carousel]').forEach(initCarousel);
    document.querySelectorAll('[data-reel]').forEach(initReel);
    document.querySelectorAll('[data-work-tabs]').forEach(initWorkTabs);
    initCopyButtons();
});

/* ---- Carrusel de proyectos (automático) --------------------------------- */
/**
 * Proyectos a todo el ancho que rotan solos cada `data-interval` ms.
 * Las diapositivas vecinas asoman recortadas; el bucle es infinito gracias a
 * clones en ambos extremos.
 */
function initReel(root) {
    const viewport = root.querySelector('.reel__viewport');
    const track = root.querySelector('.reel__track');
    const originals = [...track.children];
    const total = originals.length;
    if (total < 2) return;

    const interval = Number(root.dataset.interval) || 20000;

    // Clones para el bucle infinito (2 por lado cubren el asomo de ambos bordes)
    const CLONES = 2;
    const makeClone = (slide) => {
        const clone = slide.cloneNode(true);
        clone.classList.add('is-clone');
        clone.setAttribute('aria-hidden', 'true');
        clone.inert = true;
        clone.querySelectorAll('img').forEach((img) => img.removeAttribute('loading'));
        return clone;
    };
    track.prepend(...originals.slice(-CLONES).map(makeClone));
    track.append(...originals.slice(0, CLONES).map(makeClone));
    const slides = [...track.children];

    let pos = CLONES;
    const realIndex = (p) => (((p - CLONES) % total) + total) % total;

    const offsetFor = (p) => {
        const slide = slides[p];
        return slide.offsetLeft - (viewport.clientWidth - slide.offsetWidth) / 2;
    };

    const render = (animate) => {
        if (!animate) root.classList.add('is-jumping');
        track.style.transform = `translateX(${-offsetFor(pos)}px)`;
        slides.forEach((slide, i) => slide.classList.toggle('is-active', i === pos));
        if (!animate) {
            void track.offsetWidth; // aplica sin transición antes de reactivarlas
            root.classList.remove('is-jumping');
        }
    };

    const syncState = () => {
        const index = realIndex(pos);
        originals.forEach((slide, i) => {
            const active = i === index;
            slide.inert = !active;
            slide.setAttribute('aria-hidden', String(!active));
        });
    };

    // Rotación automática cada `interval` ms (pausa en hover, foco, fuera de vista o pestaña oculta)
    const reasons = new Set();
    let timerId = null;
    let remaining = interval;
    let startedAt = 0;

    const clearTimer = () => {
        if (timerId !== null) {
            clearTimeout(timerId);
            timerId = null;
        }
    };

    const scheduleNext = () => {
        clearTimer();
        if (prefersReducedMotion || reasons.size > 0) return;
        startedAt = performance.now();
        timerId = setTimeout(() => {
            timerId = null;
            remaining = interval;
            next();
        }, remaining);
    };

    const resetTimer = () => {
        remaining = interval;
        scheduleNext();
    };

    const setPaused = (reason, on) => {
        const wasPaused = reasons.size > 0;
        if (on) reasons.add(reason); else reasons.delete(reason);
        const isPaused = reasons.size > 0;
        root.classList.toggle('is-paused', isPaused);

        if (isPaused && !wasPaused && timerId !== null) {
            remaining = Math.max(0, remaining - (performance.now() - startedAt));
            clearTimer();
        } else if (!isPaused && wasPaused) {
            scheduleNext();
        }
    };

    // Si estamos sobre un clon (clics rápidos), salta a la real equivalente
    const normalize = () => {
        if (pos < CLONES || pos >= CLONES + total) {
            pos = CLONES + realIndex(pos);
            render(false);
        }
    };

    const goTo = (target) => {
        normalize();
        pos = target;
        render(true);
        syncState();
        resetTimer();
    };

    const next = () => { normalize(); goTo(pos + 1); };
    const prev = () => { normalize(); goTo(pos - 1); };

    track.addEventListener('transitionend', (event) => {
        if (event.target !== track || event.propertyName !== 'transform') return;
        normalize();
    });

    root.querySelector('[data-reel-next]')?.addEventListener('click', next);
    root.querySelector('[data-reel-prev]')?.addEventListener('click', prev);

    root.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowRight') { event.preventDefault(); next(); }
        if (event.key === 'ArrowLeft') { event.preventDefault(); prev(); }
    });

    // Swipe táctil
    let startX = null;
    let startY = null;
    viewport.addEventListener('touchstart', (event) => {
        startX = event.touches[0].clientX;
        startY = event.touches[0].clientY;
    }, { passive: true });
    viewport.addEventListener('touchend', (event) => {
        if (startX === null) return;
        const dx = event.changedTouches[0].clientX - startX;
        const dy = event.changedTouches[0].clientY - startY;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) (dx < 0 ? next : prev)();
        startX = null;
    }, { passive: true });

    if (!prefersReducedMotion) {
        viewport.addEventListener('pointerenter', (event) => {
            if (event.pointerType === 'mouse') setPaused('hover', true);
        });
        viewport.addEventListener('pointerleave', (event) => {
            if (event.pointerType === 'mouse') setPaused('hover', false);
        });
        root.addEventListener('focusin', (event) => {
            // Solo navegación con teclado; un clic en las flechas no debe congelar la rotación
            if (event.target.matches(':focus-visible')) setPaused('focus', true);
        });
        root.addEventListener('focusout', (event) => {
            if (!root.contains(event.relatedTarget)) setPaused('focus', false);
        });
        document.addEventListener('visibilitychange', () => setPaused('hidden', document.hidden));
        if ('IntersectionObserver' in window) {
            reasons.add('offscreen');
            new IntersectionObserver(([entry]) => setPaused('offscreen', !entry.isIntersecting), { threshold: 0.25 })
                .observe(root);
        } else {
            scheduleNext();
        }
    }

    // Recentrar al cambiar el ancho o al volver a mostrar la pestaña
    if ('ResizeObserver' in window) new ResizeObserver(() => render(false)).observe(viewport);
    else window.addEventListener('resize', () => render(false));
    root.addEventListener('reel:refresh', () => render(false));

    render(false);
    syncState();
}

/* ---- Pestañas de Proyectos / Investigación ------------------------------ */
function initWorkTabs(section) {
    const tabs = [...section.querySelectorAll('[data-work-tab]')];
    const panels = [...section.querySelectorAll('[data-work-panel]')];
    if (!tabs.length || !panels.length) return;

    const activate = (name, focusTab = false) => {
        tabs.forEach((tab) => {
            const active = tab.dataset.workTab === name;
            tab.classList.toggle('is-active', active);
            tab.setAttribute('aria-selected', String(active));
            tab.tabIndex = active ? 0 : -1;
            if (active && focusTab) tab.focus();
        });
        panels.forEach((panel) => {
            const active = panel.dataset.workPanel === name;
            panel.hidden = !active;
            if (active) {
                panel.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-visible'));
                panel.querySelectorAll('[data-reel]').forEach((reel) => {
                    requestAnimationFrame(() => reel.dispatchEvent(new Event('reel:refresh')));
                });
            }
        });
    };

    tabs.forEach((tab, index) => {
        tab.addEventListener('click', () => activate(tab.dataset.workTab));
        tab.addEventListener('keydown', (event) => {
            if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                event.preventDefault();
                const dir = event.key === 'ArrowRight' ? 1 : -1;
                const nextTab = tabs[(index + dir + tabs.length) % tabs.length];
                activate(nextTab.dataset.workTab, true);
            }
        });
    });

    if (window.location.hash === '#research') {
        activate('research');
        section.scrollIntoView();
    }
}

/**
 * Al recargar sin ancla, la página vuelve arriba. Si la URL trae un ancla
 * (p. ej. index.html#projects desde un caso de estudio) se respeta.
 */
function initScrollPosition() {
    if (!('scrollRestoration' in history)) return;
    if (window.location.hash) return;
    history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
}

/* ---- Header ------------------------------------------------------------- */
function initHeader() {
    const header = document.getElementById('header');
    if (!header) return;

    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
}

function initMobileNav() {
    const header = document.getElementById('header');
    const toggle = document.querySelector('.nav-toggle');
    if (!header || !toggle) return;

    const setOpen = (open) => {
        header.classList.toggle('is-menu-open', open);
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
        document.documentElement.classList.toggle('is-locked', open);
    };

    toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));

    header.querySelectorAll('.site-nav a').forEach((link) => {
        link.addEventListener('click', () => setOpen(false));
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && header.classList.contains('is-menu-open')) {
            setOpen(false);
            toggle.focus();
        }
    });

    window.matchMedia('(min-width: 1081px)').addEventListener('change', (mq) => {
        if (mq.matches) setOpen(false);
    });
}

/** Marca en el menú la sección visible. */
function initActiveNav() {
    const links = [...document.querySelectorAll('.site-nav__link[href^="#"]')];
    if (!links.length || !('IntersectionObserver' in window)) return;

    const byId = new Map(links.map((link) => [link.getAttribute('href').slice(1), link]));
    const sections = [...byId.keys()].map((id) => document.getElementById(id)).filter(Boolean);

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            links.forEach((link) => link.removeAttribute('aria-current'));
            byId.get(entry.target.id)?.setAttribute('aria-current', 'true');
        });
    }, { rootMargin: '-45% 0px -50% 0px' });

    sections.forEach((section) => observer.observe(section));
}

/* ---- Aparición al hacer scroll ------------------------------------------ */
function initReveal() {
    const items = document.querySelectorAll('[data-reveal]');
    if (!('IntersectionObserver' in window)) {
        items.forEach((item) => item.classList.add('is-visible'));
        return;
    }

    const observer = new IntersectionObserver((entries, obs) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
        });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

    items.forEach((item) => observer.observe(item));
}

/* ---- Carrusel ----------------------------------------------------------- */
/**
 * Estructura esperada:
 *   [data-carousel]
 *     .carousel__track > .carousel__slide[data-caption] (img o contenido HTML)
 *     [data-carousel-prev] / [data-carousel-next]
 *     .carousel__count, .carousel__caption, .carousel__progress (opcionales)
 * La pista usa scroll-snap, así que el deslizamiento táctil es nativo.
 */
function initCarousel(root) {
    const track = root.querySelector('.carousel__track');
    if (!track) return;

    const slides = [...track.children];
    const total = slides.length;
    const prevBtn = root.querySelector('[data-carousel-prev]');
    const nextBtn = root.querySelector('[data-carousel-next]');
    const countEl = root.querySelector('.carousel__count');
    const captionEl = root.querySelector('.carousel__caption');
    const progressEl = root.querySelector('.carousel__progress');

    if (total < 2) {
        root.classList.add('is-single');
        if (countEl) countEl.textContent = total ? '01 / 01' : '';
        if (captionEl && total) captionEl.textContent = slides[0].dataset.caption || '';
        bindLightbox(slides, 0);
        return;
    }

    // Indicador de progreso: segmentos clicables o una barra si hay muchas imágenes.
    let segments = [];
    let bar = null;
    if (progressEl) {
        if (total <= 14) {
            segments = slides.map((_, i) => {
                const seg = document.createElement('button');
                seg.type = 'button';
                seg.className = 'carousel__seg';
                seg.setAttribute('aria-label', `Show image ${i + 1} of ${total}`);
                seg.addEventListener('click', () => goTo(i));
                progressEl.append(seg);
                return seg;
            });
        } else {
            progressEl.classList.add('is-bar');
            progressEl.setAttribute('aria-hidden', 'true');
            bar = document.createElement('span');
            progressEl.append(bar);
        }
    }

    const step = () => slides[1].offsetLeft - slides[0].offsetLeft || track.clientWidth;
    const perView = () => Math.max(1, Math.round((track.clientWidth + 1) / step()));
    let current = 0;

    const update = () => {
        const s = step();
        const pv = perView();
        const lastStart = Math.max(0, total - pv);
        const atEnd = track.scrollLeft >= track.scrollWidth - track.clientWidth - 2;
        let index = atEnd ? lastStart : Math.round(track.scrollLeft / s);
        index = Math.min(Math.max(index, 0), lastStart);
        current = index;

        if (countEl) {
            countEl.textContent = pv > 1
                ? `${pad2(index + 1)}–${pad2(Math.min(total, index + pv))} / ${pad2(total)}`
                : `${pad2(index + 1)} / ${pad2(total)}`;
        }
        if (captionEl && pv === 1) {
            captionEl.innerHTML = '';
            const num = document.createElement('b');
            num.textContent = pad2(index + 1);
            captionEl.append(num, slides[index].dataset.caption || '');
        }
        segments.forEach((seg, i) => {
            seg.classList.toggle('is-active', i >= index && i < index + pv);
            if (i === index) seg.setAttribute('aria-current', 'true');
            else seg.removeAttribute('aria-current');
        });
        if (bar) bar.style.transform = `scaleX(${(index + pv) / total})`;
        slides.forEach((slide, i) => slide.setAttribute('aria-hidden', String(i < index || i >= index + pv)));
    };

    const goTo = (index) => {
        const lastStart = Math.max(0, total - perView());
        if (index > lastStart) index = 0;
        if (index < 0) index = lastStart;
        track.scrollTo({ left: index * step(), behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    };

    prevBtn?.addEventListener('click', () => goTo(current - 1));
    nextBtn?.addEventListener('click', () => goTo(current + 1));

    track.setAttribute('tabindex', '0');
    track.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowRight') { event.preventDefault(); goTo(current + 1); }
        if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(current - 1); }
    });

    let ticking = false;
    track.addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => { update(); ticking = false; });
    }, { passive: true });
    window.addEventListener('resize', update);

    bindLightbox(slides);
    update();
}

/* ---- Visor ampliado ----------------------------------------------------- */
let lightbox = null;

function bindLightbox(slides) {
    const items = slides
        .map((slide) => ({ img: slide.querySelector('img'), caption: slide.dataset.caption || '' }))
        .filter((item) => item.img);

    items.forEach((item, i) => {
        item.img.addEventListener('click', () => openLightbox(items, i));
    });
}

function getLightbox() {
    if (lightbox) return lightbox;
    if (typeof HTMLDialogElement === 'undefined') return null;

    const dialog = document.createElement('dialog');
    dialog.className = 'lightbox';
    dialog.setAttribute('aria-label', 'Image viewer');
    dialog.innerHTML = `
        <div class="lightbox__bar">
            <span class="label lightbox__count"></span>
            <p class="lightbox__caption"></p>
            <button type="button" class="lightbox__close" data-lb-close aria-label="Close viewer"><span class="i i--close"></span></button>
        </div>
        <div class="lightbox__stage">
            <img alt="">
            <button type="button" class="carousel__nav carousel__nav--prev" data-lb-prev aria-label="Previous image"><span class="i i--arrow-l"></span></button>
            <button type="button" class="carousel__nav carousel__nav--next" data-lb-next aria-label="Next image"><span class="i i--arrow-r"></span></button>
        </div>`;
    document.body.append(dialog);

    const state = { items: [], index: 0 };
    const img = dialog.querySelector('img');
    const countEl = dialog.querySelector('.lightbox__count');
    const captionEl = dialog.querySelector('.lightbox__caption');
    const prev = dialog.querySelector('[data-lb-prev]');
    const next = dialog.querySelector('[data-lb-next]');

    const render = () => {
        const item = state.items[state.index];
        img.src = item.img.currentSrc || item.img.src;
        img.alt = item.img.alt;
        countEl.textContent = `${pad2(state.index + 1)} / ${pad2(state.items.length)}`;
        captionEl.textContent = item.caption || item.img.alt;
        const multiple = state.items.length > 1;
        prev.hidden = !multiple;
        next.hidden = !multiple;
    };

    const move = (delta) => {
        const n = state.items.length;
        state.index = (state.index + delta + n) % n;
        render();
    };

    prev.addEventListener('click', () => move(-1));
    next.addEventListener('click', () => move(1));
    dialog.querySelector('[data-lb-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowRight') move(1);
        if (event.key === 'ArrowLeft') move(-1);
    });

    lightbox = {
        open(items, index) {
            state.items = items;
            state.index = index;
            render();
            dialog.showModal();
        },
    };
    return lightbox;
}

function openLightbox(items, index) {
    const lb = getLightbox();
    if (lb) lb.open(items, index);
    else window.open(items[index].img.src, '_blank', 'noopener');
}

/* ---- Copiar al portapapeles --------------------------------------------- */
function flashCopied(button, label) {
    button.classList.add('is-copied');
    const original = button.dataset.label || button.innerHTML;
    button.dataset.label = original;
    if (label) button.textContent = label;
    setTimeout(() => {
        button.classList.remove('is-copied');
        if (label) button.innerHTML = original;
    }, 1600);
}

function initCopyButtons() {
    document.querySelectorAll('[data-copy]').forEach((button) => {
        button.addEventListener('click', () => {
            navigator.clipboard?.writeText(button.dataset.copy).then(() => flashCopied(button));
        });
    });
}

/** Usado por los bloques de comandos de las páginas de caso (onclick). */
function copyCommand(elementId, buttonId) {
    const source = document.getElementById(elementId);
    const button = document.getElementById(buttonId);
    if (!source || !button || !navigator.clipboard) return;
    navigator.clipboard.writeText(source.innerText.trim())
        .then(() => flashCopied(button, 'Copied'))
        .catch((err) => console.error('Error copying text:', err));
}
