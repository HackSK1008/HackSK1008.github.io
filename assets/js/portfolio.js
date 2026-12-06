(function () {
  'use strict';
  var header = document.querySelector('.site-header');
  var toggle = document.querySelector('.nav-toggle');
  var links = document.getElementById('nav-links');
  var toTop = document.querySelector('.to-top');

  function onScroll() {
    var y = window.scrollY;
    if (header) header.classList.toggle('scrolled', y > 8);
    if (toTop) toTop.classList.toggle('show', y > 600);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (toggle && links) {
    toggle.addEventListener('click', function () {
      var open = links.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.innerHTML = open ? '<i class="bi bi-x-lg"></i>' : '<i class="bi bi-list"></i>';
    });
    links.addEventListener('click', function (e) {
      if (e.target.closest('a') && links.classList.contains('open')) toggle.click();
    });
  }

  // Highlight the nav link for the section in view
  var navAnchors = Array.prototype.slice.call(document.querySelectorAll('.nav-links a[href^="#"]'));
  var sections = navAnchors.map(function (a) { return document.querySelector(a.getAttribute('href')); }).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          navAnchors.forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + entry.target.id); });
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(function (s) { spy.observe(s); });
  }

  // Reveal on scroll
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add('in'); io.unobserve(entry.target); }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }

  var yr = document.getElementById('year');
  if (yr) yr.textContent = new Date().getFullYear();
})();

