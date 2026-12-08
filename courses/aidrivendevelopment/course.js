/* Mastering AI Driven Development — Module 1 course page
   Vanilla JS, no dependencies, no network calls of its own.

   What it does (all progressive enhancement; the page reads fine without it):
   1. Video facade per lesson: nothing from YouTube loads until the visitor clicks.
      The video ID is read from the lesson's "Watch on YouTube" link (a.c9-yt-link),
      the single place where each lesson's video is defined.
   2. Per-lesson availability: <article data-availability="available|soon">. "soon" lessons
      are skipped by Next buttons, the resume banner and the progress count.
   3. Progress memory (functional only): watched ticks + last lesson in localStorage
      under "aam_c009_m01_progress". No personal data, never sent anywhere.
   4. Resume banner, "Continue where I left off" (module menu), "Back to Module 1" buttons in the
      sections below the module (they return to the lesson the visitor left, else lesson 1),
      completion panel, active-lesson highlight, next-lesson focus.
   5. Page events (see EVENTS): fixed names, fixed or numeric params, only through the existing
      window.gtag and only when the visitor has already accepted analytics. No new tag,
      no CONSENT_VERSION change. Never sent: checkpoint ticks, the progress object, DOM text, URLs.
   6. Launch switch helper: sets Thinkific links from THINKIFIC_COURSE_URL.
   The visual phase switch itself is pure CSS: <body data-phase="prelaunch|launch">. */
