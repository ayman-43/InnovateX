// Team registration form: builds the member fields, validates, keeps a draft in this browser, posts to /api/register.
(function () {
  var H = window.HACKATHON || { name: 'Hackathon', teamSize: 4 };
  var SIZE = H.teamSize || 4;
  var DRAFT_KEY = 'hackathon-register-draft';
  var form = document.getElementById('rg-form');
  var alertBox = document.getElementById('rg-alert');
  var btn = document.getElementById('rg-btn');

  // Event details from event.js
  document.title = 'Register · ' + H.name;
  document.querySelectorAll('[data-name]').forEach(function (e) { e.textContent = H.name; });
  document.querySelectorAll('[data-dates]').forEach(function (e) { e.textContent = H.dates; });
  document.querySelectorAll('[data-prize]').forEach(function (e) { e.textContent = H.prizePool; });
  document.querySelectorAll('[data-checkin]').forEach(function (e) { e.textContent = H.checkIn; });

  var YEARS = ['1st year', '2nd year', '3rd year', '4th year', 'Postgraduate'];
  var MEMBER_FIELDS = [
    ['name', 'Full name', 'text', 'name', true],
    ['email', 'Email', 'email', 'email', true],
    ['phone', 'Phone', 'tel', 'tel', true],
    ['collegeId', 'College ID / USN', 'text', 'off', true],
    ['year', 'Year of study', 'select', '', true],
    ['branch', 'Branch / course', 'text', 'off', true],
    ['github', 'GitHub username', 'text', 'off', false]
  ];

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Build the member blocks
  var wrap = document.getElementById('rg-members');
  var html = '';
  for (var i = 0; i < SIZE; i++) {
    html += '<div class="rg-member"><h3>Member ' + (i + 1) + (i === 0 ? ' <span class="rg-badge">Team leader</span>' : '') + '</h3><div class="rg-grid">';
    MEMBER_FIELDS.forEach(function (f) {
      var n = 'm' + i + '_' + f[0];
      var label = '<span>' + f[1] + (f[4] ? '' : ' <em>Optional</em>') + '</span>';
      var control = f[2] === 'select'
        ? '<select name="' + n + '"' + (f[4] ? ' required' : '') + '><option value="">Choose one</option>' +
            YEARS.map(function (y) { return '<option>' + y + '</option>'; }).join('') + '</select>'
        : '<input name="' + n + '" type="' + f[2] + '"' + (f[4] ? ' required' : '') + ' autocomplete="' + (f[3] === 'off' ? 'off' : (i === 0 ? f[3] : 'off')) + '"' +
            (f[2] === 'tel' ? ' inputmode="tel" placeholder="10-digit mobile"' : '') + (f[0] === 'github' ? ' placeholder="username"' : '') +
            ' maxlength="' + (f[0] === 'email' ? 120 : 80) + '"/>';
      html += '<label class="rg-field">' + label + control + '<span class="rg-err" aria-live="polite"></span></label>';
    });
    html += '</div></div>';
  }
  wrap.innerHTML = html;

  // Validation (the server repeats these checks)
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  function phoneDigits(v) { return String(v).replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, ''); }
  function checkField(el) {
    var v = el.value.trim(), msg = '', name = el.name, kind = name.replace(/^m\d_/, '');
    if (el.required && !v) msg = 'Required';
    else if (v && kind === 'email' && !EMAIL.test(v)) msg = 'Enter a valid email';
    else if (v && kind === 'phone' && !/^[6-9]\d{9}$/.test(phoneDigits(v))) msg = 'Enter a 10-digit Indian mobile number';
    else if (v && kind === 'collegeId' && !/^[A-Za-z0-9\-\/]{3,20}$/.test(v)) msg = 'Letters, digits, - or / only';
    else if (v && kind === 'github' && !/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(v.replace(/^@/, ''))) msg = 'Not a valid GitHub username';
    else if (v && name === 'teamName' && v.length < 2) msg = 'At least 2 characters';
    var label = el.closest('.rg-field');
    if (label) { label.classList.toggle('rg-bad', !!msg); var e = label.querySelector('.rg-err'); if (e) e.textContent = msg; }
    el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    return msg;
  }
  function checkDuplicates() {
    var seen = {}, dups = [];
    ['email', 'phone', 'collegeId'].forEach(function (k) {
      seen = {};
      for (var i = 0; i < SIZE; i++) {
        var el = form.elements['m' + i + '_' + k], v = el.value.trim().toLowerCase();
        if (k === 'phone') v = phoneDigits(v);
        if (!v) continue;
        if (seen[v] !== undefined) {
          dups.push('Members ' + (seen[v] + 1) + ' and ' + (i + 1) + ' share the same ' + { email: 'email', phone: 'phone number', collegeId: 'college ID' }[k] + '.');
          var lbl = el.closest('.rg-field'); lbl.classList.add('rg-bad'); lbl.querySelector('.rg-err').textContent = 'Duplicate of member ' + (seen[v] + 1);
        } else seen[v] = i;
      }
    });
    return dups;
  }

  form.addEventListener('blur', function (e) { if (e.target.name && e.target.type !== 'checkbox') checkField(e.target); }, true);
  form.addEventListener('change', function (e) {
    if (e.target.type === 'checkbox') e.target.closest('.rg-check').classList.toggle('rg-bad', !e.target.checked);
  });

  // Draft persistence
  function save() {
    try {
      var d = {};
      Array.prototype.forEach.call(form.elements, function (el) { if (el.name && el.type !== 'checkbox') d[el.name] = el.value; });
      localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    } catch (e) {}
  }
  try {
    var draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    if (draft) Object.keys(draft).forEach(function (k) { if (form.elements[k]) form.elements[k].value = draft[k]; });
  } catch (e) {}
  form.addEventListener('input', save);

  function showErrors(list) {
    alertBox.hidden = false;
    alertBox.innerHTML = '<b>Please fix ' + (list.length === 1 ? 'this' : 'these') + ' before submitting:</b><ul>' +
      list.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>';
    alertBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function collect() {
    var v = function (n) { return form.elements[n].value.trim(); };
    var members = [];
    for (var i = 0; i < SIZE; i++) {
      var m = {};
      MEMBER_FIELDS.forEach(function (f) { m[f[0]] = v('m' + i + '_' + f[0]); });
      m.phone = phoneDigits(m.phone); m.github = m.github.replace(/^@/, '');
      members.push(m);
    }
    return {
      teamName: v('teamName'), institution: v('institution'), city: v('city'), source: v('source'), members: members,
      agreeStudents: form.elements.agreeStudents.checked, agreeRules: form.elements.agreeRules.checked, agreeContact: form.elements.agreeContact.checked
    };
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    alertBox.hidden = true;
    var bad = [], first = null;
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name) return;
      if (el.type === 'checkbox') {
        if (el.required && !el.checked) { el.closest('.rg-check').classList.add('rg-bad'); bad.push('Tick all three rule boxes.'); first = first || el; }
        return;
      }
      if (checkField(el)) { bad.push('Check the highlighted fields.'); first = first || el; }
    });
    var dups = checkDuplicates();
    bad = bad.filter(function (m, i) { return bad.indexOf(m) === i; }).concat(dups);
    if (bad.length) { showErrors(bad); if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, 400); return; }

    btn.disabled = true; btn.textContent = 'Submitting…';
    fetch('/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(collect()) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, errors: ['The server sent an unexpected reply (' + r.status + ').'] }; }); })
      .then(function (res) {
        if (!res.ok) { showErrors(res.errors || ['Registration failed. Please try again.']); return; }
        try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
        done(res.team);
      })
      .catch(function () { showErrors(['Could not reach the server. Check your connection and try again.']); })
      .finally(function () { btn.disabled = false; btn.textContent = 'Submit registration'; });
  });

  function done(t) {
    form.hidden = true;
    document.querySelector('.rg-intro').hidden = true;
    var box = document.getElementById('rg-done');
    document.getElementById('rg-done-team').textContent = t.teamName;
    document.getElementById('rg-done-id').textContent = t.id;
    var rows = [['Team', t.teamName], ['College', t.institution + ', ' + t.city]].concat(t.members.map(function (m, i) {
      return [(i === 0 ? 'Leader' : 'Member ' + (i + 1)), m.name + ' · ' + m.email];
    }));
    document.getElementById('rg-done-summary').innerHTML = rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('');
    box.hidden = false;
    window.scrollTo(0, 0);
    box.focus();
  }
})();
