// Team registration form + UPI checkout & UTR verification flow.
(function () {
  var H = window.HACKATHON || { name: 'Hackathon', teamSize: 4, feeAmount: 1, feeLabel: '₹1' };
  var SIZE = H.teamSize || 4;
  var DRAFT_KEY = 'hackathon-register-draft';
  var ORDER_KEY = 'hackathon-active-order';

  var introBox = document.querySelector('.rg-intro');
  var form = document.getElementById('rg-form');
  var alertBox = document.getElementById('rg-alert');
  var btn = document.getElementById('rg-btn');

  var payBox = document.getElementById('rg-pay');
  var payAlert = document.getElementById('rg-pay-alert');
  var payAction = document.getElementById('rg-pay-action');
  var timerEl = document.getElementById('rg-timer');
  var timerBox = document.getElementById('rg-timer-box');
  var doneBox = document.getElementById('rg-done');

  document.title = 'Register · ' + H.name;
  document.querySelectorAll('[data-name]').forEach(function (e) { e.textContent = H.name; });
  document.querySelectorAll('[data-dates]').forEach(function (e) { e.textContent = H.dates; });
  document.querySelectorAll('[data-prize]').forEach(function (e) { e.textContent = H.prizePool; });
  document.querySelectorAll('[data-fee]').forEach(function (e) { e.textContent = H.feeLabel || ('₹' + (H.feeAmount || 12500).toLocaleString('en-IN')); });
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

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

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
      for (var j = 0; j < SIZE; j++) {
        var el = form.elements['m' + j + '_' + k], v = el.value.trim().toLowerCase();
        if (k === 'phone') v = phoneDigits(v);
        if (!v) continue;
        if (seen[v] !== undefined) {
          dups.push('Members ' + (seen[v] + 1) + ' and ' + (j + 1) + ' share the same ' + { email: 'email', phone: 'phone number', collegeId: 'college ID' }[k] + '.');
          var lbl = el.closest('.rg-field'); lbl.classList.add('rg-bad'); lbl.querySelector('.rg-err').textContent = 'Duplicate of member ' + (seen[v] + 1);
        } else seen[v] = j;
      }
    });
    return dups;
  }

  form.addEventListener('blur', function (e) { if (e.target.name && e.target.type !== 'checkbox') checkField(e.target); }, true);
  form.addEventListener('change', function (e) {
    if (e.target.type === 'checkbox') e.target.closest('.rg-check').classList.toggle('rg-bad', !e.target.checked);
  });

  function saveDraft() {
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
  form.addEventListener('input', saveDraft);

  function showBoxErrors(box, list) {
    box.hidden = false;
    box.innerHTML = '<b>Please fix ' + (list.length === 1 ? 'this' : 'these') + ':</b><ul>' +
      list.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>';
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function collect() {
    var v = function (n) { return form.elements[n].value.trim(); };
    var members = [];
    for (var j = 0; j < SIZE; j++) {
      var m = {};
      MEMBER_FIELDS.forEach(function (f) { m[f[0]] = v('m' + j + '_' + f[0]); });
      m.phone = phoneDigits(m.phone); m.github = m.github.replace(/^@/, '');
      members.push(m);
    }
    return {
      teamName: v('teamName'), institution: v('institution'), city: v('city'), source: v('source'), members: members,
      agreeStudents: form.elements.agreeStudents.checked, agreeRules: form.elements.agreeRules.checked, agreeContact: form.elements.agreeContact.checked
    };
  }

  var activeSession = null;
  var pollTimer = null;
  var clockTimer = null;

  function saveOrderSession(team, orderToken) {
    activeSession = { teamId: team.id, orderToken: orderToken };
    try { localStorage.setItem(ORDER_KEY, JSON.stringify(activeSession)); } catch (e) {}
  }
  function clearOrderSession() {
    activeSession = null;
    stopTimers();
    try { localStorage.removeItem(ORDER_KEY); } catch (e) {}
  }
  function stopTimers() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
  }

  function startCountdown(expiresAtIso) {
    if (clockTimer) clearInterval(clockTimer);
    if (!expiresAtIso) { timerEl.textContent = '--:--'; return; }
    var target = Date.parse(expiresAtIso);
    function tick() {
      var left = Math.max(0, Math.floor((target - Date.now()) / 1000));
      var mm = String(Math.floor(left / 60)).padStart(2, '0');
      var ss = String(left % 60).padStart(2, '0');
      timerEl.textContent = mm + ':' + ss;
      timerEl.classList.toggle('is-low', left < 60);
      if (left === 0 && activeSession) pollStatus();
    }
    tick();
    clockTimer = setInterval(tick, 1000);
  }

  function startPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(pollStatus, 5000);
  }

  function pollStatus() {
    if (!activeSession) return;
    fetch('/api/orders/' + encodeURIComponent(activeSession.teamId) + '/status?token=' + encodeURIComponent(activeSession.orderToken))
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res.ok) return;
        renderCheckout(res.team, res.payment, false);
      })
      .catch(function () {});
  }

  function compressScreenshot(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error('Please select your payment screenshot image.'));
      if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
        return reject(new Error('Payment screenshot must be PNG, JPG, or WebP.'));
      }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Could not read the selected image.')); };
      reader.onload = function () {
        var rawUrl = reader.result;
        var img = new Image();
        img.onerror = function () { reject(new Error('Invalid image file.')); };
        img.onload = function () {
          var maxDim = 1400;
          var w = img.width, h = img.height;
          if (w <= maxDim && h <= maxDim && file.size <= 750 * 1024) {
            return resolve(rawUrl);
          }
          var scale = Math.min(1, maxDim / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * scale));
          var ch = Math.max(1, Math.round(h * scale));
          var canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          canvas.getContext('2d').drawImage(img, 0, 0, cw, ch);
          var out = canvas.toDataURL('image/jpeg', 0.84);
          resolve(out);
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function utrFormHtml(p) {
    var note = p.reviewNote
      ? '<div class="rg-alert"><b>Previous UTR not verified:</b> ' + esc(p.reviewNote) + ' Check your UPI app and try again.</div>'
      : '';
    return '<form class="rg-utr-box" id="rg-utr-form" novalidate>' +
      note +
      '<h3>Already paid? Enter your 12-digit UTR &amp; upload screenshot</h3>' +
      '<p class="rg-help" style="margin:0">Open your UPI app\'s transaction details, enter the 12-digit <b>UTR / UPI Ref. No.</b>, and attach the payment screenshot (' + p.utrAttemptsLeft + ' attempt' + (p.utrAttemptsLeft === 1 ? '' : 's') + ' left).</p>' +
      '<div class="rg-utr-row">' +
        '<label class="rg-field">12-digit UTR / Ref No.<input name="utr" inputmode="numeric" maxlength="12" autocomplete="off" required placeholder="e.g. 434012345678"/></label>' +
        '<label class="rg-field"><span>Payer UPI / Name <em>Optional</em></span><input name="payerUpi" maxlength="80" autocomplete="off" placeholder="if paid by teammate/parent"/></label>' +
      '</div>' +
      '<label class="rg-field">Payment Screenshot (PNG / JPG / WebP)<input class="rg-file-input" type="file" name="screenshot" accept="image/png,image/jpeg,image/webp" required/></label>' +
      '<div class="rg-shot-preview" id="rg-shot-preview" hidden><img id="rg-shot-img" alt="Selected payment screenshot"/><span id="rg-shot-name"></span></div>' +
      '<div class="rg-submit"><button type="submit" class="rg-btn rg-btn-sm" id="rg-utr-btn">Submit UTR &amp; Screenshot</button></div>' +
    '</form>';
  }

  function renderCheckout(team, p, shouldFocus) {
    if (p.status === 'paid') {
      stopTimers();
      clearOrderSession();
      showDone(team, p);
      return;
    }

    form.hidden = true;
    introBox.hidden = true;
    doneBox.hidden = true;
    payBox.hidden = false;
    payAlert.hidden = true;

    document.getElementById('rg-pay-amt').textContent = '₹' + Number(p.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    document.getElementById('rg-pay-payee').textContent = 'Paying to ' + (p.payeeName || 'InnovateX SGBIT');
    document.getElementById('rg-pay-team-id').textContent = team.id;
    document.getElementById('rg-pay-team-name').textContent = team.teamName;
    document.getElementById('rg-pay-order-id').textContent = p.orderId || '—';

    var pill = document.getElementById('rg-pay-status-pill');
    var labels = { pending: 'Pending payment', review: 'Verifying UTR', expired: 'Order expired', paid: 'Paid' };
    pill.textContent = labels[p.status] || p.status;
    pill.className = 'rg-pill rg-pill-' + p.status;

    timerBox.hidden = p.status !== 'pending';
    if (p.status === 'pending') {
      startCountdown(p.expiresAt);
      startPolling();
    } else if (p.status === 'review') {
      if (clockTimer) clearInterval(clockTimer);
      startPolling();
    } else {
      stopTimers();
    }

    var out = '';
    if (p.test) {
      out += '<div class="rg-warn"><b>SANDBOX MODE:</b> Gateway test order active (no real money charged).</div>';
    }
    if (!p.merchantConfigured) {
      out += '<div class="rg-warn"><b>Organizer setup required:</b> Merchant UPI ID is not configured yet. Add <code>MERCHANT_UPI_ID</code> (or <code>UPI_GATEWAY_URL</code> + API credentials) in <code>.env</code> and restart the server before accepting live payments.</div>';
    }

    if (p.status === 'review') {
      out += '<div class="rg-info"><b>UTR &amp; payment screenshot submitted — verification in progress.</b><br/>' +
        'Submitted UTR: <code>' + esc(p.submittedUtr || '') + '</code>' + (p.hasScreenshot ? ' · Screenshot attached ✓' : '') + '. Do <b>not</b> pay again. Once the organising team confirms this ₹' + Number(p.amount).toLocaleString('en-IN') + ' transfer, this page updates automatically and you will receive your confirmation email.' +
        (p.paymentUrl ? '<br/><br/><a class="rg-btn rg-btn-sm rg-btn-ghost" href="' + esc(p.paymentUrl) + '" target="_blank" rel="noopener">View gateway status page</a>' : '') +
        '</div>';
    } else if (p.status === 'expired') {
      out += '<div class="rg-warn"><b>This payment order expired.</b> Generate a fresh QR / payment order below to continue.</div>' +
        '<div class="rg-submit"><button type="button" class="rg-btn rg-btn-sm" id="rg-refresh-btn">Generate fresh payment QR</button></div>';
      if (p.acceptsUtr) {
        out += utrFormHtml(p);
      }
    } else {
      if (p.upiIntent && window.InnovateXQR) {
        var qrSvg = window.InnovateXQR.svg(p.upiIntent, 210);
        out += '<div class="rg-qr-wrap">' +
          '<div><b>Scan &amp; pay ₹' + Number(p.amount).toLocaleString('en-IN') + ' with any UPI app</b></div>' +
          '<div class="rg-qr-box">' + qrSvg + '</div>' +
          '<div class="rg-upi-apps">' +
            (p.upiApps || []).map(function (a) {
              return '<span class="rg-upi-chip"><img src="' + esc(a.icon) + '" alt=""/>' + esc(a.name) + '</span>';
            }).join('') +
          '</div>' +
          '<div class="rg-mobile-upi">' +
            '<a class="rg-btn rg-btn-sm" href="' + esc(p.upiIntent) + '">Pay ₹' + Number(p.amount).toLocaleString('en-IN') + ' in UPI app</a>' +
          '</div>' +
          (p.upiId
            ? '<div class="rg-upi-id-row"><div><div class="rg-pay-label">Merchant UPI ID</div><code>' + esc(p.upiId) + '</code></div>' +
              '<button type="button" class="rg-btn rg-btn-sm rg-btn-ghost" id="rg-copy-upi">Copy</button></div>'
            : '') +
        '</div>';
      }
      if (p.paymentUrl) {
        out += '<div class="rg-submit"><a class="rg-btn" href="' + esc(p.paymentUrl) + '" target="_blank" rel="noopener">Open gateway checkout (₹' + Number(p.amount).toLocaleString('en-IN') + ')</a>' +
          '<button type="button" class="rg-btn rg-btn-ghost" id="rg-check-now">Check payment status</button></div>';
      }
      if (p.acceptsUtr) {
        out += utrFormHtml(p);
      }
    }

    payAction.innerHTML = out;

    var copyBtn = document.getElementById('rg-copy-upi');
    if (copyBtn && p.upiId) {
      copyBtn.addEventListener('click', function () {
        navigator.clipboard && navigator.clipboard.writeText(p.upiId).then(function () {
          copyBtn.textContent = 'Copied';
          setTimeout(function () { copyBtn.textContent = 'Copy'; }, 1800);
        });
      });
    }

    var checkNow = document.getElementById('rg-check-now');
    if (checkNow) checkNow.addEventListener('click', pollStatus);

    var refreshBtn = document.getElementById('rg-refresh-btn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', function () {
        refreshBtn.disabled = true;
        fetch('/api/orders/' + encodeURIComponent(activeSession.teamId) + '/refresh', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-order-token': activeSession.orderToken },
          body: JSON.stringify({ orderToken: activeSession.orderToken })
        })
          .then(function (r) { return r.json(); })
          .then(function (res) {
            if (!res.ok) showBoxErrors(payAlert, res.errors || ['Could not refresh order.']);
            else renderCheckout(res.team, res.payment, false);
          })
          .catch(function () { showBoxErrors(payAlert, ['Could not reach the server.']); })
          .finally(function () { refreshBtn.disabled = false; });
      });
    }

    var utrForm = document.getElementById('rg-utr-form');
    if (utrForm) {
      var pendingShotData = null;
      var shotInput = utrForm.elements.screenshot;
      var shotPrev = document.getElementById('rg-shot-preview');
      var shotImg = document.getElementById('rg-shot-img');
      var shotName = document.getElementById('rg-shot-name');
      if (shotInput) {
        shotInput.addEventListener('change', function () {
          payAlert.hidden = true;
          var file = shotInput.files && shotInput.files[0];
          if (!file) { pendingShotData = null; shotPrev.hidden = true; return; }
          compressScreenshot(file).then(function (dataUrl) {
            pendingShotData = dataUrl;
            shotImg.src = dataUrl;
            shotName.textContent = file.name + ' (ready)';
            shotPrev.hidden = false;
          }).catch(function (err) {
            pendingShotData = null;
            shotPrev.hidden = true;
            showBoxErrors(payAlert, [err.message || 'Invalid screenshot file.']);
          });
        });
      }

      utrForm.addEventListener('submit', function (e) {
        e.preventDefault();
        payAlert.hidden = true;
        var utrVal = utrForm.elements.utr.value.trim();
        var payerVal = utrForm.elements.payerUpi.value.trim();
        if (!/^\d{12}$/.test(utrVal)) {
          showBoxErrors(payAlert, ['Enter the exact 12-digit numeric UTR / UPI reference number.']);
          utrForm.elements.utr.focus();
          return;
        }
        var file = shotInput && shotInput.files && shotInput.files[0];
        if (!file && !pendingShotData) {
          showBoxErrors(payAlert, ['Please attach your payment screenshot before submitting.']);
          if (shotInput) shotInput.focus();
          return;
        }
        var ubtn = document.getElementById('rg-utr-btn');
        ubtn.disabled = true; ubtn.textContent = 'Uploading & submitting…';
        (pendingShotData ? Promise.resolve(pendingShotData) : compressScreenshot(file))
          .then(function (shotUrl) {
            return fetch('/api/orders/' + encodeURIComponent(activeSession.teamId) + '/utr', {
              method: 'POST',
              headers: { 'content-type': 'application/json', 'x-order-token': activeSession.orderToken },
              body: JSON.stringify({ utr: utrVal, payerUpi: payerVal, screenshotData: shotUrl, orderToken: activeSession.orderToken })
            });
          })
          .then(function (r) { return r.json(); })
          .then(function (res) {
            if (!res.ok) showBoxErrors(payAlert, res.errors || ['Could not submit UTR & screenshot.']);
            else renderCheckout(res.team, res.payment, false);
          })
          .catch(function (err) {
            showBoxErrors(payAlert, [(err && err.message) || 'Could not reach the server.']);
          })
          .finally(function () { ubtn.disabled = false; ubtn.textContent = 'Submit UTR & Screenshot'; });
      });
    }

    if (shouldFocus) {
      window.scrollTo(0, 0);
      payBox.focus();
    }
  }

  function showDone(t, p) {
    form.hidden = true;
    introBox.hidden = true;
    payBox.hidden = true;
    document.getElementById('rg-done-team').textContent = t.teamName;
    document.getElementById('rg-done-id').textContent = t.id;
    var rows = [
      ['Team', t.teamName],
      ['College', t.institution + ', ' + t.city],
      ['Order ID', p && p.orderId ? p.orderId : '—'],
      ['Fee paid', '₹' + Number((p && p.amount) || t.feeAmount || 12500).toLocaleString('en-IN')],
      ['UTR', (p && p.utr) || 'Verified']
    ].concat(t.members.map(function (m, idx) {
      return [(idx === 0 ? 'Leader' : 'Member ' + (idx + 1)), m.name + ' · ' + m.email];
    }));
    document.getElementById('rg-done-summary').innerHTML = rows.map(function (r) {
      return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>';
    }).join('');
    doneBox.hidden = false;
    window.scrollTo(0, 0);
    doneBox.focus();
  }

  document.getElementById('rg-new-team').addEventListener('click', function () {
    clearOrderSession();
    payBox.hidden = true;
    introBox.hidden = false;
    form.hidden = false;
    window.scrollTo(0, 0);
  });

  document.getElementById('rg-done-another').addEventListener('click', function () {
    clearOrderSession();
    form.reset();
    doneBox.hidden = true;
    introBox.hidden = false;
    form.hidden = false;
    window.scrollTo(0, 0);
  });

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
    bad = bad.filter(function (m, idx) { return bad.indexOf(m) === idx; }).concat(dups);
    if (bad.length) { showBoxErrors(alertBox, bad); if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, 400); return; }

    btn.disabled = true; btn.textContent = 'Creating order…';
    fetch('/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(collect()) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, errors: ['The server sent an unexpected reply (' + r.status + ').'] }; }); })
      .then(function (res) {
        if (!res.ok) { showBoxErrors(alertBox, res.errors || ['Registration failed. Please try again.']); return; }
        try { localStorage.removeItem(DRAFT_KEY); } catch (err) {}
        saveOrderSession(res.team, res.orderToken);
        renderCheckout(res.team, res.payment, true);
      })
      .catch(function () { showBoxErrors(alertBox, ['Could not reach the server. Check your connection and try again.']); })
      .finally(function () {
        btn.disabled = false;
        btn.textContent = 'Continue to UPI payment · ' + (H.feeLabel || '₹1');
      });
  });

  // Resume active order if user refreshed during payment
  try {
    var saved = JSON.parse(localStorage.getItem(ORDER_KEY) || 'null');
    if (saved && saved.teamId && saved.orderToken) {
      activeSession = saved;
      fetch('/api/orders/' + encodeURIComponent(saved.teamId) + '/status?token=' + encodeURIComponent(saved.orderToken))
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (res.ok) renderCheckout(res.team, res.payment, false);
          else clearOrderSession();
        })
        .catch(function () {});
    }
  } catch (e) {}
})();