(function () {
  'use strict';

  // ===== LAUNCH CONFIG (single place, together with <body data-phase>) =====
  // PLACEHOLDER: set to the real Thinkific course URL at launch. Empty = not configured.
  var THINKIFIC_COURSE_URL = '';
  // =======================================================================

  var STORAGE_KEY = 'aam_c009_m01_progress';
  var VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
  var lessons = Array.prototype.slice.call(document.querySelectorAll('.c9-lesson'));
  var count4 = lessons.length;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  // ---------- Availability ----------
  function isAvail(n) {
    var el = lessons[n - 1];
    return !!el && el.getAttribute('data-availability') !== 'soon';
  }
  var availList = [];
  for (var a = 1; a <= count4; a++) if (isAvail(a)) availList.push(a);
  var total = availList.length; // number of lessons that can be watched now

  // ---------- EVENTS (consent-gated page events) ----------
  // Allowed events and parameters are fixed here. Keep CONSENT_KEY/VERSION in sync with js/main.js.
  var CONSENT_KEY = 'aam_consent';
  var CONSENT_VERSION = 1;
  var LIST_LOCATIONS = ['next_step'];
  var THINKIFIC_LOCATIONS = ['hero', 'lesson', 'next_step'];
  var FAQ_KEYS = ['tools', 'length', 'free', 'modules', 'alone', 'after_launch', 'progress'];

  function consentGranted() {
    try {
      var c = JSON.parse(window.localStorage.getItem(CONSENT_KEY) || 'null');
      return !!(c && c.v === CONSENT_VERSION && c.analytics === 'granted' && typeof c.t === 'number' && c.t > Date.now() - 31536000000);
    } catch (_) { return false; }
  }
  // Fired only after analytics was accepted: nothing is queued before consent, so nothing is replayed later.
  function track(name, params) {
    if (!consentGranted() || typeof window.gtag !== 'function') return;
    try { window.gtag('event', name, params || {}); } catch (_) { /* never break the page */ }
  }
  function lessonId(n) { return n >= 1 && n <= 4 ? n : 0; }

  // ---------- Launch switch helper ----------
  $all('[data-thinkific]').forEach(function (el) {
    if (THINKIFIC_COURSE_URL) {
      el.setAttribute('href', THINKIFIC_COURSE_URL);
      el.setAttribute('rel', 'noopener');
    } else {
      el.removeAttribute('href');
      el.setAttribute('aria-disabled', 'true');
      el.classList.add('is-disabled');
      el.title = 'Course link is set at launch';
      if (document.body.getAttribute('data-phase') === 'launch' && window.console) {
        console.warn('course.js: THINKIFIC_COURSE_URL is empty; set it before launch.');
      }
    }
  });

  // ---------- Progress storage ----------
  var state = { watched: [], last: 0 };

  function load() {
    try {
      var raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
      if (raw && raw.v === 1 && Array.isArray(raw.watched)) {
        state.watched = raw.watched.filter(function (n) { return n >= 1 && n <= count4; });
        state.last = raw.last >= 1 && raw.last <= count4 ? raw.last : 0;
      }
    } catch (_) { /* storage blocked or corrupt: start empty */ }
  }
  function save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, watched: state.watched, last: state.last, t: Date.now() }));
    } catch (_) { /* storage blocked: progress lasts for this visit only */ }
  }
  function isDone(n) { return state.watched.indexOf(n) !== -1; }
  function watchedCount() { return availList.filter(isDone).length; }

  // ---------- Helpers ----------
  var progressText = $('#c9-progress-text');
  var progressBar = $('.c9-progress');
  var progressFill = $('.c9-progress-bar');
  var resumeBox = $('#c9-resume');
  var completeBox = $('#c9-complete');
  var resetBtn = $('.c9-reset');
  var continueLink = $('.c9-continue');
  var live = $('#c9-live');

  function lessonTitle(n) {
    var h = $('#lesson-' + n + '-title');
    return h ? h.textContent.trim() : 'Lesson ' + n;
  }
  function firstAvailable() { return availList.length ? availList[0] : 1; }
  function nextAvailableAfter(n) {
    for (var i = n + 1; i <= count4; i++) if (isAvail(i)) return i;
    return 0;
  }

  // Next buttons skip lessons that are not available; after the last one they lead to the self-check.
  $all('.c9-next').forEach(function (btn) {
    var article = btn.closest('.c9-lesson');
    var n = lessons.indexOf(article) + 1;
    var nx = nextAvailableAfter(n);
    if (nx) {
      btn.setAttribute('href', '#lesson-' + nx);
      btn.textContent = 'Next lesson: ' + lessonTitle(nx) + ' →';
    } else {
      btn.setAttribute('href', '#checkpoint');
      btn.textContent = 'Next: the Module 1 self-check →';
    }
  });
  $all('[data-c9-start]').forEach(function (a2) { a2.setAttribute('href', '#lesson-' + firstAvailable()); });

  // Navigation entries for lessons that are not available
  lessons.forEach(function (el, i) {
    var n = i + 1;
    var li = $('.c9-nav-list li:nth-child(' + n + ')');
    if (!li) return;
    var status = $('.c9-status', el);
    if (!isAvail(n)) {
      li.classList.add('is-soon');
      var t = $('.t', li);
      if (t) t.textContent = 'Coming soon';
      var sr = $('.c9-nav-done', li);
      if (sr) sr.textContent = ' (coming soon)';
      if (status) status.textContent = 'Added to this page soon';
    }
  });

  function resumeTarget() {
    if (!total) return 0;
    if (!watchedCount() && !availList.some(function (n) { return n === state.last; })) return 0;
    if (watchedCount() >= total) return -1; // all available lessons done
    var n = isAvail(state.last) ? state.last : firstAvailable();
    if (isDone(n)) {
      for (var i = n + 1; i <= count4; i++) if (isAvail(i) && !isDone(i)) return i;
      for (var j = 1; j < n; j++) if (isAvail(j) && !isDone(j)) return j;
    }
    return n;
  }

  function render() {
    var count = watchedCount();
    lessons.forEach(function (el, i) {
      var n = i + 1;
      if (!isAvail(n)) return;
      var done = isDone(n);
      el.classList.toggle('is-done', done);
      var status = $('.c9-status', el);
      if (status) status.textContent = done ? '✓ Watched' : 'Not watched yet';
      var mark = $('.c9-mark', el);
      if (mark) {
        mark.hidden = false;
        mark.setAttribute('aria-pressed', done ? 'true' : 'false');
        mark.textContent = done ? 'Watched ✓ (undo)' : 'Mark as watched';
      }
      var navItem = $('.c9-nav-list li:nth-child(' + n + ')');
      if (navItem) {
        navItem.classList.toggle('is-done', done);
        var sr = $('.c9-nav-done', navItem);
        if (sr) sr.textContent = done ? ' (watched)' : '';
      }
    });
    if (progressText) {
      progressText.textContent = total === count4
        ? count + ' of ' + total + ' lessons watched'
        : count + ' of ' + total + ' available lessons watched';
    }
    if (progressBar) {
      progressBar.setAttribute('aria-valuenow', String(count));
      progressBar.setAttribute('aria-valuemax', String(total));
    }
    if (progressFill) progressFill.style.width = (total ? Math.round(count / total * 100) : 0) + '%';
    if (completeBox) {
      var allDone = total > 0 && count >= total;
      completeBox.hidden = !allDone;
      var ct = $('#c9-complete-title');
      var cx = $('#c9-complete-text');
      if (ct) ct.textContent = total === count4 ? 'All four lessons watched' : 'All available lessons watched';
      if (cx) {
        cx.textContent = total === count4
          ? 'You have watched all four lessons. Work through the self-check below, then write the brief for your next real change.'
          : 'You have watched all available lessons. The remaining lessons will be added to this page.';
      }
    }
    if (resetBtn) resetBtn.hidden = !(state.watched.length || state.last);

    // Where the visitor left off: used by "Continue where I left off" and every "Back to Module 1" button.
    var rt = resumeTarget();
    var backHref = rt > 0 ? '#lesson-' + rt : (rt === -1 ? '#checkpoint' : '#lesson-' + firstAvailable());
    $all('[data-c9-return]').forEach(function (a3) {
      a3.setAttribute('href', backHref);
      a3.textContent = rt > 0 ? '← Back to Module 1 (Lesson ' + rt + ')' : '← Back to Module 1';
    });
    if (continueLink) {
      continueLink.hidden = rt === 0;
      continueLink.setAttribute('href', backHref);
    }

    if (resumeBox) {
      var target = resumeTarget();
      if (target === 0) {
        resumeBox.hidden = true;
      } else {
        var link = $('a', resumeBox);
        var msg = $('.c9-resume-msg', resumeBox);
        msg.textContent = '';
        var strong = document.createElement('strong');
        if (target === -1) {
          strong.textContent = total === count4 ? 'All four lessons watched.' : 'All available lessons watched.';
          msg.appendChild(strong);
          msg.appendChild(document.createTextNode(' Review the checkpoint and plan your next step.'));
          link.textContent = 'Go to the checkpoint';
          link.setAttribute('href', '#checkpoint');
        } else {
          strong.textContent = 'Continue where you left off:';
          msg.appendChild(strong);
          msg.appendChild(document.createTextNode(' Lesson ' + target + ' — ' + lessonTitle(target)));
          link.textContent = 'Continue';
          link.setAttribute('href', '#lesson-' + target);
        }
        resumeBox.hidden = false;
      }
    }
  }

  function setLast(n) { state.last = n; save(); }

  function announce(text) {
    if (!live) return;
    live.textContent = '';
    window.setTimeout(function () { live.textContent = text; }, 30);
  }

  // ---------- Mark as watched ----------
  lessons.forEach(function (el, i) {
    var n = i + 1;
    var mark = $('.c9-mark', el);
    if (!mark || !isAvail(n)) return;
    mark.addEventListener('click', function () {
      var wasComplete = total > 0 && watchedCount() >= total;
      var at = state.watched.indexOf(n);
      if (at === -1) {
        state.watched.push(n);
        announce('Lesson ' + n + ' marked as watched.');
        track('c9_lesson_mark_watched', { lesson_id: lessonId(n) });
        if (!wasComplete && watchedCount() >= total) track('c9_module_complete');
      } else {
        state.watched.splice(at, 1);
        announce('Lesson ' + n + ' marked as not watched.');
      }
      state.last = n;
      save();
      render();
    });
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      state = { watched: [], last: 0 };
      try { window.localStorage.removeItem(STORAGE_KEY); } catch (_) { /* ignore */ }
      render();
      announce('Progress reset.');
    });
  }

  // ---------- Next-lesson / resume links move focus to the target heading ----------
  function focusLessonFromHash(hash) {
    var m = /^#lesson-(\d+)$/.exec(hash || '');
    if (!m) return;
    var h = $('#lesson-' + m[1] + '-title');
    if (h) h.focus({ preventScroll: true });
  }
  document.addEventListener('click', function (e) {
    if (!(e.target instanceof Element)) return;
    var a2 = e.target.closest('a[href^="#lesson-"]');
    if (a2) {
      var hash = a2.getAttribute('href');
      window.setTimeout(function () { focusLessonFromHash(hash); }, 0);
    }
    // Events: fixed labels only
    if (e.target.closest('#c9-resume a, .c9-continue')) track('c9_resume_click');
    var listCta = e.target.closest('a[data-c9-list]');
    if (listCta) {
      var loc = listCta.getAttribute('data-c9-list');
      if (LIST_LOCATIONS.indexOf(loc) !== -1) track('c9_cta_list', { location: loc });
    }
    var tkCta = e.target.closest('a[data-thinkific]');
    if (tkCta) {
      var tl = tkCta.getAttribute('data-c9-loc');
      if (THINKIFIC_LOCATIONS.indexOf(tl) !== -1) track('c9_cta_thinkific', { location: tl });
    }
  });

  // <details> toggles do not bubble: listen in the capture phase.
  document.addEventListener('toggle', function (e) {
    var d = e.target;
    if (!(d instanceof Element) || !d.open) return;
    var deeper = d.getAttribute('data-c9-deeper');
    if (deeper !== null) {
      var id = parseInt(deeper, 10);
      if (lessonId(id)) track('c9_go_deeper_open', { lesson_id: id });
    }
    var key = d.getAttribute('data-faq-key');
    if (key && FAQ_KEYS.indexOf(key) !== -1) track('c9_faq_open', { faq_key: key });
  }, true);

  // ---------- Video facade ----------
  function parseVideoId(href) {
    try {
      var u = new URL(href, document.baseURI);
      var id = '';
      if (u.hostname === 'youtu.be') id = u.pathname.slice(1);
      else if (/(^|\.)youtube\.com$/.test(u.hostname)) id = u.searchParams.get('v') || '';
      return VIDEO_ID.test(id) ? id : '';
    } catch (_) { return ''; }
  }
  lessons.forEach(function (el, i) {
    var n = i + 1;
    var link = $('.c9-yt-link', el);
    var box = $('.c9-video', el);
    if (!link || !box) return;
    var id = parseVideoId(link.getAttribute('href'));
    var facade = $('.c9-facade', box);
    if (!id) {
      // Invalid or missing ID: keep the fallback link, remove the dead facade.
      if (facade) facade.remove();
      box.insertAdjacentHTML('beforeend', '<p class="c9-fallback" style="padding:16px">The video is not available yet.</p>');
      return;
    }
    // Placeholder marker (attribute on the link): visible badge until it is removed.
    if (link.hasAttribute('data-placeholder') && facade) {
      var badge = document.createElement('span');
      badge.className = 'c9-badge';
      badge.textContent = 'Placeholder video';
      facade.appendChild(badge);
    }

    function play(start) {
      var q = '?autoplay=1&rel=0&modestbranding=1';
      if (start > 0) q += '&start=' + Math.floor(start);
      var frame = document.createElement('iframe');
      frame.setAttribute('src', 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + q);
      frame.setAttribute('title', 'Lesson ' + n + ' video: ' + lessonTitle(n));
      frame.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture');
      frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      frame.setAttribute('loading', 'lazy');
      frame.setAttribute('allowfullscreen', '');
      var existing = $('iframe', box);
      var first = !existing;
      if (existing) existing.replaceWith(frame);
      else if (facade && facade.parentNode) facade.replaceWith(frame);
      else box.appendChild(frame);
      frame.focus();
      setLast(n);
      render();
      if (first) track('c9_lesson_play', { lesson_id: lessonId(n) });
    }

    if (facade) facade.addEventListener('click', function () { play(0); });
  });

  // ---------- Active lesson highlight ----------
  var navLinks = $all('.c9-nav-list a');
  if ('IntersectionObserver' in window && navLinks.length) {
    var visible = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { visible[en.target.id] = en.isIntersecting ? en.intersectionRatio : 0; });
      var best = null, bestRatio = 0;
      Object.keys(visible).forEach(function (id) { if (visible[id] > bestRatio) { best = id; bestRatio = visible[id]; } });
      if (!best) { navLinks.forEach(function (a2) { a2.removeAttribute('aria-current'); }); return; }
      navLinks.forEach(function (a2) {
        if (a2.getAttribute('href') === '#' + best) a2.setAttribute('aria-current', 'true');
        else a2.removeAttribute('aria-current');
      });
    }, { rootMargin: '-120px 0px -40% 0px', threshold: [0, 0.1, 0.3, 0.6, 1] });
    lessons.forEach(function (el) { io.observe(el); });
  }

  load();
  render();
})();
