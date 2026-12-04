// Hackathon timeline section, added after the Next.js page hydrates so React never sees it as a mismatch.
(function () {
  var DAY1 = [
    ['01:00 PM – 02:00 PM', 'Check-in', 'Team Reporting & Identity Verification', 'Teams report, verify ID, get their desk allotted and collect developer kits.'],
    ['02:00 PM – 03:00 PM', 'Keynote', 'Inaugural Function & Onboarding', 'Inaugural address, Wi-Fi credentials handed out and the hackathon rules explained.'],
    ['03:00 PM', 'Chit', 'Problem Context Allotted', 'Verified 4-member teams draw their problem chit and the hackathon clock starts. Internet stays off for the ideation round.'],
    ['03:00 PM – 06:00 PM', 'Phase 01 · Offline', 'Phase 01: Offline Ideation & Framing (3 Hours)', 'A strictly offline window to frame the solution; each team submits one ideation PDF before Phase 01 locks.']
  ];
  var NIGHT = [
    ['06:00 PM', 'Internet on', 'Phase 02 Unlocked', 'Internet goes live and the full problem statement and expected solution are released. Teams build on their own, without outside mentors.'],
    ['08:30 PM – 09:30 PM', 'Dinner', 'Dinner & Recharge', 'Dinner served; the build keeps going.'],
    ['12:00 AM', 'Midnight', 'Midnight Energy Station', 'Snacks and coffee to power the overnight stretch.'],
    ['07:00 AM', 'Breakfast', 'Morning Refuel', 'Breakfast during the final hour before code freeze.']
  ];
  var DAY2 = [
    ['08:00 AM Sharp', 'Code freeze', 'Code Freeze', 'Repositories and submission portals lock. No commits after the bell.'],
    ['08:00 AM – 09:00 AM', 'Audit', 'Technical Audit', 'The committee checks code authenticity, git history and rule compliance to pick the finalists.'],
    ['09:00 AM – 09:15 AM', 'Shortlist', 'Top 25 Finalist Teams Announced', 'The finalist teams are revealed.'],
    ['09:15 AM – 11:15 AM', 'Grand stage', 'Phase 03: Final Presentations', 'Finalists present their deck and a live demo of the prototype to the jury.'],
    ['11:15 AM – 12:00 PM', 'Awards', 'Valedictory & Prize Ceremony', 'Winners share the ₹30,000 prize pool; certificates handed out. The hackathon closes at 12:00 PM.']
  ];

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function list(items) {
    return '<ol class="tl-list">' + items.map(function (i) {
      return '<li class="tl-item"><span class="tl-time">' + esc(i[0]) + '</span><span class="tl-tag">' + esc(i[1]) +
        '</span><h3>' + esc(i[2]) + '</h3><p>' + esc(i[3]) + '</p></li>';
    }).join('') + '</ol>';
  }
  function col(cls, label, title, sub, items, extra) {
    return '<div class="tl-col pixel-bevel ' + cls + '"><div class="tl-col-head"><div class="tl-col-label">' + esc(label) +
      '</div><div class="tl-col-title">' + esc(title) + '</div><div class="tl-col-sub">' + esc(sub) + '</div>' + (extra || '') +
      '</div>' + list(items) + '</div>';
  }

  function build() {
    var s = document.createElement('section');
    s.id = 'timeline';
    s.className = 'tl-section paper section-y relative z-10 scroll-mt-16 px-4 sm:px-6 lg:px-10';
    s.setAttribute('aria-labelledby', 'timeline-title');
    s.innerHTML = content('timeline-title');
    return s;
  }

  function content(titleId) {
    return '<div class="tl-wrap">' +
        '<header><div class="tl-kicker">Official schedule · 21–22 December 2026</div>' +
        '<h2 id="' + titleId + '" class="tl-title">The 24-Hour Hackathon</h2>' +
        '<p class="tl-intro">Hosted at SG Balekundri Institute of Technology, Belagavi. Reporting at 1:00 PM on 21 December. Three offline hours to frame the idea, fourteen connected hours to build it, then the Top 25 take the grand stage before we close at 12:00 PM on 22 December.</p>' +
        '<div class="tl-stats">' +
          '<div class="tl-stat pixel-bevel"><b>17</b><span>Build hours</span></div>' +
          '<div class="tl-stat pixel-bevel"><b>3 + 14</b><span>Ideate + Build</span></div>' +
          '<div class="tl-stat pixel-bevel"><b>4</b><span>Members per team</span></div>' +
          '<div class="tl-stat pixel-bevel"><b>25</b><span>Finalist teams</span></div>' +
          '<div class="tl-stat pixel-bevel"><b>₹30K</b><span>Prize pool</span></div>' +
        '</div></header>' +
        '<div class="tl-grid">' +
          col('', 'Day 1 · Onboarding & ideation', '21 December', 'Check-in to Phase 01', DAY1) +
          col('tl-night', 'Phase 02 · Connected sprint', 'Build Overnight', '06:00 PM (21 Dec) – 08:00 AM (22 Dec)', NIGHT,
            '<div class="tl-clock">14:00:00<small>Consecutive build hours</small></div>') +
          col('', 'Day 2 · Audit, finals & awards', '22 December', 'Code freeze to prize ceremony', DAY2) +
        '</div>' +
        '<p class="tl-note">Code with intent. Construct with clarity. Create with purpose.</p>' +
      '</div>';
  }

  // "Schedule" links (nav, mobile menu, footer) open the schedule in a popup instead of the /schedule route,
  // which the clone doesn't have. Capture phase on window runs before Next's <Link> handler on the React root.
  var modal = null, lastFocus = null;
  function openSchedule() {
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'tl-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'tl-modal-title');
      modal.innerHTML = '<div class="tl-modal-backdrop" data-tl-close></div>' +
        '<div class="tl-modal-panel paper pixel-bevel" tabindex="-1">' +
          '<button type="button" class="tl-modal-close font-hud" data-tl-close aria-label="Close schedule">Close ✕</button>' +
          content('tl-modal-title') +
        '</div>';
      modal.addEventListener('click', function (e) { if (e.target.closest('[data-tl-close]')) closeSchedule(); });
      document.body.appendChild(modal);
    }
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.documentElement.classList.add('tl-modal-open');
    requestAnimationFrame(function () { modal.classList.add('is-open'); modal.querySelector('.tl-modal-close').focus(); });
    modal.querySelector('.tl-modal-panel').scrollTop = 0;
  }
  function closeSchedule() {
    if (!modal || modal.hidden) return;
    modal.classList.remove('is-open');
    modal.hidden = true;
    document.documentElement.classList.remove('tl-modal-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  window.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var path = a.getAttribute('href').split(/[?#]/)[0].replace(/\/$/, '');
    if (path !== '/schedule') return;
    e.preventDefault(); e.stopPropagation();
    openSchedule();
  }, true);
  document.addEventListener('keydown', function (e) {
    if (!modal || modal.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeSchedule(); return; }
    if (e.key === 'Tab') { // keep focus inside the popup
      var f = modal.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"])');
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  function mount() {
    if (document.getElementById('timeline')) return true;
    var anchor = document.getElementById('days') || document.getElementById('featured');
    if (!anchor || !anchor.parentNode) return false;
    anchor.parentNode.insertBefore(build(), anchor);
    if (location.hash === '#timeline') document.getElementById('timeline').scrollIntoView();
    return true;
  }

  // React tags every DOM node it has hydrated with a "__reactFiber$..." key. Inserting before that is done
  // makes React see an unexpected node and throw a hydration error (#418), so wait for the whole <main>.
  function hydrated(el) { for (var k in el) if (k.indexOf('__reactFiber$') === 0) return true; return false; }
  function ready() {
    var anchor = document.getElementById('days') || document.getElementById('featured');
    if (!anchor) return false;
    var kids = anchor.parentNode.children;
    for (var i = 0; i < kids.length; i++) if (!hydrated(kids[i])) return false;
    return hydrated(anchor.parentNode);
  }
  function start() {
    var tries = 0;
    (function wait() {
      if (!ready() && ++tries < 50) return setTimeout(wait, 200);
      requestAnimationFrame(function () {
        mount();
        new MutationObserver(function () { if (!document.getElementById('timeline')) mount(); })
          .observe(document.body, { childList: true, subtree: true });
      });
    })();
  }
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
})();
