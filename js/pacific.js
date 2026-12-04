// InnovateX 24-hour hackathon rebrand, applied after Next.js hydrates (same approach as timeline.js) so React never
// sees a hydration mismatch. Re-applied by a MutationObserver if React re-renders any of it.
(function () {
  var NAME = (window.HACKATHON && window.HACKATHON.name) || 'InnovateX';
  var FEE = (window.HACKATHON && window.HACKATHON.feeLabel) || '₹12,500';
  var DESC = 'InnovateX is a 24-hour hackathon, co-partnered with AWS, at SG Balekundri Institute of Technology, Belagavi, on 21–22 December 2026.';
  var SWAPS = [
    [/Yugaantar 2026/g, NAME + ' 2026'],
    [/Yugaantar/g, NAME],
    [/4 days, 1 events? and 3 Pro-Shows at /g, '24 hours of building at '],
    [/Scaler School of Technology/g, 'SG Balekundri Institute of Technology'],
    [/Bengaluru/g, 'Belagavi'],
    [/in November 2026/g, 'on 21–22 December 2026'],
    [/The last edition drew 4,000\+ attendees in 2025\./g, 'Co-partnered with AWS.'],
    [/November 2026\./g, '21–22 December 2026.'],
    [/\bback in\b/g, 'here in'],
    [/\bthe fest\b/g, 'the hackathon'],
    [/November/g, 'December']
  ];

  function swapText(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) { var p = n.parentNode && n.parentNode.nodeName; return p === 'SCRIPT' || p === 'STYLE' || (n.parentNode.closest && n.parentNode.closest('#about figure')) ? 2 : 1; }
    });
    var n, v, out;
    while ((n = w.nextNode())) {
      v = n.nodeValue; out = v;
      for (var i = 0; i < SWAPS.length; i++) out = out.replace(SWAPS[i][0], SWAPS[i][1]);
      if (out !== v) n.nodeValue = out;
    }
    root.querySelectorAll('[aria-label],[alt],[title]').forEach(function (el) {
      if (el.closest('#about figure')) return; // owned by sgbit-campus.js
      ['aria-label', 'alt', 'title'].forEach(function (a) {
        var v = el.getAttribute(a); if (!v) return;
        var out = v; for (var i = 0; i < SWAPS.length; i++) out = out.replace(SWAPS[i][0], SWAPS[i][1]);
        if (out !== v) el.setAttribute(a, out);
      });
    });
  }

  function head() {
    var t = NAME + ' 2026 · 24-hour hackathon with AWS';
    if (document.title !== t) document.title = t;
    [['name', 'description', DESC], ['property', 'og:description', DESC], ['name', 'twitter:description', DESC],
     ['property', 'og:title', t], ['name', 'twitter:title', t], ['property', 'og:site_name', NAME]].forEach(function (m) {
      // Next.js streams a second copy of the metadata into <body>, so update every match, not just the first.
      document.querySelectorAll('meta[' + m[0] + '="' + m[1] + '"]').forEach(function (el) {
        if (el.getAttribute('content') !== m[2]) el.setAttribute('content', m[2]);
      });
    });
    // Drop tags that still point at the original fest's domain (preview image, canonical URL, og:url).
    document.querySelectorAll('meta[content*="yugaantar" i], link[href*="yugaantar" i]').forEach(function (el) { el.remove(); });
  }

  function hero() {
    var logo = document.querySelector('.hp-logo');
    if (logo && !logo.querySelector('.pc-wordmark')) {
      var pic = logo.querySelector('picture'); if (pic) pic.style.display = 'none';
      var shine = logo.querySelector('.logo-shine'); if (shine) shine.style.display = 'none';
      var wm = document.createElement('span');
      wm.className = 'pc-wordmark'; wm.textContent = NAME.toUpperCase();
      logo.appendChild(wm);
    }
    var era = document.querySelector('.hp-line[style*="--n:0"], .hp-line');
    if (era && /Change of era/.test(era.textContent)) era.textContent = 'Code · Construct · Create';
    var navImg = document.querySelector('header img[src*="/art/logo-"], nav img[src*="/art/logo-"]');
    if (navImg && !navImg.dataset.pc) {
      navImg.dataset.pc = '1'; navImg.style.display = 'none';
      var nm = document.createElement('span'); nm.className = 'pc-navmark'; nm.textContent = NAME.toUpperCase();
      navImg.parentNode.insertBefore(nm, navImg.nextSibling);
    }
    var actions = document.querySelector('.hp-actions');
    if (actions && !document.querySelector('.pc-partner')) {
      var row = document.createElement('div'); row.className = 'pc-badges';
      row.innerHTML = '<div class="pc-partner">Co-partner <b>aws</b></div>' +
        '<div class="pc-partner pc-prize">Prize pool <b>₹30,000</b></div>';
      actions.parentNode.insertBefore(row, actions);
    }
  }

  // Header: keep only the wordmark and a Schedule link that jumps to the on-page timeline.
  // Uses data-* attributes because React rewrites className on re-render but leaves unknown attributes alone.
  function header() {
    var h = document.querySelector('header');
    if (!h) return;
    var sched = h.querySelector('[data-pc-sched]');
    h.querySelectorAll('a, button').forEach(function (el) {
      var href = el.getAttribute('href') || '';
      if (href === '#main' || href === '/' || el === sched || el.hasAttribute('data-pc-hide')) return;
      if (!sched && /^schedule$/i.test(el.textContent.trim())) { sched = el; return; }
      el.setAttribute('data-pc-hide', '');
    });
    if (!sched) return;
    if (sched.getAttribute('href') !== '#timeline') sched.setAttribute('href', '#timeline');
    if (!sched.hasAttribute('data-pc-sched')) {
      sched.setAttribute('data-pc-sched', '');
      // Capture phase so Next.js's <Link> never routes to the missing /schedule page.
      sched.addEventListener('click', function (e) {
        e.preventDefault(); e.stopImmediatePropagation();
        var t = document.getElementById('timeline');
        if (t) { t.scrollIntoView({ behavior: 'smooth' }); history.replaceState(null, '', '#timeline'); }
      }, true);
    }
  }

  function footer() {
    var f = document.querySelector('footer');
    var pic = f && f.querySelector('picture img[src*="/art/logo-"], picture img[srcset*="/art/logo-"]');
    pic = pic && pic.closest('picture');
    if (pic && !pic.dataset.pc) {
      pic.dataset.pc = '1'; pic.style.display = 'none';
      var fm = document.createElement('span'); fm.className = 'pc-footmark'; fm.textContent = NAME.toUpperCase();
      pic.parentNode.insertBefore(fm, pic.nextSibling);
    }
    if (!f) return;
    // Trim the footer to what this one-page hackathon site actually has: Schedule, FAQ and Register.
    // data-* attributes, not classes, because React rewrites className when it re-renders.
    var KEEP = /^(\/schedule|#timeline|\/#faq|#faq|\/register|\/auth)/;
    f.querySelectorAll('a').forEach(function (a) {
      var h = a.getAttribute('href') || '';
      if (/scaler\.com/.test(h)) { a.removeAttribute('href'); a.removeAttribute('target'); return; } // college line: plain text
      if (!h && a.textContent.trim()) return; // text with no link (the college line) stays
      if ((h && KEEP.test(h)) || a.hasAttribute('data-pc-hide')) return; // icon links with no target (e.g. Email) fall through and hide
      a.setAttribute('data-pc-hide', '');
      var li = a.closest('li'); if (li) li.setAttribute('data-pc-hide', '');
    });
    f.querySelectorAll('ul').forEach(function (ul) {
      if (!ul.querySelector('li:not([data-pc-hide])')) ul.setAttribute('data-pc-hide', '');
    });
    f.querySelectorAll('p').forEach(function (p) {
      if (/Same people\. New worlds\./.test(p.textContent)) p.textContent = 'Code · Construct · Create';
    });
  }

  function setIf(sel, test, text) {
    document.querySelectorAll(sel).forEach(function (el) { if (test.test(el.textContent) && el.textContent !== text) el.textContent = text; });
  }
  function copy() {
    setIf('#about p.typed', /every night!/, 'Twenty-four hours, four people per team, one problem drawn from a chit. Frame it offline, build it online with AWS, then take it to the grand stage.');
    document.querySelectorAll('#about .word').forEach(function (w) { if (w.textContent === 'back') w.textContent = 'here'; });
    setIf('#sponsors p', /Pro-Shows at/, '24 hours of building at SG Balekundri Institute of Technology, Belagavi, on 21–22 December 2026. Co-partnered with AWS, with a ₹30,000 prize pool.');
    var faq = [
      [/Some events are open|eligibility is listed per event/, 'Students from any college with a valid college ID, in teams of four.'],
      [/each event's page|event's form/, 'Register as a team on this site. Sign in, then fill in the hackathon registration form.'],
      [/When and where|27 to 29|Day 0|Electronic City/, NAME + ' runs 21–22 December 2026 at SG Balekundri Institute of Technology, Belagavi. Reporting is at 1:00 PM on 21 December, followed by the inaugural function at 2:00 PM; the event closes at 12:00 PM on 22 December. Lunch is not provided.'],
      [/Each event page shows its fee/, 'Registration fee is ' + FEE + ' per team of four. Payment is completed on the registration form.'],
      [/Each event page shows its prize pool/, 'Yes. The prize pool is ₹30,000, presented at the valedictory ceremony on 22 December.']
    ];
    document.querySelectorAll('#faq p').forEach(function (p) {
      for (var i = 0; i < faq.length; i++) if (faq[i][0].test(p.textContent) && p.textContent !== faq[i][1]) { p.textContent = faq[i][1]; break; }
    });
  }

  function sponsors() {
    var s = document.getElementById('sponsors');
    if (!s || s.querySelector('.pc-sponsor-card')) return;
    var head = s.querySelector('h2');
    var c = document.createElement('div');
    c.className = 'pc-sponsor-card';
    c.innerHTML = '<div class="k">Co-partner</div><div class="n">AWS</div><p>Amazon Web Services is co-partnering ' + NAME + ', the 24-hour hackathon.</p>';
    var at = head ? head.closest('header') || head : null;
    if (at && at.parentNode) at.parentNode.insertBefore(c, at.nextSibling); else s.prepend(c);
  }

  // Register / sign-in / fest-pass links all lead to the team registration page.
  var REG = /^\/(auth|pass)(\/|\?|$)/;
  function links() {
    document.querySelectorAll('a[href^="/auth"], a[href^="/pass"]').forEach(function (a) {
      var h = a.getAttribute('href');
      if (!REG.test(h)) return;
      if (h.indexOf('/pass') === 0) a.style.display = 'none'; // one event: the Register button replaces the fest pass
      a.setAttribute('href', '/register');
    });
  }
  // Capture phase runs before the Next.js client router, so it can't swallow the click.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var h = a.getAttribute('href');
    if (h === '/register' || REG.test(h)) { e.preventDefault(); e.stopPropagation(); location.href = '/register'; }
  }, true);

  var busy = false;
  function apply() {
    if (busy) return; busy = true;
    try { head(); hero(); header(); footer(); sponsors(); copy(); links(); swapText(document.body); } finally { busy = false; }
  }

  function hydrated(el) { for (var k in el) if (k.indexOf('__reactFiber$') === 0) return true; return false; }
  // Server-rendered elements, captured when this deferred script first runs (before React has hydrated
  // most of the page). Only these need a React fiber: nodes the site's own animation code creates later
  // (split-text lines, canvases) never get one, so waiting on them would stall until the timeout.
  var SSR = [];
  (function snapshot() {
    var roots = document.querySelectorAll('main, header, nav, footer');
    for (var r = 0; r < roots.length; r++) {
      SSR.push(roots[r]);
      var els = roots[r].querySelectorAll('*');
      for (var i = 0; i < els.length; i++) {
        var el = els[i], t = el.tagName;
        if (t === 'SCRIPT' || t === 'STYLE' || t === 'TEMPLATE' || t === 'CANVAS' || el.namespaceURI !== 'http://www.w3.org/1999/xhtml') continue;
        SSR.push(el);
      }
    }
  })();
  function allHydrated() {
    if (!SSR.length) return !!document.querySelector('main') && hydrated(document.querySelector('main'));
    for (var i = 0; i < SSR.length; i++) {
      var el = SSR[i];
      if (el.isConnected && !hydrated(el)) return false;  // detached = replaced during hydration, fine
    }
    return true;
  }
  function start() {
    var tries = 0;
    (function wait() {
      // Every node pacific.js may touch must already be hydrated, including nested Suspense
      // sections that hydrate after <main> itself. Gives up waiting after ~12s.
      if (!allHydrated() && ++tries < 60) return setTimeout(wait, 100);
      requestAnimationFrame(function () {
        apply();
        var pending = false;
        var mo = new MutationObserver(function () {
          if (busy || pending) return; pending = true;
          requestAnimationFrame(function () { pending = false; apply(); });
        });
        mo.observe(document.body, { childList: true, subtree: true, characterData: true });
        mo.observe(document.head, { childList: true, subtree: true, characterData: true });
      });
    })();
  }
  // Start polling right away; waiting for window 'load' (every image) delayed the rebrand on slow mobile loads.
  start();
})();
