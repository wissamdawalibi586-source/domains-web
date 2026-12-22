/* Domains Web — واجهة وتوجيه بسيط */
(function () {
  'use strict';
  const app = document.getElementById('app');

  /* ---------- أدوات ---------- */
  function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function toast(msg, kind) {
    let w = document.querySelector('.toast-wrap');
    if (!w) { w = el('<div class="toast-wrap"></div>'); document.body.appendChild(w); }
    const t = el('<div class="toast ' + (kind || '') + '">' + msg + '</div>');
    w.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 300); }, 3200);
  }
  function btnLoading(btn, on, labelHtml) {
    if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin"></span>'; }
    else { btn.disabled = false; btn.innerHTML = labelHtml || btn.dataset.label || btn.innerHTML; }
  }
  function showErrors(errors) {
    // errors: { field: [msg, ...] }
    document.querySelectorAll('.field.invalid').forEach(f => f.classList.remove('invalid'));
    if (!errors) return;
    Object.keys(errors).forEach(k => {
      const f = document.querySelector('[data-field="' + k + '"]');
      if (f) { f.classList.add('invalid'); const e = f.querySelector('.err'); if (e) e.textContent = Array.isArray(errors[k]) ? errors[k][0] : errors[k]; }
    });
  }
  function render(node) { app.innerHTML = ''; app.appendChild(node); }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
  // بند إعدادات/قائمة موحّد: أيقونة + نص + سهم
  function setRow(hash, icon, label) {
    return '<div class="set-item" data-nav="' + hash + '"><span class="si"><span class="si-ic">' + Icon(icon) + '</span>' + label + '</span><span class="chev">' + Icon('chevron') + '</span></div>';
  }
  /* ---------- المظهر (ليلي/نهاري) ---------- */
  function getTheme() { try { return localStorage.getItem('dw_theme') || 'dark'; } catch (e) { return 'dark'; } }
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t === 'light' ? 'light' : 'dark');
    try { localStorage.setItem('dw_theme', t); } catch (e) {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'light' ? '#ffffff' : '#0f1420');
  }

  /* نافذة منبثقة */
  function closeModal() { const m = document.querySelector('.modal-wrap'); if (m) m.remove(); }
  function modal(title, bodyHtml) {
    closeModal();
    const wrap = el('<div class="modal-wrap"><div class="modal"><div class="modal-h">' + title + '</div><div class="modal-b">' + bodyHtml + '</div><div class="modal-f"></div></div></div>');
    wrap.addEventListener('click', e => { if (e.target === wrap) closeModal(); });
    document.body.appendChild(wrap);
    return wrap;
  }

  /* تدفّق الموافقة على الشروط ثم تنفيذ إجراء */
  let termsRejected = false; // صار true إن لم يسجّل الخادم القبول، فنعرض رسالة بدل إعادة فتح النافذة
  function termsFlow(onAccepted) {
    const w = modal('الشروط والأحكام', '<div id="termsBody" class="muted" style="max-height:46vh;overflow:auto;white-space:pre-wrap;line-height:1.9;font-size:13.5px">جارِ تحميل الشروط…</div>');
    const foot = w.querySelector('.modal-f');
    foot.innerHTML = '<button class="btn secondary" id="tCancel" style="flex:1">إلغاء</button><button class="btn" id="tOk" style="flex:1">أوافق</button>';
    foot.style.display = 'flex'; foot.style.gap = '10px';
    const bodyEl = w.querySelector('#termsBody');
    Promise.all([Api.szTermsText(), Api.bookingTermsText()]).then(([a, b]) => {
      const txt = [a, b].map(r => {
        if (!r.ok || !r.data) return '';
        const d = r.data; return (typeof d === 'string') ? d : (d.content || d.body || d.text || d.description || '');
      }).filter(Boolean).join('\n\n').replace(/<[^>]+>/g, '');
      bodyEl.textContent = txt || 'بالموافقة أنت تقبل شروط وأحكام استخدام منطقة الدراسة ومنصة دومينز.';
    });
    w.querySelector('#tCancel').addEventListener('click', closeModal);
    w.querySelector('#tOk').addEventListener('click', async () => {
      const ok = w.querySelector('#tOk'); btnLoading(ok, true);
      const r = await Api.acceptTerms();
      btnLoading(ok, false);
      if (r.ok && r.termsRecorded) { termsRejected = false; closeModal(); toast('تمت الموافقة على الشروط', 'ok'); onAccepted(); }
      else if (r.ok) {
        // الخادم ردّ بنجاح لكنه لم يسجّل القبول: لا نعيد فتح النافذة (منع الحلقة)
        termsRejected = true; closeModal();
        toast('تعذّر تسجيل الموافقة من الويب. اقبل الشروط مرّة من تطبيق الأندرويد أو راجع إدارة المركز.', 'err');
        onAccepted();
      }
      else { toast(r.message || 'تعذّر تسجيل الموافقة', 'err'); }
    });
  }
  function needsTerms(r) { return r && !r.ok && /terms|الشروط|conditions|accept the terms/i.test((r.message || '') + JSON.stringify(r.errors || '')); }

  /* تدفّق تعديل حجز قائم (تغيير وقت البدء/الانتهاء في نفس اليوم) */
  function editBookingFlow(b, reload) {
    const dpart = (s) => { const m = String(s || '').match(/^(\d{4}-\d{2}-\d{2})/); return m ? m[1] : ''; };
    const tpart = (s) => { const d = parseStamp(s); return d ? pad2(d.getHours()) + ':' + pad2(d.getMinutes()) : ''; };
    const date = b.date || dpart(b.starts_at) || dpart(b.starts_at_label);
    const t1 = tpart(b.starts_at) || tpart(b.starts_at_label);
    const t2 = tpart(b.ends_at) || tpart(b.ends_at_label);
    const w = modal('تعديل الحجز',
      '<div class="muted" style="font-size:13px;margin-bottom:14px">عدّل وقت البدء والانتهاء لحجز يوم <b dir="ltr">' + (date || '—') + '</b>. التعديل متاح لليوم نفسه.</div>' +
      '<div class="field"><label>وقت البدء</label><input class="input" id="eStart" type="time" value="' + t1 + '" step="1800" /></div>' +
      '<div class="field"><label>وقت الانتهاء</label><input class="input" id="eEnd" type="time" value="' + t2 + '" step="1800" /></div>' +
      '<div class="err" id="eErr" style="color:var(--danger);font-size:13px;display:none;margin-top:4px"></div>');
    const foot = w.querySelector('.modal-f');
    foot.style.display = 'flex'; foot.style.gap = '10px';
    foot.innerHTML = '<button class="btn secondary" id="eCancel" style="flex:1">إلغاء</button><button class="btn" id="eSave" style="flex:1">حفظ التعديل</button>';
    const errEl = w.querySelector('#eErr');
    w.querySelector('#eCancel').addEventListener('click', closeModal);
    w.querySelector('#eSave').addEventListener('click', async () => {
      const s = w.querySelector('#eStart').value, e = w.querySelector('#eEnd').value;
      errEl.style.display = 'none';
      if (!s || !e) { errEl.textContent = 'أدخل وقت البدء والانتهاء.'; errEl.style.display = 'block'; return; }
      if (e <= s) { errEl.textContent = 'وقت الانتهاء يجب أن يكون بعد البدء.'; errEl.style.display = 'block'; return; }
      const save = w.querySelector('#eSave'); btnLoading(save, true);
      const r = await Api.szEditBooking(b.id, date + ' ' + s + ':00', date + ' ' + e + ':00');
      btnLoading(save, false);
      if (r.ok) { closeModal(); toast('تم تعديل الحجز', 'ok'); if (reload) reload(); return; }
      errEl.textContent = r.message || (r.errors && Object.values(r.errors)[0][0]) || 'تعذّر تعديل الحجز.';
      errEl.style.display = 'block';
    });
  }

  const brandTop = '<div class="brand"><img src="icons/logo.png" alt="Domains" /><h1>دومينز</h1><p>إنشاء الحساب والحجز</p></div>';

  /* ---------- شاشة الدخول/التسجيل (مطابقة للتطبيق) ---------- */
  function screenLogin() {
    const node = el(
      '<div class="screen" style="display:flex;flex-direction:column">' +
      '<div style="flex:1;display:flex;flex-direction:column;justify-content:center;max-width:100%">' +
      '  <div class="center" style="margin-bottom:26px"><div class="wave-badge">' + Icon('wave', 'xl') + '</div><h1 style="font-size:30px;margin:10px 0 6px">مرحباً بك!</h1><p class="muted" style="margin:0">أدخل رقم موبايلك لتسجيل الدخول</p></div>' +
      '  <div class="seg"><button data-ch="phone" class="on">رقم الموبايل</button><button data-ch="email">البريد الإلكتروني</button></div>' +
      '  <div class="field" data-field="phone_number"><label id="idlabel">رقم الموبايل</label>' +
      '    <div class="inwrap"><span class="ic" id="idicon">' + Icon('phone') + '</span><input class="input" id="idin" type="tel" inputmode="tel" placeholder="مثال: 091234567" dir="ltr" autocomplete="tel" /></div>' +
      '    <div class="err"></div></div>' +
      '  <p class="muted center" style="font-size:13px;margin:-6px 0 16px" id="hint">سيتم إرسال رمز التحقق عبر SMS</p>' +
      '  <button class="btn block" id="send">إرسال رمز التحقق</button>' +
      '</div>' +
      '<div class="center muted" style="font-size:12px;padding:14px 0">V 1.7.0 · دومينز</div>' +
      '</div>'
    );
    let channel = 'phone';
    const idin = node.querySelector('#idin'), send = node.querySelector('#send');
    const idlabel = node.querySelector('#idlabel'), idicon = node.querySelector('#idicon'), hint = node.querySelector('#hint');
    const field = node.querySelector('[data-field]');
    node.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => {
      channel = b.dataset.ch;
      node.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b));
      if (channel === 'email') { idlabel.textContent = 'البريد الإلكتروني'; idicon.innerHTML = Icon('mail'); idin.type = 'email'; idin.inputMode = 'email'; idin.placeholder = 'example@mail.com'; idin.dir = 'ltr'; hint.textContent = 'سيتم إرسال رمز التحقق إلى بريدك'; field.dataset.field = 'email'; }
      else { idlabel.textContent = 'رقم الموبايل'; idicon.innerHTML = Icon('phone'); idin.type = 'tel'; idin.inputMode = 'tel'; idin.placeholder = 'مثال: 091234567'; hint.textContent = 'سيتم إرسال رمز التحقق عبر SMS'; field.dataset.field = 'phone_number'; }
      idin.value = '';
    }));
    try { idin.value = sessionStorage.getItem('dw_id') || ''; } catch (e) {}
    send.addEventListener('click', async () => {
      const raw = idin.value.trim();
      if (!raw) { showErrors({ [field.dataset.field]: ['أدخل ' + (channel === 'email' ? 'البريد' : 'الرقم')] }); return; }
      showErrors(null); btnLoading(send, true);
      const r = await Api.sendCode(raw, channel);
      btnLoading(send, false);
      if (r.ok) {
        try { sessionStorage.setItem('dw_id', channel === 'email' ? raw : Api.normalizePhone(raw)); sessionStorage.setItem('dw_ch', channel); } catch (e) {}
        toast('تم إرسال الرمز', 'ok'); go('#/otp');
      } else if (r.errors) { showErrors(r.errors); }
      else { toast(r.message || 'تعذّر إرسال الرمز', 'err'); }
    });
    idin.addEventListener('keydown', e => { if (e.key === 'Enter') send.click(); });
    render(node);
    setTimeout(() => idin.focus(), 100);
  }

  /* ---------- شاشة الرمز ---------- */
  function screenOtp() {
    let phone = '', channel = 'phone';
    try { phone = sessionStorage.getItem('dw_id') || ''; channel = sessionStorage.getItem('dw_ch') || 'phone'; } catch (e) {}
    if (!phone) { go('#/login'); return; }
    const node = el(
      '<div class="screen">' + brandTop +
      '<h2 class="title">رمز التحقق</h2>' +
      '<div class="otp-info">أدخل الرمز المُرسَل إلى<br><b dir="ltr">' + phone + '</b></div>' +
      '<div class="field" data-field="code">' +
      '  <input class="input" id="code" type="text" inputmode="numeric" maxlength="6" placeholder="------" autocomplete="one-time-code" />' +
      '  <div class="err"></div>' +
      '</div>' +
      '<button class="btn block" id="verify">تأكيد</button>' +
      '<div class="resend"><button id="resend" disabled>إعادة الإرسال خلال <span id="cd">30</span> ثانية</button></div>' +
      '<div class="center mt"><button class="btn ghost" id="change">تغيير الرقم</button></div>' +
      '</div>'
    );
    const code = node.querySelector('#code');
    const verify = node.querySelector('#verify');
    const resend = node.querySelector('#resend');

    // عدّاد قابل لإعادة التشغيل (يصلح تجمّد العدّاد بعد إعادة الإرسال)
    let timer = null;
    function startCountdown(sec) {
      clearInterval(timer);
      let left = sec;
      resend.disabled = true;
      resend.innerHTML = 'يرجى الانتظار <span id="cd">' + left + '</span> ثانية قبل إعادة الطلب';
      timer = setInterval(() => {
        left--;
        const cd = resend.querySelector('#cd'); if (cd) cd.textContent = left;
        if (left <= 0) { clearInterval(timer); resend.disabled = false; resend.textContent = 'إعادة إرسال الرمز'; }
      }, 1000);
    }
    startCountdown(30);

    // قراءة رمز الـ SMS تلقائيًّا (WebOTP — أندرويد/كروم)
    let otpAbort = null;
    if ('OTPCredential' in window && channel === 'phone') {
      try {
        otpAbort = new AbortController();
        navigator.credentials.get({ otp: { transport: ['sms'] }, signal: otpAbort.signal })
          .then(otp => { if (otp && otp.code) { code.value = otp.code; doVerify(); } })
          .catch(() => {});
      } catch (e) {}
    }

    async function doVerify() {
      const c = code.value.trim();
      if (!c) { showErrors({ code: ['أدخل الرمز'] }); return; }
      showErrors(null);
      btnLoading(verify, true);
      const r = await Api.verifyCode(phone, c, channel);
      btnLoading(verify, false);
      if (r.ok) {
        const d = r.data || {};
        const access = d.access_token || d.token || (d.tokens && d.tokens.access_token);
        const refresh = d.refresh_token || (d.tokens && d.tokens.refresh_token);
        Api.setTokens(access, refresh);
        clearInterval(timer);
        toast('تم التحقق بنجاح', 'ok');
        // تحقّق من اكتمال الملف: الحسابات الجديدة تُوجَّه لإكمال البيانات
        let prof = d.user || null;
        if (!prof || !prof.first_name) { const me = await Api.me(); if (me.ok && me.data) prof = me.data; }
        if (prof) Api.saveProfile(prof);
        let onboarded = false; try { onboarded = !!localStorage.getItem('dw_onboarded'); } catch (e) {}
        if (!prof || !prof.first_name) go(onboarded ? '#/complete-profile' : '#/welcome');
        else if (!onboarded) go('#/welcome');
        else go('#/');
      } else if (r.errors) { showErrors(r.errors); }
      else { toast(r.message || 'الرمز غير صحيح', 'err'); }
    }
    verify.addEventListener('click', doVerify);
    code.addEventListener('keydown', e => { if (e.key === 'Enter') doVerify(); });
    code.addEventListener('input', () => { if (code.value.length === (code.maxLength || 6)) doVerify(); });

    resend.addEventListener('click', async () => {
      if (resend.disabled) return;
      startCountdown(30);
      const r = await Api.resendCode(phone, channel);
      if (r.ok) { toast('أُعيد إرسال الرمز', 'ok'); } else { toast(r.message || 'تعذّرت إعادة الإرسال', 'err'); clearInterval(timer); resend.disabled = false; resend.textContent = 'إعادة إرسال الرمز'; }
    });
    node.querySelector('#change').addEventListener('click', () => { clearInterval(timer); if (otpAbort) try { otpAbort.abort(); } catch (e) {} go('#/login'); });
    render(node);
    setTimeout(() => code.focus(), 100);
  }

  /* ---------- شريط التنقّل السفلي ---------- */
  function bottomNav(active) {
    const items = [
      ['home', '#/', 'home', 'الرئيسية'],
      ['bookings', '#/bookings', 'list', 'مشاركاتي'],
      ['qr', '#/qr', 'qr', ''],
      ['settings', '#/settings', 'settings', 'الإعدادات'],
      ['profile', '#/profile', 'user', 'حسابي'],
    ];
    const nav = el('<div class="bottomnav"></div>');
    items.forEach(([key, hash, ic, label]) => {
      if (key === 'qr') {
        const b = el('<button class="navitem qr"><span class="qrbtn">' + Icon('qr') + '</span></button>');
        b.addEventListener('click', () => go('#/qr'));
        nav.appendChild(b);
      } else {
        const b = el('<button class="navitem' + (active === key ? ' active' : '') + '"><span class="ic">' + Icon(ic) + '</span><span>' + label + '</span></button>');
        b.addEventListener('click', () => go(hash));
        nav.appendChild(b);
      }
    });
    return nav;
  }

  /* ---------- حالة الحساب ----------
     من حقول الخادم الفعلية: verified_by_admin و modification_status و is_profile_complete.
     لا يُعدّ الحساب مفعّلًا إلا بتأكيد صريح؛ أي حقل ناقص يعني «غير مفعّل». */
  function accountState(d) {
    d = d || {};
    const m = String(d.modification_status || '').toLowerCase();
    if (m && !/^(none|resolved|approved|completed|closed)$/.test(m)) {
      if (/submit|review/.test(m)) return { key: 'review', icon: 'hourglass', color: 'var(--amber)', label: 'تعديلاتك قيد المراجعة', text: 'وصلت تعديلاتك إلى إدارة المركز، وستُراجَع قريبًا.' };
      return { key: 'modify', icon: 'alert', color: 'var(--danger)', label: 'يلزم تعديل المعلومات', text: 'طلبت إدارة المركز تعديل معلومات حسابك.', note: d.modification_instructions || '', action: 'تعديل المعلومات' };
    }
    if (d.is_profile_complete === false) return { key: 'incomplete', icon: 'alert', color: 'var(--amber)', label: 'بيانات ناقصة', text: 'أكمل بياناتك لاستخدام كل ميزات التطبيق.', action: 'إكمال البيانات' };
    if (d.verified_by_admin === true || d.verified_by_admin === 1) return { key: 'active', icon: 'check', color: 'var(--ok)', label: 'مُفعّل' };
    return { key: 'pending', icon: 'hourglass', color: 'var(--amber)', label: 'غير مُفعّل بعد', text: 'حسابك بانتظار التفعيل من إدارة المركز، ولا يمكن دخول القاعة أو الحجز قبل ذلك.' };
  }
  // بطاقة تنبيه تظهر ما دام الحساب غير مفعّل (لا شيء للحساب المفعّل)
  function accountBanner(d) {
    const st = accountState(d);
    if (st.key === 'active') return null;
    const card = el('<div class="acct-banner"><div class="ab-h">' + Icon(st.icon) + '<b>' + st.label + '</b></div><div class="ab-t">' + st.text + '</div></div>');
    card.style.setProperty('--ab', st.color);
    if (st.note) { const n = el('<div class="ab-n"></div>'); n.textContent = 'ملاحظة الإدارة: ' + st.note; card.appendChild(n); }
    if (st.action) {
      const b = el('<button class="btn block" style="margin-top:12px">' + st.action + '</button>');
      b.addEventListener('click', () => go(d.academic_type ? '#/edit-profile' : '#/complete-profile'));
      card.appendChild(b);
    }
    return card;
  }

  /* ---------- الشاشة الرئيسية (مطابقة للتطبيق) ---------- */
  function screenHome() {
    const p = Api.getProfile();
    const fname = p.first_name || p.full_name || '';
    const pp = p.profile || {};
    const uni = [pp.university_name, pp.faculty_name].filter(Boolean).map(esc).join(' - ');
    const node = el(
      '<div class="page">' +
      '<div class="appbar"><div class="bell" id="bell">' + Icon('bell', 'lg') + '<span class="badge" id="unread" hidden></span></div>' +
      '  <h1>مرحباً بك! ' + esc(fname) + '</h1>' + (uni ? '<div class="sub">' + uni + '</div>' : '') + '</div>' +
      '<div class="pagepad"><div id="acct"></div>' +
      '  <div class="hall"><h3>' + Icon('book') + ' حالة القاعة</h3><span class="badge" id="hallbadge" style="background:var(--surface-2);color:var(--muted)">…</span></div>' +
      '  <div class="bigcard">' +
      '    <div class="toprow"><div class="bal" id="bal">—<small>الرصيد المتبقّي</small></div><button class="link" data-nav="#/tokens">سجل التوكِنز ' + Icon('chevron') + '</button></div>' +
      '    <button class="btn block" style="margin-top:14px" data-nav="#/study-zone">' + Icon('calendar') + ' احجز مكانك الآن</button>' +
      '  </div>' +
      '  <div class="qa-title">الوصول السريع</div>' +
      '  <div class="qa">' +
      '    <div class="card" data-nav="#/workshops"><div class="ico">' + Icon('graduation') + '</div><h3>الورشات التدريبية</h3></div>' +
      '    <div class="card" data-nav="#/events"><div class="ico">' + Icon('calendar-event') + '</div><h3>الفعاليات</h3></div>' +
      '    <div class="card" data-nav="#/projects"><div class="ico">' + Icon('briefcase') + '</div><h3>المشاريع</h3></div>' +
      '    <div class="card" data-nav="#/volunteers"><div class="ico">' + Icon('heart') + '</div><h3>الأنشطة التطوعية</h3></div>' +
      '    <div class="card" data-nav="#/attendance"><div class="ico">' + Icon('scan') + '</div><h3>مسح حضور تدريب</h3></div>' +
      '    <div class="card" data-nav="#/complaints"><div class="ico">' + Icon('megaphone') + '</div><h3>الشكاوى والاقتراحات</h3></div>' +
      '  </div>' +
      '  <div id="news"></div>' +
      '</div></div>'
    );
    node.querySelectorAll('[data-nav]').forEach(c => c.addEventListener('click', () => go(c.dataset.nav)));
    node.querySelector('#bell').addEventListener('click', () => go('#/notifications'));
    render(node);
    app.appendChild(bottomNav('home'));
    maybeShowInstallHint();
    // حالة الحساب من الخادم مباشرةً (قد تتغيّر من المنصّة في أي وقت)
    Api.me().then(r => {
      if (!r.ok || !r.data) return;
      Api.saveProfile(r.data);
      const b = accountBanner(r.data);
      if (b) node.querySelector('#acct').appendChild(b);
    });
    // الرصيد وحالة القاعة وعدد الإشعارات والأخبار: طلب واحد يتجدّد كل دقيقة ما دامت الشاشة مفتوحة
    const bal = node.querySelector('#bal'), hall = node.querySelector('#hallbadge'), unread = node.querySelector('#unread'), news = node.querySelector('#news');
    function refresh() {
      if (document.hidden) return;
      Api.homepage().then(r => {
        if (!r.ok || !node.isConnected) return;
        const S = r.sections;
        const tk = (S['studyzone.user_tokens'] || {}).balance;
        if (tk && tk.remaining_tokens != null) bal.innerHTML = Number(tk.remaining_tokens) + ' توكِنز<small>الرصيد المتبقّي</small>';
        const lib = [].concat(S['studyzone.library_status'] || [])[0];
        if (lib) {
          hall.textContent = lib.status_label + (lib.is_open && lib.total_capacity ? ' · ' + (lib.available_seats || 0) + ' مقعد متاح' : '');
          hall.style.color = lib.is_open ? 'var(--ok)' : 'var(--danger)';
        }
        const n = Number((S['notifications.status'] || {}).unread_count) || 0;
        unread.hidden = !n; unread.textContent = n > 99 ? '99+' : n;
        renderHomeNews(news, (S['news.latest'] || {}).news || []);
      });
    }
    refresh();
    const timer = setInterval(refresh, 60000);
    window.addEventListener('hashchange', () => clearInterval(timer), { once: true });
  }

  /* جدول القاعة داخل الخبر: كل سطر «اليوم  التاريخ  لون  ملاحظة». يعيد null إن لم يكن النص جدولًا */
  function parseSchedule(text) {
    const intro = [], rows = [];
    String(text || '').split('\n').forEach(line => {
      const m = line.match(/^(.*?)(🟢|🟡|🟠|🔴|⚪|⚫)(.*)$/u);
      if (!m) { if (line.trim()) intro.push(line.trim()); return; }
      const d = m[1].trim().match(/^(.*?)\s*(\d{1,2})\/(\d{1,2})$/);
      rows.push({ day: d ? d[1] : m[1].trim(), dd: d ? +d[2] : null, mm: d ? +d[3] : null, dot: m[2], note: m[3].trim() });
    });
    return rows.length > 1 ? { intro: intro, rows: rows } : null;
  }
  function scheduleView(text) {
    const sc = parseSchedule(text);
    if (!sc) return null;
    const t = new Date();
    const box = el('<div class="sched"></div>');
    if (sc.intro.length) { const i = el('<div class="sched-intro"></div>'); i.textContent = sc.intro.join('\n'); box.appendChild(i); }
    sc.rows.forEach(r => {
      const today = r.dd === t.getDate() && r.mm === t.getMonth() + 1;
      box.appendChild(el('<div class="sched-row' + (today ? ' today' : '') + '"><span class="sched-dot">' + r.dot + '</span><b>' + esc(r.day) + (today ? ' (اليوم)' : '') + '</b>' +
        '<span class="sched-note" dir="auto">' + esc(r.note) + '</span>' + (r.dd ? '<span class="sched-date" dir="ltr">' + r.dd + '/' + r.mm + '</span>' : '') + '</div>'));
    });
    return box;
  }
  function renderHomeNews(host, list) {
    host.innerHTML = '';
    if (!list.length) return;
    const head = el('<div class="news-head"><div class="qa-title">آخر الأخبار</div><button class="link">عرض الكل ' + Icon('chevron') + '</button></div>');
    head.querySelector('button').addEventListener('click', () => go('#/news'));
    host.appendChild(head);
    list.slice(0, 3).forEach(n => {
      const card = el('<div class="act-card"><div class="act-body"><div class="act-title">' + esc(n.title || 'خبر') + '</div></div></div>');
      const body = card.querySelector('.act-body');
      const sched = scheduleView(n.description);
      if (sched) body.appendChild(sched);
      else if (n.description) { const p = el('<div class="news-ex"></div>'); p.textContent = String(n.description).replace(/<[^>]+>/g, ' ').slice(0, 140); body.appendChild(p); }
      card.addEventListener('click', () => go('#/news/' + n.id));
      host.appendChild(card);
    });
  }

  /* ---------- صفحة قيد الإنشاء (مؤقتة حتى ربط الحجز الحيّ) ---------- */
  function screenStub(title) {
    const node = el(
      '<div class="screen">' +
      '<div class="topbar"><button class="back" id="back">' + Icon('back') + '</button><h2>' + title + '</h2></div>' +
      '<div style="padding:30px 0" class="center">' +
      '<div class="ico">' + Icon('settings') + '</div>' +
      '<p class="muted mt">هذه الشاشة قيد الربط مع الخادم. سنفعّلها بعد الاختبار بحساب تجريبي.</p>' +
      '</div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => go('#/'));
    render(node);
  }

  /* ---------- شاشة تحميل ---------- */
  function screenLoading() {
    render(el('<div class="screen"><div class="loading-full"><div class="spin"></div></div></div>'));
  }

  /* ---------- أدوات الوقت ---------- */
  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtDate(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseMin(dt) { const t = (dt.split(' ')[1] || dt); const a = t.split(':'); return (+a[0]) * 60 + (+a[1]); }
  function hm(m) { return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60); }
  function hmLabel(m) { const h = Math.floor(m / 60), mm = m % 60; const am = h < 12; let h12 = h % 12; if (h12 === 0) h12 = 12; return h12 + (mm ? (':' + pad2(mm)) : '') + (am ? ' ص' : ' م'); }
  const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  const TERMS_TEXT = [
    'شروط الخدمة لـ دومينز',
    '',
    '١. قبول الشروط: باستخدامك تطبيق دومينز أو دخولك إلى مكتبة دومينز في جامعة حلب، فإنك توافق على الالتزام بهذه الشروط.',
    '٢. أهلية الاستخدام: يقتصر الدخول على الطلاب النشطين وأعضاء هيئة التدريس والزوار المصرّح لهم، ويتطلّب بطاقة جامعية صالحة للتحقّق.',
    '٣. أمن الحساب: أنت مسؤول عن سرية بيانات دخولك، ويُمنع منعًا باتًّا مشاركة حسابك أو رقمك الجامعي مع الآخرين.',
    '٤. قواعد السلوك: الالتزام بقواعد المكتبة، بما في ذلك الهدوء واحترام الممتلكات واتباع تعليمات الموظفين.',
    '٥. الأفعال المحظورة: أي محاولة لتجاوز نظام الدخول الرقمي أو تقديم هوية مزيفة قد تؤدي إلى تعليق الامتيازات واتخاذ إجراءات تأديبية.',
    '٦. حدود المسؤولية: لا تتحمّل إدارة دومينز أو جامعة حلب مسؤولية المفقودات الشخصية أو الانقطاعات التقنية الخارجة عن الإرادة.',
    '',
    'سياسة الخصوصية: نجمع بيانات الهوية (الاسم والرقم الجامعي) وسجلات الدخول والتبعية الأكاديمية؛ لتسريع الدخول وإدارة سعة القاعة وتطوير الخدمات، وتُخزَّن على خوادم مؤمَّنة وتُحفظ للفترة اللازمة فقط.'
  ].join('\n');

  /* ---------- حجز منطقة الدراسة ---------- */
  async function showBookingRules() {
    const w = modal('شروط وضوابط الحجز اليومي', '<div class="loading-full" style="padding:20px 0"><div class="spin"></div></div>');
    const ok = el('<button class="btn block">حسناً</button>');
    ok.addEventListener('click', () => { try { localStorage.setItem('dw_rules_seen', '1'); } catch (e) {} closeModal(); });
    w.querySelector('.modal-f').appendChild(ok);
    const r = await Api.szRules();
    const rules = (r.ok && r.data && r.data.rules) || [];
    const b = w.querySelector('.modal-b');
    b.innerHTML = rules.length
      ? '<ul class="rules">' + rules.map(x => '<li>' + esc(String(x).trim()) + '</li>').join('') + '</ul>'
      : '<div class="empty">' + esc(r.message || 'تعذّر تحميل القواعد.') + '</div>';
  }
  function screenStudyZone() {
    const node = el(
      '<div class="page">' +
      '<div class="appbar"><button class="backx" id="back">' + Icon('back') + '</button><h1 style="font-size:19px">حجز منطقة الدراسة</h1>' +
      '  <div style="display:flex;align-items:center;justify-content:space-between;margin-top:14px;background:rgba(255,255,255,.12);border-radius:14px;padding:12px 14px">' +
      '    <span style="font-size:13px;opacity:.9">رصيدك من التوكِنز</span><span style="font-size:20px;font-weight:800" id="bal">—</span></div>' +
      '</div>' +
      '<div class="pagepad">' +
      '  <div class="set-item" id="rules" style="margin-bottom:14px"><span class="si"><span class="si-ic">' + Icon('info') + '</span>شروط وضوابط الحجز اليومي</span><span class="chev">' + Icon('chevron') + '</span></div>' +
      '  <div class="days" id="days"></div>' +
      '  <div id="body"></div>' +
      '</div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => go('#/'));
    render(node);

    node.querySelector('#rules').addEventListener('click', showBookingRules);
    const daysEl = node.querySelector('#days');
    const bodyEl = node.querySelector('#body');
    const balEl = node.querySelector('#bal');
    const state = { date: fmtDate(new Date()), settings: {}, start: null };

    // أزرار الأيام (٧ أيام)
    // الحجز متاح لليوم الحالي فقط (قيد الخادم)
    {
      const d = new Date(); const ds = fmtDate(d);
      const b = el('<div class="day sel"><div class="dn">اليوم</div><div class="dd">' + d.getDate() + '</div></div>');
      state.date = ds;
      daysEl.appendChild(b);
      daysEl.appendChild(el('<div class="muted" style="font-size:12.5px;align-self:center;padding:0 10px">الحجز متاح لليوم فقط</div>'));
    }

    // الرصيد والإعدادات
    Api.szTokens().then(r => { if (r.ok && r.data && r.data.stats) balEl.textContent = r.data.stats.current_balance_tokens; });
    Api.szAvailability().then(r => { if (r.ok && r.data && r.data.settings) state.settings = r.data.settings; });

    function loadTimeline() {
      bodyEl.innerHTML = '<div class="loading-full" style="padding:30px 0"><div class="spin"></div></div>';
      Api.szTimeline(state.date).then(r => {
        if (!r.ok) {
          bodyEl.innerHTML = '';
          const txt = (r.message || '') + ' ' + (r.errorCode || '');
          // 1) يلزم الموافقة على الشروط (يُفحَص أولًا — قد يأتي بـ403)
          if (needsTerms(r) && termsRejected) { bodyEl.appendChild(el('<div class="empty"><div class="ico">' + Icon('file') + '</div>لم يتمكّن الويب من تسجيل موافقتك على الشروط.<br><span style="font-size:12.5px;opacity:.85">اقبل الشروط مرّة واحدة من تطبيق الأندرويد، أو راجع إدارة المركز.</span></div>')); return; }
          if (needsTerms(r)) { bodyEl.appendChild(el('<div class="empty"><div class="ico">' + Icon('file') + '</div>يلزم الموافقة على شروط منطقة الدراسة للمتابعة.</div>')); termsFlow(() => { Api.szTokens().then(t => { if (t.ok && t.data && t.data.stats) balEl.textContent = t.data.stats.current_balance_tokens; }); loadTimeline(); }); return; }
          // 2) نوع الحساب غير مؤهّل
          if (/لنوع حسابك|BOOKING_NOT_ALLOWED/i.test(txt)) { bodyEl.appendChild(el('<div class="empty"><div class="ico">' + Icon('ban') + '</div>حجز منطقة الدراسة غير متاح لنوع حسابك حاليًا.<br><span style="font-size:12.5px;opacity:.85">للاستفسار راجع إدارة المركز.</span></div>')); return; }
          // 3) قيد المراجعة / التفعيل
          if (r.status === 403 || /مراجعة|review|تفعيل|غير مفعّل|not.*activ/i.test(txt)) {
            Api.me().then(m => {
              const b = m.ok && m.data ? accountBanner(m.data) : null;
              bodyEl.appendChild(b || el('<div class="empty"><div class="ico">' + Icon('alert') + '</div>' + esc(r.message || 'الحجز غير متاح لحسابك حاليًا.') + '</div>'));
            });
            return;
          }
          // 4) خطأ عام
          const msg = (r.errors && r.errors.date && r.errors.date[0]) || r.message || 'تعذّر تحميل الأوقات';
          bodyEl.appendChild(el('<div class="empty"><div class="ico">' + Icon('alert') + '</div>' + msg + '</div>')); return;
        }
        renderDay(r.data || {});
        // تظهر القواعد تلقائيًّا أول مرة، ثم تبقى متاحة من البند أعلى الشاشة
        let seen = '1'; try { seen = localStorage.getItem('dw_rules_seen'); } catch (e) {}
        if (!seen && !document.querySelector('.modal-wrap')) showBookingRules();
      });
    }

    // عرض كل فترات اليوم بحالاتها (قراءة) + مفتاح الألوان
    function renderSlotOverview(slots, legend) {
      if (!slots.length) return;
      bodyEl.appendChild(el('<div class="seclabel">فترات اليوم</div>'));
      slots.forEach(s => {
        const color = s.status_color || '#9CA3AF';
        const seats = (s.available_seats != null) ? (s.available_seats + ' مقعد متاح') : '';
        const SZ_STATUS_AR = { available: 'متاحة', moderate: 'متوسطة الازدحام', crowded: 'شبه ممتلئة', booked: 'محجوزة بالكامل', unavailable: 'غير متاحة' };
        const meta = [SZ_STATUS_AR[s.status] || s.status_label, seats].filter(Boolean).join(' · ');
        const row = el('<div class="sz-slot' + (s.is_past ? ' past' : '') + '">' +
          '<span class="dot" style="background:' + color + '"></span>' +
          '<div class="sz-slot-main"><div class="sz-slot-time" dir="ltr">' + esc(s.starts_at_short || '') + ' — ' + esc(s.ends_at_short || '') + '</div>' +
          (meta ? '<div class="sz-slot-meta">' + esc(meta) + '</div>' : '') + '</div>' +
          (s.prepaid_tokens_per_slot != null ? '<span class="sz-slot-cost">' + s.prepaid_tokens_per_slot + ' توكِن</span>' : '') +
          '</div>');
        bodyEl.appendChild(row);
      });
    }

    function renderDay(data) {
      bodyEl.innerHTML = '';
      if (data.is_closed) { bodyEl.appendChild(el('<div class="empty"><div class="ico">' + Icon('lock') + '</div>المكان مغلق في هذا اليوم.</div>')); return; }
      const slot = data.slot_minutes || state.settings.slot_minutes || 30;
      const maxMin = (state.settings.max_booking_hours || 4) * 60;
      const tokVal = state.settings.token_value_minutes || 30;
      const slots = data.slots || [];
      const summary = data.summary || {};
      const bookingAllowed = data.booking_allowed !== false;
      const sel = slots.filter(s => s.is_selectable);

      // لا توجد فترات قابلة للحجز → لافتة تشرح السبب + عرض الفترات بحالاتها
      if (!sel.length) {
        const byStatus = summary.by_status || {};
        const hasAvail = (byStatus.available || 0) > 0 || slots.some(s => s.status === 'available' && !s.is_past);
        const total = summary.total_slots || slots.length;
        const allPast = total > 0 && (summary.past_slots || 0) >= total;
        let ic = 'clock', msg = 'لا توجد فترات متاحة للحجز في هذا اليوم.';
        if (!bookingAllowed && total) {
          ic = 'ban'; msg = 'حجز منطقة الدراسة غير متاح لنوع حسابك حاليًا.' + '<br><span style="font-size:12.5px;opacity:.85">هذه الميزة مخصّصة لأنواع حسابات معيّنة (مثل الطلاب الجامعيين)' + (hasAvail ? '، والمقاعد الشاغرة أدناه للعلم فقط' : '') + '. للاستفسار راجع إدارة المركز.</span>';
        } else if (allPast) {
          ic = 'moon'; msg = 'انتهت فترات الحجز لهذا اليوم.';
        } else if (hasAvail) {
          ic = 'lock'; msg = 'الفترات مكتملة أو غير قابلة للحجز حاليًا.';
        }
        bodyEl.appendChild(el('<div class="sz-banner"><div class="ico">' + Icon(ic) + '</div><div>' + msg + '</div></div>'));
        renderSlotOverview(slots, data.legend);
        return;
      }

      // يوجد فترات قابلة للحجز → نظرة عامة ثم مُنتقي الحجز
      renderSlotOverview(slots, data.legend);

      // خلايا ٣٠ دقيقة القابلة للحجز
      let cells = [];
      sel.forEach(s => { const a = parseMin(s.starts_at), b = parseMin(s.ends_at); for (let t = a; t + slot <= b; t += slot) cells.push(t); });
      cells = Array.from(new Set(cells)).sort((x, y) => x - y);
      const cellSet = new Set(cells);

      bodyEl.appendChild(el('<div class="seclabel">اختر وقت البدء</div>'));
      const startChips = el('<div class="chips" id="starts"></div>');
      bodyEl.appendChild(startChips);
      const endWrap = el('<div id="endwrap"></div>');
      bodyEl.appendChild(endWrap);

      cells.forEach(t => {
        const c = el('<button class="chip">' + hm(t) + '</button>');
        c.addEventListener('click', () => {
          state.start = t;
          startChips.querySelectorAll('.chip').forEach(x => x.classList.remove('sel'));
          c.classList.add('sel');
          renderEnds(t);
        });
        startChips.appendChild(c);
      });

      function renderEnds(S) {
        endWrap.innerHTML = '';
        const ends = []; let t = S;
        while (cellSet.has(t) && (t + slot - S) <= maxMin) { ends.push(t + slot); t += slot; }
        endWrap.appendChild(el('<div class="seclabel">اختر وقت الانتهاء</div>'));
        const ec = el('<div class="chips"></div>');
        endWrap.appendChild(ec);
        ends.forEach(e => {
          const c = el('<button class="chip">' + hm(e) + '</button>');
          c.addEventListener('click', () => { ec.querySelectorAll('.chip').forEach(x => x.classList.remove('sel')); c.classList.add('sel'); showSummary(S, e, tokVal); });
          ec.appendChild(c);
        });
      }

      function showSummary(S, E, tv) {
        let sm = endWrap.querySelector('.summary'); if (sm) sm.remove();
        let bt = endWrap.querySelector('#confirm'); if (bt) bt.remove();
        const dur = E - S; const cost = Math.ceil(dur / tv);
        const box = el('<div class="summary">' +
          '<div class="line"><span>اليوم</span><span class="v">' + state.date + '</span></div>' +
          '<div class="line"><span>من</span><span class="v">' + hmLabel(S) + '</span></div>' +
          '<div class="line"><span>إلى</span><span class="v">' + hmLabel(E) + '</span></div>' +
          '<div class="line"><span>المدة</span><span class="v">' + (dur / 60) + ' ساعة</span></div>' +
          '<div class="line"><span>التكلفة</span><span class="v cost">' + cost + ' توكِن</span></div>' +
          '</div>');
        endWrap.appendChild(box);
        const confirm = el('<button class="btn" id="confirm">تأكيد الحجز</button>');
        const starts = state.date + ' ' + hm(S) + ':00';
        const ends = state.date + ' ' + hm(E) + ':00';
        async function doBook(accepted) {
          btnLoading(confirm, true);
          const r = await Api.szBook(starts, ends, accepted);
          btnLoading(confirm, false);
          if (r.ok) { toast('تم الحجز بنجاح', 'ok'); go('#/bookings'); return; }
          if (needsTerms(r) && !accepted) { termsFlow(() => doBook(true)); return; }
          toast(r.message || (r.errors && Object.values(r.errors)[0][0]) || 'تعذّر الحجز', 'err');
        }
        confirm.addEventListener('click', () => doBook(false));
        endWrap.appendChild(confirm);
      }
    }

    loadTimeline();
  }

  /* ---------- مشاركاتي (حجز الدراسة / جلساتي / تدريباتي) ---------- */
  function screenBookings() {
    const node = el(
      '<div class="page">' +
      '<div class="appbar center"><h1>مشاركاتي</h1></div>' +
      '<div class="pagepad">' +
      '  <div class="set-item" id="goEnroll"><span class="si"><span class="si-ic">' + Icon('list') + '</span>أنشطتي وتسجيلاتي (الفعاليات والتدريبات)</span><span class="chev">' + Icon('chevron') + '</span></div>' +
      '  <div class="set-item" id="goScan" style="margin-bottom:14px"><span class="si"><span class="si-ic">' + Icon('scan') + '</span>مسح حضور تدريب</span><span class="chev">' + Icon('chevron') + '</span></div>' +
      '  <div class="tabs"><button class="on" data-t="study">حجز الدراسة</button><button data-t="sessions">جلساتي</button><button data-t="trainings">تدريباتي</button></div>' +
      '  <div id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div>' +
      '</div></div>'
    );
    render(node);
    app.appendChild(bottomNav('bookings'));
    node.querySelector('#goEnroll').addEventListener('click', () => go('#/enrollments'));
    node.querySelector('#goScan').addEventListener('click', () => go('#/attendance'));
    const body = node.querySelector('#body');
    const tabs = node.querySelectorAll('.tabs button');
    tabs.forEach(b => b.addEventListener('click', () => { tabs.forEach(x => x.classList.toggle('on', x === b)); loadTab(b.dataset.t); }));
    function spinner() { body.innerHTML = '<div class="loading-full" style="padding:30px 0"><div class="spin"></div></div>'; }
    function empty(ic, t) { body.innerHTML = ''; body.appendChild(el('<div class="empty"><div class="ico">' + ic + '</div>' + t + '</div>')); }
    function loadTab(t) {
      spinner();
      if (t === 'study') return loadStudy();
      const fn = t === 'sessions' ? Api.mySessions : Api.myTrainings;
      fn().then(r => {
        const list = (r.data && (r.data.data || r.data.sessions || r.data.trainings || r.data)) || [];
        if (!r.ok) return empty(Icon('alert'), r.message || 'تعذّر التحميل');
        if (!Array.isArray(list) || !list.length) return empty(t === 'sessions' ? Icon('graduation') : Icon('book'), t === 'sessions' ? 'لا توجد جلسات.' : 'لا توجد تدريبات.');
        body.innerHTML = '';
        list.forEach(s => {
          const title = s.title || s.name || s.activity_name || (s.activity && s.activity.name) || (t === 'sessions' ? 'جلسة' : 'تدريب');
          const when = s.date || s.starts_at_label || s.starts_at || s.time || '';
          const status = s.status_label || s.status || '';
          const color = s.status_color || 'var(--accent)';
          body.appendChild(el('<div class="bk"><div class="when">' + esc(title) + '</div>' + (when ? '<div class="meta">' + esc(when) + '</div>' : '') + (status ? '<span class="tag" style="background:' + esc(color) + '22;color:' + esc(color) + '">' + esc(status) + '</span>' : '') + '</div>'));
        });
      });
    }
    function loadStudy() {
      Api.szMyBookings().then(r => {
        const list = (r.data && (r.data.bookings || r.data)) || [];
        if (!r.ok) return empty(Icon('alert'), r.message || 'تعذّر التحميل');
        if (!list.length) return empty(Icon('ticket'), 'لا توجد حجوزات بعد.<br>احجز وقتك من منطقة الدراسة.');
        body.innerHTML = '';
        list.forEach(b => {
          const when = (b.starts_at_label || b.starts_at || '') + ' — ' + (b.ends_at_label || b.ends_at_short || b.ends_at || '');
          const status = b.status_label || b.status || '';
          const color = b.status_color || 'var(--surface-2)';
          const card = el('<div class="bk"><div class="when">' + (b.date || '') + '</div><div class="meta">' + when + '</div>' + (status ? ('<span class="tag" style="background:' + color + '33;color:' + color + '">' + status + '</span>') : '') + '</div>');
          const editable = (b.id != null) && !b.is_past && (b.status !== 'cancelled') && (b.can_edit !== false) && (b.is_editable !== false);
          if (editable) {
            const eb = el('<button class="btn secondary" style="min-height:40px;margin-top:6px">' + Icon('edit') + ' تعديل الحجز</button>');
            eb.addEventListener('click', () => editBookingFlow(b, loadStudy));
            card.appendChild(eb);
          }
          const canCancel = b.can_cancel !== false && b.is_cancellable !== false && (b.id != null) && !b.is_past && (b.status !== 'cancelled');
          if (canCancel) {
            const cb = el('<button class="btn ghost" style="min-height:40px;margin-top:6px">إلغاء الحجز</button>');
            let armed = false;
            cb.addEventListener('click', async () => {
              if (!armed) { armed = true; cb.textContent = 'اضغط للتأكيد'; setTimeout(() => { if (cb) { armed = false; cb.textContent = 'إلغاء الحجز'; } }, 4000); return; }
              btnLoading(cb, true);
              const rr = await Api.szCancel(b.id);
              if (rr.ok) { toast('تم إلغاء الحجز', 'ok'); loadStudy(); }
              else { btnLoading(cb, false); cb.textContent = 'إلغاء الحجز'; armed = false; toast(rr.message || 'تعذّر الإلغاء', 'err'); }
            });
            card.appendChild(cb);
          }
          body.appendChild(card);
        });
      });
    }
    loadTab('study');
  }

  /* ---------- سجل منطقة الدراسة (الرصيد + الدخول والخروج) ---------- */
  // يحلّل "YYYY-MM-DD hh:mm AM/PM" إلى كائن Date (أو null)
  function parseStamp(s) {
    if (!s) return null;
    const m = String(s).match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})(?:\s*([APap][Mm]))?/);
    if (!m) return null;
    let h = +m[4]; const ap = (m[6] || '').toUpperCase();
    if (ap === 'PM' && h < 12) h += 12; if (ap === 'AM' && h === 12) h = 0;
    return new Date(+m[1], +m[2] - 1, +m[3], h, +m[5]);
  }
  function timeOnly(s) { const m = String(s || '').match(/(\d{1,2}:\d{2}\s*[APap]?[Mm]?)\s*$/); return m ? m[1].replace(/\s+/g, ' ').replace('AM', 'ص').replace('PM', 'م') : (s || ''); }
  function dateOnly(s) { const m = String(s || '').match(/^(\d{4}-\d{2}-\d{2})/); return m ? m[1] : (s || ''); }
  function durLabel(a, b) {
    if (!a || !b) return '';
    let mins = Math.round((b - a) / 60000); if (mins < 0) mins = 0;
    const h = Math.floor(mins / 60), mm = mins % 60;
    if (!h && !mm) return 'لحظات';
    return (h ? (h + ' س ') : '') + (mm ? (mm + ' د') : '').trim();
  }
  const TX_ICON = { charge: 'token', gift: 'gift', monthly_expiry: 'hourglass', library_use: 'book', booking_prepayment: 'calendar', penalty: 'alert', refund: 'refresh' };

  function screenTokens() {
    const node = el(
      '<div class="page">' +
      '<div class="appbar"><button class="backx" id="back">' + Icon('back') + '</button><h1 style="font-size:19px">سجل منطقة الدراسة</h1></div>' +
      '<div class="pagepad">' +
      '  <div class="tabs"><button class="on" data-t="balance">سجل الرصيد</button><button data-t="entry">الدخول والخروج</button></div>' +
      '  <div id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div>' +
      '</div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => history.back());
    render(node);
    app.appendChild(bottomNav('home'));
    const body = node.querySelector('#body');
    const tabs = node.querySelectorAll('.tabs button');
    let cache = null;
    function spinner() { body.innerHTML = '<div class="loading-full" style="padding:30px 0"><div class="spin"></div></div>'; }
    function empty(ic, t) { body.innerHTML = ''; body.appendChild(el('<div class="empty"><div class="ico">' + ic + '</div>' + t + '</div>')); }

    function withData(cb) {
      if (cache) return cb(cache);
      spinner();
      Api.szTokens().then(r => { cache = (r.ok && r.data) || { _err: r.message }; cb(cache); });
    }

    function renderBalance() {
      withData(d => {
        if (d._err) return empty(Icon('alert'), d._err || 'تعذّر تحميل السجل');
        const st = d.stats || {};
        const txs = d.transactions || [];
        let h = '<div class="statgrid">' +
          '<div class="statcard hero"><div class="lbl">الرصيد الحالي</div><div class="num">' + (st.current_balance_tokens != null ? st.current_balance_tokens : '—') + ' <small>توكِن</small></div></div>' +
          '<div class="statcard"><div class="lbl">مشحون هذا الشهر</div><div class="num" style="color:var(--ok)">+' + (st.earned_tokens_this_month || 0) + '</div></div>' +
          '<div class="statcard"><div class="lbl">مستخدَم هذا الشهر</div><div class="num" style="color:var(--danger)">' + (st.used_tokens_this_month ? '−' + st.used_tokens_this_month : 0) + '</div></div>' +
          '</div>';
        if (st.next_expiration_at) h += '<div class="note" style="font-size:13px;text-align:center;margin-bottom:6px">' + Icon('hourglass') + ' تجديد الرصيد الشهري في <b dir="ltr">' + st.next_expiration_at + '</b></div>';
        h += '<div class="sec-head">كل الحركات</div>';
        if (!txs.length) { empty(Icon('receipt'), 'لا توجد حركات بعد.'); return; }
        h += txs.map(txRow).join('');
        body.innerHTML = h;
      });
    }
    function txRow(t) {
      const ic = Icon(TX_ICON[t.transaction_type] || 'refresh');
      const amt = +t.amount || 0;
      const cls = amt > 0 ? 'pos' : (amt < 0 ? 'neg' : '');
      const amtTxt = (amt > 0 ? '+' : '') + amt;
      const meta = [t.transaction_type_label, t.created_at].filter(Boolean).map(esc).join(' · ');
      return '<div class="log-row"><div class="lic">' + ic + '</div>' +
        '<div class="lmain"><div class="ltitle">' + esc(t.title || t.transaction_type_label || 'حركة') + '</div>' +
        '<div class="lmeta">' + meta + '</div></div>' +
        '<div class="lamt ' + cls + '">' + (amt ? amtTxt : '0') + '<span class="lbal">الرصيد ' + (t.balance_after != null ? t.balance_after : '') + '</span></div></div>';
    }

    function renderEntry() {
      withData(d => {
        if (d._err) return empty(Icon('alert'), d._err || 'تعذّر تحميل السجل');
        const sessions = (d.transactions || []).filter(t => t.session && (t.session.from || t.session.to));
        if (!sessions.length) { empty(Icon('arrow-left-right'), 'لا توجد جلسات دخول/خروج مسجّلة بعد.'); return; }
        body.innerHTML = '<div class="sec-head">جلسات الدخول والخروج</div>' + sessions.map(t => {
          const a = parseStamp(t.session.from), b = parseStamp(t.session.to);
          const dur = durLabel(a, b);
          const auto = /إغلاق تلقائي|لم يتم تسجيل الخروج/.test(t.title || '');
          const cost = (+t.amount || 0);
          return '<div class="log-row"><div class="lic">' + (auto ? Icon('alert') : Icon('book')) + '</div>' +
            '<div class="lmain"><div class="ltitle">' + dateOnly(t.session.from) + (dur ? ' · <span style="color:var(--muted);font-weight:600">' + dur + '</span>' : '') + '</div>' +
            '<div class="session-span"><span class="in">' + timeOnly(t.session.from) + '</span><span class="arr">←</span><span class="out">' + timeOnly(t.session.to) + '</span></div>' +
            (auto ? '<div class="lmeta">' + Icon('alert') + ' أُغلقت تلقائيًّا (لم يُسجَّل الخروج)</div>' : '') + '</div>' +
            '<div class="lamt ' + (cost < 0 ? 'neg' : '') + '">' + (cost ? cost : '0') + '<span class="lbal">توكِن</span></div></div>';
        }).join('');
      });
    }

    tabs.forEach(b => b.addEventListener('click', () => {
      tabs.forEach(x => x.classList.toggle('on', x === b));
      b.dataset.t === 'balance' ? renderBalance() : renderEntry();
    }));
    renderBalance();
  }

  /* ---------- الفعاليات والأنشطة ---------- */
  const ACT_TYPE_ICON = { event: 'calendar-event', training: 'graduation', workshop: 'briefcase', project: 'briefcase', volunteer: 'heart', volunteer_activity: 'heart', conference: 'users' };
  const ACT_STATUS_COLOR = { new: 'var(--accent-2)', available: 'var(--ok)', filled: 'var(--amber)', finished: 'var(--muted)', cancelled: 'var(--danger)' };
  const ENROLL_COLOR = { accepted: 'var(--ok)', pending_review: 'var(--amber)', waiting_list: 'var(--accent-2)', rejected: 'var(--danger)', withdrawn: 'var(--muted)', cancelled: 'var(--danger)' };
  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c])); }
  function statusBadge(color, label) { return '<span class="badge-status" style="background:' + color + '22;color:' + color + '">' + esc(label) + '</span>'; }

  function actImage(a) {
    const first = a.first_image_url || a.image_url || a.image || (Array.isArray(a.images) && a.images[0]) || '';
    return typeof first === 'string' ? first : (first.url || first.image_url || '');
  }
  function actKind(a) {
    const t = String(a.type || '');
    return /volunteer/.test(t) ? 'volunteers' : /project/.test(t) ? 'projects' : /event|conference/.test(t) ? 'events' : 'workshops';
  }
  // أقسام الأنشطة الأربعة: العنوان في الأعلى يطابق البطاقة التي ضغطها المستخدم
  const CATALOG_UI = {
    workshops: { title: 'الورشات التدريبية', detail: 'تفاصيل الورشة', icon: 'graduation', search: 'ابحث عن ورشة…', empty: 'لا توجد ورشات حاليًا.' },
    events: { title: 'الفعاليات', detail: 'تفاصيل الفعالية', icon: 'calendar-event', search: 'ابحث عن فعالية…', empty: 'لا توجد فعاليات حاليًا.' },
    projects: { title: 'المشاريع', detail: 'تفاصيل المشروع', icon: 'briefcase', search: 'ابحث عن مشروع…', empty: 'لا توجد مشاريع حاليًا.' },
    volunteers: { title: 'الأنشطة التطوعية', detail: 'تفاصيل النشاط', icon: 'heart', search: 'ابحث عن نشاط…', empty: 'لا توجد أنشطة تطوعية حاليًا.' },
  };

  // بطاقة نشاط موحّدة (للتصفّح والتسجيلات)
  function activityCard(a, opts) {
    opts = opts || {};
    const iconName = ACT_TYPE_ICON[a.type] || ACT_TYPE_ICON[a.subtype] || 'star';
    const sColor = ACT_STATUS_COLOR[a.status] || 'var(--muted)';
    const imgUrl = actImage(a);
    const img = imgUrl ? ('<img src="' + esc(imgUrl) + '" alt="" loading="lazy" />') : ('<span class="ph">' + Icon(iconName, 'xl') + '</span>');
    const dateTxt = [a.start_date, (a.end_date && a.end_date !== a.start_date) ? ('← ' + a.end_date) : ''].filter(Boolean).join(' ');
    const loc = a.location && (a.location.address || a.location.detailed_address);
    const spots = (a.available_spots != null && a.capacity != null)
      ? ('<span class="spots">المقاعد: <b>' + a.available_spots + '</b> / ' + a.capacity + '</span>')
      : (a.capacity != null ? '<span class="spots">السعة: <b>' + a.capacity + '</b></span>' : '');
    const card = el('<div class="act-card">' +
      '<div class="act-banner">' + img +
      '<span class="type-pill">' + Icon(iconName) + ' ' + esc(a.type_label || a.subtype_label || 'نشاط') + '</span>' +
      (a.status_label ? '<span class="status-pill" style="background:' + sColor + ';color:#fff">' + esc(a.status_label) + '</span>' : '') +
      '</div>' +
      '<div class="act-body"><div class="act-title">' + esc(a.title || a.name || 'نشاط') + '</div>' +
      (dateTxt ? '<div class="act-meta"><span class="mi">' + Icon('calendar') + '</span>' + esc(dateTxt) + (a.total_hours ? (' · ' + a.total_hours + ' ساعة') : '') + '</div>' : '') +
      (loc ? '<div class="act-meta"><span class="mi">' + Icon('pin') + '</span>' + esc(loc) + '</div>' : '') +
      (a.facilitator ? '<div class="act-meta"><span class="mi">' + Icon('user') + '</span>' + esc(a.facilitator) + '</div>' : '') +
      '<div class="act-foot">' + (opts.footLeft || spots) + (opts.footRight || '') + '</div>' +
      '</div></div>');
    if (a.id != null && opts.link !== false) card.addEventListener('click', () => go('#/' + (opts.kind || actKind(a)) + '/' + a.id));
    return card;
  }

  function screenCatalog(kind) {
    const ui = CATALOG_UI[kind];
    const node = el(
      '<div class="page">' +
      '<div class="appbar"><button class="backx" id="back" aria-label="رجوع">' + Icon('back') + '</button><h1 style="font-size:19px">' + ui.title + '</h1></div>' +
      '<div class="pagepad">' +
      '  <div class="set-item" data-nav="#/enrollments" style="margin-bottom:14px"><span class="si"><span class="si-ic">' + Icon('list') + '</span>أنشطتي وتسجيلاتي</span><span class="chev">' + Icon('chevron') + '</span></div>' +
      '  <input class="input" id="q" type="search" placeholder="' + ui.search + '" aria-label="' + ui.search + '" style="display:none" />' +
      '  <div class="filter-row" id="filters"></div>' +
      '  <div id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div>' +
      '</div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => go('#/'));
    node.querySelectorAll('[data-nav]').forEach(x => x.addEventListener('click', () => go(x.dataset.nav)));
    render(node);
    app.appendChild(bottomNav('home'));
    const body = node.querySelector('#body'), q = node.querySelector('#q'), filters = node.querySelector('#filters');
    const empty = (icon, txt) => el('<div class="empty"><div class="ico">' + Icon(icon) + '</div>' + esc(txt) + '</div>');
    Api.catalogList(kind).then(r => {
      body.innerHTML = '';
      if (!r.ok) { body.appendChild(empty('alert', r.message || 'تعذّر التحميل')); return; }
      const all = r.items;
      if (!all.length) { body.appendChild(empty(ui.icon, ui.empty)); return; }
      q.style.display = '';
      let cur = '';
      // خيارات التصفية هي الحالات الموجودة فعلًا في القائمة، بتسمياتها من الخادم
      const states = new Map();
      all.forEach(a => { if (a.status) states.set(a.status, a.status_label || a.status); });
      function draw() {
        const term = q.value.trim().toLowerCase();
        const list = all.filter(a => (!cur || a.status === cur) &&
          (!term || [a.title, a.name, a.facilitator, a.type_label, a.subtype_label].filter(x => typeof x === 'string').join(' ').toLowerCase().includes(term)));
        body.innerHTML = '';
        if (!list.length) body.appendChild(empty(ui.icon, 'لا توجد نتائج مطابقة.'));
        list.forEach(a => body.appendChild(activityCard(a, { kind: kind })));
      }
      if (states.size > 1) [['', 'الكل'], ...states].forEach(([k, label]) => {
        const b = el('<button class="chip' + (k === cur ? ' sel' : '') + '">' + esc(label) + '</button>');
        b.addEventListener('click', () => { cur = k; filters.querySelectorAll('.chip').forEach(x => x.classList.toggle('sel', x === b)); draw(); });
        filters.appendChild(b);
      });
      q.addEventListener('input', draw);
      draw();
    });
  }

  function sessionRow(x) {
    const time = [x.start_time, x.end_time].filter(Boolean).join(' – ');
    const att = x.attendance_status_label
      ? '<div class="act-meta"><span class="mi">' + Icon('check') + '</span>الحضور: ' + esc(x.attendance_status_label) + '</div>'
      : (x.attendance_opens_at ? '<div class="act-meta"><span class="mi">' + Icon('scan') + '</span>تسجيل الحضور من ' + esc(timeOnly(x.attendance_opens_at)) + ' إلى ' + esc(timeOnly(x.attendance_closes_at)) + '</div>' : '');
    return el('<div class="bk"><div class="when">' + esc(x.title || 'جلسة') + '</div>' +
      '<div class="act-meta"><span class="mi">' + Icon('calendar') + '</span>' + esc(x.session_date || '') + (time ? ' · <span dir="ltr">' + esc(time) + '</span>' : '') + (x.session_hours ? ' · ' + esc(x.session_hours) + ' ساعة' : '') + '</div>' + att + '</div>');
  }

  /* ---------- تفاصيل نشاط ---------- */
  function screenActivityDetails(kind, id) {
    const node = el(
      '<div class="page">' +
      '<div class="appbar"><button class="backx" id="back">' + Icon('back') + '</button><h1 style="font-size:19px">' + CATALOG_UI[kind].detail + '</h1></div>' +
      '<div class="pagepad" id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => history.back());
    render(node);
    const body = node.querySelector('#body');
    Promise.all([Api.catalogDetails(kind, id), Api.myEnrollments()]).then(([r, me]) => {
      body.innerHTML = '';
      const mine = ((me.ok && me.data.enrollments) || []).find(x => x.kind === kind && String(x.activity_id || x.activity.id) === String(id));
      if (!r.ok || !r.data) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('alert') + '</div>' + esc(r.message || 'تعذّر تحميل النشاط') + '</div>')); return; }
      const a = r.data.activity || r.data.workshop || r.data.event || r.data.project || r.data;
      const iconName = ACT_TYPE_ICON[a.type] || 'star';
      const sColor = ACT_STATUS_COLOR[a.status] || 'var(--muted)';
      const img = actImage(a) ? ('<div class="act-banner detail-hero"><img src="' + esc(actImage(a)) + '" alt="" /></div>') : ('<div class="act-banner detail-hero"><span class="ph">' + Icon(iconName, 'xxl') + '</span></div>');
      body.appendChild(el(img));
      const head = el('<div style="margin-top:14px">' +
        '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">' +
        '<span class="ch">' + Icon(iconName) + ' ' + esc(a.type_label || a.subtype_label || 'نشاط') + '</span>' +
        (a.status_label ? statusBadge(sColor, a.status_label) : '') + '</div>' +
        '<h2 style="font-size:21px;font-weight:800;line-height:1.35;margin:0">' + esc(a.title || a.name || 'نشاط') + '</h2></div>');
      body.appendChild(head);

      const chips = [];
      if (a.start_date) chips.push(['calendar', a.start_date + (a.end_date && a.end_date !== a.start_date ? (' ← ' + a.end_date) : '')]);
      if (a.total_hours) chips.push(['clock', a.total_hours + ' ساعة' + (a.total_days > 1 ? (' · ' + a.total_days + ' أيام') : '')]);
      if (a.location && (a.location.address || a.location.detailed_address)) chips.push(['pin', [a.location.address, a.location.detailed_address].filter(Boolean).join(' - ')]);
      if (a.facilitator) chips.push(['user', a.facilitator]);
      if (a.capacity != null) chips.push(['users', 'السعة ' + a.capacity + (a.available_spots != null ? (' · متاح ' + a.available_spots) : '')]);
      if (a.enrollment_type_label) chips.push(['check', a.enrollment_type_label]);
      const amt = x => (x && typeof x === 'object') ? (x.amount ? x.amount + ' ' + (x.balance_type_label || 'توكِن') : '') : (x ? x + ' توكِن' : '');
      const tr = a.token_rules || {};
      if (amt(tr.join_cost)) chips.push(['ticket', 'التكلفة ' + amt(tr.join_cost)]);
      if (amt(tr.reward)) chips.push(['gift', 'مكافأة ' + amt(tr.reward)]);
      if (chips.length) body.appendChild(el('<div class="chipline">' + chips.map(c => '<span class="ch">' + Icon(c[0]) + ' ' + esc(c[1]) + '</span>').join('') + '</div>'));

      if (a.description) { body.appendChild(el('<div class="sec-head">الوصف</div>')); const d = el('<div class="note" style="white-space:pre-wrap;line-height:1.9"></div>'); d.textContent = a.description; body.appendChild(d); }

      if (Array.isArray(a.sessions) && a.sessions.length) {
        body.appendChild(el('<div class="sec-head">الجلسات (' + a.sessions.length + ')</div>'));
        a.sessions.forEach(x => body.appendChild(sessionRow(x)));
      }
      if (Array.isArray(a.requirements) && a.requirements.length) {
        body.appendChild(el('<div class="sec-head">المتطلبات</div>'));
        body.appendChild(el('<ul class="rules">' + a.requirements.map(x => '<li>' + esc(typeof x === 'string' ? x : (x.requirement || x.title || x.name || '')) + '</li>').join('') + '</ul>'));
      }

      // نسبة المقاعد المحجوزة
      if (Number(a.capacity) > 0 && a.available_spots != null) {
        const taken = Math.max(0, a.capacity - a.available_spots), pct = Math.min(100, Math.round(taken / a.capacity * 100));
        body.appendChild(el('<div class="seatbar"><div class="seatbar-h"><span>المقاعد المحجوزة</span><b>' + taken + ' / ' + Number(a.capacity) + ' (' + pct + '%)</b></div><div class="seatbar-t"><span style="width:' + pct + '%"></span></div></div>'));
      }

      // زر التسجيل / الحالة
      const canJoin = kind !== 'projects' && a.joining_enabled === true && !a.is_full && a.status !== 'finished' && a.status !== 'cancelled' && !a.is_enrollment_closed;
      const foot = el('<div style="margin-top:18px"></div>');
      const mineSt = mine && (mine.simple_status || mine.status);
      if (mine && !/reject|withdraw|cancel/.test(mineSt)) {
        foot.appendChild(el('<div class="note center">حالة تسجيلك: ' + statusBadge(ENROLL_COLOR[mineSt] || 'var(--muted)', mine.status_label || mine.simple_status_label || mineSt) + '</div>'));
        if (kind === 'workshops' && mineSt === 'accepted' && !/finished|cancelled/.test(a.status)) {
          const sb = el('<button class="btn block">' + Icon('scan') + ' مسح رمز الحضور</button>');
          sb.addEventListener('click', () => go('#/attendance/' + a.id));
          foot.appendChild(sb);
        }
      } else if (canJoin) {
        const joinLabel = (a.enrollment_type === 'manual_approval' || a.enrollment_type === 'request_approval') ? 'طلب الانضمام' : (a.joining_label || 'انضمام');
        const btn = el('<button class="btn block">' + Icon('plus') + ' ' + joinLabel + '</button>');
        let armed = false;
        btn.addEventListener('click', async () => {
          if (!armed) { armed = true; btn.innerHTML = Icon('check') + ' اضغط للتأكيد'; setTimeout(() => { if (btn) { armed = false; btn.innerHTML = Icon('plus') + ' ' + joinLabel; } }, 4000); return; }
          btnLoading(btn, true);
          const rr = await Api.catalogEnroll(kind, a.id);
          btnLoading(btn, false);
          if (rr.ok) { toast('تم تسجيلك بنجاح', 'ok'); go('#/enrollments'); return; }
          if (needsTerms(rr)) { termsFlow(async () => { const r2 = await Api.catalogEnroll(kind, a.id); if (r2.ok) { toast('تم تسجيلك بنجاح', 'ok'); go('#/enrollments'); } else toast(r2.message || 'تعذّر التسجيل', 'err'); }); return; }
          armed = false; btn.innerHTML = Icon('plus') + ' ' + joinLabel;
          toast((rr.errors && [].concat(Object.values(rr.errors)[0])[0]) || rr.message || 'تعذّر التسجيل', 'err');
        });
        foot.appendChild(btn);
      } else {
        const note = a.joining_note || (a.is_full ? 'اكتمل العدد.' : (a.status === 'finished' ? 'انتهى هذا النشاط.' : 'التسجيل غير متاح حاليًا.'));
        foot.appendChild(el('<div class="note center" style="color:var(--muted)">' + Icon('lock') + ' ' + esc(note) + '</div>'));
      }
      body.appendChild(foot);
    });
  }

  /* ---------- أنشطتي وتسجيلاتي ---------- */
  function screenEnrollments() {
    const node = el(
      '<div class="page">' +
      '<div class="appbar"><button class="backx" id="back">' + Icon('back') + '</button><h1 style="font-size:19px">أنشطتي وتسجيلاتي</h1></div>' +
      '<div class="pagepad" id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => history.back());
    render(node);
    app.appendChild(bottomNav('bookings'));
    const body = node.querySelector('#body');
    Api.myEnrollments().then(r => {
      body.innerHTML = '';
      if (!r.ok || !r.data) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('alert') + '</div>' + esc(r.message || 'تعذّر التحميل') + '</div>')); return; }
      const st = r.data.stats || {};
      const list = r.data.enrollments || r.data.data || [];
      body.appendChild(el('<div class="statgrid">' +
        '<div class="statcard"><div class="lbl">أنشطة حضرتها</div><div class="num">' + (st.attended_activities_count || 0) + '</div></div>' +
        '<div class="statcard"><div class="lbl">ساعات الحضور</div><div class="num" style="color:var(--accent-2)">' + (st.attended_hours || 0) + '<small> س</small></div></div>' +
        '</div>'));
      if (!list.length) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('list') + '</div>لم تسجّل في أي نشاط بعد.<br>تصفّح الفعاليات وسجّل من هناك.</div>')); return; }
      body.appendChild(el('<div class="sec-head">تسجيلاتي</div>'));
      list.forEach(en => {
        const a = en.activity || {};
        const eColor = ENROLL_COLOR[en.simple_status || en.status] || 'var(--muted)';
        const footRight = statusBadge(eColor, en.status_label || en.simple_status_label || en.status);
        const footLeft = (en.attendance_percentage != null)
          ? ('<span class="spots">الحضور: <b>' + en.attendance_percentage + '%</b></span>') : '<span></span>';
        body.appendChild(activityCard(a, { kind: en.kind, footLeft: footLeft, footRight: footRight }));
      });
    });
  }

  /* ---------- مسح حضور تدريب محدّد (بالكاميرا فقط) ---------- */
  // اختيار التدريب: التدريبات المقبولة التي لم تنتهِ
  function screenAttendancePick() {
    const node = el('<div class="page"><div class="appbar"><button class="backx" id="back" aria-label="رجوع">' + Icon('back') + '</button><h1 style="font-size:19px">مسح حضور تدريب</h1></div><div class="pagepad"><p class="sub">اختر التدريب الذي تحضره الآن.</p><div id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div></div>');
    node.querySelector('#back').addEventListener('click', () => go('#/bookings'));
    render(node); app.appendChild(bottomNav('bookings'));
    const body = node.querySelector('#body');
    Api.myEnrollments().then(r => {
      body.innerHTML = '';
      if (!r.ok) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('alert') + '</div>' + esc(r.message || 'تعذّر التحميل') + '</div>')); return; }
      const list = r.data.enrollments.filter(x => x.kind === 'workshops' && (x.simple_status || x.status) === 'accepted' && !/finished|cancelled/.test(x.activity.status));
      if (!list.length) {
        body.appendChild(el('<div class="empty"><div class="ico">' + Icon('graduation') + '</div>لا يوجد تدريب جارٍ مقبول فيه لتسجيل حضوره.</div>'));
        const b = el('<button class="btn block">تصفّح الورشات</button>'); b.addEventListener('click', () => go('#/workshops')); body.appendChild(b);
        return;
      }
      list.forEach(x => {
        const row = el('<div class="set-item"><span class="si"><span class="si-ic">' + Icon('graduation') + '</span>' + esc(x.activity.title || 'تدريب') + '</span><span class="chev">' + Icon('chevron') + '</span></div>');
        row.addEventListener('click', () => go('#/attendance/' + (x.activity_id || x.activity.id)));
        body.appendChild(row);
      });
    });
  }

  // قارئ QR: المدمج في المتصفّح إن وُجد، وإلا jsQR (سفاري على آيفون لا يملك قارئًا مدمجًا)
  let jsqrLoading = null;
  function loadJsQR() {
    if (window.jsQR) return Promise.resolve(window.jsQR);
    if (!jsqrLoading) jsqrLoading = new Promise((ok, no) => {
      const sc = document.createElement('script');
      sc.src = 'js/jsqr.js'; sc.onload = () => ok(window.jsQR); sc.onerror = () => { jsqrLoading = null; no(new Error('jsqr')); };
      document.head.appendChild(sc);
    });
    return jsqrLoading;
  }
  async function qrReader() {
    try {
      if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
        const det = new BarcodeDetector({ formats: ['qr_code'] });
        return async (src) => { const c = await det.detect(src); return (c[0] && c[0].rawValue) || ''; };
      }
    } catch (e) {}
    const jsQR = await loadJsQR();
    const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    return async (src) => {
      const w = src.videoWidth || src.width, h = src.videoHeight || src.height;
      if (!w || !h) return '';
      const k = Math.min(1, 720 / Math.max(w, h));
      cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      cx.drawImage(src, 0, 0, cv.width, cv.height);
      const q = jsQR(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
      return (q && q.data) || '';
    };
  }

  function screenAttendance(id) {
    const node = el('<div class="page"><div class="appbar"><button class="backx" id="back" aria-label="رجوع">' + Icon('back') + '</button><h1 style="font-size:19px">مسح حضور تدريب</h1></div><div class="pagepad"><div id="info"></div><div class="center" id="body"></div></div></div>');
    node.querySelector('#back').addEventListener('click', () => history.back());
    render(node); app.appendChild(bottomNav('bookings'));
    const body = node.querySelector('#body');
    let stream = null, alive = true, run = 0;
    function stop() { run++; if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } }
    window.addEventListener('hashchange', () => { alive = false; stop(); }, { once: true });

    Api.catalogDetails('workshops', id).then(r => {
      if (!r.ok || !r.data) return;
      const info = node.querySelector('#info'), a = r.data.activity || r.data;
      info.appendChild(el('<h2 style="font-size:18px;font-weight:800;margin:0 0 10px">' + esc(a.title || '') + '</h2>'));
      const today = fmtDate(new Date());
      (a.sessions || []).filter(x => x.session_date === today).forEach(x => info.appendChild(sessionRow(x)));
    });

    function message(icon, color, title, text, btn, fn) {
      body.innerHTML = '';
      const e = el('<div class="empty"><div class="ico" style="color:' + color + '">' + Icon(icon) + '</div><b style="font-size:17px">' + title + '</b><div class="muted" style="margin-top:6px"></div></div>');
      e.querySelector('.muted').textContent = text || '';
      body.appendChild(e);
      const b = el('<button class="btn block">' + btn + '</button>'); b.addEventListener('click', fn); body.appendChild(b);
    }
    async function submit(code) {
      stop();
      body.innerHTML = '<div class="loading-full" style="padding:30px 0"><div class="spin"></div></div>';
      const r = await Api.attendanceScan(code);
      if (!alive) return;
      if (r.ok) message('check', 'var(--ok)', 'تم تسجيل حضورك', r.message, 'تم', () => go('#/workshops/' + id));
      else message('alert', 'var(--danger)', 'لم يُسجَّل الحضور', (r.errors && r.errors.code && [].concat(r.errors.code)[0]) || r.message, Icon('scan') + ' إعادة المسح', startCam);
    }
    async function startCam() {
      stop(); const me = run;
      body.innerHTML = '';
      const noCam = (t) => message('camera', 'var(--amber)', 'تعذّر تشغيل الكاميرا', t, 'إعادة المحاولة', startCam);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return noCam('هذا المتصفّح لا يتيح الكاميرا. افتح الموقع من Safari أو Chrome.');
      body.appendChild(el('<p class="sub center">وجّه الكاميرا نحو رمز QR المعلّق في قاعة التدريب.</p>'));
      body.appendChild(el('<div class="scanbox"><video id="vid" playsinline muted autoplay></video><div class="scan-frame"></div></div>'));
      let read;
      try {
        const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (!alive || me !== run) { got.getTracks().forEach(t => t.stop()); return; }
        stream = got;
        const vid = body.querySelector('#vid'); vid.srcObject = stream; await vid.play();
        read = await qrReader();
      } catch (e) {
        if (!alive || me !== run) return;
        stop();
        return noCam(e && e.name === 'NotAllowedError' ? 'اسمح للموقع باستخدام الكاميرا من إعدادات المتصفّح، ثم أعد المحاولة.' : 'تأكّد أن الكاميرا غير مستخدمة في تطبيق آخر.');
      }
      (async function loop() {
        if (!alive || me !== run) return;
        let code = ''; try { code = await read(body.querySelector('#vid')); } catch (e) {}
        if (!alive || me !== run) return;
        if (code) { submit(code); return; }
        setTimeout(loop, 250);
      })();
    }
    startCam();
  }

  /* ---------- الميزة 6: الشكاوى ---------- */
  function screenComplaints() {
    const node = el('<div class="page"><div class="appbar"><button class="backx" id="back">' + Icon('back') + '</button><h1 style="font-size:19px">الشكاوى والاقتراحات</h1></div><div class="pagepad"><button class="btn block" id="newc" style="margin-bottom:16px">' + Icon('plus') + ' شكوى / اقتراح جديد</button><div id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div></div>');
    node.querySelector('#back').addEventListener('click', () => history.back());
    render(node); app.appendChild(bottomNav('settings'));
    const body = node.querySelector('#body');
    node.querySelector('#newc').addEventListener('click', () => newComplaintModal(load));
    function load() {
      body.innerHTML = '<div class="loading-full" style="padding:30px 0"><div class="spin"></div></div>';
      Promise.all([Api.tickets(), Api.supportEnums()]).then(([r, en]) => {
        body.innerHTML = '';
        const list = optArr(r);
        if (!r.ok) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('alert') + '</div>' + esc(r.message || 'تعذّر تحميل الشكاوى') + '</div>')); return; }
        if (!list.length) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('megaphone') + '</div>لا توجد شكاوى أو اقتراحات سابقة.<br>شاركنا رأيك عبر الزر بالأعلى.</div>')); return; }
        const labels = {}; ((en.ok && en.data && en.data.ticket_statuses) || []).forEach(x => { labels[x.value] = x.label; });
        const COLOR = { pending: 'var(--amber)', in_progress: 'var(--accent-2)', resolved: 'var(--ok)', closed: 'var(--muted)' };
        list.forEach(c => {
          const type = (c.ticket_type && c.ticket_type.name) || c.ticket_type_name || c.type_label || '';
          const st = c.status_label || labels[c.status] || c.status || '';
          const card = el('<div class="bk"><div class="when">' + esc(c.title || type || 'طلب') + '</div><div class="meta" style="white-space:pre-wrap"></div>' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px"><span>' + (st ? statusBadge(COLOR[c.status] || 'var(--accent-2)', st) : '') + '</span><span class="muted" style="font-size:12px">' + esc([type, c.created_at].filter(Boolean).join(' · ')) + '</span></div></div>');
          card.querySelector('.meta').textContent = c.description || '';
          (Array.isArray(c.replies) ? c.replies : []).forEach(x => {
            const p = el('<div class="reply"><b>رد الإدارة</b><div></div></div>');
            p.querySelector('div').textContent = x.message || x.reply || x.body || x.content || x.description || '';
            card.appendChild(p);
          });
          body.appendChild(card);
        });
      });
    }
    load();
  }
  async function newComplaintModal(reload) {
    const w = modal('شكوى / اقتراح جديد', '<div class="loading-full" style="padding:20px 0"><div class="spin"></div></div>');
    const [ty, en] = await Promise.all([Api.ticketTypes(), Api.supportEnums()]);
    if (!w.isConnected) return;
    const types = optArr(ty), cats = (en.ok && en.data && en.data.ticket_categories) || [], prios = (en.ok && en.data && en.data.ticket_priorities) || [];
    const b = w.querySelector('.modal-b');
    if (!types.length || !cats.length) { b.innerHTML = '<div class="empty">' + esc(ty.message || en.message || 'تعذّر تحميل النموذج. حاول بعد قليل.') + '</div>'; return; }
    b.innerHTML =
      '<div class="field"><label>النوع</label><div class="chips" id="ctypes"></div></div>' +
      '<div class="field"><label for="ccat">القسم</label><select class="input" id="ccat"></select></div>' +
      '<div class="field"><label for="cprio">الأولوية</label><select class="input" id="cprio"></select></div>' +
      '<div class="field"><label for="csub">العنوان</label><input class="input" id="csub" maxlength="190" placeholder="عنوان مختصر" /></div>' +
      '<div class="field"><label for="cmsg">التفاصيل</label><textarea class="input" id="cmsg" rows="4" placeholder="اكتب شكواك أو اقتراحك بالتفصيل…" style="resize:vertical"></textarea></div>' +
      '<div class="err" id="cerr" role="alert" style="color:var(--danger);font-size:13px;display:none"></div>';
    let typeId = types[0].id;
    types.forEach(t => {
      const c = el('<button type="button" class="chip' + (t.id === typeId ? ' sel' : '') + '">' + esc(t.name) + '</button>');
      c.addEventListener('click', () => { typeId = t.id; w.querySelectorAll('#ctypes .chip').forEach(x => x.classList.toggle('sel', x === c)); });
      w.querySelector('#ctypes').appendChild(c);
    });
    const opts = (sel, arr, def) => arr.forEach(x => { const o = document.createElement('option'); o.value = x.value; o.textContent = x.label; o.selected = x.value === def; sel.appendChild(o); });
    opts(w.querySelector('#ccat'), cats, 'general'); opts(w.querySelector('#cprio'), prios, 'medium');
    const foot = w.querySelector('.modal-f'); foot.style.display = 'flex'; foot.style.gap = '10px';
    foot.innerHTML = '<button class="btn secondary" id="cx" style="flex:1">إلغاء</button><button class="btn" id="cok" style="flex:1">إرسال</button>';
    const err = w.querySelector('#cerr'), fail = t => { err.textContent = t; err.style.display = 'block'; };
    w.querySelector('#cx').addEventListener('click', closeModal);
    w.querySelector('#cok').addEventListener('click', async () => {
      const title = w.querySelector('#csub').value.trim(), description = w.querySelector('#cmsg').value.trim();
      err.style.display = 'none';
      if (!title) return fail('اكتب عنوانًا للطلب.');
      if (!description) return fail('اكتب تفاصيل الطلب.');
      const ok = w.querySelector('#cok'); btnLoading(ok, true);
      const r = await Api.newTicket({ ticket_type_id: typeId, category: w.querySelector('#ccat').value, priority: w.querySelector('#cprio').value, title: title, description: description });
      btnLoading(ok, false);
      if (r.ok) { closeModal(); toast('وصل طلبك إلى الإدارة، شكرًا لك', 'ok'); if (reload) reload(); return; }
      fail((r.errors && [].concat(Object.values(r.errors)[0])[0]) || r.message || 'تعذّر الإرسال.');
    });
  }

  /* ---------- الميزة 6: الأخبار ---------- */
  function screenNews() {
    const node = el('<div class="page"><div class="appbar"><button class="backx" id="back">' + Icon('back') + '</button><h1 style="font-size:19px">الأخبار</h1></div><div class="pagepad" id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div>');
    node.querySelector('#back').addEventListener('click', () => go('#/'));
    render(node); app.appendChild(bottomNav('home'));
    const body = node.querySelector('#body');
    Api.news().then(r => {
      body.innerHTML = '';
      const list = optArr(r);
      if (!r.ok && !list.length) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('newspaper') + '</div>' + esc(r.message || 'تعذّر تحميل الأخبار') + '</div>')); return; }
      if (!list.length) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('newspaper') + '</div>لا توجد أخبار حاليًا.</div>')); return; }
      list.forEach(n => {
        const img = n.image || n.image_url || n.first_image_url || (n.images && n.images[0]) || '';
        const card = el('<div class="act-card">' +
          (img ? '<div class="act-banner" style="height:140px"><img src="' + esc(img) + '" alt="" /></div>' : '') +
          '<div class="act-body"><div class="act-title">' + esc(n.title || 'خبر') + '</div>' +
          (n.published_at || n.date || n.created_at ? '<div class="act-meta"><span class="mi">' + Icon('calendar') + '</span>' + esc(n.published_at || n.date || n.created_at) + '</div>' : '') +
          (n.excerpt || n.summary ? '<div class="meta" style="margin-top:8px;color:var(--muted)">' + esc((n.excerpt || n.summary || '').slice(0, 120)) + '</div>' : '') +
          '</div></div>');
        if (n.id != null) card.addEventListener('click', () => go('#/news/' + n.id));
        body.appendChild(card);
      });
    });
  }
  function screenNewsDetails(id) {
    const node = el('<div class="page"><div class="appbar"><button class="backx" id="back">' + Icon('back') + '</button><h1 style="font-size:19px">الخبر</h1></div><div class="pagepad" id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div>');
    node.querySelector('#back').addEventListener('click', () => history.back());
    render(node);
    const body = node.querySelector('#body');
    Api.newsDetails(id).then(r => {
      body.innerHTML = '';
      if (!r.ok || !r.data) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('alert') + '</div>' + esc(r.message || 'تعذّر تحميل الخبر') + '</div>')); return; }
      const n = r.data.news || r.data;
      const img = n.image || n.image_url || n.first_image_url || (n.images && n.images[0]) || '';
      if (img) { const b = el('<div class="act-banner detail-hero"><img src="' + esc(img) + '" alt="" /></div>'); body.appendChild(b); }
      body.appendChild(el('<h2 style="font-size:21px;font-weight:800;line-height:1.4;margin:14px 0 6px">' + esc(n.title || 'خبر') + '</h2>'));
      if (n.published_at || n.date || n.created_at) body.appendChild(el('<div class="muted" style="font-size:13px;margin-bottom:12px">' + Icon('calendar') + ' ' + esc(n.published_at || n.date || n.created_at) + '</div>'));
      const content = n.content || n.body || n.description || n.text || '';
      if (looksHtml(content)) body.appendChild(richHtml(content));
      else if (scheduleView(content)) body.appendChild(scheduleView(content));
      else { const box = el('<div class="note" style="white-space:pre-wrap;line-height:1.9"></div>'); box.textContent = content; body.appendChild(box); }
    });
  }

  /* ---------- دليل تثبيت التطبيق (iPhone / Android) ---------- */
  function isIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function isStandalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; }
  function screenInstall() {
    const ios = isIOS();
    const step = (n, t) => '<div class="info-row"><span class="ic" style="background:var(--accent);color:#fff;border-radius:50%;width:24px;height:24px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800">' + n + '</span><div><div class="v" dir="auto" style="font-weight:600">' + t + '</div></div></div>';
    const node = el(
      '<div class="page">' +
      '<div class="appbar"><button class="backx" id="back">' + Icon('back') + '</button><h1 style="font-size:19px">تثبيت التطبيق</h1></div>' +
      '<div class="pagepad">' +
      (isStandalone() ? '<div class="qr-window ok" style="max-width:none">' + Icon('check') + ' التطبيق مُثبَّت ويعمل من الشاشة الرئيسية.</div>' : '') +
      '<div class="bigcard" style="margin-bottom:16px">' +
      '<div style="font-weight:800;margin-bottom:4px;display:flex;align-items:center;gap:8px">' + Icon('share') + ' أضِف دومينز إلى شاشتك الرئيسية</div>' +
      '<div class="muted" style="font-size:13.5px">ثبّت الموقع كتطبيق ليفتح بملء الشاشة بأيقونة مستقلّة — دون متجر التطبيقات.</div>' +
      '</div>' +
      '<div class="sec-head">' + Icon('share') + ' على iPhone / iPad (Safari)</div>' +
      step('1', 'افتح الموقع في متصفّح <b>Safari</b>.') +
      step('2', 'اضغط زر المشاركة (المربّع مع السهم للأعلى) في شريط Safari السفلي.') +
      step('3', 'اختر <b>«إضافة إلى الشاشة الرئيسية» (Add to Home Screen)</b>.') +
      step('4', 'اضغط <b>«إضافة»</b> — ستظهر أيقونة دومينز على شاشتك.') +
      '<div class="sec-head">' + Icon('android') + ' على Android (Chrome)</div>' +
      step('1', 'افتح الموقع في <b>Chrome</b>.') +
      step('2', 'اضغط قائمة النقاط الثلاث أعلى اليمين.') +
      step('3', 'اختر <b>«تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»</b>.') +
      '<a class="btn secondary block mt" href="android.html" target="_blank" style="text-decoration:none">' + Icon('android') + ' تنزيل تطبيق الأندرويد (APK)</a>' +
      '</div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => history.back());
    render(node);
    app.appendChild(bottomNav('settings'));
    void ios;
  }

  // تلميح تثبيت لمستخدمي iOS Safari (مرّة واحدة، قابل للإغلاق)
  function maybeShowInstallHint() {
    try {
      if (!isIOS() || isStandalone()) return;
      if (localStorage.getItem('dw_install_hint') === 'dismissed') return;
      if (document.querySelector('.install-hint')) return;
      const hint = el('<div class="install-hint">' + Icon('share') + '<span>ثبّت دومينز على شاشتك: المشاركة ← «إضافة إلى الشاشة الرئيسية» '
        + '<a id="ihmore">التفاصيل</a></span><button id="ihx" aria-label="إغلاق">' + Icon('x') + '</button></div>');
      document.body.appendChild(hint);
      hint.querySelector('#ihx').addEventListener('click', () => { try { localStorage.setItem('dw_install_hint', 'dismissed'); } catch (e) {} hint.remove(); });
      hint.querySelector('#ihmore').addEventListener('click', () => { hint.remove(); go('#/install'); });
    } catch (e) {}
  }

  /* ---------- رسوم الترحيب (SVG) ---------- */
  const WL_ILLUS = {
    welcome:
      '<svg viewBox="0 0 260 190" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="wg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a5bf0"/><stop offset="1" stop-color="#7c5cff"/></linearGradient></defs>' +
      '<circle cx="130" cy="95" r="78" fill="url(#wg1)" opacity="0.14"/>' +
      '<circle cx="130" cy="95" r="54" fill="url(#wg1)" opacity="0.2"/>' +
      '<rect x="92" y="70" width="76" height="66" rx="8" fill="#1d2340" stroke="#55bee5" stroke-width="2"/>' +
      '<path d="M86 72l44-26 44 26" fill="none" stroke="#7c5cff" stroke-width="3" stroke-linejoin="round"/>' +
      '<rect x="106" y="90" width="16" height="16" rx="3" fill="#55bee5"/><rect x="138" y="90" width="16" height="16" rx="3" fill="#55bee5"/>' +
      '<rect x="120" y="116" width="20" height="20" rx="3" fill="#6c5ce7"/>' +
      '<circle cx="130" cy="44" r="9" fill="#f5a623"/>' +
      '<path d="M181 52l2.4 5 5 2.4-5 2.4-2.4 5-2.4-5-5-2.4 5-2.4z" fill="#55bee5"/>' +
      '<path d="M74 104l1.8 3.7 3.7 1.8-3.7 1.8-1.8 3.7-1.8-3.7-3.7-1.8 3.7-1.8z" fill="#f5a623"/>' +
      '</svg>',
    study:
      '<svg viewBox="0 0 260 190" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="wg2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a5bf0"/><stop offset="1" stop-color="#55bee5"/></linearGradient></defs>' +
      '<circle cx="130" cy="92" r="76" fill="url(#wg2)" opacity="0.14"/>' +
      '<rect x="66" y="128" width="128" height="10" rx="4" fill="#2a3150"/>' +
      '<rect x="78" y="100" width="58" height="30" rx="4" fill="#1d2340" stroke="#55bee5" stroke-width="2"/>' +
      '<path d="M107 100v30M78 115h58" stroke="#55bee5" stroke-width="2"/>' +
      '<rect x="146" y="86" width="40" height="44" rx="4" fill="#6c5ce7"/>' +
      '<path d="M166 86v44M146 108h40" stroke="#fff" stroke-width="2" opacity="0.5"/>' +
      '<rect x="150" y="60" width="8" height="30" rx="3" fill="#2a3150"/><circle cx="154" cy="56" r="10" fill="#f5a623"/>' +
      '<circle cx="107" cy="150" r="7" fill="#55bee5"/><rect x="100" y="156" width="14" height="4" rx="2" fill="#55bee5"/>' +
      '</svg>',
    events:
      '<svg viewBox="0 0 260 190" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="wg3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c5cff"/><stop offset="1" stop-color="#55bee5"/></linearGradient></defs>' +
      '<circle cx="130" cy="92" r="76" fill="url(#wg3)" opacity="0.14"/>' +
      '<rect x="86" y="62" width="88" height="74" rx="9" fill="#1d2340" stroke="#7c5cff" stroke-width="2"/>' +
      '<path d="M86 84h88" stroke="#7c5cff" stroke-width="2"/>' +
      '<rect x="106" y="54" width="6" height="16" rx="3" fill="#55bee5"/><rect x="148" y="54" width="6" height="16" rx="3" fill="#55bee5"/>' +
      '<circle cx="110" cy="104" r="7" fill="#55bee5"/><circle cx="130" cy="104" r="7" fill="#f5a623"/><circle cx="150" cy="104" r="7" fill="#6c5ce7"/>' +
      '<circle cx="110" cy="122" r="7" fill="#2a3150"/><circle cx="130" cy="122" r="7" fill="#37d399"/><circle cx="150" cy="122" r="7" fill="#2a3150"/>' +
      '<path d="M196 70l2.6 5.4 5.4 2.6-5.4 2.6-2.6 5.4-2.6-5.4-5.4-2.6 5.4-2.6z" fill="#f5a623"/>' +
      '</svg>',
    qr:
      '<svg viewBox="0 0 260 190" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="wg4" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a5bf0"/><stop offset="1" stop-color="#7c5cff"/></linearGradient></defs>' +
      '<circle cx="130" cy="92" r="76" fill="url(#wg4)" opacity="0.14"/>' +
      '<path d="M70 132V72a14 14 0 0 1 14-14M190 132V72a14 14 0 0 0-14-14" stroke="#55bee5" stroke-width="3" stroke-linecap="round"/>' +
      '<rect x="98" y="54" width="64" height="94" rx="12" fill="#1d2340" stroke="#7c5cff" stroke-width="2"/>' +
      '<rect x="110" y="72" width="16" height="16" rx="2" fill="#eef0f8"/><rect x="134" y="72" width="16" height="16" rx="2" fill="#eef0f8"/>' +
      '<rect x="110" y="96" width="16" height="16" rx="2" fill="#eef0f8"/><rect x="134" y="96" width="7" height="7" rx="1" fill="#eef0f8"/><rect x="143" y="105" width="7" height="7" rx="1" fill="#eef0f8"/>' +
      '<rect x="120" y="128" width="20" height="4" rx="2" fill="#2a3150"/>' +
      '<path d="M150 120l-24 0" stroke="#37d399" stroke-width="3" stroke-linecap="round" opacity="0"/>' +
      '</svg>'
  };

  function screenWelcome() {
    const slides = [
      { k: 'welcome', title: 'أهلاً بك في دومينز', text: 'منصّتك لحجز منطقة الدراسة والمشاركة في الفعاليات والأنشطة — من مكان واحد.' },
      { k: 'study', title: 'احجز مكانك للدراسة', text: 'اختر فترتك في قاعة المكتبة بسهولة، وتابِع رصيد التوكِنز وسِجلّ ساعاتك.' },
      { k: 'events', title: 'شارِك في الفعاليات', text: 'تصفّح الورش والفعاليات والأنشطة التطوّعية، وسجّل فيها بضغطة واحدة.' },
      { k: 'qr', title: 'ادخل برمزٍ سريع', text: 'يظهر رمز الدخول تلقائيًّا قبل موعد حجزك، لتمسحه عند بوّابة المركز.' }
    ];
    let i = 0;
    const node = el(
      '<div class="screen welcome">' +
      '<div class="wl-top"><button class="wl-skip" id="skip">تخطٍّ</button></div>' +
      '<div class="wl-body"><div class="wl-illus" id="illus"></div><h1 class="wl-title" id="t"></h1><p class="wl-text" id="x"></p></div>' +
      '<div class="wl-foot"><div class="wl-dots" id="dots"></div><button class="btn block" id="next"></button></div>' +
      '</div>'
    );
    render(node);
    const illus = node.querySelector('#illus'), tEl = node.querySelector('#t'), xEl = node.querySelector('#x');
    const dots = node.querySelector('#dots'), next = node.querySelector('#next');
    function finish() { try { localStorage.setItem('dw_onboarded', '1'); } catch (e) {} const p = Api.getProfile() || {}; go((!p.first_name) ? '#/complete-profile' : '#/'); }
    node.querySelector('#skip').addEventListener('click', finish);
    function paint() {
      const s = slides[i];
      illus.innerHTML = WL_ILLUS[s.k];
      tEl.textContent = s.title; xEl.textContent = s.text;
      dots.innerHTML = slides.map((_, j) => '<span class="wl-dot' + (j === i ? ' on' : '') + '"></span>').join('');
      next.textContent = (i === slides.length - 1) ? 'ابدأ الآن' : 'التالي';
      illus.classList.remove('in'); void illus.offsetWidth; illus.classList.add('in');
    }
    next.addEventListener('click', () => { if (i < slides.length - 1) { i++; paint(); } else finish(); });
    paint();
  }

  /* ---------- مولّد QR ---------- */
  function renderQR(container, text) {
    container.innerHTML = '';
    try {
      const q = qrcode(0, 'M');
      q.addData(String(text));
      q.make();
      container.innerHTML = q.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
      const svg = container.querySelector('svg');
      if (svg) { svg.removeAttribute('width'); svg.removeAttribute('height'); svg.style.width = '100%'; svg.style.height = 'auto'; svg.style.display = 'block'; }
      return true;
    } catch (e) { container.textContent = 'تعذّر توليد الرمز'; return false; }
  }

  /* ---------- رمز الدخول (QR) ---------- */
  function screenQr() {
    const node = el(
      '<div class="screen" style="padding:0">' +
      '<div class="topbar"><button class="back" id="back">' + Icon('back') + '</button><h2>رمز الدخول</h2></div>' +
      '<div class="pagepad center" id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => go('#/'));
    render(node);
    const body = node.querySelector('#body');
    let timers = [];
    function clearTimers() { timers.forEach(t => clearTimeout(t)); timers = []; }
    window.addEventListener('hashchange', clearTimers, { once: true });

    // ملاحظة ثابتة تشرح آلية ظهور الرمز
    const WINDOW_NOTE = 'يظهر رمز الدخول تلقائيًا قبل موعد حجزك بـ10 دقائق، ويبقى صالحًا حتى نحو 10 دقائق بعد بدايته، لتمسحه عند بوّابة المركز.';

    async function load() {
      clearTimers();
      body.innerHTML = '<div class="loading-full" style="padding:30px 0"><div class="spin"></div></div>';
      const r = await Api.szQrCode();
      const d = (r.ok && r.data) || {};
      const token = d.qr_token || d.qr_code || d.qr || d.code || d.token || (typeof d === 'string' ? d : null);
      const imageUrl = d.qr_image || d.image_url || d.qr_image_url || null;
      const un = d.qr_unavailable || {};
      const booking = d.booking || un.booking || null;
      let userCode = (Api.getProfile() || {}).user_code || null;
      if (!userCode) { const me = await Api.me(); if (me.ok && me.data) { userCode = me.data.user_code; Api.saveProfile(me.data); } }
      body.innerHTML = '';

      // 0) استراحة مطلوبة أو جارية
      if (d.active_break) { renderBreak(d.active_break, token); return; }

      // 1) الرمز متاح الآن
      if (token || imageUrl) {
        body.appendChild(el('<p class="sub center">أظهر هذا الرمز عند بوّابة المركز ليُمسح عند الدخول.</p>'));
        const card = el('<div class="qrcard"></div>');
        body.appendChild(card);
        if (imageUrl) { const img = el('<img alt="QR" />'); img.src = imageUrl; img.style.width = '100%'; card.appendChild(img); }
        else { renderQR(card, token); }
        // نافذة الصلاحية + حالة الجلسة
        const vf = un.available_from || (booking && booking.qr_available_from);
        const vu = un.available_until || (booking && booking.qr_available_until);
        if (vf || vu) body.appendChild(el('<div class="qr-window ok">' + Icon('clock') + ' صالح' + (vf ? ' من <b dir="ltr">' + esc(timeOnly(vf)) + '</b>' : '') + (vu ? ' حتى <b dir="ltr">' + esc(timeOnly(vu)) + '</b>' : '') + '</div>'));
        if (d.active_session) body.appendChild(el('<div class="qr-window" style="border-color:var(--ok);color:var(--ok)">' + Icon('check') + ' جلستك جارية الآن</div>'));
        if (d.wifi_info && (d.wifi_info.ssid || d.wifi_info.name)) body.appendChild(el('<div class="note center">' + Icon('wifi') + ' شبكة: <b>' + esc(d.wifi_info.ssid || d.wifi_info.name) + '</b>' + (d.wifi_info.password ? (' · كلمة المرور: <b dir="ltr">' + esc(d.wifi_info.password) + '</b>') : '') + '</div>'));
        if (userCode) body.appendChild(el('<div class="qrcode-txt">كود العضو: <b dir="ltr">' + userCode + '</b></div>'));
        const refresh = el('<button class="btn secondary block">' + Icon('refresh') + ' تحديث الرمز</button>');
        refresh.addEventListener('click', load);
        body.appendChild(refresh);
        if (d.active_session) addBreakButton();
        // تحديث تلقائي كل 30ث (قد يتجدّد الرمز)
        timers.push(setTimeout(load, 30000));
        return;
      }

      // 2) لا يوجد حجز اليوم → لا رمز
      if (un.reason === 'no_booking_today' || (!booking && !un.available_from)) {
        const box = el('<div class="empty"><div class="ico">' + Icon('ticket') + '</div>' + esc(r.message || 'الدخول يتطلب حجزاً. احجز فترة للحصول على رمز الدخول.') + '</div>');
        body.appendChild(box);
        const cta = el('<button class="btn block">' + Icon('calendar') + ' احجز مكانك الآن</button>');
        cta.addEventListener('click', () => go('#/study-zone'));
        body.appendChild(cta);
        body.appendChild(el('<div class="note center" style="margin-top:14px">' + Icon('info') + ' ' + WINDOW_NOTE + '</div>'));
        if (userCode) body.appendChild(el('<div class="qrcode-txt">كود العضو: <b dir="ltr">' + userCode + '</b></div>'));
        return;
      }

      // 3) يوجد حجز لكن الوقت لم يحن بعد → عدّاد تنازلي حتى available_from
      const vf = un.available_from || (booking && (booking.qr_available_from || booking.starts_at));
      body.appendChild(el('<div class="empty" style="padding-bottom:10px"><div class="ico">' + Icon('hourglass') + '</div>لم يحن وقت ظهور الرمز بعد.</div>'));
      if (booking && (booking.starts_at_label || booking.starts_at)) {
        body.appendChild(el('<div class="qr-window">' + Icon('calendar') + ' حجزك: <b dir="ltr">' + esc(booking.starts_at_label || timeOnly(booking.starts_at)) + (booking.ends_at ? (' — ' + esc(booking.ends_at_label || timeOnly(booking.ends_at))) : '') + '</b></div>'));
      }
      const cd = el('<div class="qr-countdown"></div>');
      body.appendChild(cd);
      body.appendChild(el('<div class="note center" style="margin-top:12px">' + Icon('info') + ' ' + WINDOW_NOTE + '</div>'));
      if (userCode) body.appendChild(el('<div class="qrcode-txt">كود العضو: <b dir="ltr">' + userCode + '</b></div>'));
      const target = parseStamp(vf);
      function tick() {
        if (!target) { cd.textContent = ''; return; }
        const diff = target - new Date();
        if (diff <= 0) { cd.textContent = 'جارِ إظهار الرمز…'; load(); return; }
        const m = Math.floor(diff / 60000), s = Math.floor((diff % 60000) / 1000);
        cd.innerHTML = 'يظهر الرمز خلال <b dir="ltr">' + pad2(Math.floor(m / 60)) + ':' + pad2(m % 60) + ':' + pad2(s) + '</b>';
        timers.push(setTimeout(tick, 1000));
      }
      tick();
    }

    /* ---- الاستراحة: طلب ← مسح رمز الخروج عند الاستقبال ← عدّاد ← مسح رمز العودة ---- */
    const stamp = s => parseStamp(s) || (s && !isNaN(Date.parse(s)) ? new Date(s) : null);
    async function addBreakButton() {
      const av = await Api.szAvailability();
      const st = (av.ok && av.data && av.data.settings) || {};
      if (!st.break_enabled || !body.querySelector('.qrcard')) return;
      const label = Icon('coffee') + ' أخذ استراحة' + (st.max_break_minutes ? ' (حتى ' + Number(st.max_break_minutes) + ' دقيقة)' : '');
      const b = el('<button class="btn block">' + label + '</button>');
      let armed = false;
      b.addEventListener('click', async () => {
        if (!armed) { armed = true; b.textContent = 'اضغط مرة ثانية لبدء الاستراحة'; setTimeout(() => { armed = false; b.innerHTML = label; }, 4000); return; }
        btnLoading(b, true);
        const r = await Api.breakStart();
        btnLoading(b, false); b.innerHTML = label;
        if (r.ok) load(); else toast(r.message || 'تعذّر طلب الاستراحة', 'err');
      });
      body.appendChild(b);
    }
    function renderBreak(br, entryToken) {
      const started = stamp(br.started_at);
      const qr = (t) => { if (!t) return; const c = el('<div class="qrcard"></div>'); body.appendChild(c); renderQR(c, t); };
      if (!started) {
        body.appendChild(el('<div class="qr-window" style="border-color:var(--amber);color:var(--amber)">' + Icon('coffee') + ' طلبتَ استراحة</div>'));
        body.appendChild(el('<p class="sub center">امسح رمز الخروج هذا عند الاستقبال ليبدأ عدّاد الاستراحة.</p>'));
        qr(br.exit_qr_token || entryToken);
        const c = el('<button class="btn ghost block">إلغاء الاستراحة</button>');
        c.addEventListener('click', async () => {
          btnLoading(c, true);
          const r = await Api.breakCancel(br.id || br.break_id);
          btnLoading(c, false);
          if (r.ok) { toast('أُلغيت الاستراحة', 'ok'); load(); } else { c.textContent = 'إلغاء الاستراحة'; toast(r.message || 'تعذّر الإلغاء', 'err'); }
        });
        body.appendChild(c);
      } else {
        const end = stamp(br.expires_at || br.ends_at) || (br.max_break_minutes ? new Date(started.getTime() + br.max_break_minutes * 60000) : null);
        body.appendChild(el('<div class="qr-window" style="border-color:var(--amber);color:var(--amber)">' + Icon('coffee') + ' أنت في استراحة</div>'));
        const cd = el('<div class="qr-countdown"></div>'); body.appendChild(cd);
        body.appendChild(el('<p class="sub center">امسح هذا الرمز عند عودتك لإنهاء الاستراحة.</p>'));
        qr(br.return_qr_token || br.qr_token || entryToken);
        (function tickBreak() {
          if (!end) return;
          const left = Math.floor((end - new Date()) / 1000);
          if (left <= 0) { cd.textContent = 'انتهى وقت الاستراحة. عد إلى القاعة الآن.'; return; }
          cd.innerHTML = 'المتبقّي <b dir="ltr">' + pad2(Math.floor(left / 60)) + ':' + pad2(left % 60) + '</b>';
          timers.push(setTimeout(tickBreak, 1000));
        })();
      }
      timers.push(setTimeout(load, 30000)); // تلتقط مسح الاستقبال
    }
    load();
  }

  /* ---------- الملف الشخصي (مطابق للتطبيق) ---------- */
  function val(x) { return (x && typeof x === 'object') ? (x.name || x.label || x.title || '') : (x != null ? x : ''); }
  function screenProfile() {
    const node = el(
      '<div class="page">' +
      '<div class="appbar center"><h1>الحساب الشخصي</h1></div>' +
      '<div class="pagepad" id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div>'
    );
    render(node);
    app.appendChild(bottomNav('profile'));
    const body = node.querySelector('#body');
    Api.me().then(r => {
      body.innerHTML = '';
      if (!r.ok || !r.data) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('alert') + '</div>' + esc(r.message || 'تعذّر تحميل الملف') + '</div>')); return; }
      const d = r.data; Api.saveProfile(d);
      const pr = d.profile || {};
      const facYear = [pr.faculty_name, (pr.academic_year ? ('السنة ' + pr.academic_year) : '')].filter(Boolean).map(esc).join(' - ');
      const photo = d.image_url || d.avatar;
      const avatar = (photo && typeof photo === 'string') ? ('<img class="pf-av" src="' + esc(photo) + '" alt="" />') : '<div class="pf-av pf-ph">' + Icon('user', 'xl') + '</div>';
      const st = accountState(d);
      const head = el('<div class="pf-head">' + avatar +
        '<div class="pf-name">' + esc(d.full_name || ((d.first_name || '') + ' ' + (d.last_name || ''))) + '</div>' +
        (facYear ? '<div class="pf-sub">' + facYear + '</div>' : '') +
        '<div class="chips-row">' +
        '<span class="chip-badge acct-chip" style="--ab:' + st.color + '">' + Icon(st.icon) + ' ' + st.label + '</span>' +
        (d.user_type_label ? '<span class="chip-badge teal">' + Icon('user') + ' ' + esc(d.user_type_label) + '</span>' : '') +
        '</div></div>');
      body.appendChild(head);
      const banner = accountBanner(d);
      if (banner) body.appendChild(banner);

      const achP = Api.achievements().then(r => (r.ok && r.data) || {});

      // بطاقتا النقاط والتوكِنز
      const stats = el('<div class="grid" style="margin:0 0 14px"><div class="card"><div class="muted" style="font-size:12.5px">النقاط المكتسبة</div><div style="font-size:20px;font-weight:800;margin-top:4px" id="pts">—</div></div><div class="card"><div class="muted" style="font-size:12.5px">رصيد التوكِنز</div><div style="font-size:20px;font-weight:800;color:var(--accent-2);margin-top:4px" id="tok">—</div></div></div>');
      body.appendChild(stats);
      achP.then(a => { if (a.totals) stats.querySelector('#pts').textContent = (a.totals.points_earned || 0) + ' نقطة'; });
      Api.szTokens().then(t => { if (t.ok && t.data && t.data.stats) stats.querySelector('#tok').textContent = t.data.stats.current_balance_tokens + ' توكِنز'; });

      // تبويبات
      const tabs = el('<div class="tabs"><button class="on" data-t="info">معلومات الحساب</button><button data-t="badges">الشارات</button><button data-t="certs">الشهادات</button></div>');
      body.appendChild(tabs);
      const tabBody = el('<div id="tabbody"></div>');
      body.appendChild(tabBody);

      function infoRow(ic, k, v) { return '<div class="info-row"><span class="ic">' + Icon(ic) + '</span><div><div class="k">' + k + '</div><div class="v" dir="auto">' + v + '</div></div></div>'; }
      function renderInfo() {
        const residence = val(d.governorate) || val(d.area) || d.address || '';
        const basic = [
          ['shield', 'الكود الشخصي', d.user_code],
          ['user', 'نوع الحساب', d.user_type_label],
          ['phone', 'رقم الهاتف', d.phone_number],
          ['calendar', 'تاريخ الميلاد', d.birth_date],
          ['pin', 'مكان الإقامة', residence],
        ].filter(x => x[2]);
        let h = '<div class="sec-head">المعلومات الأساسية</div>' + basic.map(x => infoRow(x[0], x[1], esc(x[2]))).join('') + '<div id="acad"></div>';
        // الخادم لا يُرجع البريد في بيانات الحساب، فلا نستطيع القول إنه ناقص
        h += '<div class="set-item" id="mail"><span class="si"><span class="si-ic">' + Icon('mail') + '</span>إضافة البريد الإلكتروني أو تغييره</span><span class="chev">' + Icon('chevron') + '</span></div>';
        h += '<button class="btn secondary block mt" id="edit">' + Icon('edit') + ' تعديل معلومات الحساب</button>';
        h += '<button class="btn ghost block" id="logout2">تسجيل الخروج</button>';
        tabBody.innerHTML = h;
        const ACAD_ICON = { university_id: 'building', faculty_id: 'building' };
        achP.then(a => {
          const host = tabBody.querySelector('#acad'), fields = ((a.academic && a.academic.fields) || []).filter(x => x.value);
          if (host && fields.length) host.innerHTML = '<div class="sec-head">المعلومات الأكاديمية</div>' + fields.map(x => infoRow(ACAD_ICON[x.key] || 'graduation', esc(x.label), esc(x.value))).join('');
        });
        tabBody.querySelector('#mail').addEventListener('click', () => go('#/add-email'));
        tabBody.querySelector('#edit').addEventListener('click', () => go('#/edit-profile'));
        tabBody.querySelector('#logout2').addEventListener('click', async () => { try { await Api.logout(); } catch (e) {} Api.clearTokens(); try { sessionStorage.removeItem('dw_id'); } catch (e) {} go('#/login'); });
      }
      function withAch(cb) {
        tabBody.innerHTML = '<div class="loading-full" style="padding:24px 0"><div class="spin"></div></div>';
        achP.then(cb);
      }
      function renderBadges() {
        withAch(a => {
          const t = a.totals || {};
          let h = '<div class="grid" style="margin-bottom:14px">' +
            '<div class="card"><div class="muted" style="font-size:12px">ساعات التطوّع</div><div style="font-size:19px;font-weight:800;margin-top:3px">' + (t.volunteer_hours || 0) + '</div></div>' +
            '<div class="card"><div class="muted" style="font-size:12px">تدريبات مكتملة</div><div style="font-size:19px;font-weight:800;margin-top:3px">' + (t.trainings_completed || 0) + '</div></div>' +
            '<div class="card"><div class="muted" style="font-size:12px">أنشطة حضرتها</div><div style="font-size:19px;font-weight:800;margin-top:3px">' + (t.activities_attended || 0) + '</div></div>' +
            '<div class="card"><div class="muted" style="font-size:12px">نقاط مكتسبة</div><div style="font-size:19px;font-weight:800;margin-top:3px;color:var(--accent-2)">' + (t.points_earned || 0) + '</div></div></div>';
          const badges = a.badges || [];
          h += '<div class="sec-head">الشارات</div>';
          if (badges.length) h += '<div class="grid">' + badges.map(x => '<div class="card"><div class="ico" style="color:var(--amber)">' + Icon('award') + '</div><h3>' + esc(x.name || x.title || x.label || 'شارة') + '</h3></div>').join('') + '</div>';
          else h += '<div class="empty"><div class="ico">' + Icon('award') + '</div>لا توجد شارات بعد.</div>';
          tabBody.innerHTML = h;
        });
      }
      function renderCerts() {
        withAch(a => {
          const parts = a.participation || [];
          if (!parts.length) { tabBody.innerHTML = '<div class="empty"><div class="ico">' + Icon('file') + '</div>لا توجد شهادات/إنجازات بعد.</div>'; return; }
          tabBody.innerHTML = '<div class="sec-head">سجلّ المشاركات</div>' + parts.map(x =>
            '<div class="bk"><div class="when">' + esc(x.title || x.track_label || 'مشاركة') + '</div><div class="meta">' + [x.track_label, x.date].filter(Boolean).map(esc).join(' · ') + '</div></div>').join('');
        });
      }
      renderInfo();
      tabs.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        tabs.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
        if (b.dataset.t === 'info') renderInfo();
        else if (b.dataset.t === 'badges') renderBadges();
        else renderCerts();
      }));
    });
  }

  /* ---------- أدوات القوائم ---------- */
  function optArr(r) {
    if (!r || !r.ok) return [];
    let d = r.data;
    if (Array.isArray(d)) return d;
    if (d && typeof d === 'object') {
      if (Array.isArray(d.data)) return d.data;
      const k = Object.keys(d).find(key => Array.isArray(d[key]));
      if (k) return d[k];
    }
    return [];
  }
  function fillSelect(sel, arr, ph) {
    sel.innerHTML = '<option value="">' + (ph || 'اختر…') + '</option>';
    arr.forEach(it => {
      const o = document.createElement('option');
      o.value = (it.id != null ? it.id : (it.value != null ? it.value : it));
      o.textContent = (it.name || it.label || it.title || it.value || it);
      sel.appendChild(o);
    });
  }
  function selField(dataField, label, id) {
    return '<div class="field" data-field="' + dataField + '"><label>' + label + '</label><select class="input" id="' + id + '"><option value="">…</option></select><div class="err"></div></div>';
  }
  function inField(dataField, label, id, type, extra) {
    return '<div class="field" data-field="' + dataField + '"><label>' + label + '</label><input class="input" id="' + id + '" type="' + (type || 'text') + '" ' + (extra || '') + ' /><div class="err"></div></div>';
  }

  /* ---------- الاستمارة الأكاديمية والوثائق ----------
     مشتركة بين إنشاء الحساب وتعديل المعلومات وتغيير النوع.
     الأنواع والمفاتيح كما في التطبيق الأصلي. إن طلب الخادم حقلًا لم نعرضه أظهرناه مع رسالته (revealFields). */
  const yearNow = new Date().getFullYear();
  const ACAD_FIELDS = {
    school_name: { label: 'اسم المدرسة' },
    school_type: { label: 'نوع المدرسة', options: 'school_types' },
    certificate_type_id: { label: 'نوع الشهادة', load: () => Api.certificateTypes() },
    syllabus_type_id: { label: 'نوع المنهاج', parent: 'certificate_type_id', load: v => Api.syllabusTypes(v) },
    student_mark: { label: 'مجموع الطالب', type: 'number', extra: 'min="0" step="0.01"' },
    university_id: { label: 'الجامعة', load: () => Api.universities() },
    faculty_id: { label: 'الكلية', parent: 'university_id', load: v => Api.faculties(v) },
    major_id: { label: 'التخصص', parent: 'faculty_id', load: v => Api.facMajors(v) },
    academic_year: { label: 'السنة الدراسية', type: 'number', extra: 'min="1" max="7"' },
    student_id: { label: 'الرقم الجامعي' },
    expected_graduation_year: { label: 'سنة التخرج المتوقعة', type: 'number', extra: 'min="' + yearNow + '" max="' + (yearNow + 15) + '"' },
    graduation_year: { label: 'سنة التخرج', type: 'number', extra: 'min="1950" max="' + yearNow + '"' },
    degree_level: { label: 'درجة الشهادة', options: 'degree_levels' },
    degree_type: { label: 'نوع الدرجة', options: 'degree_types' },
    studying_type: { label: 'نوع الدراسة', options: 'studying_types' },
    study_level: { label: 'المستوى الدراسي', options: 'study_levels' },
    years_of_study: { label: 'عدد سنوات الدراسة', type: 'number', extra: 'min="1" max="10"' },
    work_type_id: { label: 'نوع العمل', load: () => Api.workTypes() },
    work_field_id: { label: 'مجال العمل', load: () => Api.workFields() },
    middle_name: { label: 'اسم الأب' },
    specialization: { label: 'الاختصاص' },
  };
  const ACAD_BY_TYPE = {
    high_school_student: ['school_name', 'school_type'],
    post_high_school_student: ['certificate_type_id', 'syllabus_type_id', 'student_mark'],
    university_student: ['university_id', 'faculty_id', 'major_id', 'academic_year', 'student_id', 'expected_graduation_year'],
    graduated_student: ['university_id', 'faculty_id', 'major_id', 'graduation_year'],
    higher_education_student: ['university_id', 'faculty_id', 'major_id', 'degree_level', 'degree_type'],
  };
  const DOC_LABELS = {
    high_school_student: ['الهوية الشخصية (الوجه الأمامي)', 'الهوية الشخصية (الوجه الخلفي)'],
    post_high_school_student: ['شهادة الثانوية العامة', 'وثيقة ثانية'],
    university_student: ['البطاقة الجامعية (الوجه الأمامي)', 'البطاقة الجامعية (الوجه الخلفي)'],
    graduated_student: ['شهادة التخرج أو ما يثبته', 'وثيقة ثانية'],
    teacher: ['شهادة التخرج', 'إثبات التدريس في جامعة'],
  };
  // يحوّل خطأ مثل verification_documents.0 أو kept_document_ids[] إلى اسم الحقل
  const errKey = k => k.replace(/\.\d+$/, '').replace('[]', '');

  function mountAcademic(host, type, enums, values) {
    values = values || {};
    host.innerHTML = '';
    const ctl = key => host.querySelector('[data-field="' + key + '"] .input');
    const readId = key => { const v = values[key]; if (v != null && typeof v !== 'object') return v; const o = values[key.replace(/_id$/, '')]; return o && typeof o === 'object' ? (o.id != null ? o.id : o.value) : ''; };
    function loadOptions(key, preset) {
      const f = ACAD_FIELDS[key], sel = ctl(key);
      if (f.options) {
        const list = enums[f.options] || [];
        fillSelect(sel, Array.isArray(list) ? list : [], 'اختر…');
        sel.value = preset || '';
        return;
      }
      const parent = f.parent && ctl(f.parent);
      if (parent && !parent.value && !(preset && readId(f.parent))) { fillSelect(sel, [], 'اختر ' + ACAD_FIELDS[f.parent].label + ' أولًا'); return; }
      const parentVal = parent ? (parent.value || readId(f.parent)) : undefined;
      fillSelect(sel, [], 'جارِ التحميل…');
      f.load(parentVal).then(r => {
        // تغيّر الاختيار الأعلى أثناء التحميل: نهمل النتيجة القديمة
        if (parent && parent.value && String(parent.value) !== String(parentVal)) return;
        fillSelect(sel, optArr(r), r.ok ? 'اختر…' : 'تعذّر التحميل');
        sel.value = preset || '';
      });
    }
    // هل غيّر المستخدم هذا الاختيار أو ما فوقه؟ (الفارغ وحده لا يكفي: قد تكون القائمة لم تُحمَّل)
    function changed(key) {
      const c = ctl(key), up = ACAD_FIELDS[key].parent;
      if (c && c.value) return c.value !== String(readId(key) || '');
      return up ? changed(up) : false;
    }
    function add(key) {
      const f = ACAD_FIELDS[key] || { label: key };
      const isSel = !!(f.options || f.load);
      host.appendChild(el(isSel ? selField(key, f.label, 'ac_' + key) : inField(key, f.label, 'ac_' + key, f.type, f.extra)));
      const v = readId(key);
      if (!isSel) { if (v !== '' && v != null) ctl(key).value = v; return; }
      loadOptions(key, v);
      ctl(key).addEventListener('change', () => {
        // الأبناء المباشرون يُعاد تحميلهم، وأبناؤهم يُفرَّغون
        Object.keys(ACAD_FIELDS).filter(k => ACAD_FIELDS[k].parent === key && ctl(k)).forEach(k => { loadOptions(k); ctl(k).dispatchEvent(new Event('change')); });
        if (key === 'certificate_type_id' || key === 'syllabus_type_id') updateMax();
      });
    }
    function updateMax() {
      const c = ctl('certificate_type_id'), s = ctl('syllabus_type_id'), m = ctl('student_mark');
      if (!m) return;
      m.removeAttribute('max'); m.placeholder = '';
      if (!c || !s || !c.value || !s.value) return;
      Api.maxMark(c.value, s.value).then(r => {
        const d = r.ok ? r.data : null, max = Number(d && typeof d === 'object' ? d.max_mark : d);
        if (max > 0) { m.max = max; m.placeholder = 'من ' + max; }
      });
    }
    (ACAD_BY_TYPE[type] || []).forEach(add);
    return {
      add,
      collect() {
        const out = {};
        host.querySelectorAll('[data-field] .input').forEach(i => { 
          const key = i.closest('[data-field]').dataset.field, v = i.value.trim(), up = (ACAD_FIELDS[key] || {}).parent;
          if (v) out[key] = v;
          // تغيّر الاختيار الأعلى ولم يُختر بديل: لا نُبقي القيمة القديمة التابعة لغيره
          else if (up && changed(up)) out[key] = '';
        });
        return out;
      },
      // خطأ يُكتشف قبل الإرسال، أو null
      check() {
        const m = ctl('student_mark');
        return m && m.max && Number(m.value) > Number(m.max) ? { student_mark: ['المجموع يجب ألا يتجاوز ' + m.max] } : null;
      },
    };
  }

  // صور الهاتف كبيرة على الشبكات البطيئة: نصغّر ما يزيد على 1 م.ب. عند أي تعذّر يُرسَل الأصل
  async function shrinkImage(file) {
    if (!/^image\//.test(file.type) || file.size < 1024 * 1024 || !window.createImageBitmap) return file;
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
      return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
    } catch (e) { return file; }
  }

  // خانة اختيار صورة مع معاينة. onPick يستلم الملف بعد تصغيره
  function photoSlot(label, url, onPick) {
    const slot = el('<label class="card docslot"><span class="docthumb">' + (url ? '<img src="' + esc(url) + '" alt="" />' : Icon('camera')) + '</span><span class="docname">' + esc(label) + '</span><span class="docact">' + (url ? 'تغيير الصورة' : 'اختيار صورة') + '</span><input type="file" accept="image/*" /></label>');
    const inp = slot.querySelector('input'), thumb = slot.querySelector('.docthumb');
    const im0 = thumb.querySelector('img');
    if (im0) im0.addEventListener('error', () => { thumb.innerHTML = Icon('file'); });
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      const im = document.createElement('img'); im.alt = ''; im.src = URL.createObjectURL(f);
      thumb.innerHTML = ''; thumb.appendChild(im);
      slot.querySelector('.docact').textContent = 'تغيير الصورة';
      slot.classList.add('picked');
      const job = shrinkImage(f);
      onPick(job); // وعد: الحفظ ينتظره
    });
    return slot;
  }

  // وثائق الحساب الحالية بأي شكل يعيدها الخادم
  function accountDocs(d) {
    const p = d.profile || {};
    const list = [d.verification_documents, p.verification_documents, d.documents].find(Array.isArray) || [];
    return list.map(x => (typeof x === 'string' ? { url: x } : { id: x.id, url: x.url || x.image_url || x.file_url || x.path || '' }));
  }
  function mountDocs(host, type, count, existing) {
    existing = existing || [];
    host.innerHTML = '';
    const picks = [], grid = el('<div class="grid" style="margin-top:8px"></div>');
    const labels = DOC_LABELS[type] || ['الوثيقة الأولى', 'الوثيقة الثانية'];
    for (let i = 0; i < Math.max(count, existing.length); i++) {
      grid.appendChild(photoSlot(count === 1 && i === 0 ? labels[0].replace(' (الوجه الأمامي)', '') : (labels[i] || 'وثيقة ' + (i + 1)), existing[i] && existing[i].url, job => { picks[i] = job; }));
    }
    host.appendChild(grid);
    host.appendChild(el('<div class="field docerr" data-field="verification_documents"><div class="err"></div></div>'));
    return {
      missing: () => Math.max(0, count - Array.from({ length: count }, (_, i) => picks[i] || existing[i]).filter(Boolean).length),
      async collect() {
        const files = (await Promise.all(picks)).filter(Boolean);
        // عند رفع وثيقة جديدة نخبر الخادم بالوثائق الباقية كي لا تُحذف
        const kept = files.length ? existing.filter((x, i) => !picks[i] && x.id != null).map(x => x.id) : [];
        return { files, kept };
      },
    };
  }

  // يعرض أخطاء الخادم على حقولها، ويضيف أي حقل مطلوب لم يكن ظاهرًا
  function revealFields(node, acad, errors) {
    const flat = {};
    Object.keys(errors).forEach(k => { const e = errKey(k); if (!flat[e]) flat[e] = [].concat(errors[k]); });
    Object.keys(flat).forEach(k => { if (acad && ACAD_FIELDS[k] && !node.querySelector('[data-field="' + k + '"]')) acad.add(k); });
    showErrors(flat);
    const other = Object.keys(flat).filter(k => !node.querySelector('[data-field="' + k + '"]'));
    if (other.length) toast(flat[other[0]][0], 'err');
    const first = node.querySelector('.field.invalid');
    if (first) first.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  const MARITAL_DEFAULT = [{ value: 'single', name: 'أعزب' }, { value: 'married', name: 'متزوج' }];
  const maritalOf = en => { const m = en.marital_statuses || en.marital_status; return Array.isArray(m) && m.length ? m : MARITAL_DEFAULT; };
  function academicTypesOf(en) {
    const t = en.academic_types || en.academic_type || en.academic_statuses;
    if (Array.isArray(t)) return t;
    const k = Object.keys(en).find(key => /academic|type/i.test(key) && Array.isArray(en[key]));
    return k ? en[k] : [];
  }
  // الحقول القابلة لإعادة الإرسال من الملف الحالي (الخادم يطلب الملف كاملًا عند الحفظ)
  function editableProfile(d) {
    const b = {};
    Object.keys(d).forEach(k => { if (d[k] === null || typeof d[k] !== 'object') b[k] = d[k]; });
    ['id', 'user_code', 'avatar', 'avatar_url', 'image_url', 'full_name', 'gender_label', 'user_type_label', 'marital_status_label', 'nationality', 'created_at', 'updated_at', 'longitude', 'latitude', 'is_active', 'status', 'points', 'mobile_verified_at', 'verified_by_admin', 'modification_status', 'modification_instructions', 'is_profile_complete'].forEach(k => delete b[k]);
    // تاريخا قبول الشروط يُعادان كما هما، ولا يُرسلان فارغين
    ['terms_accepted_at', 'study_zone_terms_accepted_at'].forEach(k => { if (!b[k]) delete b[k]; });
    const p = d.profile || {};
    Object.keys(ACAD_FIELDS).forEach(k => { if (b[k] == null && p[k] != null && typeof p[k] !== 'object') b[k] = p[k]; });
    return Object.assign(b, { accepted_terms: true, accepted_general_terms: true, consent: true });
  }

  /* ---------- إكمال الملف (حساب جديد) ---------- */
  function screenCompleteProfile() {
    const node = el(
      '<div class="page">' +
      '<div class="appbar center"><h1 style="font-size:20px">أكمل بياناتك</h1><div class="sub">نحتاج بعض المعلومات لإنشاء حسابك</div></div>' +
      '<div class="pagepad">' +
      '<div class="sec-head">المعلومات الشخصية</div>' +
      inField('first_name', 'الاسم الأول', 'first_name') +
      inField('middle_name', 'اسم الأب', 'middle_name') +
      inField('last_name', 'الكنية', 'last_name') +
      '<div class="field" data-field="gender"><label>الجنس</label><select class="input" id="gender"><option value="">اختر…</option><option value="male">ذكر</option><option value="female">أنثى</option></select><div class="err"></div></div>' +
      selField('marital_status', 'الحالة الاجتماعية', 'marital_status') +
      inField('birth_date', 'تاريخ الميلاد', 'birth_date', 'date', 'dir="ltr"') +
      selField('nationality_id', 'الجنسية', 'nationality') +
      selField('governorate_id', 'المحافظة', 'gov') +
      selField('area_id', 'المنطقة', 'area') +
      inField('address', 'العنوان', 'address') +
      '<div class="field"><label>هل تعمل حالياً؟</label><div class="seg" style="margin-bottom:0"><button type="button" data-w="0" class="on">لا</button><button type="button" data-w="1">نعم</button></div></div>' +
      '<div id="workBlock"></div>' +
      '<div class="sec-head">المعلومات الأكاديمية</div>' +
      '<div class="field" data-field="academic_type"><label>الحالة الأكاديمية</label><select class="input" id="academic_type"><option value="">جارِ التحميل…</option></select><div class="err"></div></div>' +
      '<div id="academicBlock"></div>' +
      '<div class="sec-head">وثائق التحقق</div>' +
      '<p class="muted" style="font-size:13px;margin-top:-4px">ارفع صورة وثيقة تُثبت حالتك الأكاديمية.</p>' +
      '<div id="docs"></div>' +
      inField('email', 'البريد الإلكتروني (اختياري)', 'email', 'email', 'dir="ltr"') +
      '<div class="sec-head">الشروط والأحكام</div>' +
      '<div class="terms-box" id="termsBox"></div>' +
      '<label class="agree-row"><input type="checkbox" id="agreeChk" /><span>قرأتُ وأوافق على <b>شروط الخدمة وسياسة الخصوصية</b>.</span></label>' +
      '<div class="err" data-err="agree" style="color:var(--danger);font-size:12.5px;margin-top:4px;display:none">يجب الموافقة على الشروط للمتابعة.</div>' +
      '<button class="btn block mt" id="save">حفظ ومتابعة</button>' +
      '</div></div>'
    );
    render(node);
    const $ = id => node.querySelector('#' + id);
    const gov = $('gov'), area = $('area'), save = $('save'), at = $('academic_type');
    $('birth_date').max = fmtDate(new Date());
    $('termsBox').textContent = TERMS_TEXT;
    const agreeChk = $('agreeChk'), agreeErr = node.querySelector('[data-err="agree"]');
    agreeChk.addEventListener('change', () => { if (agreeChk.checked) agreeErr.style.display = 'none'; });

    let enums = {}, isWorking = '0', acad = mountAcademic($('academicBlock'), '', enums), work = null;
    let docs = mountDocs($('docs'), '', 2);
    node.querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => {
      isWorking = b.dataset.w;
      node.querySelectorAll('[data-w]').forEach(x => x.classList.toggle('on', x === b));
      work = mountAcademic($('workBlock'), '', enums);
      if (isWorking === '1') { work.add('work_type_id'); work.add('work_field_id'); }
    }));

    Api.nationalities().then(r => fillSelect($('nationality'), optArr(r), 'اختر الجنسية'));
    Api.governorates().then(r => fillSelect(gov, optArr(r).slice().reverse(), 'اختر المحافظة'));
    Api.academicEnums().then(r => {
      enums = (r.ok && r.data) || {};
      fillSelect($('marital_status'), maritalOf(enums), 'اختر…');
      fillSelect(at, academicTypesOf(enums), 'اختر…');
    });
    gov.addEventListener('change', () => {
      if (!gov.value) { fillSelect(area, [], 'اختر المحافظة أولاً'); return; }
      fillSelect(area, [], 'جارِ التحميل…');
      Api.areas(gov.value).then(r => fillSelect(area, optArr(r).slice().reverse(), 'اختر المنطقة'));
    });
    at.addEventListener('change', () => {
      acad = mountAcademic($('academicBlock'), at.value, enums);
      docs = mountDocs($('docs'), at.value, 2);
    });

    save.addEventListener('click', async () => {
      showErrors(null);
      if (!agreeChk.checked) { agreeErr.style.display = 'block'; node.querySelector('.terms-box').scrollIntoView({ block: 'center' }); return; }
      const early = acad.check(); if (early) { revealFields(node, acad, early); return; }
      btnLoading(save, true);
      const fd = new FormData();
      const add = (k, v) => { if (v !== '' && v != null) fd.set(k, v); };
      ['first_name', 'middle_name', 'last_name', 'gender', 'marital_status', 'birth_date', 'address', 'academic_type', 'email'].forEach(k => add(k, $(k).value.trim()));
      add('nationality_id', $('nationality').value); add('governorate_id', gov.value); add('area_id', area.value);
      const extra = Object.assign({}, work ? work.collect() : {}, acad.collect());
      Object.keys(extra).forEach(k => add(k, extra[k]));
      if (extra.student_id) add('university_number', extra.student_id); // الاسم الذي كانت الاستمارة ترسله
      fd.set('is_working', isWorking);
      // الموافقة على الشروط عند التسجيل — الحقلان المؤكَّدان (تاريخ اليوم) كما يفعل التطبيق الأصلي
      const td = fmtDate(new Date());
      fd.set('terms_accepted_at', td); fd.set('study_zone_terms_accepted_at', td);
      fd.set('accepted_terms', '1'); fd.set('agree_terms', '1'); fd.set('terms_accepted', '1');
      (await docs.collect()).files.forEach(f => fd.append('verification_documents[]', f));
      const r = await Api.registerAcademic(fd);
      btnLoading(save, false);
      if (r.ok) {
        // تأكيد تسجيل القبول بالطريقة المؤكَّدة (تحديث الملف بتاريخ اليوم) — حتى يعمل الحجز فور التفعيل من المنصّة
        try { await Api.acceptTerms(); } catch (e) {}
        const me = await Api.me(); if (me.ok && me.data) Api.saveProfile(me.data); toast('تم حفظ بياناتك', 'ok'); go('#/'); return;
      }
      if (r.errors && Object.keys(r.errors).length) revealFields(node, acad, r.errors);
      else toast(r.message || 'تعذّر الحفظ', 'err');
    });
  }

  /* ---------- تعديل معلومات الحساب ---------- */
  function screenEditProfile() {
    const node = el('<div class="page"><div class="appbar"><button class="backx" id="back">' + Icon('back') + '</button><h1 style="font-size:19px">تعديل معلومات الحساب</h1></div><div class="pagepad" id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div>');
    node.querySelector('#back').addEventListener('click', () => go('#/profile'));
    render(node);
    const body = node.querySelector('#body');
    Promise.all([Api.me(), Api.academicEnums()]).then(([r, en]) => {
      if (!r.ok || !r.data) { body.innerHTML = ''; body.appendChild(el('<div class="empty"><div class="ico">' + Icon('alert') + '</div>تعذّر تحميل البيانات</div>')); return; }
      const d = r.data, p = d.profile || {}, enums = (en.ok && en.data) || {};
      const type = ACAD_BY_TYPE[d.academic_type] ? d.academic_type : (p.university_id ? 'university_student' : d.academic_type || '');
      body.innerHTML =
        '<div id="note"></div>' +
        '<div class="sec-head">الصورة الشخصية</div><div id="avatarBox" class="avatarbox"></div>' +
        '<div class="sec-head">المعلومات الشخصية</div>' +
        inField('first_name', 'الاسم الأول', 'e_first') + inField('middle_name', 'اسم الأب', 'e_middle') + inField('last_name', 'الكنية', 'e_last') +
        '<div class="field" data-field="gender"><label>الجنس</label><select class="input" id="e_gender"><option value="male">ذكر</option><option value="female">أنثى</option></select><div class="err"></div></div>' +
        selField('marital_status', 'الحالة الاجتماعية', 'e_marital') + inField('birth_date', 'تاريخ الميلاد', 'e_birth', 'date', 'dir="ltr"') +
        selField('nationality_id', 'الجنسية', 'e_nat') + selField('governorate_id', 'المحافظة', 'e_gov') + selField('area_id', 'المنطقة', 'e_area') + inField('address', 'العنوان', 'e_address') +
        '<div class="sec-head">المعلومات الأكاديمية</div><div id="academicBlock"></div>' +
        '<div class="sec-head">وثائق التحقق</div><p class="muted" style="font-size:13px;margin-top:-4px">غيّر الصورة التي تحتاج إلى تحديث فقط. قد تراجع الإدارة الوثيقة الجديدة قبل إعادة تفعيل حسابك.</p><div id="docs"></div>' +
        '<button class="btn block mt" id="e_save">حفظ التعديلات</button>';
      const $ = id => node.querySelector('#' + id);
      // ملاحظة الإدارة تبقى أمام المستخدم أثناء التعديل
      const st = accountState(d);
      if (st.note) { const n = el('<div class="note"></div>'); n.textContent = 'ملاحظة الإدارة: ' + st.note; $('note').appendChild(n); }
      let avatarJob = null;
      const photo = d.image_url || d.avatar_url || d.avatar;
      $('avatarBox').appendChild(photoSlot('صورة الحساب', typeof photo === 'string' ? photo : '', job => { avatarJob = job; }));
      $('avatarBox').appendChild(el('<div class="field docerr" data-field="avatar"><div class="err"></div></div>'));
      const S = (id, v) => { if (v != null) $(id).value = v; };
      S('e_first', d.first_name); S('e_middle', d.middle_name); S('e_last', d.last_name);
      S('e_gender', d.gender || 'male'); S('e_birth', d.birth_date); S('e_address', d.address);
      $('e_birth').max = fmtDate(new Date());
      fillSelect($('e_marital'), maritalOf(enums), 'اختر…'); $('e_marital').value = d.marital_status || '';
      Api.nationalities().then(x => { fillSelect($('e_nat'), optArr(x), 'اختر…'); $('e_nat').value = d.nationality_id || ''; });
      function loadAreas(gid, pre) { if (!gid) { fillSelect($('e_area'), [], 'اختر المحافظة أولاً'); return; } Api.areas(gid).then(x => { fillSelect($('e_area'), optArr(x).slice().reverse(), 'اختر…'); if (pre) $('e_area').value = pre; }); }
      Api.governorates().then(x => { fillSelect($('e_gov'), optArr(x).slice().reverse(), 'اختر…'); $('e_gov').value = d.governorate_id || ''; loadAreas(d.governorate_id, d.area_id); });
      $('e_gov').addEventListener('change', e => loadAreas(e.target.value));
      const acad = mountAcademic($('academicBlock'), type, enums, Object.assign({}, d, p));
      if (!$('academicBlock').children.length) $('academicBlock').appendChild(el('<p class="muted" style="font-size:13px">' + esc(d.user_type_label || 'لا توجد حقول إضافية لنوع حسابك.') + '</p>'));
      const docs = mountDocs($('docs'), type, 2, accountDocs(d));

      const save = $('e_save');
      save.addEventListener('click', async () => {
        showErrors(null);
        const early = acad.check(); if (early) { revealFields(node, acad, early); return; }
        btnLoading(save, true);
        const me = await Api.me();
        if (!me.ok || !me.data) { btnLoading(save, false); toast(me.message || 'تعذّر الحفظ', 'err'); return; }
        const b = editableProfile(me.data);
        const F = { first_name: 'e_first', middle_name: 'e_middle', last_name: 'e_last', gender: 'e_gender', marital_status: 'e_marital', birth_date: 'e_birth', nationality_id: 'e_nat', governorate_id: 'e_gov', area_id: 'e_area', address: 'e_address' };
        Object.keys(F).forEach(k => {
          const v = $(F[k]).value.trim();
          // قائمة فارغة قد تعني أنها لم تُحمَّل: نُبقي القيمة المحفوظة بدل مسحها، إلا المنطقة إذا تغيّرت محافظتها
          const keep = !v && $(F[k]).tagName === 'SELECT' && !(k === 'area_id' && $('e_gov').value && $('e_gov').value !== String(d.governorate_id || ''));
          if (!keep) b[k] = v;
        });
        Object.assign(b, acad.collect());
        const dc = await docs.collect();
        const rr = await Api.saveProfileForm(b, { avatar: await avatarJob, documents: dc.files, kept: dc.kept });
        btnLoading(save, false);
        if (rr.ok) { const m2 = await Api.me(); if (m2.ok && m2.data) Api.saveProfile(m2.data); toast('تم حفظ التعديلات', 'ok'); go('#/profile'); }
        else if (rr.errors && Object.keys(rr.errors).length) revealFields(node, acad, rr.errors);
        else toast(rr.message || 'تعذّر الحفظ', 'err');
      });
    });
  }

  /* ---------- تغيير نوع الحساب ---------- */
  function screenTypeChange() {
    const node = el('<div class="page"><div class="appbar"><button class="backx" id="back">' + Icon('back') + '</button><h1 style="font-size:19px">تغيير نوع الحساب</h1></div><div class="pagepad" id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div>');
    node.querySelector('#back').addEventListener('click', () => go('#/profile'));
    render(node);
    const body = node.querySelector('#body');
    Promise.all([Api.me(), Api.convertibleTypes(), Api.academicEnums()]).then(([me, ct, en]) => {
      body.innerHTML = '';
      if (!me.ok || !me.data) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('alert') + '</div>' + esc(me.message || 'تعذّر تحميل البيانات') + '</div>')); return; }
      const d = me.data, enums = (en.ok && en.data) || {};
      const types = (ct.ok && Array.isArray(ct.data)) ? ct.data : [];
      body.appendChild(el('<p class="sub">نوعك الحالي: <b>' + esc(d.user_type_label || d.academic_type || '') + '</b></p>'));
      if (d.pending_type_change) { body.appendChild(el('<div class="note">لديك طلب تغيير قيد المراجعة من الإدارة.</div>')); return; }
      if (!types.length) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('swap') + '</div>لا توجد أنواع متاحة للتحويل.</div>')); return; }
      body.appendChild(el('<div class="sec-head">اختر النوع الجديد</div>'));
      const list = el('<div></div>'), form = el('<div hidden><div class="sec-head">بيانات النوع الجديد</div><div id="academicBlock"></div><div id="docsHead" class="sec-head">الوثائق المطلوبة</div><div id="docs"></div></div>');
      const btn = el('<button class="btn block" id="tcSubmit" disabled>تقديم الطلب</button>');
      let selected = null, acad = null, docs = null;
      types.forEach(t => {
        const need = Number(t.required_documents_count) || 0;
        const c = el('<button type="button" class="set-item typeopt"><span>' + esc(t.label || t.value) + (need ? ' · ' + (need === 1 ? 'وثيقة مطلوبة' : need === 2 ? 'وثيقتان مطلوبتان' : need + ' وثائق مطلوبة') : '') + '</span><span class="chev">' + Icon('chevron') + '</span></button>');
        c.addEventListener('click', () => {
          if (selected === t.value) return;
          selected = t.value;
          list.querySelectorAll('.typeopt').forEach(x => x.classList.toggle('on', x === c));
          form.hidden = false; btn.disabled = false;
          acad = mountAcademic(form.querySelector('#academicBlock'), t.value, enums, d.profile || {});
          docs = mountDocs(form.querySelector('#docs'), t.value, need);
          form.querySelector('#docsHead').hidden = !need;
          form.firstChild.hidden = !form.querySelector('#academicBlock').children.length;
          form.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
        list.appendChild(c);
      });
      body.appendChild(list); body.appendChild(form);
      body.appendChild(el('<div class="note">بعد الإرسال قد تراجع الإدارة طلبك قبل اعتماد النوع الجديد.</div>'));
      btn.addEventListener('click', async () => {
        showErrors(null);
        const early = acad.check(); if (early) { revealFields(node, acad, early); return; }
        if (docs.missing()) { revealFields(node, acad, { verification_documents: ['ارفع كل الوثائق المطلوبة.'] }); return; }
        btnLoading(btn, true);
        const dc = await docs.collect();
        const r = await Api.saveProfileForm(Object.assign(editableProfile(d), acad.collect(), { academic_type: selected }), { documents: dc.files });
        btnLoading(btn, false);
        if (r.ok) { const m2 = await Api.me(); if (m2.ok && m2.data) Api.saveProfile(m2.data); toast('تم إرسال الطلب', 'ok'); go('#/profile'); }
        else if (r.errors && Object.keys(r.errors).length) revealFields(node, acad, r.errors);
        else toast(r.message || 'تعذّر إرسال الطلب', 'err');
      });
      body.appendChild(btn);
    });
  }

  /* ---------- إضافة/توثيق البريد ---------- */
  function screenAddEmail() {
    const node = el('<div class="page"><div class="appbar"><button class="backx" id="back">' + Icon('back') + '</button><h1 style="font-size:19px">البريد الإلكتروني</h1></div><div class="pagepad" id="body"></div></div>');
    node.querySelector('#back').addEventListener('click', () => go('#/profile'));
    render(node);
    const body = node.querySelector('#body');
    function stepEmail() {
      body.innerHTML = '<p class="sub">أضف بريدك الإلكتروني لتتمكّن من الدخول به أيضًا.</p>' +
        '<div class="field" data-field="email"><label>البريد الإلكتروني</label><input class="input" id="em" type="email" dir="ltr" placeholder="example@mail.com" /><div class="err"></div></div>' +
        '<button class="btn block" id="send">إرسال رمز التحقق</button>';
      body.querySelector('#send').addEventListener('click', async () => {
        const em = body.querySelector('#em').value.trim();
        if (!em) { showErrors({ email: ['أدخل البريد'] }); return; }
        showErrors(null); const btn = body.querySelector('#send'); btnLoading(btn, true);
        let r = await Api.setEmail(em);
        if (r.ok) { await Api.sendEmailCode(); }
        btnLoading(btn, false);
        if (r.ok) { toast('أُرسل رمز إلى بريدك', 'ok'); stepCode(em); }
        else if (r.errors) showErrors(r.errors);
        else toast(r.message || 'تعذّر الحفظ', 'err');
      });
    }
    function stepCode(em) {
      body.innerHTML = '<p class="sub">أدخل الرمز المُرسَل إلى<br><b dir="ltr">' + em + '</b></p>' +
        '<div class="field" data-field="code"><input class="input" id="code" inputmode="numeric" maxlength="6" placeholder="------" /><div class="err"></div></div>' +
        '<button class="btn block" id="verify">تأكيد</button>' +
        '<div class="center mt"><button class="btn ghost" id="resend">إعادة الإرسال</button></div>';
      body.querySelector('#verify').addEventListener('click', async () => {
        const c = body.querySelector('#code').value.trim(); if (!c) { showErrors({ code: ['أدخل الرمز'] }); return; }
        showErrors(null); const btn = body.querySelector('#verify'); btnLoading(btn, true);
        const r = await Api.verifyEmail(c); btnLoading(btn, false);
        if (r.ok) { const m = await Api.me(); if (m.ok && m.data) Api.saveProfile(m.data); toast('تم توثيق البريد', 'ok'); go('#/profile'); }
        else if (r.errors) showErrors(r.errors); else toast(r.message || 'الرمز غير صحيح', 'err');
      });
      body.querySelector('#resend').addEventListener('click', async () => { const r = await Api.sendEmailCode(); toast(r.ok ? 'أُعيد الإرسال' : (r.message || 'تعذّر'), r.ok ? 'ok' : 'err'); });
    }
    stepEmail();
  }

  /* ---------- الإشعارات ---------- */
  function screenNotifications() {
    const node = el(
      '<div class="page">' +
      '<div class="appbar"><button class="backx" id="back">' + Icon('back') + '</button><h1 style="font-size:19px">الإشعارات</h1></div>' +
      '<div class="pagepad"><div class="center" style="margin-bottom:10px"><button class="btn ghost" id="markall" style="min-height:40px">' + Icon('check') + ' تحديد الكل كمقروء</button></div>' +
      '<div id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => history.back());
    render(node);
    const body = node.querySelector('#body');
    node.querySelector('#markall').addEventListener('click', async () => {
      const r = await Api.notificationsReadAll();
      if (r.ok) { toast('تم تحديد الكل كمقروء', 'ok'); load(); } else { toast(r.message || 'تعذّر التنفيذ', 'err'); }
    });
    function load() {
      body.innerHTML = '<div class="loading-full" style="padding:30px 0"><div class="spin"></div></div>';
      Api.notifications().then(r => {
        body.innerHTML = '';
        const list = (r.data && (r.data.notifications || r.data.data || r.data)) || [];
        if (!r.ok) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('alert') + '</div>' + esc(r.message || 'تعذّر التحميل') + '</div>')); return; }
        if (!Array.isArray(list) || !list.length) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('bell') + '</div>لا توجد إشعارات.</div>')); return; }
        list.forEach(n => {
          const title = n.title || (n.data && n.data.title) || 'إشعار';
          const text = n.body || n.message || n.content || (n.data && n.data.body) || '';
          const time = n.created_at_label || n.created_at || n.time || '';
          const isRead = (n.is_read === true) || !!n.read_at;
          const unread = isRead ? '' : ' style="border-right:3px solid var(--accent)"';
          const tag = n.notification_type_name && /critical/i.test(n.notification_type_name) ? '<span class="tag" style="background:rgba(255,107,107,.15);color:var(--danger);margin-bottom:6px">هام</span>' : '';
          const card = el('<div class="bk"' + unread + '>' + tag + '<div class="when">' + esc(title) + '</div>' + (text ? '<div class="meta">' + esc(text) + '</div>' : '') + (time ? '<div class="meta" style="opacity:.7">' + esc(time) + '</div>' : '') + '</div>');
          if (!isRead && n.id != null) card.addEventListener('click', async () => { const x = await Api.notificationRead(n.id); if (x.ok) card.style.borderRight = ''; }, { once: true });
          body.appendChild(card);
        });
      });
    }
    load();
  }

  /* ---------- الإعدادات ---------- */
  function screenSettings() {
    const node = el(
      '<div class="page">' +
      '<div class="appbar center"><h1>الإعدادات</h1></div>' +
      '<div class="pagepad">' +
      setRow('#/profile', 'user', 'ملفي الشخصي') +
      setRow('#/notifications', 'bell', 'الإشعارات') +
      '  <div class="set-item" id="themeRow"><span class="si"><span class="si-ic" id="themeIc"></span><span id="themeLbl">المظهر النهاري</span></span><span class="theme-sw" id="themeSw"><span class="knob"></span></span></div>' +
      setRow('#/tokens', 'clock', 'سجل منطقة الدراسة') +
      setRow('#/news', 'newspaper', 'الأخبار') +
      setRow('#/complaints', 'megaphone', 'الشكاوى والاقتراحات') +
      setRow('#/edit-profile', 'edit', 'تعديل معلومات الحساب') +
      setRow('#/type-change', 'swap', 'تغيير نوع الحساب') +
      setRow('#/about', 'info', 'عن التطبيق والمركز') +
      setRow('#/terms', 'file', 'الشروط والخصوصية') +
      '  <a class="set-item" href="android.html" target="_blank"><span class="si"><span class="si-ic">' + Icon('android') + '</span>تطبيق الأندرويد</span><span class="chev">' + Icon('chevron') + '</span></a>' +
      setRow('#/install', 'share', 'تثبيت التطبيق على الجهاز') +
      '  <div class="set-item" id="logout"><span class="si"><span class="si-ic">' + Icon('logout') + '</span>تسجيل الخروج</span><span class="chev">' + Icon('chevron') + '</span></div>' +
      '  <div class="set-item danger" id="del"><span class="si"><span class="si-ic">' + Icon('trash') + '</span><span class="si-t">حذف الحساب</span></span><span class="chev">' + Icon('chevron') + '</span></div>' +
      '  <div class="ver-line">دومينز ويب — الإصدار 1.0</div>' +
      '</div></div>'
    );
    node.querySelectorAll('[data-nav]').forEach(x => x.addEventListener('click', () => go(x.dataset.nav)));
    // مفتاح المظهر الليلي/النهاري
    const themeRow = node.querySelector('#themeRow'), themeSw = node.querySelector('#themeSw'), themeIc = node.querySelector('#themeIc'), themeLbl = node.querySelector('#themeLbl');
    function paintTheme() { const light = getTheme() === 'light'; themeIc.innerHTML = Icon(light ? 'sun' : 'moon'); themeLbl.textContent = light ? 'المظهر النهاري' : 'المظهر الليلي'; themeSw.classList.toggle('on', light); }
    paintTheme();
    themeRow.addEventListener('click', () => { applyTheme(getTheme() === 'light' ? 'dark' : 'light'); paintTheme(); });
    node.querySelector('#logout').addEventListener('click', async () => { try { await Api.logout(); } catch (e) {} Api.clearTokens(); try { sessionStorage.removeItem('dw_id'); } catch (e) {} go('#/login'); });
    const del = node.querySelector('#del');
    let armed = false;
    del.addEventListener('click', async () => {
      if (!armed) { armed = true; del.querySelector('.si-t').textContent = 'اضغط للتأكيد — حذف نهائي'; setTimeout(() => { armed = false; const s = del.querySelector('.si-t'); if (s) s.textContent = 'حذف الحساب'; }, 4000); return; }
      const r = await Api.deleteAccount();
      if (r.ok) { Api.clearTokens(); toast('تم حذف الحساب', 'ok'); go('#/login'); }
      else { toast(r.message || 'تعذّر حذف الحساب', 'err'); armed = false; del.querySelector('.si-t').textContent = 'حذف الحساب'; }
    });
    render(node);
    app.appendChild(bottomNav('settings'));
  }

  /* ---------- صفحة ثابتة عامة (عن/شروط) ---------- */
  // يبني المحتوى الثابت من إعدادات موحّدة GET settings → {organization, application, legal, user}
  // محتوى منسّق من لوحة الإدارة: نُبقي التنسيق ونحذف أي كود قابل للتنفيذ
  function richHtml(html) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    doc.querySelectorAll('script,style,iframe,object,embed,form,link,meta,base,svg,math').forEach(x => x.remove());
    doc.querySelectorAll('*').forEach(x => [...x.attributes].forEach(a => {
      const v = a.value.replace(/[\u0000-\u0020]/g, '');
      if (/^on/i.test(a.name) || a.name === 'srcdoc' || (/^(href|src|action|formaction)$/i.test(a.name) && !/^(https?:|mailto:|tel:|#|\/|data:image\/(png|jpe?g|gif|webp))/i.test(v))) x.removeAttribute(a.name);
    }));
    const box = el('<div class="richtext"></div>');
    box.append(...doc.body.childNodes);
    return box;
  }
  function looksHtml(s) { return /<[a-z][\s\S]*>/i.test(String(s || '')); }
  function screenStaticPage(title, build) {
    const node = el(
      '<div class="page"><div class="appbar"><button class="backx" id="back">' + Icon('back') + '</button><h1 style="font-size:19px">' + title + '</h1></div>' +
      '<div class="pagepad" id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => history.back());
    render(node);
    app.appendChild(bottomNav('settings'));
    const body = node.querySelector('#body');
    Api.settings().then(r => {
      body.innerHTML = '';
      if (!r.ok || !r.data) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('file') + '</div>لا يوجد محتوى متاح حاليًا.</div>')); return; }
      const sections = build(r.data) || [];
      const has = sections.some(s => s && (s.html || s.text || s.rows));
      if (!has) { body.appendChild(el('<div class="empty"><div class="ico">' + Icon('file') + '</div>لا يوجد محتوى متاح حاليًا.</div>')); return; }
      sections.forEach(s => {
        if (!s || (!s.html && !s.text && !s.rows)) return;
        if (s.label) body.appendChild(el('<div class="sec-head">' + s.label + '</div>'));
        if (s.rows) {
          s.rows.filter(x => x[2]).forEach(x => body.appendChild(el('<div class="info-row"><span class="ic">' + (Icon.has(x[0]) ? Icon(x[0]) : x[0]) + '</span><div><div class="k">' + x[1] + '</div><div class="v" dir="auto">' + esc(x[2]) + '</div></div></div>')));
        } else if (s.html && looksHtml(s.content)) {
          body.appendChild(richHtml(s.content));
        } else {
          const box = el('<div class="note" style="white-space:pre-wrap;line-height:1.9"></div>');
          box.textContent = String(s.content || s.text).replace(/<[^>]+>/g, '');
          body.appendChild(box);
        }
      });
    });
  }
  function screenAbout() {
    screenStaticPage('عن التطبيق والمركز', (d) => {
      const A = d.application || {}, O = d.organization || {};
      return [
        A.description ? { label: 'عن التطبيق', text: A.description } : null,
        (A.version || A.developed_by) ? { rows: [['info', 'الإصدار', A.version], ['user', 'تطوير', A.developed_by]] } : null,
        O.description ? { label: 'عن المركز — ' + (O.name || ''), html: true, content: O.description } : null,
        O.mission ? { label: 'الرسالة', text: O.mission } : null,
        O.vision ? { label: 'الرؤية', text: O.vision } : null,
        { label: 'معلومات التواصل', rows: [['pin', 'العنوان', O.address], ['mail', 'البريد', O.contact_email], ['phone', 'الهاتف', O.contact_phone]] },
      ];
    });
  }
  function screenTerms() {
    screenStaticPage('الشروط والخصوصية', (d) => {
      const L = d.legal || {};
      return [
        L.terms_of_service ? { label: 'شروط الاستخدام', html: true, content: L.terms_of_service } : null,
        L.privacy_policy ? { label: 'سياسة الخصوصية', html: true, content: L.privacy_policy } : null,
        L.study_zone_terms_of_service ? { label: 'شروط منطقة الدراسة', html: true, content: L.study_zone_terms_of_service } : null,
      ];
    });
  }

  /* ---------- الموجّه ---------- */
  function route() {
    const h = location.hash || '#/';
    const authed = Api.isLoggedIn();
    if (!authed && h !== '#/login' && h !== '#/otp') { go('#/login'); return; }
    // مسارات ذات معرّف
    const mAct = h.match(/^#\/(activity|workshops|events|projects|volunteers)\/(.+)$/);
    if (mAct) { screenActivityDetails(mAct[1] === 'activity' ? 'workshops' : mAct[1], decodeURIComponent(mAct[2])); return; }
    const mAtt = h.match(/^#\/attendance\/(\d+)$/);
    if (mAtt) { screenAttendance(mAtt[1]); return; }
    const mNews = h.match(/^#\/news\/(.+)$/);
    if (mNews) { authed ? screenNewsDetails(decodeURIComponent(mNews[1])) : screenLogin(); return; }
    switch (h) {
      case '#/login': screenLogin(); break;
      case '#/otp': screenOtp(); break;
      case '#/': authed ? screenHome() : screenLogin(); break;
      case '#/study-zone': screenStudyZone(); break;
      case '#/workshops': case '#/events': case '#/projects': case '#/volunteers': screenCatalog(h.slice(2)); break;
      case '#/activities': screenCatalog('workshops'); break;
      case '#/enrollments': authed ? screenEnrollments() : screenLogin(); break;
      case '#/attendance': screenAttendancePick(); break;
      case '#/complaints': authed ? screenComplaints() : screenLogin(); break;
      case '#/news': authed ? screenNews() : screenLogin(); break;
      case '#/bookings': screenBookings(); break;
      case '#/tokens': authed ? screenTokens() : screenLogin(); break;
      case '#/qr': screenQr(); break;
      case '#/profile': screenProfile(); break;
      case '#/welcome': authed ? screenWelcome() : screenLogin(); break;
      case '#/complete-profile': authed ? screenCompleteProfile() : screenLogin(); break;
      case '#/edit-profile': authed ? screenEditProfile() : screenLogin(); break;
      case '#/add-email': authed ? screenAddEmail() : screenLogin(); break;
      case '#/type-change': authed ? screenTypeChange() : screenLogin(); break;
      case '#/notifications': screenNotifications(); break;
      case '#/settings': screenSettings(); break;
      case '#/about': authed ? screenAbout() : screenLogin(); break;
      case '#/terms': authed ? screenTerms() : screenLogin(); break;
      case '#/install': authed ? screenInstall() : screenInstall(); break;
      default: authed ? screenHome() : screenLogin();
    }
  }

  // انتهاء الجلسة الحقيقي فقط (دخول من جهاز آخر) → إعادة لشاشة الدخول.
  // لا نطرد المستخدم على كل 401 (قد يكون حسابًا غير مُفعَّل بصلاحيات محدودة).
  let sessionEndedShown = false;
  Api.setUnauthorizedHandler((out) => {
    const msg = (out && out.message) || '';
    const isSessionEnded = /جهاز\s*آخر|انتهت\s*الجلسة|session.?ended|another\s*device|logged\s*in/i.test(msg)
      || (out && /SESSION/i.test(out.errorCode || ''));
    if (!isSessionEnded) return; // صلاحية ناقصة أو خطأ آخر: نُبقيه داخلًا
    if (sessionEndedShown) return;
    if (location.hash === '#/login' || location.hash === '#/otp') return;
    sessionEndedShown = true;
    Api.clearTokens();
    try { sessionStorage.removeItem('dw_id'); } catch (e) {}
    toast('انتهت الجلسة (دخول من جهاز آخر). سجّل الدخول من جديد.', 'err');
    go('#/login');
    setTimeout(() => { sessionEndedShown = false; }, 3000);
  });

  window.addEventListener('hashchange', route);
  window.addEventListener('DOMContentLoaded', route);
  if (document.readyState !== 'loading') route();

  // تسجيل Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  window.__dw = { toast, go, Api };
})();
