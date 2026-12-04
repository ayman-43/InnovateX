// Dedicated Admin Frontend: view teams, USNs, emails, UTR + payment screenshots, edit records,
// send confirmation emails and Dinner/Breakfast food coupons via Brevo, and verify/redeem coupons.
(function () {
  var DB_PILL = document.getElementById('adm-db-pill');
  var LOCK_BOX = document.getElementById('adm-lock');
  var ALERT_BOX = document.getElementById('adm-alert');
  var NOTICE_BOX = document.getElementById('adm-notice');
  var KPIS_EL = document.getElementById('adm-kpis');
  var TBODY = document.getElementById('adm-tbody');
  var SEARCH = document.getElementById('adm-search');
  var TABS = document.getElementById('adm-tabs');

  var MODAL = document.getElementById('adm-modal');
  var MODAL_ALERT = document.getElementById('adm-modal-alert');
  var EDIT_FORM = document.getElementById('adm-edit-form');
  var EDIT_MEMBERS = document.getElementById('adm-edit-members');

  var SHOT_MODAL = document.getElementById('adm-shot-modal');
  var SHOT_IMG = document.getElementById('adm-shot-img');
  var SHOT_META = document.getElementById('adm-shot-meta');
  var SHOT_ACTIONS = document.getElementById('adm-shot-actions');
  var lastShotBlobUrl = null;

  var allTeams = [];
  var activeFilter = 'all';
  var editingTeamId = null;
  var YEARS = ['1st year', '2nd year', '3rd year', '4th year', 'Postgraduate'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function getKey() {
    try { return sessionStorage.getItem('innovatex-admin-key') || ''; } catch (e) { return ''; }
  }
  function setKey(v) {
    try { sessionStorage.setItem('innovatex-admin-key', v); } catch (e) {}
  }

  function apiFetch(url, opts) {
    opts = opts || {};
    var headers = Object.assign({ 'content-type': 'application/json' }, opts.headers || {});
    var k = getKey();
    if (k) headers['x-admin-key'] = k;
    return fetch(url, Object.assign({}, opts, { headers: headers })).then(function (r) {
      return r.json().catch(function () { return { ok: false, errors: ['Unexpected server response (' + r.status + ').'] }; })
        .then(function (data) { return { status: r.status, data: data }; });
    });
  }

  function showAlert(box, msgs) {
    if (box === ALERT_BOX) NOTICE_BOX.hidden = true;
    box.hidden = false;
    box.innerHTML = (msgs || ['Operation failed.']).map(esc).join('<br/>');
  }

  function showNotice(msg) {
    ALERT_BOX.hidden = true;
    NOTICE_BOX.hidden = false;
    NOTICE_BOX.innerHTML = esc(msg);
  }

  function renderKpis(teams, cfg) {
    var paid = 0, review = 0, pending = 0, expired = 0, collected = 0;
    teams.forEach(function (t) {
      var st = (t.payment && t.payment.status) || 'pending';
      if (st === 'paid') { paid++; collected += Number((t.payment && t.payment.amount) || t.feeAmount || 1); }
      else if (st === 'review') review++;
      else if (st === 'expired') expired++;
      else pending++;
    });
    KPIS_EL.innerHTML =
      '<div class="adm-kpi card"><div class="adm-kpi-label">Total Teams</div><div class="adm-kpi-val">' + teams.length + '</div><div class="adm-kpi-sub">' + (teams.length * 4) + ' participants</div></div>' +
      '<div class="adm-kpi card"><div class="adm-kpi-label">Paid Teams</div><div class="adm-kpi-val" style="color:var(--green)">' + paid + '</div><div class="adm-kpi-sub">₹' + collected.toLocaleString('en-IN') + ' verified</div></div>' +
      '<div class="adm-kpi card"><div class="adm-kpi-label">Awaiting UTR Review</div><div class="adm-kpi-val" style="color:var(--cyan)">' + review + '</div><div class="adm-kpi-sub">Check UTR + screenshot</div></div>' +
      '<div class="adm-kpi card"><div class="adm-kpi-label">Pending / Expired</div><div class="adm-kpi-val" style="color:var(--amber)">' + (pending + expired) + '</div><div class="adm-kpi-sub">' + pending + ' pending · ' + expired + ' expired</div></div>' +
      '<div class="adm-kpi card"><div class="adm-kpi-label">Merchant UPI</div><div class="adm-kpi-val" style="font-size:1rem;word-break:break-all">' + esc((cfg && cfg.merchantUpiId) || (cfg && cfg.mode) || '—') + '</div><div class="adm-kpi-sub">' + esc((cfg && cfg.payeeName) || '') + '</div></div>';
  }

  function matchesFilter(t) {
    var st = (t.payment && t.payment.status) || 'pending';
    if (activeFilter !== 'all' && st !== activeFilter) return false;
    var q = SEARCH.value.trim().toLowerCase();
    if (!q) return true;
    var hay = [
      t.id, t.teamName, t.institution, t.city, t.source,
      t.payment && t.payment.orderId, t.payment && t.payment.utr, t.payment && t.payment.submittedUtr, t.payment && t.payment.payerUpi
    ].concat((t.members || []).map(function (m) {
      return [m.name, m.email, m.phone, m.collegeId, m.branch, m.year, m.github, m.dinnerCode, m.breakfastCode].join(' ');
    })).join(' ').toLowerCase();
    return hay.indexOf(q) !== -1;
  }

  function renderTable() {
    var rows = allTeams.filter(matchesFilter).slice().reverse();
    if (!rows.length) {
      TBODY.innerHTML = '<tr><td colspan="5" class="adm-empty">No matching teams found.</td></tr>';
      return;
    }
    TBODY.innerHTML = rows.map(function (t) {
      var p = t.payment || {};
      var st = p.status || 'pending';
      var membersHtml = (t.members || []).map(function (m, idx) {
        var couponsHtml = (m.dinnerCode || m.breakfastCode)
          ? '<div class="adm-mem-coupons">' +
              (m.dinnerCode ? '<span class="adm-cpn' + (m.dinnerRedeemed ? ' is-used' : '') + '" title="Dinner coupon">DIN: ' + esc(m.dinnerCode) + '</span>' : '') +
              (m.breakfastCode ? '<span class="adm-cpn' + (m.breakfastRedeemed ? ' is-used' : '') + '" title="Morning breakfast coupon">BRK: ' + esc(m.breakfastCode) + '</span>' : '') +
            '</div>'
          : '';
        return '<div class="adm-mem-row">' +
          '<div><span class="adm-mem-name">' + esc(m.name) + '</span>' + (idx === 0 ? '<span class="adm-mem-leader">Leader</span>' : '') + '</div>' +
          '<div class="adm-mem-usn">' + esc(m.collegeId) + '</div>' +
          '<div class="adm-mem-contact">' + esc(m.email) + ' · ' + esc(m.phone) + ' · ' + esc(m.year) + ' · ' + esc(m.branch) + (m.github ? ' · @' + esc(m.github) : '') + '</div>' +
          couponsHtml +
        '</div>';
      }).join('');

      var payHtml =
        '<div><span class="adm-pill adm-pill-' + esc(st) + '">' + esc(st) + '</span> <b>₹' + Number(p.amount || t.feeAmount || 1).toLocaleString('en-IN') + '</b></div>' +
        '<div class="adm-sub">Order: <code>' + esc(p.orderId || '—') + '</code></div>' +
        (p.submittedUtr ? '<div class="adm-sub">Submitted UTR: <code>' + esc(p.submittedUtr) + '</code></div>' : '') +
        (p.utr ? '<div class="adm-sub">Confirmed UTR: <code style="color:#6ee7b7">' + esc(p.utr) + '</code></div>' : '') +
        (p.payerUpi ? '<div class="adm-sub">Payer: ' + esc(p.payerUpi) + '</div>' : '') +
        (p.verifiedBy ? '<div class="adm-sub">Verified via: ' + esc(p.verifiedBy) + '</div>' : '') +
        (p.paidAt ? '<div class="adm-sub">Paid: ' + esc(new Date(p.paidAt).toLocaleString()) + '</div>' : '') +
        (p.hasScreenshot ? '<div style="margin-top:.3rem"><button type="button" class="adm-btn adm-btn-sm adm-btn-cyan" data-view-shot="' + esc(t.id) + '">View Screenshot</button></div>' : '');

      var mailStatusHtml =
        (t.confirmationSentCount ? '<div class="adm-mail-tag">Confirmation sent ×' + esc(t.confirmationSentCount) + '</div>' : '') +
        (t.couponsSentCount ? '<div class="adm-mail-tag" style="margin-left:.3rem">Food coupons sent ×' + esc(t.couponsSentCount) + '</div>' : '');

      var quickBtns = '';
      if (st === 'review' && p.submittedUtr) {
        quickBtns += '<button type="button" class="adm-btn adm-btn-sm adm-btn-success" data-quick-approve="' + esc(t.id) + '">Approve Payment</button>';
        quickBtns += '<button type="button" class="adm-btn adm-btn-sm adm-btn-danger" data-quick-reject="' + esc(t.id) + '">Reject UTR</button>';
      }

      return '<tr>' +
        '<td><div class="adm-team-id">' + esc(t.id) + '</div><div class="adm-team-name">' + esc(t.teamName) + '</div><div class="adm-sub">' + esc(new Date(t.registeredAt).toLocaleString()) + '</div></td>' +
        '<td><div>' + esc(t.institution) + '</div><div class="adm-sub">' + esc(t.city) + (t.source ? ' · via ' + esc(t.source) : '') + '</div>' + mailStatusHtml + '</td>' +
        '<td><div class="adm-members-mini">' + membersHtml + '</div></td>' +
        '<td><div class="adm-pay-cell">' + payHtml + '</div></td>' +
        '<td><div class="adm-actions-col">' +
          '<button type="button" class="adm-btn adm-btn-sm adm-btn-primary" data-edit="' + esc(t.id) + '">Edit All Data</button>' +
          quickBtns +
          '<button type="button" class="adm-btn adm-btn-sm adm-btn-cyan" data-send-confirm="' + esc(t.id) + '">' + (t.confirmationSentCount ? 'Resend Confirm Mail' : 'Send Confirmation Mail') + '</button>' +
          '<button type="button" class="adm-btn adm-btn-sm adm-btn-amber" data-send-coupons="' + esc(t.id) + '">' + (t.couponsSentCount ? 'Resend Food Coupons' : 'Send Food Coupons') + '</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');
  }

  function loadTeams() {
    ALERT_BOX.hidden = true;
    apiFetch('/api/admin/registrations').then(function (r) {
      if (r.status === 401) {
        LOCK_BOX.hidden = false;
        DB_PILL.textContent = 'Locked';
        return;
      }
      LOCK_BOX.hidden = true;
      if (!r.data.ok) {
        showAlert(ALERT_BOX, r.data.errors);
        return;
      }
      allTeams = r.data.teams || [];
      DB_PILL.textContent = r.data.database === 'supabase_postgres' ? 'Supabase Connected' : 'Local JSON Store';
      var regLink = document.getElementById('adm-reg-link');
      if (regLink && r.data.config) {
        if (r.data.config.publicSiteUrl) {
          regLink.href = r.data.config.publicSiteUrl + '/register';
          regLink.hidden = false;
        } else if (r.data.config.appRole === 'admin') {
          regLink.hidden = true;
        }
      }
      renderKpis(allTeams, r.data.config);
      renderTable();
    });
  }

  function openScreenshotModal(teamId) {
    var t = allTeams.find(function (x) { return x.id === teamId; });
    if (!t) return;
    var p = t.payment || {};
    SHOT_META.textContent = t.id + ' · ' + t.teamName + (p.submittedUtr ? ' · UTR: ' + p.submittedUtr : '');
    SHOT_IMG.removeAttribute('src');
    SHOT_IMG.alt = 'Loading screenshot…';
    if (lastShotBlobUrl) { URL.revokeObjectURL(lastShotBlobUrl); lastShotBlobUrl = null; }

    var headers = {};
    var k = getKey();
    if (k) headers['x-admin-key'] = k;
    fetch('/api/admin/orders/' + encodeURIComponent(teamId) + '/screenshot', { headers: headers })
      .then(function (r) {
        if (!r.ok) throw new Error('Could not load payment screenshot (' + r.status + ').');
        return r.blob();
      })
      .then(function (blob) {
        lastShotBlobUrl = URL.createObjectURL(blob);
        SHOT_IMG.src = lastShotBlobUrl;
        SHOT_IMG.alt = 'Payment screenshot for ' + t.teamName;
      })
      .catch(function (err) {
        SHOT_MODAL.hidden = true;
        showAlert(ALERT_BOX, [err.message]);
      });

    if (p.status === 'review' && p.submittedUtr) {
      SHOT_ACTIONS.innerHTML =
        '<button type="button" class="adm-btn adm-btn-danger" data-shot-reject="' + esc(t.id) + '">Reject UTR</button>' +
        '<button type="button" class="adm-btn adm-btn-success" data-shot-approve="' + esc(t.id) + '">Approve ₹' + esc(p.amount) + ' (UTR ' + esc(p.submittedUtr) + ')</button>';
    } else {
      SHOT_ACTIONS.innerHTML = '<button type="button" class="adm-btn adm-btn-ghost" data-close-shot>Close</button>';
    }
    SHOT_MODAL.hidden = false;
  }

  function closeShotModal() {
    SHOT_MODAL.hidden = true;
    if (lastShotBlobUrl) { URL.revokeObjectURL(lastShotBlobUrl); lastShotBlobUrl = null; }
  }

  SHOT_MODAL.addEventListener('click', function (e) {
    if (e.target.closest('[data-close-shot]')) { closeShotModal(); return; }
    var app = e.target.closest('[data-shot-approve]');
    if (app) {
      var id = app.getAttribute('data-shot-approve');
      var t = allTeams.find(function (x) { return x.id === id; });
      if (!t || !t.payment) return;
      apiFetch('/api/admin/orders/' + encodeURIComponent(id) + '/approve', {
        method: 'POST',
        body: JSON.stringify({ bankUtr: t.payment.submittedUtr, receivedAmount: Number(t.payment.amount) })
      }).then(function (r) {
        if (!r.data.ok) showAlert(ALERT_BOX, r.data.errors);
        else { closeShotModal(); showNotice('Payment approved for ' + id + '.'); loadTeams(); }
      });
      return;
    }
    var rej = e.target.closest('[data-shot-reject]');
    if (rej) {
      var rid = rej.getAttribute('data-shot-reject');
      var reason = prompt('Reason for rejecting submitted UTR:', 'UTR / screenshot does not match bank credit');
      if (reason === null) return;
      apiFetch('/api/admin/orders/' + encodeURIComponent(rid) + '/reject', {
        method: 'POST',
        body: JSON.stringify({ reason: reason })
      }).then(function (r) {
        if (!r.data.ok) showAlert(ALERT_BOX, r.data.errors);
        else { closeShotModal(); showNotice('UTR rejected for ' + rid + '; team can re-submit.'); loadTeams(); }
      });
    }
  });

  function openEditModal(teamId) {
    var t = allTeams.find(function (x) { return x.id === teamId; });
    if (!t) return;
    editingTeamId = teamId;
    MODAL_ALERT.hidden = true;
    document.getElementById('adm-edit-team-id').textContent = t.id;

    EDIT_FORM.elements.teamName.value = t.teamName || '';
    EDIT_FORM.elements.institution.value = t.institution || '';
    EDIT_FORM.elements.city.value = t.city || '';
    EDIT_FORM.elements.source.value = t.source || '';
    EDIT_FORM.elements.feeAmount.value = t.feeAmount || 1;

    var p = t.payment || {};
    EDIT_FORM.elements.payStatus.value = p.status || 'pending';
    EDIT_FORM.elements.payAmount.value = p.amount != null ? p.amount : (t.feeAmount || 1);
    EDIT_FORM.elements.payUtr.value = p.utr || '';
    EDIT_FORM.elements.paySubmittedUtr.value = p.submittedUtr || '';
    EDIT_FORM.elements.payPayerUpi.value = p.payerUpi || '';
    EDIT_FORM.elements.payVerifiedBy.value = p.verifiedBy || '';
    EDIT_FORM.elements.payReviewNote.value = p.reviewNote || '';

    EDIT_MEMBERS.innerHTML = (t.members || []).map(function (m, i) {
      return '<fieldset class="adm-fieldset"><legend>Member ' + (i + 1) + (i === 0 ? ' (Team Leader)' : '') + '</legend><div class="adm-grid">' +
        '<label class="adm-field">Full Name<input name="m' + i + '_name" value="' + esc(m.name) + '" required maxlength="80"/></label>' +
        '<label class="adm-field">USN / College ID<input name="m' + i + '_collegeId" value="' + esc(m.collegeId) + '" required maxlength="20"/></label>' +
        '<label class="adm-field">Email<input name="m' + i + '_email" type="email" value="' + esc(m.email) + '" required maxlength="120"/></label>' +
        '<label class="adm-field">Phone<input name="m' + i + '_phone" value="' + esc(m.phone) + '" required maxlength="20"/></label>' +
        '<label class="adm-field">Year of Study<select name="m' + i + '_year" required>' +
          YEARS.map(function (y) { return '<option' + (y === m.year ? ' selected' : '') + '>' + esc(y) + '</option>'; }).join('') +
        '</select></label>' +
        '<label class="adm-field">Branch / Course<input name="m' + i + '_branch" value="' + esc(m.branch) + '" required maxlength="80"/></label>' +
        '<label class="adm-field">GitHub Username<input name="m' + i + '_github" value="' + esc(m.github || '') + '" maxlength="39"/></label>' +
      '</div></fieldset>';
    }).join('');

    MODAL.hidden = false;
  }

  function closeModal() {
    MODAL.hidden = true;
    editingTeamId = null;
  }

  MODAL.addEventListener('click', function (e) {
    if (e.target.closest('[data-close-modal]')) closeModal();
  });

  EDIT_FORM.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!editingTeamId) return;
    MODAL_ALERT.hidden = true;

    var t = allTeams.find(function (x) { return x.id === editingTeamId; });
    var count = (t && t.members && t.members.length) || 4;
    var members = [];
    for (var i = 0; i < count; i++) {
      members.push({
        name: EDIT_FORM.elements['m' + i + '_name'].value.trim(),
        collegeId: EDIT_FORM.elements['m' + i + '_collegeId'].value.trim(),
        email: EDIT_FORM.elements['m' + i + '_email'].value.trim(),
        phone: EDIT_FORM.elements['m' + i + '_phone'].value.trim(),
        year: EDIT_FORM.elements['m' + i + '_year'].value.trim(),
        branch: EDIT_FORM.elements['m' + i + '_branch'].value.trim(),
        github: EDIT_FORM.elements['m' + i + '_github'].value.trim()
      });
    }

    var payload = {
      teamName: EDIT_FORM.elements.teamName.value.trim(),
      institution: EDIT_FORM.elements.institution.value.trim(),
      city: EDIT_FORM.elements.city.value.trim(),
      source: EDIT_FORM.elements.source.value.trim(),
      feeAmount: Number(EDIT_FORM.elements.feeAmount.value),
      members: members,
      payment: {
        status: EDIT_FORM.elements.payStatus.value,
        amount: Number(EDIT_FORM.elements.payAmount.value),
        utr: EDIT_FORM.elements.payUtr.value.trim(),
        submittedUtr: EDIT_FORM.elements.paySubmittedUtr.value.trim(),
        payerUpi: EDIT_FORM.elements.payPayerUpi.value.trim(),
        verifiedBy: EDIT_FORM.elements.payVerifiedBy.value.trim(),
        reviewNote: EDIT_FORM.elements.payReviewNote.value.trim()
      }
    };

    var saveBtn = document.getElementById('adm-save-btn');
    saveBtn.disabled = true;
    apiFetch('/api/admin/teams/' + encodeURIComponent(editingTeamId), {
      method: 'PUT',
      body: JSON.stringify(payload)
    }).then(function (r) {
      if (!r.data.ok) {
        showAlert(MODAL_ALERT, r.data.errors);
        return;
      }
      var savedId = editingTeamId;
      closeModal();
      showNotice('Updated ' + savedId + ' in Supabase.');
      loadTeams();
    }).finally(function () {
      saveBtn.disabled = false;
    });
  });

  document.getElementById('adm-delete-btn').addEventListener('click', function () {
    if (!editingTeamId) return;
    var t = allTeams.find(function (x) { return x.id === editingTeamId; });
    var isPaid = t && t.payment && t.payment.status === 'paid';
    if (!confirm('Delete team ' + editingTeamId + ' (' + (t ? t.teamName : '') + ')' + (isPaid ? ' [PAID]' : '') + '? This removes it from Supabase permanently.')) return;
    apiFetch('/api/admin/teams/' + encodeURIComponent(editingTeamId) + (isPaid ? '?force=1' : ''), { method: 'DELETE' })
      .then(function (r) {
        if (!r.data.ok) showAlert(MODAL_ALERT, r.data.errors);
        else { var deletedId = editingTeamId; closeModal(); showNotice('Removed ' + deletedId + '.'); loadTeams(); }
      });
  });

  TBODY.addEventListener('click', function (e) {
    var ed = e.target.closest('[data-edit]');
    if (ed) { openEditModal(ed.getAttribute('data-edit')); return; }

    var shot = e.target.closest('[data-view-shot]');
    if (shot) { openScreenshotModal(shot.getAttribute('data-view-shot')); return; }

    var app = e.target.closest('[data-quick-approve]');
    if (app) {
      var id = app.getAttribute('data-quick-approve');
      var t = allTeams.find(function (x) { return x.id === id; });
      if (!t || !t.payment) return;
      if (!confirm('Confirm ₹' + t.payment.amount + ' received for ' + id + ' with UTR ' + t.payment.submittedUtr + '?')) return;
      apiFetch('/api/admin/orders/' + encodeURIComponent(id) + '/approve', {
        method: 'POST',
        body: JSON.stringify({ bankUtr: t.payment.submittedUtr, receivedAmount: Number(t.payment.amount) })
      }).then(function (r) {
        if (!r.data.ok) showAlert(ALERT_BOX, r.data.errors);
        else { showNotice('Payment approved for ' + id + '.'); loadTeams(); }
      });
      return;
    }

    var rej = e.target.closest('[data-quick-reject]');
    if (rej) {
      var rid = rej.getAttribute('data-quick-reject');
      var reason = prompt('Reason for rejecting submitted UTR:', 'UTR not found in bank statement');
      if (reason === null) return;
      apiFetch('/api/admin/orders/' + encodeURIComponent(rid) + '/reject', {
        method: 'POST',
        body: JSON.stringify({ reason: reason })
      }).then(function (r) {
        if (!r.data.ok) showAlert(ALERT_BOX, r.data.errors);
        else { showNotice('Rejected UTR for ' + rid + '.'); loadTeams(); }
      });
      return;
    }

    var sndCfm = e.target.closest('[data-send-confirm]');
    if (sndCfm) {
      var cid = sndCfm.getAttribute('data-send-confirm');
      var ct = allTeams.find(function (x) { return x.id === cid; });
      if (!ct) return;
      if (!confirm('Send registration confirmation email via Brevo to all ' + (ct.members || []).length + ' members of ' + ct.teamName + ' (' + cid + ')?')) return;
      sndCfm.disabled = true; sndCfm.textContent = 'Sending…';
      apiFetch('/api/admin/teams/' + encodeURIComponent(cid) + '/send-confirmation', { method: 'POST', body: '{}' })
        .then(function (r) {
          if (!r.data.ok) showAlert(ALERT_BOX, r.data.errors);
          else {
            showNotice('Confirmation email sent to ' + r.data.results.length + ' members of ' + cid + ' (via ' + (r.data.results[0] && r.data.results[0].provider) + ').');
            loadTeams();
          }
        })
        .finally(function () { sndCfm.disabled = false; });
      return;
    }

    var sndCpn = e.target.closest('[data-send-coupons]');
    if (sndCpn) {
      var fid = sndCpn.getAttribute('data-send-coupons');
      var ft = allTeams.find(function (x) { return x.id === fid; });
      if (!ft) return;
      if (!confirm('Send Dinner & Morning Breakfast food coupons via Brevo to all ' + (ft.members || []).length + ' members of ' + ft.teamName + ' (' + fid + ')?')) return;
      sndCpn.disabled = true; sndCpn.textContent = 'Sending coupons…';
      apiFetch('/api/admin/teams/' + encodeURIComponent(fid) + '/send-coupons', { method: 'POST', body: '{}' })
        .then(function (r) {
          if (!r.data.ok) showAlert(ALERT_BOX, r.data.errors);
          else {
            showNotice('Dinner & Morning Breakfast coupons sent to all ' + r.data.results.length + ' members of ' + fid + '!');
            loadTeams();
          }
        })
        .finally(function () { sndCpn.disabled = false; });
    }
  });

  document.getElementById('adm-coupon-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var inp = document.getElementById('adm-coupon-input');
    var code = inp.value.trim();
    if (!code) return;
    apiFetch('/api/admin/coupons/redeem', {
      method: 'POST',
      body: JSON.stringify({ code: code })
    }).then(function (r) {
      if (!r.data.ok) { showAlert(ALERT_BOX, r.data.errors); return; }
      var d = r.data;
      if (d.alreadyRedeemed) {
        showAlert(ALERT_BOX, ['ALREADY USED: ' + d.meal.toUpperCase() + ' coupon ' + d.code + ' for ' + d.memberName + ' (' + d.collegeId + ') was already redeemed!']);
      } else {
        showNotice('VERIFIED & REDEEMED: ' + d.meal.toUpperCase() + ' coupon ' + d.code + ' for ' + d.memberName + ' (' + d.collegeId + ' · ' + d.teamName + ').');
        inp.value = '';
        loadTeams();
      }
    });
  });

  // ---- Camera & Image QR Food Coupon Scanner --------------------------------------------------
  var SCAN_MODAL = document.getElementById('adm-scan-modal');
  var SCAN_VIDEO = document.getElementById('adm-scan-video');
  var SCAN_CANVAS = document.getElementById('adm-scan-canvas');
  var SCAN_RESULT = document.getElementById('adm-scan-result');
  var SCAN_NEXT = document.getElementById('adm-scan-next');
  var SCAN_FILE = document.getElementById('adm-scan-file');
  var scanStream = null;
  var scanRaf = null;
  var scanPaused = false;
  var detector = ('BarcodeDetector' in window) ? (function () { try { return new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { return null; } })() : null;

  function setScanStatus(kind, html) {
    SCAN_RESULT.className = 'adm-scan-result' + (kind ? ' is-' + kind : '');
    SCAN_RESULT.innerHTML = html;
  }

  function stopCamera() {
    if (scanRaf) { cancelAnimationFrame(scanRaf); scanRaf = null; }
    if (scanStream) {
      scanStream.getTracks().forEach(function (tr) { tr.stop(); });
      scanStream = null;
    }
    SCAN_VIDEO.srcObject = null;
  }

  function handleScannedQr(rawText) {
    if (scanPaused) return;
    scanPaused = true;
    SCAN_NEXT.hidden = false;
    var raw = String(rawText || '').trim();
    setScanStatus('', 'Checking coupon <code>' + esc(raw) + '</code>…');

    apiFetch('/api/admin/coupons/redeem', {
      method: 'POST',
      body: JSON.stringify({ code: raw })
    }).then(function (r) {
      if (!r.data.ok) {
        setScanStatus('err', '<b>INVALID COUPON ✕</b><br/>' + esc((r.data.errors && r.data.errors[0]) || 'Coupon not found.'));
        return;
      }
      var d = r.data;
      var mealLabel = d.meal === 'dinner' ? 'DINNER (Day 1 Night)' : 'MORNING BREAKFAST (Day 2)';
      if (d.alreadyRedeemed) {
        setScanStatus('warn', '<b>ALREADY REDEEMED ⚠</b><br/><b>' + esc(mealLabel) + '</b><br/>' + esc(d.memberName) + ' (' + esc(d.collegeId) + ') · ' + esc(d.teamName) + '<br/>Code: <code>' + esc(d.code) + '</code>');
      } else {
        setScanStatus('ok', '<b>VALID — REDEEMED ✓</b><br/><b>' + esc(mealLabel) + '</b><br/>' + esc(d.memberName) + ' (' + esc(d.collegeId) + ') · ' + esc(d.teamName) + '<br/>Code: <code>' + esc(d.code) + '</code>');
        loadTeams();
      }
    }).catch(function () {
      setScanStatus('err', 'Network error while verifying coupon.');
    });
  }

  function decodeCanvas(ctx, w, h) {
    if (window.jsQR) {
      var imgData = ctx.getImageData(0, 0, w, h);
      var hit = window.jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
      if (hit && hit.data) return Promise.resolve(hit.data);
    }
    if (detector) {
      return detector.detect(SCAN_CANVAS).then(function (codes) {
        return codes && codes[0] ? codes[0].rawValue : null;
      }).catch(function () { return null; });
    }
    return Promise.resolve(null);
  }

  function scanLoop() {
    if (SCAN_MODAL.hidden) return;
    if (!scanPaused && SCAN_VIDEO.readyState >= 2 && SCAN_VIDEO.videoWidth > 0) {
      var w = SCAN_VIDEO.videoWidth, h = SCAN_VIDEO.videoHeight;
      SCAN_CANVAS.width = w; SCAN_CANVAS.height = h;
      var ctx = SCAN_CANVAS.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(SCAN_VIDEO, 0, 0, w, h);
      decodeCanvas(ctx, w, h).then(function (val) {
        if (val && !scanPaused) handleScannedQr(val);
        if (!SCAN_MODAL.hidden) scanRaf = requestAnimationFrame(scanLoop);
      });
      return;
    }
    scanRaf = requestAnimationFrame(scanLoop);
  }

  function startCamera() {
    scanPaused = false;
    SCAN_NEXT.hidden = true;
    setScanStatus('', 'Point camera at a Dinner or Morning Breakfast QR coupon…');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setScanStatus('warn', 'Camera API unavailable in this browser/context. Use <b>Scan from QR Image</b> below or enter the code manually.');
      return;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then(function (stream) {
        if (SCAN_MODAL.hidden) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
        scanStream = stream;
        SCAN_VIDEO.srcObject = stream;
        return SCAN_VIDEO.play().then(function () {
          scanRaf = requestAnimationFrame(scanLoop);
        });
      })
      .catch(function (err) {
        setScanStatus('warn', 'Camera not accessible (' + esc(err.message || 'permission denied') + '). You can still use <b>Scan from QR Image</b> below.');
      });
  }

  document.getElementById('adm-scan-btn').addEventListener('click', function () {
    SCAN_MODAL.hidden = false;
    startCamera();
  });

  SCAN_MODAL.addEventListener('click', function (e) {
    if (e.target.closest('[data-close-scan]')) {
      stopCamera();
      SCAN_MODAL.hidden = true;
    }
  });

  SCAN_NEXT.addEventListener('click', function () {
    scanPaused = false;
    SCAN_NEXT.hidden = true;
    setScanStatus('', 'Ready — point camera at the next QR coupon…');
  });

  SCAN_FILE.addEventListener('change', function () {
    var file = SCAN_FILE.files && SCAN_FILE.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        SCAN_CANVAS.width = img.width; SCAN_CANVAS.height = img.height;
        var ctx = SCAN_CANVAS.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        scanPaused = false;
        decodeCanvas(ctx, img.width, img.height).then(function (val) {
          if (val) handleScannedQr(val);
          else setScanStatus('err', 'No QR code detected in the selected image.');
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    SCAN_FILE.value = '';
  });

  TABS.addEventListener('click', function (e) {
    var tab = e.target.closest('[data-filter]');
    if (!tab) return;
    activeFilter = tab.getAttribute('data-filter');
    TABS.querySelectorAll('.adm-tab').forEach(function (el) { el.classList.toggle('is-active', el === tab); });
    renderTable();
  });

  SEARCH.addEventListener('input', renderTable);
  document.getElementById('adm-refresh-btn').addEventListener('click', loadTeams);

  document.getElementById('adm-csv-btn').addEventListener('click', function () {
    var headers = {};
    var k = getKey();
    if (k) headers['x-admin-key'] = k;
    fetch('/api/registrations.csv', { headers: headers })
      .then(function (r) {
        if (!r.ok) throw new Error('Could not download CSV (' + r.status + ').');
        return r.blob();
      })
      .then(function (blob) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'innovatex-registrations.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      })
      .catch(function (err) { showAlert(ALERT_BOX, [err.message]); });
  });

  document.getElementById('adm-lock-form').addEventListener('submit', function (e) {
    e.preventDefault();
    setKey(document.getElementById('adm-key-input').value.trim());
    loadTeams();
  });

  loadTeams();
})();
