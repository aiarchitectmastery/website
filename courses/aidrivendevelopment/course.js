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
   5a. Pre-launch soft gate (lessons 3-4 unlock with an email address via the MailerLite form
      C009-GATE-FORM, or with ?c9u=1 from an email link; fail-open when the form does not render in
      3 s) and the feedback box (MailerLite form C009-FEEDBACK) that opens after lesson 4 is marked
      as watched. Both exist only while <body data-phase="prelaunch">. Browser storage: aam_c9_unlock,
      aam_c9_email (pre-fills the feedback form; stays in this browser), aam_c9_feedback_open.
   5. Page events (see EVENTS): fixed names, fixed or numeric params, only through the existing
      window.gtag and only when the visitor has already accepted analytics. No new tag,
      no CONSENT_VERSION change. Never sent: the progress object, email addresses, field values, DOM text, URLs.
   6. Launch switch helper: sets Thinkific links from THINKIFIC_COURSE_URL.
   The visual phase switch itself is pure CSS: <body data-phase="prelaunch|launch">. */
(function () {
  'use strict';

  // ===== LAUNCH CONFIG (single place, together with <body data-phase>) =====
  // PLACEHOLDER: set to the real Thinkific course URL at launch. Empty = not configured.
  var THINKIFIC_COURSE_URL = '';

  // Optional MailerLite numeric webform ids (from list_forms/get_form). The success view is also detected
  // inside the form wrappers, so the page works while these are empty. Keep the ids in js/main.js leadForms.
  var GATE_FORM_ID = '49850136'; // C009-GATE-FORM (UbKDBe)
  var FEEDBACK_FORM_ID = '49881424'; // C009-FEEDBACK (7AsIK1)
  // =======================================================================

  var STORAGE_KEY = 'aam_c009_m01_progress';
  var UNLOCK_KEY = 'aam_c9_unlock';
  var EMAIL_KEY = 'aam_c9_email';
  var FEEDBACK_KEY = 'aam_c9_feedback_open';
  var GATE_LESSONS = [3, 4];
  var GATE_TIMEOUT_MS = 3000;
  var PRELAUNCH = document.body.getAttribute('data-phase') === 'prelaunch';
  var GATE_METHODS = ['form', 'email_link', 'fail_open'];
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

  // ---------- Gate and feedback state (prelaunch only) ----------
  function readJson(key) {
    try { return JSON.parse(window.localStorage.getItem(key) || 'null'); } catch (_) { return null; }
  }
  function writeJson(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* storage blocked: lasts for this visit */ }
  }
  var gateEl = PRELAUNCH ? $all('[data-c9-gate]') : [];
  var gateHost = 0; // the first available gated lesson hosts the single form instance
  GATE_LESSONS.forEach(function (n) { if (!gateHost && isAvail(n)) gateHost = n; });
  var gateOn = gateEl.length > 0 && gateHost > 0;
  var unlocked = gateOn && !!(readJson(UNLOCK_KEY) || {}).v; // persisted: form or email link
  var failOpen = false; // this visit only; never stored
  function isGated(n) {
    return gateOn && !unlocked && !failOpen && GATE_LESSONS.indexOf(n) !== -1 && isAvail(n);
  }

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

  // Next buttons skip lessons that are not available; after the last one they lead to the feedback box.
  $all('.c9-next').forEach(function (btn) {
    var article = btn.closest('.c9-lesson');
    var n = lessons.indexOf(article) + 1;
    var nx = nextAvailableAfter(n);
    if (nx) {
      btn.setAttribute('href', '#lesson-' + nx);
      btn.textContent = 'Next lesson: ' + lessonTitle(nx) + ' →';
    } else {
      btn.setAttribute('href', '#feedback');
      btn.textContent = 'Next: give your feedback →';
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
      var watchedNote = $('.c9-watched-note', el);
      if (watchedNote) watchedNote.hidden = isGated(n);
      var mark = $('.c9-mark', el);
      if (mark) {
        mark.hidden = isGated(n);
        mark.setAttribute('aria-pressed', done ? 'true' : 'false');
        mark.textContent = done ? 'Watched ✓ (undo)' : 'Mark as watched';
      }
      var navItem = $('.c9-nav-list li:nth-child(' + n + ')');
      if (navItem) {
        navItem.classList.toggle('is-done', done);
        var sr = $('.c9-nav-done', navItem);
        if (sr) sr.textContent = done ? ' (watched)' : (isGated(n) ? ' (email to unlock)' : '');
        var lockLabel = $('.t', navItem);
        if (lockLabel) {
          lockLabel.textContent = isGated(n) ? 'Email to unlock' : '';
          lockLabel.classList.toggle('is-lock', isGated(n));
        }
      }
    });
    renderGate();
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
    if (resetBtn) resetBtn.hidden = !(state.watched.length || state.last);

    // Where the visitor left off: used by "Continue where I left off" and every "Back to Module 1" button.
    var rt = resumeTarget();
    var backHref = rt > 0 ? '#lesson-' + rt : (rt === -1 ? '#feedback' : '#lesson-' + firstAvailable());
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
          msg.appendChild(document.createTextNode(' Tell me what to improve.'));
          link.textContent = 'Give feedback';
          link.setAttribute('href', '#feedback');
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
        var fbOpened = n === availList[availList.length - 1] && showFeedback();
        announce('Lesson ' + n + ' marked as watched.' + (fbOpened ? ' The feedback form is now open below the lessons.' : ''));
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
      try { window.localStorage.removeItem(STORAGE_KEY); window.localStorage.removeItem(EMAIL_KEY); } catch (_) { /* ignore */ }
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
    if (e.target.closest('a[href="#feedback"]')) {
      showFeedback();
      window.setTimeout(focusFeedback, 0);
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

  // ---------- Soft gate: lessons 3-4 (prelaunch only) ----------
  var gateWrap = $('#c9-gate-form');
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var emailSeen = '';

  function emailInput(wrap) { return wrap ? $('input[name="fields[email]"]', wrap) : null; }
  function validEmail(v) { return typeof v === 'string' && v.length <= 254 && EMAIL_RE.test(v); }

  function renderGate() {
    if (!gateOn) return;
    var closed = !unlocked && !failOpen;
    gateEl.forEach(function (panel) {
      var n = parseInt(panel.getAttribute('data-c9-gate'), 10);
      var article = lessons[n - 1];
      var locked = isGated(n);
      panel.hidden = !locked;
      var player = $('.c9-player', article);
      if (player) player.hidden = locked;
      var notice = $('.c9-gate-open', article);
      if (notice) notice.hidden = !(failOpen && !unlocked && isAvail(n));
    });
    $all('[data-c9-locked-only]').forEach(function (el) { el.hidden = !closed; });
    $all('[data-c9-unlocked-only]').forEach(function (el) { el.hidden = !unlocked; });
    // The join form never loaded (fail-open): nothing on the page may point to it.
    var formGone = failOpen && !unlocked;
    var joinSection = $('#join');
    if (joinSection) joinSection.hidden = formGone;
    // The next-step button is also a join link: it disappears once the viewer is on the list.
    $all('[data-c9-join-link]').forEach(function (el) { el.hidden = formGone || (unlocked && el.hasAttribute('data-c9-join')); });
    var joinForm = $('#c9-join-form');
    if (joinForm) joinForm.hidden = unlocked;
    var joinDone = $('#c9-join-done');
    if (joinDone) joinDone.hidden = !unlocked;
    var watch = $('[data-c9-join-watch]');
    if (watch) watch.setAttribute('href', '#lesson-' + gateHost);
  }

  function unlockGate(method) {
    if (!gateOn || unlocked || GATE_METHODS.indexOf(method) === -1) return;
    if (method === 'fail_open') {
      if (failOpen) return;
      failOpen = true;
    } else {
      unlocked = true;
      writeJson(UNLOCK_KEY, { v: 1, t: Date.now() });
      if (method === 'form') {
        if (!emailSeen) rememberEmail();
        if (validEmail(emailSeen)) writeJson(EMAIL_KEY, { v: 1, e: emailSeen, t: Date.now() });
      }
    }
    track('c9_gate_unlock', { method: method });
    render();
    if (method === 'form') {
      announce('You are on the list. Lessons 3 and 4 unlocked.');
      var watchLink = $('[data-c9-join-watch]');
      if (watchLink) watchLink.focus({ preventScroll: true });
    } else if (method === 'fail_open') {
      announce('The unlock form could not be loaded, so lessons 3 and 4 are open.');
    }
  }

  function rememberEmail() {
    var input = emailInput(gateWrap);
    var v = input && typeof input.value === 'string' ? input.value.trim() : '';
    if (validEmail(v)) emailSeen = v;
  }

  // MailerLite renders its success view inside the form wrapper; the callback name needs the numeric id.
  function isVisibleSuccess(el) {
    if (!el || !el.isConnected || el.getClientRects().length === 0) return false;
    for (var node = el; node; node = node.parentElement) {
      var style = window.getComputedStyle(node);
      if (node.hidden || style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0' ||
          node.getAttribute('aria-hidden') === 'true') return false;
    }
    return true;
  }
  function watchSuccess(wrap, formId, onSuccess) {
    if (!wrap) return;
    var fired = false;
    function fire() { if (fired) return; fired = true; onSuccess(); }
    if (/^[0-9]+$/.test(formId)) {
      var cb = 'ml_webform_success_' + formId;
      var original = window[cb];
      window[cb] = function () {
        if (typeof original === 'function') original.apply(this, arguments);
        fire();
      };
    }
    if (typeof MutationObserver !== 'function') return;
    var observer = new MutationObserver(function () {
      if (isVisibleSuccess($('.ml-form-successBody', wrap))) { fire(); observer.disconnect(); }
    });
    observer.observe(wrap, { attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-hidden'], childList: true, subtree: true });
  }
  function formRendered(wrap) {
    var host = wrap ? $('.ml-embedded', wrap) : null;
    return !!(host && host.children.length);
  }

  if (gateOn) {
    // One form instance, in the #join section; the gate panels link to it.
    if (gateWrap) {
      ['input', 'change', 'submit'].forEach(function (type) { gateWrap.addEventListener(type, rememberEmail, true); });
      watchSuccess(gateWrap, GATE_FORM_ID, function () { unlockGate('form'); });
    }

    // An email link (?c9u=1) opens the gate without the form; the parameter is removed from the address bar.
    try {
      var params = new URLSearchParams(window.location.search);
      if (params.has('c9u')) {
        var viaEmail = params.get('c9u') === '1';
        params.delete('c9u');
        var query = params.toString();
        window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : '') + window.location.hash);
        if (viaEmail) unlockGate('email_link');
      }
    } catch (_) { /* no URL API: the gate stays as it is */ }

    if (!unlocked) {
      track('c9_gate_view');
      // Fail-open: no viewer is left stuck behind a form that never loaded (ad blocker, network error).
      var gateStart = Date.now();
      (function checkForm() {
        if (unlocked || failOpen || formRendered(gateWrap)) return;
        if (Date.now() - gateStart >= GATE_TIMEOUT_MS) { unlockGate('fail_open'); return; }
        window.setTimeout(checkForm, 250);
      })();
    }
  }

  // ---------- Feedback box (prelaunch only) ----------
  var fbSection = PRELAUNCH ? $('#feedback') : null;
  var fbWrap = fbSection ? $('#c9-feedback-form') : null;
  var fbThanks = fbSection ? $('#c9-feedback-thanks') : null;
  var fbNav = $('#c9-nav-feedback');
  var fbState = (fbSection && readJson(FEEDBACK_KEY)) || {};

  function prefillEmail() {
    var rec = readJson(EMAIL_KEY);
    var input = emailInput(fbWrap);
    if (!rec || !validEmail(rec.e) || !input || input.value || input.getAttribute('data-c9-prefilled')) return false;
    input.value = rec.e;
    input.setAttribute('data-c9-prefilled', '1');
    ['input', 'change'].forEach(function (type) { input.dispatchEvent(new Event(type, { bubbles: true })); });
    return true;
  }

  // The embed shows its field labels as placeholders and names fields for screen readers by their field key.
  // The page puts the question above each field instead (wording fixed here; keys are the MailerLite field names).
  var FEEDBACK_QUESTIONS = {
    c9_fb_useful: 'How useful was Module 1 for your own work? (1 = not at all, 5 = very)',
    c9_fb_unclear: 'Where did you get lost or lose interest? (a lesson number or a moment)',
    c9_fb_try: 'What will you try first in your own work after this module?',
    c9_fb_next: 'What would you want from Modules 2–6 that Module 1 did not cover?',
    c9_fb_role: 'Your role and years of experience (optional)'
  };
  function decorateFeedback() {
    Object.keys(FEEDBACK_QUESTIONS).forEach(function (key) {
      var field = $('[name="fields[' + key + ']"]', fbWrap);
      var group = field ? field.closest('.ml-field-group') : null;
      if (!field || !group || field.getAttribute('data-c9-labelled') || $('label', group)) return;
      field.setAttribute('data-c9-labelled', '1');
      if (!field.id) field.id = 'c9-fb-' + key;
      var label = document.createElement('label');
      label.className = 'c9-fb-q';
      label.setAttribute('for', field.id);
      label.textContent = FEEDBACK_QUESTIONS[key];
      if (field.getAttribute('aria-required') === 'true') {
        var req = document.createElement('span');
        req.className = 'c9-fb-req';
        req.textContent = ' (required)';
        label.appendChild(req);
      }
      group.insertBefore(label, group.firstChild);
      field.removeAttribute('aria-label');
      field.setAttribute('placeholder', '');
    });
  }

  // Returns true when the box was opened by this call (it was closed before).
  function showFeedback() {
    if (!fbSection || !fbSection.hidden) return false;
    fbSection.hidden = false;
    if (fbNav) fbNav.hidden = false;
    writeJson(FEEDBACK_KEY, { v: 1, t: Date.now(), done: !!fbState.done });
    prefillEmail();
    return true;
  }
  function focusFeedback() {
    var h = fbSection && !fbSection.hidden ? $('#feedback-title') : null;
    if (h) h.focus({ preventScroll: true });
  }
  function feedbackSent() {
    fbState.done = true;
    writeJson(FEEDBACK_KEY, { v: 1, t: Date.now(), done: true });
    if (fbWrap) fbWrap.remove();
    if (fbThanks) fbThanks.hidden = false;
    announce('Thank you. Your feedback has been sent.');
  }

  if (fbSection) {
    if (fbState.done) {
      if (fbWrap) fbWrap.remove();
      if (fbThanks) fbThanks.hidden = false;
    } else {
      watchSuccess(fbWrap, FEEDBACK_FORM_ID, feedbackSent);
    }
    if (fbState.v || window.location.hash === '#feedback') showFeedback();
    window.addEventListener('hashchange', function () { if (window.location.hash === '#feedback') showFeedback(); });
    // The MailerLite embed may render after the box is open: label the questions and fill the email field when it appears.
    if (fbWrap) {
      decorateFeedback();
      if (typeof MutationObserver === 'function') {
        var fillWatch = new MutationObserver(function () {
          decorateFeedback();
          if (!fbSection.hidden) prefillEmail();
        });
        fillWatch.observe(fbWrap, { childList: true, subtree: true });
        window.setTimeout(function () { fillWatch.disconnect(); }, 60000);
      }
    }
  }

  load();
  render();
})();
