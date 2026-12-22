/*!
 * Menting – main.js
 * Geladen in Webflow via jsDelivr: https://cdn.jsdelivr.net/gh/dondrs/menting@main/dist/main.js
 * Vereist GSAP (wordt vóór dit bestand geladen in de site-footer). Zonder GSAP werkt het menu nog, maar zonder animatie.
 * De scroll-bloem leest de Lottie-JSON zelf en tekent de frames op een canvas (geen lottie-web nodig).
 * Smooth scroll via Lenis (in de site-footer vóór dit bestand geladen); zonder Lenis werkt alles met native scroll.
 * Parallax-lagen via [data-parallax="<snelheid>"].
 * Fotogalerij met thumbnails via [data-slideshow] (GSAP Observer in de site-footer).
 * Paginaovergangen via Barba.js met de shutter uit de navbar (Barba + GSAP CustomEase in de site-footer).
 */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
   * Shutter + full page menu
   * Markup (Webflow component "Navbar"):
   *   [data-navbar]                       header
   *     [data-menu-toggle]                menuknop (link met role="button")
   *     [data-transition-wrap]            vast, over de hele viewport
   *       [data-transition-panel]         kolom (opacity 0 in rust)
   *         [data-transition-shutter] ×10 horizontale lamellen
   *     [data-menu]                       full page menu
   * Shutter naar Osmo "Shutter Page Transition", gebruikt voor het menu én paginaovergangen (Barba).
   * Menu openen: shutter dicht, dan het menu (zelfde kleur, dus naadloos) en de links.
   * Menu sluiten: links weg, menu weg, shutter open.
   * Logo en menuknop worden licht zodra de bovenste lamel dicht is, en volgen de pagina weer
   * zodra die lamel weg is.
   * ------------------------------------------------------------------ */
  var EASE = 'expo.inOut';

  function initEase() {
    var gsap = window.gsap;
    if (!gsap) return;
    if (window.CustomEase) {
      gsap.registerPlugin(window.CustomEase);
      window.CustomEase.create('osmo', '0.625, 0.05, 0, 1');
      EASE = 'osmo';
    }
  }

  function initMenu(navbar) {
    var menu = navbar.querySelector('[data-menu]');
    var toggle = navbar.querySelector('[data-menu-toggle]');
    if (!menu || !toggle) return;

    var gsap = window.gsap;
    var root = document.documentElement;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var panel = navbar.querySelector('[data-transition-panel]');
    var shutters = panel ? Array.prototype.slice.call(panel.querySelectorAll('[data-transition-shutter]')) : [];
    var linkParts = menu.querySelectorAll('.menu__number, .menu__label');
    var footerParts = menu.querySelectorAll('.menu__credit, .menu__legal-item');
    var baan = menu.querySelector('.menu__baan');
    var logo = navbar.querySelector('.navbar__logo');
    var isOpen = false;
    var tl = null;

    // Timing (shutter naar Osmo "Shutter Page Transition"): duur per lamel + totale spreiding
    // Menu-inhoud start al terwijl de shutter de laatste lamellen dichttrekt (contentAt),
    // onderste eerst, zodat alles in één beweging binnenkomt.
    var T = { shutter: 0.5, shutterStagger: 0.3, contentAt: 0.62, links: 0.75, linkStagger: 0.04, out: 0.3 };
    var CLIP_HIDDEN_BELOW = 'inset(0% 0% 100% 0%)';
    var CLIP_OPEN_BOTTOM = 'polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)';
    var CLIP_FULL = 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)';
    var CLIP_OPEN_TOP = 'polygon(0% 0%, 100% 0%, 100% -2%, 0% -2%)';

    function showMenu(on) {
      menu.style.display = on ? 'flex' : 'none';
      if (gsap) gsap.set(menu, { autoAlpha: on ? 1 : 0 });
      // Achtergrond komt tijdens de animatie van de shutter; zonder animatie geldt de Webflow-kleur.
      if (!on) menu.style.backgroundColor = '';
    }

    function setA11y(open) {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Menu sluiten' : 'Menu openen');
      menu.setAttribute('aria-hidden', open ? 'false' : 'true');
      menu.inert = !open;
    }
    setA11y(false);
    showMenu(false);

    /* --- Logo/knop licht zolang er een donker paneel onder het logo ligt --- */
    function setDark(on) {
      var has = navbar.classList.contains('is-menu-open');
      if (on && !has) {
        navbar.classList.add('is-menu-open');
      } else if (!on && has) {
        // Direct naar de paginakleur, zonder de normale kleur-transitie (anders even een vlek).
        if (logo) {
          logo.style.transition = 'none';
          requestAnimationFrame(function () {
            requestAnimationFrame(function () { logo.style.transition = ''; });
          });
        }
        navbar.classList.remove('is-menu-open');
        document.dispatchEvent(new CustomEvent('menting:navbar-update'));
      }
    }

    /* --- Shutter ---
     * Dicht: lamellen groeien van onder naar boven dicht, onderste lamel eerst (stagger from: 'end').
     * Open: lamellen trekken naar boven weg, weer onderste eerst.
     * Het logo staat op de bovenste lamel: die sluit als laatste en opent als laatste,
     * dus het logo wordt licht/donker op het moment dat die lamel het logo raakt. */
    function cover() {
      if (!gsap || !shutters.length) { setDark(true); return gsap ? gsap.timeline() : null; }
      gsap.set(panel, { opacity: 1 });
      return gsap.timeline()
        .set(shutters, { scaleY: 1.02, yPercent: 50, clipPath: CLIP_OPEN_BOTTOM }, 0)
        .to(shutters, {
          duration: T.shutter,
          ease: 'power3.in',
          yPercent: 0,
          clipPath: CLIP_FULL,
          stagger: { amount: T.shutterStagger, from: 'end' }
        }, 0)
        .call(function () { setDark(true); }, null, T.shutterStagger + T.shutter * 0.6);
    }

    function reveal() {
      if (!gsap || !shutters.length) { setDark(false); return gsap ? gsap.timeline() : null; }
      return gsap.timeline({
        onComplete: function () {
          gsap.set(panel, { opacity: 0 });
          gsap.set(shutters, { clearProps: 'clipPath,transform' });
        }
      })
        .to(shutters, {
          duration: T.shutter * 1.5,
          ease: 'expo.out',
          clipPath: CLIP_OPEN_TOP,
          yPercent: -50,
          stagger: { amount: T.shutterStagger, from: 'end' },
          overwrite: 'auto'
        }, 0)
        .call(function () { setDark(false); }, null, T.shutterStagger + T.shutter * 0.15);
    }

    function setCovered() {
      if (gsap && shutters.length) {
        gsap.set(panel, { opacity: 1 });
        gsap.set(shutters, { scaleY: 1.02, yPercent: 0, clipPath: CLIP_FULL });
      }
      setDark(true);
    }

    function lock(on) {
      root.classList.toggle('is-menu-locked', on);
      if (lenis) { if (on) lenis.stop(); else lenis.start(); }
    }

    /* --- Menu --- */
    function open() {
      if (isOpen) return;
      isOpen = true;
      lock(true);
      setA11y(true);

      if (!gsap || reduce) {
        setCovered();
        showMenu(true);
        return;
      }
      if (tl) tl.kill();
      menu.style.display = 'flex';
      menu.style.backgroundColor = 'transparent'; // de shutter is de achtergrond
      gsap.set(menu, { autoAlpha: 0 });
      gsap.set(linkParts, { yPercent: 120, rotate: 0 });
      gsap.set(footerParts, { yPercent: 100, clipPath: CLIP_HIDDEN_BELOW });
      if (baan) gsap.set(baan, { clipPath: CLIP_OPEN_BOTTOM });

      tl = gsap.timeline()
        .add(cover(), 0)
        .set(menu, { autoAlpha: 1 }, T.contentAt)
        // Lichte baan schuift als extra lamel van onder dicht
        .to(baan || [], { clipPath: CLIP_FULL, duration: T.links, ease: 'expo.out' }, T.contentAt)
        // Links recht omhoog, onderste eerst (zelfde ritme als de shutter)
        .to(linkParts, { yPercent: 0, duration: T.links, stagger: { each: T.linkStagger, from: 'end' }, ease: 'expo.out' }, T.contentAt + 0.05)
        // Onderregel (credit, privacy) op dezelfde manier
        .to(footerParts, { yPercent: 0, clipPath: 'inset(0% 0% 0% 0%)', duration: T.links, stagger: { each: T.linkStagger, from: 'end' }, ease: 'expo.out' }, T.contentAt + 0.1);
    }

    // Menu-inhoud weg, menu weg; de shutter blijft dicht (keepCovered) of gaat open.
    function close(returnFocus, keepCovered) {
      if (!isOpen) return Promise.resolve();
      isOpen = false;
      setA11y(false);
      if (returnFocus !== false) toggle.focus({ preventScroll: true });
      if (!keepCovered) lock(false);

      if (!gsap || reduce) {
        showMenu(false);
        if (keepCovered) { setCovered(); return Promise.resolve(); }
        if (gsap) gsap.set(panel, { opacity: 0 });
        setDark(false);
        return Promise.resolve();
      }

      if (tl) tl.kill();
      setCovered(); // panelen staan (onzichtbaar) dicht achter het menu
      tl = gsap.timeline()
        .to(linkParts, { yPercent: -120, duration: T.out, stagger: 0.02, ease: 'power3.in' }, 0)
        .to(footerParts, { yPercent: -100, clipPath: 'inset(100% 0% 0% 0%)', duration: T.out, stagger: 0.02, ease: 'power3.in' }, 0)
        .to(baan || [], { clipPath: CLIP_OPEN_TOP, duration: T.out + 0.05, ease: 'power3.in' }, 0.05)
        .call(function () { showMenu(false); });
      if (!keepCovered) tl.add(reveal());
      return tl.then ? tl.then() : Promise.resolve();
    }

    toggle.addEventListener('click', function (event) {
      // De knop is een link naar "#menu": zonder stopPropagation ziet Lenis (anchors: true)
      // hem als anker en scrolt de pagina onder het menu naar boven (zichtbare sprong).
      event.preventDefault();
      event.stopPropagation();
      if (isOpen) close(); else open();
    });

    // De knop is een link met role="button": spatiebalk moet ook werken.
    toggle.addEventListener('keydown', function (event) {
      if (event.key === ' ' || event.key === 'Spacebar') {
        event.preventDefault();
        toggle.click();
      }
    });

    document.addEventListener('keydown', function (event) {
      if (!isOpen) return;

      if (event.key === 'Escape' || event.key === 'Esc') {
        event.preventDefault();
        close();
        return;
      }

      // Focus binnen menuknop + menu houden zolang het menu open is.
      if (event.key === 'Tab') {
        var focusables = [toggle].concat(Array.prototype.slice.call(
          menu.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')
        ));
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    // Klikken in het menu:
    // - link naar een andere pagina met Barba actief: de paginaovergang sluit het menu (zie initTransitions);
    // - link naar deze pagina / een anker / zonder Barba: menu gewoon sluiten;
    // - klik op een lege plek in het menu: menu sluiten.
    menu.addEventListener('click', function (event) {
      var link = event.target.closest('a[href]');
      if (!link) {
        close();
        return;
      }
      if (transitionsActive && isOtherPage(link)) return;
      close(false);
    });

    return {
      open: open,
      close: close,
      isOpen: function () { return isOpen; },
      cover: cover,
      reveal: reveal,
      setCovered: setCovered,
      lock: lock
    };
  }

  // Is dit een link naar een andere pagina op deze site (dus een Barba-overgang)?
  function isOtherPage(link) {
    if (link.target && link.target !== '_self') return false;
    if (link.hasAttribute('download') || link.closest('[data-barba-prevent]')) return false;
    var url;
    try { url = new URL(link.href, location.href); } catch (e) { return false; }
    if (url.origin !== location.origin) return false;
    return url.pathname !== location.pathname || url.search !== location.search;
  }

  /* ------------------------------------------------------------------
   * Logo-kleur op lichte/donkere achtergrond
   * Kijkt wat er onder het midden van het logo ligt:
   *   1. data-nav-theme="light" | "dark" op een sectie wint altijd;
   *   2. foto of video  -> donker (licht logo);
   *   3. anders de achtergrondkleur (helderheid).
   * Op een lichte achtergrond krijgt de navbar de class "is-on-light".
   * ------------------------------------------------------------------ */
  function initLogoTheme(navbar) {
    var logo = navbar.querySelector('.navbar__logo');
    if (!logo || !document.elementsFromPoint) return;

    var ticking = false;

    function parseColor(value) {
      var match = value && value.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      var parts = match[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    }

    function isLightColor(c) {
      // Relatieve helderheid (WCAG)
      var lin = [c.r, c.g, c.b].map(function (v) {
        v = v / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      return (0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]) > 0.4;
    }

    function backgroundIsLight(el) {
      var themed = el.closest('[data-nav-theme]');
      if (themed) return themed.getAttribute('data-nav-theme') === 'light';

      for (var node = el; node && node.nodeType === 1; node = node.parentElement) {
        var tag = node.tagName;
        if (tag === 'IMG' || tag === 'VIDEO' || tag === 'PICTURE' || tag === 'CANVAS') return false;

        var style = window.getComputedStyle(node);
        if (style.backgroundImage && style.backgroundImage.indexOf('url(') !== -1) return false;

        var color = parseColor(style.backgroundColor);
        if (color && color.a >= 0.5) return isLightColor(color);
      }
      return true; // standaard: witte pagina
    }

    function update() {
      ticking = false;
      if (navbar.classList.contains('is-menu-open')) return;

      var rect = logo.getBoundingClientRect();
      var x = rect.left + rect.width / 2;
      var y = rect.top + rect.height / 2;
      var stack = document.elementsFromPoint(x, y);
      var below = null;
      for (var i = 0; i < stack.length; i++) {
        if (!navbar.contains(stack[i])) { below = stack[i]; break; }
      }
      navbar.classList.toggle('is-on-light', below ? backgroundIsLight(below) : true);
    }

    function requestUpdate() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate);
    window.addEventListener('load', requestUpdate);
    document.addEventListener('menting:navbar-update', requestUpdate);
    update();

    return { update: requestUpdate };
  }

  /* ------------------------------------------------------------------
   * Paginaovergangen (Barba.js) met de shutter uit de navbar
   * Markup (per pagina in Webflow):
   *   <body data-barba="wrapper">
   *     Navbar-component (blijft staan tussen pagina's)
   *     <main data-barba="container" data-barba-namespace="…">  pagina-inhoud + footer
   * Vertrek: shutter dicht (of: staat het menu open, dan verdwijnt alleen de menu-inhoud
   *          en blijft de shutter dicht staan). Daarna wisselt de pagina erachter.
   * Aankomst: bovenaan de nieuwe pagina, Webflow opnieuw initialiseren, shutter open.
   * Niet via Barba: links naar dezelfde pagina/ankers, nieuwe tabbladen, downloads,
   * externe links en alles met [data-barba-prevent].
   * Barba en CustomEase worden in de site-footer vóór dit bestand geladen.
   * ------------------------------------------------------------------ */
  var transitionsActive = false;

  // Webflow na een paginawissel opnieuw laten koppelen (formulieren, interacties, sliders, …).
  function reinitWebflow(doc) {
    var pageId = doc && doc.documentElement.getAttribute('data-wf-page');
    if (pageId) document.documentElement.setAttribute('data-wf-page', pageId);
    var wf = window.Webflow;
    if (!wf) return;
    try {
      wf.destroy();
      wf.ready();
      var ix2 = wf.require && wf.require('ix2');
      if (ix2 && ix2.init) ix2.init();
    } catch (e) { /* geen Webflow-modules op deze pagina */ }
  }

  // "Huidige pagina"-classes (w--current, aria-current) in de navbar gelijkzetten.
  function syncNavCurrent(navbar, doc) {
    if (!doc) return;
    var next = doc.querySelectorAll('[data-navbar] [data-barba-update]');
    var current = navbar.querySelectorAll('[data-barba-update]');
    Array.prototype.forEach.call(current, function (el, i) {
      var src = next[i];
      if (!src) return;
      el.setAttribute('class', src.getAttribute('class') || '');
      var aria = src.getAttribute('aria-current');
      if (aria !== null) el.setAttribute('aria-current', aria);
      else el.removeAttribute('aria-current');
    });
  }

  function initTransitions(navbar, nav, menuApi) {
    var barba = window.barba;
    if (!barba || !window.gsap || !document.querySelector('[data-barba="container"]')) return;
    if (!menuApi.cover) return;
    transitionsActive = true;

    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    var nextDoc = null;

    barba.init({
      debug: false,
      timeout: 7000,
      preventRunning: true,
      prevent: function (data) {
        return !isOtherPage(data.el);
      },
      transitions: [{
        name: 'shutter',
        leave: function (data) {
          menuApi.lock(true);
          var current = data.current.container;
          var removeCurrent = function () { current.remove(); };
          if (menuApi.isOpen()) return menuApi.close(false, true).then(removeCurrent);
          // Huidige pagina schuift iets omhoog terwijl de lamellen dichtgaan; daarna weg.
          window.gsap.to(current, { y: '-15vh', ease: 'power3.in', duration: 0.75 });
          return menuApi.cover().then().then(removeCurrent);
        },
        beforeEnter: function (data) {
          nextDoc = new DOMParser().parseFromString(data.next.html, 'text/html');
          window.scrollTo(0, 0);
          if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
          syncNavCurrent(navbar, nextDoc);
          reinitWebflow(nextDoc);
          initBloemen();
          initParallax();
          initMosaic();
          initSlideshows();
          initShutterScroll();
          initDragScroll();
          initSliders();
          initFooterParallax();
          revealDelay = 0.75;
          initReveals();
          initToc();
        },
        enter: function (data) {
          if (lenis) lenis.resize();
          // Eerst meten, terwijl de nieuwe pagina nog op zijn eindplek staat: anders corrigeren
          // ScrollTrigger/parallax zich pas bij de eerste scroll (zichtbaar haperen in de hero).
          if (window.ScrollTrigger) window.ScrollTrigger.refresh();
          updateParallax();
          menuApi.lock(false);
          // Nieuwe pagina komt van iets lager omhoog terwijl de lamellen opengaan.
          window.gsap.from(data.next.container, {
            y: '20vh', ease: 'expo.out', duration: 0.8,
            clearProps: 'transform',
            onUpdate: requestParallax,
            onComplete: requestParallax
          });
          return menuApi.reveal().then();
        }
      }]
    });

    barba.hooks.after(function () {
      initExcludeCurrent();
      if (lenis) lenis.resize();
      nav.update();
      nextDoc = null;
    });
  }

  /* ------------------------------------------------------------------
   * Bloem op scroll (beeldreeks uit de Lottie-JSON, getekend op canvas)
   * Markup (homepage, sectie "Werken & Leren"):
   *   [data-bloem-section]                       de sectie
   *     [data-bloem-lottie="<url naar .json>"]   container voor de bloem
   * De JSON is een Lottie-export met per frame één afbeelding (data-URI). In plaats van
   * lottie-web (dat per frame tussen 200 svg-afbeeldingen wisselt en dan moet decoderen)
   * worden alle frames vooraf op de achtergrond gedecodeerd en per scrollframe met één
   * drawImage op een canvas gezet. Dat houdt het scrollen (ook met Lenis) vloeiend.
   * De bloem gaat open zodra de container onderin beeld komt en is helemaal open
   * als de onderkant van de sectie de onderkant van het scherm raakt.
   * Terugscrollen = de bloem gaat weer dicht (frame volgt de scrollpositie).
   * De JSON (~11 MB) wordt pas geladen als de bloem in de buurt komt.
   * Bij prefers-reduced-motion staat de bloem direct open, zonder scroll-koppeling.
   * ------------------------------------------------------------------ */
  var bloemen = [];

  // Frames in afspeelvolgorde: de beeldlagen gesorteerd op hun startframe (ip).
  function bloemFrames(data) {
    var assets = {};
    (data.assets || []).forEach(function (a) {
      if (typeof a.p === 'string' && a.p.indexOf('data:') === 0) assets[a.id] = a.p;
    });
    var layers = (data.layers || [])
      .filter(function (l) { return l.refId && assets[l.refId]; })
      .sort(function (a, b) { return (a.ip || 0) - (b.ip || 0); });
    if (layers.length) return layers.map(function (l) { return assets[l.refId]; });
    return Object.keys(assets).map(function (k) { return assets[k]; });
  }

  function initBloem(container) {
    if (container.hasAttribute('data-bloem-ready')) return;
    container.setAttribute('data-bloem-ready', '');

    var src = container.getAttribute('data-bloem-lottie');
    if (!src) return;
    var section = container.closest('[data-bloem-section]') || container.parentElement;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var state = {
      container: container,
      canvas: null,
      ctx: null,
      frames: [],       // Image-objecten; .ready = gedecodeerd
      last: -1,         // laatst getekende frame-index
      current: 0,       // huidig (vloeiend) frame
      target: 0,        // doel-frame volgens scrollpositie
      raf: 0,
      destroyed: false,
      observer: null
    };

    // 0 = container komt onderin beeld, 1 = onderkant sectie raakt onderkant scherm.
    function progress() {
      var vh = window.innerHeight;
      var flowerTop = container.getBoundingClientRect().top;
      var sectionBottom = section.getBoundingClientRect().bottom;
      var distance = Math.max(sectionBottom - flowerTop, vh * 0.5);
      var p = (vh - flowerTop) / distance;
      return p < 0 ? 0 : p > 1 ? 1 : p;
    }

    // Teken frame i, of het dichtstbijzijnde frame dat al gedecodeerd is.
    function draw(i) {
      var frames = state.frames;
      var img = null;
      for (var d = 0; d < frames.length && !img; d++) {
        if (frames[i - d] && frames[i - d].ready) img = frames[i - d];
        else if (frames[i + d] && frames[i + d].ready) img = frames[i + d];
      }
      if (!img || img === state.drawn) return;
      state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);
      state.ctx.drawImage(img, 0, 0, state.canvas.width, state.canvas.height);
      state.drawn = img;
    }

    function render() {
      state.raf = 0;
      if (state.destroyed) return;
      // Zonder Lenis licht naijlen voor een zachte beweging (met Lenis is het scrollen zelf al vloeiend);
      // dichtbij het doel direct vastzetten.
      var diff = state.target - state.current;
      state.current = (lenis || Math.abs(diff) < 0.5) ? state.target : state.current + diff * 0.18;
      var frame = Math.round(state.current);
      if (frame !== state.last) {
        draw(frame);
        state.last = frame;
      }
      if (state.current !== state.target) state.raf = requestAnimationFrame(render);
    }

    function update() {
      if (state.destroyed || !state.frames.length) return;
      state.target = progress() * (state.frames.length - 1);
      if (!state.raf) state.raf = requestAnimationFrame(render);
    }

    function decode(img) {
      var done = function () {
        img.ready = true;
        // Was dit het frame dat nu in beeld hoort? Dan alsnog tekenen.
        if (Math.round(state.current) === state.frames.indexOf(img)) { state.last = -1; update(); }
      };
      return (img.decode ? img.decode() : new Promise(function (r) { img.onload = r; })).then(done, done);
    }

    function start() {
      fetch(src).then(function (res) {
        if (!res.ok) throw new Error('bloem-json ' + res.status);
        return res.json();
      }).then(function (data) {
        if (state.destroyed) return;
        var urls = bloemFrames(data);
        if (!urls.length) throw new Error('geen frames in bloem-json');

        var canvas = state.canvas = document.createElement('canvas');
        canvas.width = data.w || 1280;
        canvas.height = data.h || 720;
        canvas.setAttribute('aria-hidden', 'true');
        state.ctx = canvas.getContext('2d');
        container.appendChild(canvas);

        state.frames = urls.map(function (url) {
          var img = new Image();
          img.decoding = 'async';
          img.src = url;
          return img;
        });
        var last = state.frames.length - 1;

        if (reduce) {
          decode(state.frames[last]).then(function () {
            draw(last);
            container.classList.add('is-loaded');
          });
          return;
        }

        // Eerst het frame dat nu in beeld hoort, dan de rest (decoderen gebeurt buiten de main thread).
        state.current = state.target = Math.round(progress() * last);
        decode(state.frames[state.current]).then(function () {
          if (state.destroyed) return;
          draw(state.current);
          state.last = state.current;
          container.classList.add('is-loaded');
          window.addEventListener('scroll', update, { passive: true });
          window.addEventListener('resize', update);
          state.frames.forEach(function (img) { if (!img.ready) decode(img); });
        });
      }).catch(function () {
        container.removeAttribute('data-bloem-ready');
      });
    }

    state.destroy = function () {
      state.destroyed = true;
      if (state.observer) state.observer.disconnect();
      if (state.raf) cancelAnimationFrame(state.raf);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      if (state.canvas) state.canvas.remove();
      state.frames = [];
    };

    // Pas laden als de bloem binnen ongeveer één schermhoogte komt.
    if ('IntersectionObserver' in window) {
      state.observer = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) {
          state.observer.disconnect();
          start();
        }
      }, { rootMargin: '100% 0px 100% 0px' });
      state.observer.observe(container);
    } else {
      start();
    }

    bloemen.push(state);
  }

  // Ook aan te roepen na een Barba-paginawissel: ruimt weggehaalde bloemen op en start nieuwe.
  function initBloemen(root) {
    bloemen = bloemen.filter(function (b) {
      if (document.documentElement.contains(b.container)) return true;
      b.destroy();
      return false;
    });
    var scope = root || document;
    Array.prototype.forEach.call(scope.querySelectorAll('[data-bloem-lottie]'), initBloem);
  }

  window.MentingBloem = { init: initBloemen };



  /* ------------------------------------------------------------------
   * Slepen met de muis in horizontale lijsten (tijdlijn op Over ons).
   * Markup (Webflow): [data-drag-scroll] met overflow-x: auto en scroll-snap.
   * Touch en trackpad werken al native; dit voegt alleen muis-slepen toe.
   * ------------------------------------------------------------------ */
  function initDragScroll(root) {
    var scope = root || document;
    Array.prototype.forEach.call(scope.querySelectorAll('[data-drag-scroll]'), function (el) {
      if (el.hasAttribute('data-drag-scroll-ready')) return;
      el.setAttribute('data-drag-scroll-ready', '');
      var startX = 0, startLeft = 0, dragging = false, moved = false;

      el.addEventListener('pointerdown', function (event) {
        if (event.pointerType !== 'mouse' || event.button !== 0) return;
        dragging = true; moved = false;
        startX = event.clientX; startLeft = el.scrollLeft;
        el.style.scrollSnapType = 'none';
        el.style.cursor = 'grabbing';
      });
      window.addEventListener('pointermove', function (event) {
        if (!dragging) return;
        var dx = event.clientX - startX;
        if (Math.abs(dx) > 4) moved = true;
        el.scrollLeft = startLeft - dx;
      });
      function end() {
        if (!dragging) return;
        dragging = false;
        el.style.cursor = '';
        // Snap weer aan: de lijst klikt rustig op het dichtstbijzijnde item
        var left = el.scrollLeft;
        el.style.scrollSnapType = '';
        el.scrollLeft = left;
      }
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
      // Na slepen geen klik op een link eronder
      el.addEventListener('click', function (event) {
        if (moved) { event.preventDefault(); event.stopPropagation(); moved = false; }
      }, true);
      el.addEventListener('dragstart', function (event) { event.preventDefault(); });
    });
  }


  /* ------------------------------------------------------------------
   * Kaartenslider (tijdlijn op Over ons).
   * Markup (Webflow):
   *   [data-slider]
   *     [data-slider-track]                (overflow: hidden)
   *       lijst (ol/ul) > [data-slider-item] ×n
   *     [data-slider-prev] / [data-slider-next]   (links met href="#")
   * De lijst schuift met GSAP (transform) en dezelfde 'osmo'-curve als menu en paginaovergang.
   * Actieve kaart krijgt combo is--active (Webflow), het jaartal daarin is--light.
   * Pijlen aan begin/eind: combo is--disabled. Slepen, vegen, horizontaal scrollen
   * en klikken op een kaart werken ook.
   * ------------------------------------------------------------------ */
  var sliders = [];

  /* ------------------------------------------------------------------
   * Binnenkomst-animatie + inhoudsopgave (juridische pagina's, herbruikbaar)
   * Markup (Webflow):
   *   [data-reveal="image"]            hero-foto zoomt rustig uit (scale 1.12 → 1)
   *   [data-reveal]                    element schuift gemaskeerd omhoog in beeld (clip-path van onder,
   *                                    zelfde gevoel als de menulinks: expo.out, kleine stagger)
   *   [data-reveal-group]              alle [data-reveal] erin komen samen binnen, met stagger
   *   [data-toc]                       lijst met ankerlinks (a[href^="#"]) naar secties met dat id
   *     [data-toc-indicator]           balkje dat naar de actieve link schuift (osmo-ease)
   * Actieve link krijgt class is--active (stijl in Webflow). Klik = zacht scrollen via Lenis.
   * ------------------------------------------------------------------ */
  var revealDelay = 0.25;   // eerste paginaload; na een paginaovergang wacht het op de shutter
  var tocTriggers = [];

  function initReveals(root) {
    var gsap = window.gsap;
    var ST = window.ScrollTrigger;
    var scope = root || document;
    var items = Array.prototype.slice.call(scope.querySelectorAll('[data-reveal]:not([data-reveal-ready])'));
    if (!items.length) return;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!gsap || !ST || reduce) {
      items.forEach(function (el) { el.setAttribute('data-reveal-ready', ''); el.style.opacity = 1; });
      return;
    }
    gsap.registerPlugin(ST);
    var HIDDEN = { opacity: 1, y: '1.5em', clipPath: 'inset(0% 0% 100% 0%)' };
    var SHOWN = { y: 0, clipPath: 'inset(0% 0% -10% 0%)', duration: 0.9, ease: 'expo.out', clearProps: 'clipPath,transform' };
    // data-reveal="image": foto zoomt rustig uit (geen masker), voor hero-beelden
    var IMG_HIDDEN = { opacity: 1, scale: 1.12 };
    var IMG_SHOWN = { scale: 1, duration: 1.6, ease: 'expo.out', clearProps: 'transform' };
    var delay = revealDelay;

    function isImage(el) { return el.getAttribute('data-reveal') === 'image'; }
    function hide(els) {
      els.forEach(function (el) { el.setAttribute('data-reveal-ready', ''); gsap.set(el, isImage(el) ? IMG_HIDDEN : HIDDEN); });
    }
    function show(els, stagger) {
      var imgs = els.filter(isImage);
      var rest = els.filter(function (el) { return !isImage(el); });
      if (imgs.length) gsap.to(imgs, Object.assign({ delay: delay }, IMG_SHOWN));
      if (rest.length) gsap.to(rest, Object.assign({ stagger: stagger || 0, delay: delay + (imgs.length ? 0.1 : 0) }, SHOWN));
    }

    // Groepen: samen binnen, onderste later
    Array.prototype.forEach.call(scope.querySelectorAll('[data-reveal-group]'), function (group) {
      var els = Array.prototype.slice.call(group.querySelectorAll('[data-reveal]:not([data-reveal-ready])'));
      if (!els.length) return;
      hide(els);
      ST.create({
        trigger: group, start: 'top 90%', once: true,
        onEnter: function () { show(els, 0.08); }
      });
    });
    // Losse elementen: bij het in beeld scrollen
    items.forEach(function (el) {
      if (el.hasAttribute('data-reveal-ready')) return;
      hide([el]);
      ST.create({
        trigger: el, start: 'top 90%', once: true,
        onEnter: function () { show([el]); }
      });
    });
    // Na de eerste keer: elementen die later in beeld komen niet meer laten wachten
    setTimeout(function () { delay = 0; }, 1200);
  }

  function initToc(root) {
    var gsap = window.gsap;
    var ST = window.ScrollTrigger;
    tocTriggers = tocTriggers.filter(function (t) {
      if (t.trigger && document.documentElement.contains(t.trigger)) return true;
      t.kill();
      return false;
    });
    var scope = root || document;
    Array.prototype.forEach.call(scope.querySelectorAll('[data-toc]'), function (toc) {
      if (toc.hasAttribute('data-toc-ready')) return;
      toc.setAttribute('data-toc-ready', '');
      var indicator = toc.querySelector('[data-toc-indicator]');
      var links = Array.prototype.slice.call(toc.querySelectorAll('a[href^="#"]'));
      var current = null;
      var locked = false;   // tijdens een klik-scroll niet laten overschrijven door de scrolltriggers

      function setActive(link, instant) {
        if (!link || link === current) return;
        current = link;
        links.forEach(function (l) { l.classList.toggle('is--active', l === link); });
        if (indicator && gsap) {
          gsap.to(indicator, {
            y: link.offsetTop, height: link.offsetHeight, autoAlpha: 1,
            duration: instant ? 0 : 0.6, ease: EASE, overwrite: true
          });
        }
      }

      links.forEach(function (link) {
        var target = document.getElementById(link.getAttribute('href').slice(1));
        if (!target) return;
        // Klik: zacht scrollen met dezelfde curve als de rest van de site
        link.addEventListener('click', function (event) {
          event.preventDefault();
          event.stopPropagation();
          // Positie uit de layout (zonder transforms van een binnenkomst-animatie), min scroll-margin-top
          var top = 0;
          for (var n = target; n; n = n.offsetParent) top += n.offsetTop;
          top -= parseFloat(getComputedStyle(target).scrollMarginTop || 0);
          if (lenis) {
            locked = true;
            lenis.scrollTo(top, {
              duration: 1.2,
              easing: function (t) { return gsap ? gsap.parseEase(EASE)(t) : t; },
              onComplete: function () { locked = false; }
            });
          } else {
            window.scrollTo({ top: top, behavior: 'smooth' });
          }
          setActive(link);
        });
        if (!ST) return;
        tocTriggers.push(ST.create({
          trigger: target,
          start: 'top 45%',
          end: 'bottom 45%',
          onToggle: function (self) { if (self.isActive && !locked) setActive(link); }
        }));
      });
      // Onderaan de pagina kan het laatste artikel de lijn niet halen: dan het laatste actief maken
      var last = links[links.length - 1];
      var lastTarget = last && document.getElementById(last.getAttribute('href').slice(1));
      if (ST && lastTarget) {
        tocTriggers.push(ST.create({
          trigger: lastTarget,
          start: 'bottom bottom',
          onEnter: function () { if (!locked) setActive(last); },
          onLeaveBack: function () { if (!locked && links.length > 1) setActive(links[links.length - 2]); }
        }));
      }
      setActive(links[0], true);
    });
  }

  /* ---------- CMS-lijsten: huidig item weglaten ----------
   Op een CMS-pagina (bijv. vacature) toont "Andere vacatures" niet de vacature waar je op staat.
   Markup: Collection List met [data-exclude-current]; werkt zodra de kaartlink op 'huidig item' staat. */
  function initExcludeCurrent(root) {
    var scope = root || document;
    Array.prototype.forEach.call(scope.querySelectorAll('[data-exclude-current]'), function (list) {
      Array.prototype.forEach.call(list.children, function (item) {
        var a = item.matches('a[href]') ? item : item.querySelector('a[href]');
        if (a && a.getAttribute('href') !== '#' && a.pathname === window.location.pathname) item.remove();
      });
    });
  }

  function initSliders(root) {
    var gsap = window.gsap;
    sliders = sliders.filter(function (sl) {
      if (document.documentElement.contains(sl.el)) return true;
      sl.destroy();
      return false;
    });
    if (!gsap) return;
    var scope = root || document;

    Array.prototype.forEach.call(scope.querySelectorAll('[data-slider]'), function (el) {
      if (el.hasAttribute('data-slider-ready')) return;
      var track = el.querySelector('[data-slider-track]');
      // CMS-slider (andere rassen): alleen hetzelfde gewas (lelies bij lelies, tulpen bij tulpen),
      // zonder het ras van de pagina zelf, maximaal 12 kaarten.
      // Webflow kan op een optieveld niet filteren op 'huidig item'; het gewas staat verborgen in
      // [data-ras-gewas="page"] (hero) en [data-ras-gewas="item"] (elke kaart).
      var pageGewas = scope.querySelector('[data-ras-gewas="page"]');
      var gewas = pageGewas ? pageGewas.textContent.trim() : '';
      var kept = 0;
      Array.prototype.forEach.call(el.querySelectorAll('[data-slider-item]'), function (item) {
        var a = item.querySelector('a[href]');
        var mark = item.querySelector('[data-ras-gewas="item"]');
        var drop = (a && a.pathname === window.location.pathname && a.getAttribute('href') !== '#') ||
          (gewas && mark && mark.textContent.trim() !== gewas) ||
          (mark && kept >= 12);
        if (drop) item.remove(); else if (mark) kept++;
      });
      var items = Array.prototype.slice.call(el.querySelectorAll('[data-slider-item]'));
      if (!track || !items.length) return;
      var list = items[0].parentElement;
      el.setAttribute('data-slider-ready', '');
      var prev = el.querySelector('[data-slider-prev]');
      var next = el.querySelector('[data-slider-next]');
      var last = items.length - 1;
      var index = 0;
      var DURATION = 1;

      function maxX() {
        var cs = getComputedStyle(track);
        var avail = track.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
        return Math.max(0, list.scrollWidth - avail);
      }
      function posOf(i) {
        return Math.min(items[i].offsetLeft - items[0].offsetLeft, maxX());
      }
      function setActive(i) {
        items.forEach(function (item, n) {
          var on = n === i;
          item.classList.toggle('is--active', on);
          item.setAttribute('aria-current', on ? 'true' : 'false');
          Array.prototype.forEach.call(item.querySelectorAll('.tijdlijn-card__year'), function (y) {
            y.classList.toggle('is--light', on);
          });
        });
        if (prev) { prev.classList.toggle('is--disabled', i === 0); prev.setAttribute('aria-disabled', i === 0 ? 'true' : 'false'); }
        if (next) { next.classList.toggle('is--disabled', i === last); next.setAttribute('aria-disabled', i === last ? 'true' : 'false'); }
      }
      function goTo(i, instant) {
        index = Math.max(0, Math.min(last, i));
        setActive(index);
        gsap.to(list, {
          x: -posOf(index),
          duration: instant ? 0 : DURATION,
          ease: EASE,
          overwrite: true
        });
      }
      function nearest(x) {
        var best = 0, dist = Infinity;
        items.forEach(function (item, n) {
          var d = Math.abs(posOf(n) - x);
          if (d < dist) { dist = d; best = n; }
        });
        return best;
      }

      // Pijlen
      function onPrev(event) { event.preventDefault(); event.stopPropagation(); goTo(index - 1); }
      function onNext(event) { event.preventDefault(); event.stopPropagation(); goTo(index + 1); }
      if (prev) prev.addEventListener('click', onPrev);
      if (next) next.addEventListener('click', onNext);

      // Slepen / vegen (muis en touch); verticaal scrollen blijft werken (touch-action: pan-y)
      var drag = null;
      var moved = false;
      function onDown(event) {
        if (event.button !== undefined && event.button !== 0) return;
        drag = { x: event.clientX, y: event.clientY, start: gsap.getProperty(list, 'x'), axis: null };
        moved = false;
        gsap.killTweensOf(list);
      }
      function onMove(event) {
        if (!drag) return;
        var dx = event.clientX - drag.x;
        var dy = event.clientY - drag.y;
        if (!drag.axis) {
          if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
          drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
          if (drag.axis === 'x') {
            try { track.setPointerCapture(event.pointerId); } catch (e) {}
            track.style.cursor = 'grabbing';
          }
        }
        if (drag.axis !== 'x') return;
        moved = true;
        var x = drag.start + dx;
        var min = -maxX();
        // Zachte weerstand voorbij begin en eind
        if (x > 0) x = x * 0.3;
        else if (x < min) x = min + (x - min) * 0.3;
        gsap.set(list, { x: x });
      }
      function onUp(event) {
        if (!drag) return;
        var wasX = drag.axis === 'x';
        var dx = event.clientX - drag.x;
        drag = null;
        track.style.cursor = '';
        if (!wasX) { if (!moved) return; }
        var target = nearest(-gsap.getProperty(list, 'x'));
        // Korte flinke veeg: altijd minstens één kaart verder
        if (target === index && Math.abs(dx) > 40) target = index + (dx < 0 ? 1 : -1);
        goTo(target);
      }
      track.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);

      // Klik op een kaart = die kaart actief (niet na slepen)
      function onClick(event) {
        if (moved) { event.preventDefault(); event.stopPropagation(); moved = false; return; }
        var item = event.target.closest('[data-slider-item]');
        if (item && items.indexOf(item) > -1) goTo(items.indexOf(item));
      }
      track.addEventListener('click', onClick, true);
      track.addEventListener('dragstart', function (event) { event.preventDefault(); });

      // Horizontaal scrollen met trackpad: één kaart per gebaar
      var wheelLock = 0;
      var wheelSum = 0;
      function onWheel(event) {
        if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
        event.preventDefault();
        var now = Date.now();
        if (now < wheelLock) return;
        wheelSum += event.deltaX;
        if (Math.abs(wheelSum) > 40) {
          goTo(index + (wheelSum > 0 ? 1 : -1));
          wheelSum = 0;
          wheelLock = now + 700;
        }
      }
      track.addEventListener('wheel', onWheel, { passive: false });

      function onResize() { goTo(index, true); }
      window.addEventListener('resize', onResize);

      goTo(0, true);

      sliders.push({
        el: el,
        destroy: function () {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          window.removeEventListener('resize', onResize);
          gsap.killTweensOf(list);
        }
      });
    });
  }


  /* ------------------------------------------------------------------
   * Footer parallax, naar Osmo "Footer Parallax Effect".
   * Markup (Footer-component in Webflow):
   *   footer[data-footer-parallax]            (overflow: hidden)
   *     [data-footer-parallax-inner]           inhoud (class footer__parallax)
   *     [data-footer-parallax-dark]            donkere laag (class footer__dark, opacity 0)
   * Bij het in beeld scrollen schuift de inhoud van iets hoger naar zijn plek en vaagt de
   * donkere laag weg: de footer lijkt van achter de pagina tevoorschijn te komen.
   * ------------------------------------------------------------------ */
  var footerParallaxen = [];

  function initFooterParallax(root) {
    var gsap = window.gsap;
    var ST = window.ScrollTrigger;
    footerParallaxen = footerParallaxen.filter(function (tl) {
      var el = tl.scrollTrigger && tl.scrollTrigger.trigger;
      if (el && document.documentElement.contains(el)) return true;
      if (tl.scrollTrigger) tl.scrollTrigger.kill();
      tl.kill();
      return false;
    });
    if (!gsap || !ST) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.registerPlugin(ST);

    var scope = root || document;
    Array.prototype.forEach.call(scope.querySelectorAll('[data-footer-parallax]'), function (el) {
      if (el.hasAttribute('data-footer-parallax-ready')) return;
      el.setAttribute('data-footer-parallax-ready', '');
      var inner = el.querySelector('[data-footer-parallax-inner]');
      var dark = el.querySelector('[data-footer-parallax-dark]');
      var tl = gsap.timeline({
        scrollTrigger: {
          trigger: el,
          start: 'clamp(top bottom)',
          end: 'clamp(top top)',
          scrub: true,
          invalidateOnRefresh: true
        }
      });
      if (inner) tl.from(inner, { yPercent: -25, ease: 'none' });
      if (dark) tl.fromTo(dark, { opacity: 0.5 }, { opacity: 0, ease: 'none' }, 0);
      footerParallaxen.push(tl);
    });
    ST.refresh();
  }

  /* ------------------------------------------------------------------
   * Shutter bij het wegscrollen van een hero, naar Osmo "Shutter Scroll Transition" (mode: cover).
   * Markup (Webflow, alleen in heroes):
   *   [data-shutter-scroll-transition]          strook onderaan de hero (class shutter-scroll),
   *                                              kleur = kleur van de sectie eronder (Webflow: color)
   *     [data-shutter-scroll-panel]
   *       [data-shutter-scroll-row] ×n            lamellen (scaleY 0 in Webflow)
   * Tijdens het wegscrollen van de hero groeien de lamellen van onder naar boven dicht,
   * onderste eerst, gekoppeld aan de scroll (scrub). Optioneel: data-scroll-start / data-scroll-end.
   * ------------------------------------------------------------------ */
  var shutterScrolls = [];

  function initShutterScroll(root) {
    var gsap = window.gsap;
    var ST = window.ScrollTrigger;
    shutterScrolls = shutterScrolls.filter(function (tl) {
      var el = tl.scrollTrigger && tl.scrollTrigger.trigger;
      if (el && document.documentElement.contains(el)) return true;
      if (tl.scrollTrigger) tl.scrollTrigger.kill();
      tl.kill();
      return false;
    });
    if (!gsap || !ST) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.registerPlugin(ST);

    var scope = root || document;
    Array.prototype.forEach.call(scope.querySelectorAll('[data-shutter-scroll-transition]'), function (wrapper) {
      if (wrapper.hasAttribute('data-shutter-scroll-ready')) return;
      wrapper.setAttribute('data-shutter-scroll-ready', '');
      var rows = wrapper.querySelectorAll('[data-shutter-scroll-row]');
      if (!rows.length) return;
      var section = wrapper.closest('section') || wrapper.parentElement;

      gsap.set(rows, { scaleY: 0, transformOrigin: '50% 100%' });
      var tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: wrapper.getAttribute('data-scroll-start') || 'bottom bottom',
          end: wrapper.getAttribute('data-scroll-end') || 'bottom top',
          scrub: 0.3,
          invalidateOnRefresh: true
        }
      }).to(rows, {
        scaleY: 1, duration: 0.1, ease: 'none',
        stagger: { each: 0.01, from: 'end' }
      });
      shutterScrolls.push(tl);
    });
    ST.refresh();
  }

  /* ------------------------------------------------------------------
   * Fotogalerij met thumbnails (homepage), naar Osmo "Parallax Image Gallery with Thumbnails",
   * maar met een horizontale shutter als overgang.
   * Markup (Webflow):
   *   [data-slideshow="wrap"]
   *     [data-slideshow="slide"] (.is--current = zichtbaar)
   *       [data-slideshow="parallax"]   binnenlaag met de foto
   *     [data-slideshow="shutter"] > [data-slideshow="band"] ×n   verticale lamellen
   *     [data-slideshow="thumb"] (.is--current)                    thumbnails, zelfde volgorde
   *       [data-slideshow="progress"]                              timerlijn in de thumbnail
   * Overgang: lamellen schuiven vanaf de kant waar je naartoe gaat dicht, de foto wisselt,
   * en de lamellen trekken naar de andere kant weg; de foto zelf schuift licht mee (parallax).
   * Navigeren: thumbnails, slepen/swipen, horizontaal scrollen (GSAP Observer), en een timer
   * (elke AUTOPLAY seconden de volgende foto; de lijn in de actieve thumbnail loopt vol).
   * Timer pauzeert buiten beeld en in een verborgen tabblad. Hover op een thumbnail: foto zoomt in.
   * ------------------------------------------------------------------ */
  var slideshows = [];

  function initSlideshows(root) {
    var gsap = window.gsap;
    slideshows = slideshows.filter(function (s) {
      if (document.documentElement.contains(s.el)) return true;
      s.destroy();
      return false;
    });
    if (!gsap) return;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var scope = root || document;

    Array.prototype.forEach.call(scope.querySelectorAll('[data-slideshow="wrap"]'), function (el) {
      if (el.hasAttribute('data-slideshow-ready')) return;
      el.setAttribute('data-slideshow-ready', '');

      var q = function (sel) { return Array.prototype.slice.call(el.querySelectorAll(sel)); };
      var slides = q('[data-slideshow="slide"]');
      var inner = q('[data-slideshow="parallax"]');
      var thumbs = q('[data-slideshow="thumb"]');
      var bands = q('[data-slideshow="band"]');
      var progress = thumbs.map(function (t) { return t.querySelector('[data-slideshow="progress"]'); });
      var thumbImages = thumbs.map(function (t) { return t.querySelector('img'); });
      var AUTOPLAY = 6;
      var timer = null;
      var inView = false;
      var length = slides.length;
      if (length < 2) return;

      var current = Math.max(0, slides.findIndex(function (s) { return s.classList.contains('is--current'); }));
      var animating = false;
      var observer = null;
      var T = { cover: 0.45, reveal: 0.75, stagger: 0.2 };

      function setCurrent(i) {
        slides.forEach(function (s, n) { s.classList.toggle('is--current', n === i); });
        thumbs.forEach(function (t, n) {
          t.classList.toggle('is--current', n === i);
          t.setAttribute('aria-current', n === i ? 'true' : 'false');
        });
      }
      setCurrent(current);

      // Clip-paths per richting: 1 = volgende (lamellen komen van rechts), -1 = vorige (van links).
      function clips(dir) {
        var right = dir === 1;
        return {
          start: right ? 'polygon(100% 0%, 100% 0%, 100% 100%, 100% 100%)' : 'polygon(0% 0%, 0% 0%, 0% 100%, 0% 100%)',
          full: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)',
          end: right ? 'polygon(-2% 0%, -2% 0%, -2% 100%, -2% 100%)' : 'polygon(102% 0%, 102% 0%, 102% 100%, 102% 100%)'
        };
      }

      // Timer: lijn in de actieve thumbnail loopt vol, daarna volgende foto.
      function startTimer() {
        if (timer) timer.kill();
        gsap.set(progress.filter(Boolean), { scaleX: 0 });
        var bar = progress[current];
        timer = gsap.to(bar || {}, {
          scaleX: 1, duration: AUTOPLAY, ease: 'none',
          onComplete: function () { navigate(1); }
        });
        if (!inView || document.hidden) timer.pause();
      }
      function stopTimer() {
        if (timer) { timer.kill(); timer = null; }
        // Lijn van de vorige foto trekt strak weg (zelfde ease als de shutter)
        gsap.to(progress.filter(Boolean), { scaleX: 0, duration: 0.45, ease: 'power3.in', overwrite: true });
      }
      function syncTimer() {
        if (!timer) return;
        if (inView && !document.hidden) timer.resume(); else timer.pause();
      }
      var io = new IntersectionObserver(function (entries) {
        inView = entries[0].isIntersecting;
        syncTimer();
      }, { threshold: 0.25 });
      io.observe(el);
      document.addEventListener('visibilitychange', syncTimer);

      function navigate(direction, target) {
        if (animating) return;
        var next = typeof target === 'number' ? target
          : (current + direction + length) % length;
        if (next === current) return;
        var prev = current;
        current = next;

        if (reduce || !bands.length) {
          setCurrent(next);
          startTimer();
          return;
        }

        stopTimer();
        animating = true;
        if (observer) observer.disable();
        var c = clips(direction);
        var from = direction === 1 ? 'end' : 'start';
        thumbs.forEach(function (t, n) { t.classList.toggle('is--current', n === next); });

        gsap.timeline({
          onComplete: function () {
            animating = false;
            gsap.set(inner[prev], { clearProps: 'transform' });
            startTimer();
            if (observer) setTimeout(function () { observer.enable(); }, 200);
          }
        })
          // Dicht: lamellen schuiven vanaf de kant waar je naartoe gaat dicht, huidige foto schuift weg.
          .set(bands, { scaleX: 1.02, xPercent: direction * 50, clipPath: c.start }, 0)
          .to(bands, {
            duration: T.cover, ease: 'power3.in', xPercent: 0, clipPath: c.full,
            stagger: { amount: T.stagger, from: from }
          }, 0)
          .to(inner[prev], { xPercent: -direction * 12, duration: T.cover + T.stagger, ease: 'power3.in' }, 0)
          // Wissel achter de lamellen
          .call(function () { setCurrent(next); })
          .set(inner[next], { xPercent: direction * 12 })
          // Open: lamellen trekken naar de andere kant weg, nieuwe foto schuift op zijn plek.
          .to(bands, {
            duration: T.reveal, ease: 'expo.out', xPercent: -direction * 50, clipPath: c.end,
            stagger: { amount: T.stagger, from: from }
          })
          .to(inner[next], { xPercent: 0, duration: T.reveal + T.stagger, ease: 'expo.out' }, '<');
      }

      // Thumbs zijn in Webflow links met href="#": klik niet laten doorgaan naar
      // de browser, Lenis (anchors) of de 'naar boven'-afhandeling, anders schiet de pagina naar de hero.
      function stop(event) {
        event.preventDefault();
        event.stopPropagation();
      }
      function onThumb(event) {
        stop(event);
        var i = thumbs.indexOf(event.currentTarget);
        if (i < 0 || i === current) return;
        navigate(i > current ? 1 : -1, i);
      }
      thumbs.forEach(function (t) { t.addEventListener('click', onThumb); });

      // Hover: foto in de thumbnail zoomt rustig in (helderheid regelt Webflow via :hover).
      function onEnter(event) {
        var img = thumbImages[thumbs.indexOf(event.currentTarget)];
        if (img && !reduce) gsap.to(img, { scale: 1.15, duration: 0.6, ease: EASE, overwrite: 'auto' });
      }
      function onLeave(event) {
        var img = thumbImages[thumbs.indexOf(event.currentTarget)];
        if (img && !reduce) gsap.to(img, { scale: 1, duration: 0.6, ease: EASE, overwrite: 'auto' });
      }
      thumbs.forEach(function (t) {
        t.addEventListener('mouseenter', onEnter);
        t.addEventListener('mouseleave', onLeave);
      });

      if (window.Observer) {
        gsap.registerPlugin(window.Observer);
        observer = window.Observer.create({
          target: el,
          type: 'wheel,touch,pointer',
          onLeft: function () { navigate(1); },
          onRight: function () { navigate(-1); },
          onWheel: function (self) {
            var e = self.event;
            if (!e || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
            if (e.deltaX > 50) navigate(1);
            else if (e.deltaX < -50) navigate(-1);
          },
          wheelSpeed: -1,
          tolerance: 10,
          dragMinimum: 10,
          ignore: '[data-slideshow="thumb"]'
        });
      }

      startTimer();

      slideshows.push({
        el: el,
        destroy: function () {
          if (observer) observer.kill();
          if (timer) timer.kill();
          io.disconnect();
          document.removeEventListener('visibilitychange', syncTimer);
          thumbs.forEach(function (t) {
            t.removeEventListener('click', onThumb);
            t.removeEventListener('mouseenter', onEnter);
            t.removeEventListener('mouseleave', onLeave);
          });
        }
      });
    });
  }

  /* ------------------------------------------------------------------
   * Mozaïek met wisselende foto's (homepage, "Kwaliteit & duurzaamheid")
   * Markup (Webflow):
   *   [data-mosaic]                       het raster
   *     [data-mosaic-tile]                fotovlak met 2 of meer <img class="mosaic__image">
   * Om de paar seconden wisselt één fotovlak van foto met een kleine shutter
   * (zelfde beweging als de paginaovergang: lamellen klappen van onder dicht en trekken
   * naar boven weg). De foto's beheer je gewoon in Webflow; de eerste is zichtbaar.
   * Pauzeert buiten beeld en in een verborgen tabblad; uit bij prefers-reduced-motion.
   * ------------------------------------------------------------------ */
  var mosaics = [];

  function initMosaic(root) {
    var gsap = window.gsap;
    mosaics = mosaics.filter(function (m) {
      if (document.documentElement.contains(m.el)) return true;
      m.stop();
      return false;
    });
    if (!gsap || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var scope = root || document;
    Array.prototype.forEach.call(scope.querySelectorAll('[data-mosaic]'), function (el) {
      if (el.hasAttribute('data-mosaic-ready')) return;
      el.setAttribute('data-mosaic-ready', '');

      var CLIP_BOTTOM = 'polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)';
      var CLIP_FULL = 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)';
      var CLIP_TOP = 'polygon(0% 0%, 100% 0%, 100% -2%, 0% -2%)';
      var BANDS = 5;

      var tiles = Array.prototype.slice.call(el.querySelectorAll('[data-mosaic-tile]')).map(function (tile) {
        var images = Array.prototype.slice.call(tile.querySelectorAll('.mosaic__image'));
        if (images.length < 2) return null;
        images.forEach(function (img, i) { img.style.opacity = i === 0 ? '1' : '0'; });
        var shutter = document.createElement('div');
        shutter.className = 'mosaic__shutter';
        shutter.setAttribute('aria-hidden', 'true');
        for (var i = 0; i < BANDS; i++) {
          var band = document.createElement('div');
          band.className = 'mosaic__band';
          shutter.appendChild(band);
        }
        tile.appendChild(shutter);
        return { images: images, current: 0, bands: Array.prototype.slice.call(shutter.children) };
      }).filter(Boolean);
      if (!tiles.length) return;

      var state = { el: el, timer: 0, visible: false, busy: false, last: -1 };

      function swap() {
        if (state.busy || !state.visible || document.hidden) return;
        // Ander vlak dan de vorige keer (als dat kan)
        var i;
        do { i = Math.floor(Math.random() * tiles.length); } while (tiles.length > 1 && i === state.last);
        state.last = i;
        var t = tiles[i];
        var next = (t.current + 1) % t.images.length;
        state.busy = true;
        gsap.timeline({ onComplete: function () { state.busy = false; } })
          .set(t.bands, { scaleY: 1.02, yPercent: 50, clipPath: CLIP_BOTTOM })
          .to(t.bands, { duration: 0.45, ease: 'power3.in', yPercent: 0, clipPath: CLIP_FULL, stagger: { amount: 0.2, from: 'end' } })
          .call(function () {
            t.images[t.current].style.opacity = '0';
            t.images[next].style.opacity = '1';
            t.current = next;
          })
          .to(t.bands, { duration: 0.7, ease: 'expo.out', yPercent: -50, clipPath: CLIP_TOP, stagger: { amount: 0.2, from: 'end' } });
      }

      function start() { if (!state.timer) state.timer = setInterval(swap, 2800); }
      state.stop = function () {
        clearInterval(state.timer);
        state.timer = 0;
        if (state.observer) state.observer.disconnect();
      };

      if ('IntersectionObserver' in window) {
        state.observer = new IntersectionObserver(function (entries) {
          state.visible = entries[0].isIntersecting;
        }, { threshold: 0.2 });
        state.observer.observe(el);
      } else {
        state.visible = true;
      }
      start();
      mosaics.push(state);
    });
  }

  /* ------------------------------------------------------------------
   * Parallax-achtergronden
   * Markup: [data-parallax="0.25"] = een absolute laag in een sectie, die boven en onder
   * uitsteekt (bijv. top/bottom: -15%). De waarde is de snelheid t.o.v. de pagina:
   * 0.25 = de laag verschuift 25% van de afstand tot het midden van het scherm.
   * De verschuiving wordt begrensd op de uitsteekruimte, zodat er nooit een rand zichtbaar wordt.
   * Uit bij prefers-reduced-motion. Werkt met en zonder Lenis (beide geven scroll-events).
   * ------------------------------------------------------------------ */
  var parallaxen = [];
  var parallaxTicking = false;

  function updateParallax() {
    parallaxTicking = false;
    var vh = window.innerHeight;
    parallaxen = parallaxen.filter(function (p) { return document.documentElement.contains(p.el); });
    parallaxen.forEach(function (p) {
      var host = p.el.parentElement;
      var r = host.getBoundingClientRect();
      if (r.bottom < -vh * 0.5 || r.top > vh * 1.5) return; // ver buiten beeld: niets doen
      var offset = (r.top + r.height / 2) - vh / 2;
      var max = (p.el.offsetHeight - r.height) / 2; // uitsteekruimte boven/onder
      var y = -offset * p.speed;
      if (y > max) y = max;
      if (y < -max) y = -max;
      p.el.style.transform = 'translate3d(0,' + y.toFixed(1) + 'px,0)';
    });
  }

  function requestParallax() {
    if (parallaxTicking) return;
    parallaxTicking = true;
    requestAnimationFrame(updateParallax);
  }

  function initParallax(root) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var scope = root || document;
    Array.prototype.forEach.call(scope.querySelectorAll('[data-parallax]'), function (el) {
      if (el.hasAttribute('data-parallax-ready')) return;
      el.setAttribute('data-parallax-ready', '');
      var speed = parseFloat(el.getAttribute('data-parallax'));
      parallaxen.push({ el: el, speed: isNaN(speed) ? 0.25 : speed });
    });
    if (!initParallax.bound) {
      initParallax.bound = true;
      window.addEventListener('scroll', requestParallax, { passive: true });
      window.addEventListener('resize', requestParallax);
    }
    requestParallax();
  }

  /* ------------------------------------------------------------------
   * Smooth scroll (Lenis)
   * Lenis wordt in de site-footer vóór dit bestand geladen. Loopt mee op de GSAP-ticker
   * als GSAP er is, anders op requestAnimationFrame. Uit bij prefers-reduced-motion.
   * Het menu zet Lenis stil (stop/start); elementen die zelf moeten kunnen scrollen
   * krijgen data-lenis-prevent. window.MentingLenis = de Lenis-instantie (of null).
   * ------------------------------------------------------------------ */
  var lenis = null;

  function initLenis() {
    if (lenis || !window.Lenis) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    lenis = window.MentingLenis = new window.Lenis({
      lerp: 0.075,          // lager = zachter uitglijden
      wheelMultiplier: 1,
      anchors: true
    });

    var gsap = window.gsap;
    if (gsap && gsap.ticker) {
      gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
      gsap.ticker.lagSmoothing(0);
    } else {
      var raf = function (time) {
        lenis.raf(time);
        requestAnimationFrame(raf);
      };
      requestAnimationFrame(raf);
    }

    // ScrollTrigger laten meelopen met Lenis
    if (window.ScrollTrigger) lenis.on('scroll', window.ScrollTrigger.update);
    // Parallax in hetzelfde frame als Lenis rekenen (anders loopt de foto een beeldje achter: hapering)
    lenis.on('scroll', updateParallax);

    // Afbeeldingen/fonts kunnen de paginahoogte nog veranderen.
    window.addEventListener('load', function () {
      lenis.resize();
      if (window.ScrollTrigger) window.ScrollTrigger.refresh();
    });
  }

  function init() {
    initEase();
    initLenis();
    initBloemen();
    initParallax();
    initMosaic();
    initSlideshows();
    initShutterScroll();
    initDragScroll();
    initSliders();
    initFooterParallax();
    initExcludeCurrent();
    initReveals();
    initToc();
    Array.prototype.forEach.call(document.querySelectorAll('[data-menu]'), function (menu) {
      menu.setAttribute('data-lenis-prevent', '');
    });

    var navbar = document.querySelector('[data-navbar]');
    if (!navbar || navbar.hasAttribute('data-navbar-ready')) return;
    navbar.setAttribute('data-navbar-ready', '');

    var menuApi = initMenu(navbar) || {};
    var themeApi = initLogoTheme(navbar) || {};
    var noop = function () {};

    var nav = window.MentingNav = {
      open: menuApi.open || noop,
      close: menuApi.close || noop,
      isOpen: menuApi.isOpen || function () { return false; },
      update: themeApi.update || noop
    };

    initTransitions(navbar, nav, menuApi);

    // Link naar de pagina waar je al bent (zonder anker): niet herladen (dat geeft een witte flits),
    // maar menu dicht en rustig naar boven scrollen.
    document.addEventListener('click', function (event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var link = event.target.closest('a[href]');
      if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
      if (link.getAttribute('href').charAt(0) === '#' || link.closest('[data-slideshow]')) return;
      var url;
      try { url = new URL(link.href, location.href); } catch (e) { return; }
      if (url.origin !== location.origin || url.pathname !== location.pathname || url.search !== location.search || url.hash) return;
      event.preventDefault();
      if (nav.isOpen()) nav.close(false);
      if (lenis) lenis.scrollTo(0); else window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
