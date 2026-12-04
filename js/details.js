// "How it works" section: format, deliverables, judging, rules, disqualification, what to bring, contacts.
// Mounted right after #timeline (which timeline.js adds after hydration), so React never sees it.
(function () {
  var H = window.HACKATHON || {};
  var NAME = H.name || 'The hackathon';
  var PRIZE = H.prizePool || '';

  var STEPS = [
    ['01', 'Problem drawn on the day', 'Problem statements are revealed on campus. At 3:00 PM each verified team draws its chit and the clock starts. Phase 01 is a three-hour offline window to frame the solution and submit one ideation PDF.'],
    ['02', 'Build overnight', 'Internet goes live at 6:00 PM and the full problem statement is released. Build, test and iterate on a functional prototype through the night, with mentors from the organising team on the floor for system design, debugging and development help.'],
    ['03', 'Submit and present', 'Code freezes at 8:00 AM on 22 December. Every team submits a working prototype and its GitHub repository. After a technical audit, the Top 25 present their solution and a live demo to the judges.']
  ];
  var DELIVERABLES = [
    '<b>Ideation PDF</b> at the end of Phase 01 (6:00 PM, 21 Dec).',
    '<b>Working prototype</b> that runs live; mockups and pre-recorded videos don\'t count.',
    '<b>GitHub repository</b> with the full commit history from the hackathon window.',
    '<b>Pitch deck and live demo</b> for the Top 25 finalists on the grand stage.'
  ];
  var JUDGING = ['Innovation', 'Technical complexity', 'Feasibility', 'Impact', 'Presentation'];
  var RULES = [
    'Teams of exactly <b>four</b> students, each with a valid college ID.',
    'Bring your own laptops, chargers and devices.',
    '<b>Phase 01 is offline.</b> Internet is provided from 6:00 PM, when Phase 02 opens.',
    '<b>No pre-built projects.</b> All code must be written during the hackathon. Libraries, frameworks and public APIs are allowed.',
    'Every team must submit a working prototype and its GitHub repository by the code freeze.',
    'The <b>code freeze at 8:00 AM on 22 December</b> is absolute. Commits after it don\'t count.',
    'Participants stay on campus for the full duration. Food is provided.',
    'The judges\' decision is final.'
  ];
  var DQ = [
    'Plagiarism or copying code.',
    'Submitting an incomplete or non-functional prototype.',
    'Submitting a pre-existing project, cloning repositories without substantial original work, or fabricating git history.',
    'Presenting mockups or pre-rendered videos as live working software.',
    'Misconduct, harassment, damage to venue facilities, or disrupting the event.'
  ];
  var BRING = ['Laptop and charger', 'Physical college ID card (every member)', 'Phone and power bank', 'Extension board for your desk', 'Any offline docs or SDKs you need for Phase 01', 'Water bottle and overnight essentials'];
  var PROVIDED = ['Wi-Fi from 6:00 PM (Phase 02)', 'Desk and power for each team', 'Dinner, midnight snacks and coffee, breakfast', 'Mentor support through the night', 'Certificates for every participant', (PRIZE ? PRIZE + ' prize pool for the winners' : 'Prizes for the winners')];
  var CONTACTS = [['Ayman Dehalvi', '98869 36588'], ['Amol Kumbar', '63605 91740'], ['Zaveriya Mulla', '98808 44659']];

  function li(items, raw) { return items.map(function (t) { return '<li>' + (raw ? t : esc(t)) + '</li>'; }).join(''); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function build() {
    var s = document.createElement('section');
    s.id = 'rules';
    s.className = 'dt-section paper section-y relative z-10 scroll-mt-16 px-4 sm:px-6 lg:px-10';
    s.setAttribute('aria-labelledby', 'rules-title');
    s.innerHTML =
      '<div class="dt-wrap">' +
        '<header><div class="dt-kicker">Format, rules &amp; judging</div>' +
        '<h2 id="rules-title" class="dt-title">How it works</h2>' +
        '<p class="dt-intro">' + esc(NAME) + ' is one on-campus hackathon: 24 hours at SG Balekundri Institute of Technology, Belagavi, building and presenting functional prototypes. Here\'s what to expect and what we expect from you.</p></header>' +
        '<ol class="dt-steps">' + STEPS.map(function (st) {
          return '<li class="dt-card pixel-bevel"><span class="dt-step-n">' + st[0] + '</span><h3 class="dt-h" style="margin-top:.6rem">' + esc(st[1]) + '</h3><p>' + esc(st[2]) + '</p></li>';
        }).join('') + '</ol>' +
        '<div class="dt-grid">' +
          '<div class="dt-card pixel-bevel"><div class="dt-label">What you submit</div><h3 class="dt-h">Deliverables</h3><ul class="dt-list">' + li(DELIVERABLES, true) + '</ul></div>' +
          '<div class="dt-card pixel-bevel"><div class="dt-label">How winners are picked</div><h3 class="dt-h">Judging</h3>' +
            '<p>Finalists are scored on five criteria. Final rankings and prize winners' + (PRIZE ? ' (' + esc(PRIZE) + ' pool)' : '') + ' are decided from this evaluation.</p>' +
            '<div class="dt-chips">' + JUDGING.map(function (j) { return '<span class="dt-chip">' + esc(j) + '</span>'; }).join('') + '</div></div>' +
          '<div class="dt-card pixel-bevel"><div class="dt-label">Read before you register</div><h3 class="dt-h">Rules</h3><ul class="dt-list">' + li(RULES, true) + '</ul></div>' +
          '<div class="dt-card pixel-bevel"><div class="dt-label">Zero tolerance</div><h3 class="dt-h">Disqualification</h3><ul class="dt-list dt-no">' + li(DQ) + '</ul></div>' +
          '<div class="dt-card pixel-bevel" style="grid-column:1/-1"><div class="dt-label">Pack list</div><h3 class="dt-h">Bring &amp; provided</h3><div class="dt-pair">' +
            '<div><p class="dt-sub">You bring</p><ul class="dt-list">' + li(BRING) + '</ul></div>' +
            '<div><p class="dt-sub">We provide</p><ul class="dt-list">' + li(PROVIDED) + '</ul></div>' +
          '</div></div>' +
        '</div>' +
        '<div class="dt-card pixel-bevel dt-contacts"><div class="dt-label">Questions?</div><h3 class="dt-h">Contacts</h3><ul class="dt-people">' +
          CONTACTS.map(function (c) {
            return '<li class="dt-person"><b>' + esc(c[0]) + '</b><a href="tel:+91' + c[1].replace(/\s/g, '') + '">+91 ' + esc(c[1]) + '</a><span>Organising team</span></li>';
          }).join('') + '</ul></div>' +
      '</div>';
    return s;
  }

  function mount() {
    if (document.getElementById('rules')) return true;
    var tl = document.getElementById('timeline');
    if (!tl || !tl.parentNode) return false;
    tl.parentNode.insertBefore(build(), tl.nextSibling);
    if (location.hash === '#rules') document.getElementById('rules').scrollIntoView();
    return true;
  }

  // #timeline only exists once timeline.js has waited for hydration, so waiting for it is enough.
  var tries = 0;
  (function wait() {
    if (mount()) {
      new MutationObserver(function () { if (!document.getElementById('rules') && document.getElementById('timeline')) mount(); })
        .observe(document.body, { childList: true, subtree: true });
      return;
    }
    if (++tries < 150) setTimeout(wait, 100);
  })();
})();
