/*
 * Christmas Wonderland: page interactions
 * Loader, header, mobile navigation, scroll reveal, music toggle,
 * ringing ornaments, gift station and the gallery lightbox.
 */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Loader: short, and only once per session ---------- */
  var loader = $('.loader');
  if (loader && !document.documentElement.classList.contains('no-loader')) {
    var started = performance.now();
    var hideLoader = function () {
      var wait = Math.max(0, 600 - (performance.now() - started));
      setTimeout(function () { loader.classList.add('is-done'); }, wait);
    };
    if (document.readyState === 'complete') hideLoader();
    else window.addEventListener('load', hideLoader, { once: true });
    setTimeout(function () { loader.classList.add('is-done'); }, 1200); // never longer than this
    try { sessionStorage.setItem('cw-visited', '1'); } catch (e) {}
  }

  /* ---------- Header ---------- */
  var header = $('.site-header');
  var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 24); };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- Mobile navigation ---------- */
  var navToggle = $('.nav-toggle');
  var navList = $('#nav-list');

  function setMenu(open) {
    navToggle.setAttribute('aria-expanded', String(open));
    navList.classList.toggle('is-open', open);
    header.classList.toggle('menu-open', open);
  }
  navToggle.addEventListener('click', function () {
    setMenu(navToggle.getAttribute('aria-expanded') !== 'true');
  });
  navList.addEventListener('click', function (e) {
    if (e.target.closest('a')) setMenu(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && navList.classList.contains('is-open')) {
      setMenu(false);
      navToggle.focus();
    }
  });
  document.addEventListener('click', function (e) {
    if (navList.classList.contains('is-open') && !header.contains(e.target)) setMenu(false);
  });
  window.matchMedia('(min-width: 901px)').addEventListener('change', function (e) { if (e.matches) setMenu(false); });

  /* ---------- Active section in the nav ---------- */
  var navLinks = $$('.nav__list a');
  var sections = navLinks.map(function (a) { return $(a.getAttribute('href')); }).filter(Boolean);
  if ('IntersectionObserver' in window) {
    var navObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        navLinks.forEach(function (a) {
          if (a.getAttribute('href') === '#' + entry.target.id) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(function (s) { navObserver.observe(s); });
  }

  /* ---------- Reveal on scroll ---------- */
  var revealEls = $$('.reveal');
  if (!('IntersectionObserver' in window) || reducedMotion) {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  } else {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealEls.forEach(function (el) { revealObserver.observe(el); });
  }

  /* ---------- Music toggle ---------- */
  var sound = window.CW && window.CW.sound;
  var musicBtn = $('[data-music-toggle]');
  var musicLabel = $('[data-music-label]');
  if (sound && musicBtn) {
    musicBtn.addEventListener('click', function () { sound.toggle(); });
    sound.onChange(function (on) {
      musicBtn.setAttribute('aria-pressed', String(on));
      musicLabel.textContent = on ? 'Mute Christmas music' : 'Play Christmas music';
      musicBtn.title = on ? 'Mute music' : 'Play music';
      document.body.classList.toggle('sound-on', on);
    });
    musicBtn.title = 'Play music';
  } else if (musicBtn) {
    musicBtn.hidden = true; // no Web Audio support
  }

  /* ---------- Ringing ornaments ---------- */
  $$('.ornament').forEach(function (orn) {
    orn.addEventListener('click', function () {
      orn.classList.remove('is-ringing');
      void orn.offsetWidth; // restart the animation
      orn.classList.add('is-ringing');
      if (sound) sound.chime(Number(orn.dataset.note));
      if (!reducedMotion) burst(orn);
    });
    orn.addEventListener('animationend', function () { orn.classList.remove('is-ringing'); });
  });

  function burst(el) {
    for (var i = 0; i < 8; i++) {
      var s = document.createElement('span');
      s.className = 'sparkle';
      var angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
      var dist = 30 + Math.random() * 26;
      s.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
      s.style.setProperty('--dy', Math.sin(angle) * dist + 'px');
      el.appendChild(s);
      s.addEventListener('animationend', function () { this.remove(); });
    }
  }

  /* ---------- Gift-giving station ---------- */
  // PLACEHOLDER: change these surprises; keep any real offer honest and easy to redeem.
  var surprises = [
    'A warm wish: may your cocoa never go cold this Christmas!',
    'Show this screen at the booth for a free candy cane. 🍬',
    'Fun fact: the first decorated Christmas trees appeared in 16th-century Germany.',
    'Your gift: one big Christmas hug from the whole booth team.',
    'Psst… Santa visits on Friday and Saturday evenings.',
    'Fun fact: gingerbread houses became popular after the tale of Hansel and Gretel.',
    'Lucky you! Gift wrapping is always free at our booth.'
  ];
  var giftMsg = $('[data-gift-message]');
  var lastSurprise = -1;
  $$('.gift').forEach(function (gift) {
    gift.addEventListener('click', function () {
      var opening = !gift.classList.contains('is-open');
      $$('.gift').forEach(function (g) { g.classList.remove('is-open'); });
      if (!opening) { giftMsg.textContent = ''; return; }
      gift.classList.add('is-open');
      var i;
      do { i = Math.floor(Math.random() * surprises.length); } while (i === lastSurprise && surprises.length > 1);
      lastSurprise = i;
      giftMsg.textContent = surprises[i];
      if (sound) sound.sparkle();
    });
  });

  /* ---------- Gallery filters ---------- */
  var filters = $$('.filter');
  var items = $$('.gallery__item');
  filters.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var cat = btn.dataset.filter;
      filters.forEach(function (b) {
        var active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      items.forEach(function (item) {
        item.hidden = !(cat === 'all' || item.dataset.category === cat);
      });
    });
  });

  /* ---------- Lightbox ---------- */
  var lightbox = $('[data-lightbox]');
  if (lightbox && typeof lightbox.showModal === 'function') {
    var lbImg = $('[data-lightbox-img]');
    var lbCap = $('[data-lightbox-caption]');
    var current = 0;
    var visibleButtons = function () {
      return items.filter(function (i) { return !i.hidden; }).map(function (i) { return $('.gallery__btn', i); });
    };
    var show = function (index) {
      var list = visibleButtons();
      if (!list.length) return;
      current = (index + list.length) % list.length;
      var btn = list[current];
      lbImg.src = btn.dataset.full;
      lbImg.alt = btn.dataset.caption;
      lbCap.textContent = btn.dataset.caption;
    };
    var opener = null;

    $$('.gallery__btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        opener = btn;
        show(visibleButtons().indexOf(btn));
        lightbox.showModal();
      });
    });
    $('[data-lightbox-close]').addEventListener('click', function () { lightbox.close(); });
    $('[data-lightbox-prev]').addEventListener('click', function () { show(current - 1); });
    $('[data-lightbox-next]').addEventListener('click', function () { show(current + 1); });
    lightbox.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') show(current - 1);
      if (e.key === 'ArrowRight') show(current + 1);
    });
    lightbox.addEventListener('click', function (e) { if (e.target === lightbox) lightbox.close(); });
    lightbox.addEventListener('close', function () { if (opener) opener.focus(); });

    // Swipe on touch screens
    var touchX = null;
    lightbox.addEventListener('touchstart', function (e) { touchX = e.touches[0].clientX; }, { passive: true });
    lightbox.addEventListener('touchend', function (e) {
      if (touchX === null) return;
      var dx = e.changedTouches[0].clientX - touchX;
      if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
      touchX = null;
    });
  }
})();