/* ---------- In-page viewer for PDFs and photos ---------- */
(function () {
  'use strict';
  var DOC = /\.pdf$/i, IMG = /\.(jpe?g|png|gif|webp)$/i;

  function pathOf(a) {
    var href = a.getAttribute('href') || '';
    if (/^(https?:)?\/\//i.test(href) || href.indexOf('mailto:') === 0) return null;
    return href.split('#')[0].split('?')[0];
  }
  function kindOf(a) {
    if (a.hasAttribute('download')) return null;
    var p = pathOf(a);
    if (!p) return null;
    if (DOC.test(p)) return 'pdf';
    if (IMG.test(p)) return 'img';
    return null;
  }
  function titleOf(a) {
    var img = a.querySelector('img');
    if (img && img.alt) return img.alt;
    var t = (a.textContent || '').replace(/\s+/g, ' ').trim();
    if (t) { t = t.replace(/\s*\((PDF|PPTX)\)$/i, '').replace(/^View\s+/i, ''); return t.charAt(0).toUpperCase() + t.slice(1); }
    var p = pathOf(a) || '';
    return decodeURIComponent(p.split('/').pop());
  }

  var overlay = document.createElement('div');
  overlay.className = 'viewer';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Document viewer');
  overlay.hidden = true;
  overlay.innerHTML =
    '<div class="viewer-box">' +
      '<div class="viewer-bar">' +
        '<div class="viewer-title"></div>' +
        '<div class="viewer-tools">' +
          '<span class="viewer-count"></span>' +
          '<a class="viewer-btn viewer-dl" download><i class="bi bi-download"></i><span>Download</span></a>' +
          '<a class="viewer-btn viewer-open" target="_blank" rel="noopener" title="Open in new tab" aria-label="Open in new tab"><i class="bi bi-box-arrow-up-right"></i></a>' +
          '<button type="button" class="viewer-btn viewer-close" aria-label="Close"><i class="bi bi-x-lg"></i></button>' +
        '</div>' +
      '</div>' +
      '<div class="viewer-body"></div>' +
      '<button type="button" class="viewer-nav prev" aria-label="Previous photo"><i class="bi bi-chevron-left"></i></button>' +
      '<button type="button" class="viewer-nav next" aria-label="Next photo"><i class="bi bi-chevron-right"></i></button>' +
    '</div>';
  document.body.appendChild(overlay);

  var body = overlay.querySelector('.viewer-body');
  var titleEl = overlay.querySelector('.viewer-title');
  var countEl = overlay.querySelector('.viewer-count');
  var dl = overlay.querySelector('.viewer-dl');
  var openNew = overlay.querySelector('.viewer-open');
  var prevBtn = overlay.querySelector('.prev');
  var nextBtn = overlay.querySelector('.next');
  var group = [], index = 0, lastFocus = null;

  function show(a) {
    var kind = kindOf(a), href = a.getAttribute('href');
    titleEl.textContent = titleOf(a);
    dl.href = href; openNew.href = href;
    dl.setAttribute('download', decodeURIComponent((pathOf(a) || '').split('/').pop()));
    body.innerHTML = '';
    if (kind === 'pdf') {
      body.className = 'viewer-body is-pdf';
      renderPdf(href);
    } else {
      var im = document.createElement('img');
      im.src = href; im.alt = titleEl.textContent;
      body.appendChild(im);
      body.className = 'viewer-body is-img';
    }
    var multi = group.length > 1;
    prevBtn.hidden = nextBtn.hidden = !multi;
    countEl.textContent = multi ? (index + 1) + ' / ' + group.length : '';
  }

  // PDFs are drawn with PDF.js so they display the same on every browser, phones included.
  var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  var pdfjsPromise = null, renderToken = 0;
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfjsPromise) return pdfjsPromise;
    pdfjsPromise = new Promise(function (resolve, reject) {
      var sc = document.createElement('script');
      sc.src = PDFJS + 'pdf.min.js';
      sc.onload = function () {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
        resolve(window.pdfjsLib);
      };
      sc.onerror = function () { pdfjsPromise = null; reject(new Error('pdf.js failed to load')); };
      document.head.appendChild(sc);
    });
    return pdfjsPromise;
  }
  function iframeFallback(href) {
    body.innerHTML = '';
    var f = document.createElement('iframe');
    f.src = href + '#view=FitH';
    f.title = titleEl.textContent;
    body.appendChild(f);
  }
  function renderPdf(href) {
    var token = ++renderToken;
    body.innerHTML = '<div class="viewer-loading"><span class="spinner"></span>Loading document…</div>';
    loadPdfJs().then(function (lib) {
      return lib.getDocument(href).promise;
    }).then(function (pdf) {
      if (token !== renderToken) return;
      var pages = document.createElement('div');
      pages.className = 'pdf-pages';
      body.innerHTML = '';
      body.appendChild(pages);
      var width = Math.min(body.clientWidth - 32, 980);
      var ratio = Math.min(window.devicePixelRatio || 1, 2);
      var chain = Promise.resolve();
      for (var n = 1; n <= pdf.numPages; n++) {
        (function (num) {
          chain = chain.then(function () {
            if (token !== renderToken) return;
            return pdf.getPage(num).then(function (page) {
              var base = page.getViewport({ scale: 1 });
              var vp = page.getViewport({ scale: (width / base.width) * ratio });
              var c = document.createElement('canvas');
              c.width = vp.width; c.height = vp.height;
              c.style.width = (vp.width / ratio) + 'px';
              c.setAttribute('aria-label', 'Page ' + num);
              pages.appendChild(c);
              return page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
            });
          });
        })(n);
      }
      return chain;
    }).catch(function () {
      if (token === renderToken) iframeFallback(href);
    });
  }

  function open(a) {
    var gal = a.closest('.gallery, .d-body');
    group = [a];
    if (kindOf(a) === 'img' && gal) {
      group = Array.prototype.slice.call(gal.querySelectorAll('a[href]')).filter(function (x) { return kindOf(x) === 'img'; });
      // de-duplicate by href, keep order
      var seen = {};
      group = group.filter(function (x) { var h = x.getAttribute('href'); if (seen[h]) return false; seen[h] = 1; return true; });
    }
    index = Math.max(0, group.map(function (x) { return x.getAttribute('href'); }).indexOf(a.getAttribute('href')));
    lastFocus = document.activeElement;
    show(group[index]);
    overlay.hidden = false;
    document.documentElement.classList.add('viewer-open-lock');
    overlay.querySelector('.viewer-close').focus();
  }

  function close() {
    renderToken++;
    overlay.hidden = true;
    body.innerHTML = '';
    document.documentElement.classList.remove('viewer-open-lock');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function step(d) {
    if (group.length < 2) return;
    index = (index + d + group.length) % group.length;
    show(group[index]);
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href]');
    if (!a || overlay.contains(a)) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    if (!kindOf(a)) return;
    e.preventDefault();
    open(a);
  });
  overlay.querySelector('.viewer-close').addEventListener('click', close);
  prevBtn.addEventListener('click', function () { step(-1); });
  nextBtn.addEventListener('click', function () { step(1); });
  overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
  document.addEventListener('keydown', function (e) {
    if (overlay.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
  });
})();

/* ---------- Light / dark theme toggle ---------- */
(function () {
  'use strict';
  var root = document.documentElement;
  function stored() { try { return localStorage.getItem('theme'); } catch (e) { return null; } }
  function apply(t) {
    root.setAttribute('data-theme', t);
    document.querySelectorAll('.theme-toggle').forEach(function (b) {
      b.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      b.setAttribute('title', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    });
  }
  apply(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.theme-toggle');
    if (!b) return;
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    apply(next);
    try { localStorage.setItem('theme', next); } catch (err) {}
  });
  if (window.matchMedia) {
    var mq = matchMedia('(prefers-color-scheme: dark)');
    var onChange = function (ev) { if (!stored()) apply(ev.matches ? 'dark' : 'light'); };
    if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
  }
})();
