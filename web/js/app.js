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

  const brandTop = '<div class="brand"><img src="icons/logo.png" alt="Domains" /><h1>دومينز</h1><p>إنشاء الحساب والحجز</p></div>';

  /* ---------- شاشة الدخول/التسجيل: إدخال الهاتف ---------- */
  function screenLogin() {
    const node = el(
      '<div class="screen">' + brandTop +
      '<h2 class="title">أهلاً بك</h2>' +
      '<p class="sub">أدخل رقم هاتفك ليصلك رمز تحقق عبر رسالة نصية. يصلح للتسجيل الجديد وللدخول معاً.</p>' +
      '<div class="field" data-field="phone_number">' +
      '  <label>رقم الهاتف</label>' +
      '  <input class="input" id="phone" type="tel" inputmode="tel" placeholder="09XXXXXXXX" dir="ltr" autocomplete="tel" />' +
      '  <div class="err"></div>' +
      '</div>' +
      '<button class="btn block" id="send">إرسال الرمز</button>' +
      '<div class="note">خدمة رسمية لمركز دومينز. بإتمام التسجيل فأنت توافق على شروط الاستخدام.</div>' +
      '</div>'
    );
    const phone = node.querySelector('#phone');
    const send = node.querySelector('#send');
    try { phone.value = sessionStorage.getItem('dw_phone') || ''; } catch (e) {}
    send.addEventListener('click', async () => {
      const raw = phone.value.trim();
      if (!raw) { showErrors({ phone_number: ['أدخل رقم الهاتف'] }); return; }
      showErrors(null);
      btnLoading(send, true);
      const r = await Api.sendCode(raw);
      btnLoading(send, false);
      if (r.ok) {
        try { sessionStorage.setItem('dw_phone', Api.normalizePhone(raw)); } catch (e) {}
        toast('تم إرسال الرمز', 'ok');
        go('#/otp');
      } else if (r.errors) { showErrors(r.errors); }
      else { toast(r.message || 'تعذّر إرسال الرمز', 'err'); }
    });
    phone.addEventListener('keydown', e => { if (e.key === 'Enter') send.click(); });
    render(node);
    setTimeout(() => phone.focus(), 100);
  }

  /* ---------- شاشة الرمز ---------- */
  function screenOtp() {
    let phone = '';
    try { phone = sessionStorage.getItem('dw_phone') || ''; } catch (e) {}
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
    const cd = node.querySelector('#cd');

    let left = 30;
    const timer = setInterval(() => {
      left--; if (cd) cd.textContent = left;
      if (left <= 0) { clearInterval(timer); resend.disabled = false; resend.textContent = 'إعادة إرسال الرمز'; }
    }, 1000);

    async function doVerify() {
      const c = code.value.trim();
      if (!c) { showErrors({ code: ['أدخل الرمز'] }); return; }
      showErrors(null);
      btnLoading(verify, true);
      const r = await Api.verifyCode(phone, c);
      btnLoading(verify, false);
      if (r.ok) {
        const d = r.data || {};
        const access = d.access_token || d.token || (d.tokens && d.tokens.access_token);
        const refresh = d.refresh_token || (d.tokens && d.tokens.refresh_token);
        Api.setTokens(access, refresh);
        if (d.user) Api.saveProfile(d.user);
        clearInterval(timer);
        toast('تم التحقق بنجاح', 'ok');
        go('#/');
      } else if (r.errors) { showErrors(r.errors); }
      else { toast(r.message || 'الرمز غير صحيح', 'err'); }
    }
    verify.addEventListener('click', doVerify);
    code.addEventListener('keydown', e => { if (e.key === 'Enter') doVerify(); });
    code.addEventListener('input', () => { if (code.value.length === (code.maxLength || 6)) doVerify(); });

    resend.addEventListener('click', async () => {
      if (resend.disabled) return;
      resend.disabled = true;
      const r = await Api.resendCode(phone);
      if (r.ok) { toast('أُعيد إرسال الرمز', 'ok'); } else { toast(r.message || 'تعذّرت إعادة الإرسال', 'err'); }
      left = 30; cd && (resend.innerHTML = 'إعادة الإرسال خلال <span id="cd">30</span> ثانية');
    });
    node.querySelector('#change').addEventListener('click', () => { clearInterval(timer); go('#/login'); });
    render(node);
    setTimeout(() => code.focus(), 100);
  }

  /* ---------- الشاشة الرئيسية ---------- */
  function screenHome() {
    const p = Api.getProfile();
    const name = (p.first_name || p.full_name || '') ? ('مرحباً ' + (p.first_name || p.full_name)) : 'مرحباً بك';
    const node = el(
      '<div class="screen">' +
      '<div class="brand" style="padding-top:14px"><img src="icons/logo.png" alt="Domains" /><h1>دومينز</h1></div>' +
      '<h2 class="title">' + name + '</h2>' +
      '<p class="sub">اختر الخدمة</p>' +
      '<div class="card full" data-nav="#/qr" style="background:linear-gradient(135deg,var(--accent),#4f8ef7);border:none"><div class="ico">📲</div><h3 style="color:#fff">رمز الدخول (QR)</h3></div>' +
      '<div class="grid">' +
      '  <div class="card" data-nav="#/study-zone"><div class="ico">📚</div><h3>حجز منطقة الدراسة</h3></div>' +
      '  <div class="card" data-nav="#/bookings"><div class="ico">🎟️</div><h3>حجوزاتي</h3></div>' +
      '  <div class="card" data-nav="#/events"><div class="ico">📅</div><h3>الفعاليات والورش</h3></div>' +
      '  <div class="card" data-nav="#/profile"><div class="ico">👤</div><h3>ملفي الشخصي</h3></div>' +
      '</div>' +
      '<div class="center mt"><button class="btn ghost" id="logout">تسجيل الخروج</button></div>' +
      '</div>'
    );
    node.querySelectorAll('[data-nav]').forEach(c => c.addEventListener('click', () => go(c.dataset.nav)));
    node.querySelector('#logout').addEventListener('click', async () => {
      try { await Api.logout(); } catch (e) {}
      Api.clearTokens();
      try { sessionStorage.removeItem('dw_phone'); } catch (e) {}
      toast('تم تسجيل الخروج', 'ok');
      go('#/login');
    });
    render(node);
  }

  /* ---------- صفحة قيد الإنشاء (مؤقتة حتى ربط الحجز الحيّ) ---------- */
  function screenStub(title) {
    const node = el(
      '<div class="screen">' +
      '<div class="topbar"><button class="back" id="back">→</button><h2>' + title + '</h2></div>' +
      '<div style="padding:30px 0" class="center">' +
      '<div class="ico" style="font-size:44px">🚧</div>' +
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

  /* ---------- حجز منطقة الدراسة ---------- */
  function screenStudyZone() {
    const node = el(
      '<div class="screen" style="padding:0">' +
      '<div class="topbar"><button class="back" id="back">→</button><h2>حجز منطقة الدراسة</h2></div>' +
      '<div class="pagepad">' +
      '  <div class="balance"><div><div class="l">رصيدك من التوكِنز</div></div><div class="n" id="bal">—</div></div>' +
      '  <div class="days" id="days"></div>' +
      '  <div id="body"></div>' +
      '</div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => go('#/'));
    render(node);

    const daysEl = node.querySelector('#days');
    const bodyEl = node.querySelector('#body');
    const balEl = node.querySelector('#bal');
    const state = { date: fmtDate(new Date()), settings: {}, start: null };

    // أزرار الأيام (٧ أيام)
    for (let i = 0; i < 7; i++) {
      const d = new Date(); d.setDate(d.getDate() + i);
      const ds = fmtDate(d);
      const b = el('<div class="day"><div class="dn">' + (i === 0 ? 'اليوم' : AR_DAYS[d.getDay()]) + '</div><div class="dd">' + d.getDate() + '</div></div>');
      if (ds === state.date) b.classList.add('sel');
      b.addEventListener('click', () => { state.date = ds; state.start = null; daysEl.querySelectorAll('.day').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); loadTimeline(); });
      daysEl.appendChild(b);
    }

    // الرصيد والإعدادات
    Api.szTokens().then(r => { if (r.ok && r.data && r.data.stats) balEl.textContent = r.data.stats.current_balance_tokens; });
    Api.szAvailability().then(r => { if (r.ok && r.data && r.data.settings) state.settings = r.data.settings; });

    function loadTimeline() {
      bodyEl.innerHTML = '<div class="loading-full" style="padding:30px 0"><div class="spin"></div></div>';
      Api.szTimeline(state.date).then(r => {
        if (!r.ok) { bodyEl.innerHTML = ''; bodyEl.appendChild(el('<div class="empty"><div class="ico">⚠️</div>' + (r.message || 'تعذّر تحميل الأوقات') + '</div>')); return; }
        renderDay(r.data || {});
      });
    }

    function renderDay(data) {
      bodyEl.innerHTML = '';
      if (data.is_closed) { bodyEl.appendChild(el('<div class="empty"><div class="ico">🔒</div>المكان مغلق في هذا اليوم</div>')); return; }
      const slot = data.slot_minutes || state.settings.slot_minutes || 30;
      const maxMin = (state.settings.max_booking_hours || 4) * 60;
      const tokVal = state.settings.token_value_minutes || 30;
      const sel = (data.slots || []).filter(s => s.is_selectable);
      if (!sel.length) { bodyEl.appendChild(el('<div class="empty"><div class="ico">🕒</div>لا توجد فترات متاحة للحجز في هذا اليوم</div>')); return; }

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
        confirm.addEventListener('click', async () => {
          btnLoading(confirm, true);
          const starts = state.date + ' ' + hm(S) + ':00';
          const ends = state.date + ' ' + hm(E) + ':00';
          const r = await Api.szBook(starts, ends);
          btnLoading(confirm, false);
          if (r.ok) { toast('تم الحجز بنجاح ✅', 'ok'); go('#/bookings'); }
          else { toast(r.message || (r.errors && Object.values(r.errors)[0][0]) || 'تعذّر الحجز', 'err'); }
        });
        endWrap.appendChild(confirm);
      }
    }

    loadTimeline();
  }

  /* ---------- حجوزاتي ---------- */
  function screenBookings() {
    const node = el(
      '<div class="screen" style="padding:0">' +
      '<div class="topbar"><button class="back" id="back">→</button><h2>حجوزاتي</h2></div>' +
      '<div class="pagepad" id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => go('#/'));
    render(node);
    const body = node.querySelector('#body');
    Api.szMyBookings().then(r => {
      body.innerHTML = '';
      const list = (r.data && (r.data.bookings || r.data)) || [];
      if (!r.ok) { body.appendChild(el('<div class="empty"><div class="ico">⚠️</div>' + (r.message || 'تعذّر التحميل') + '</div>')); return; }
      if (!list.length) { body.appendChild(el('<div class="empty"><div class="ico">🎟️</div>لا توجد حجوزات بعد.<br>احجز وقتك من منطقة الدراسة.</div>')); return; }
      list.forEach(b => {
        const when = (b.starts_at_label || b.starts_at || '') + ' — ' + (b.ends_at_label || b.ends_at_short || b.ends_at || '');
        const status = b.status_label || b.status || '';
        const color = b.status_color || 'var(--surface-2)';
        const card = el('<div class="bk"><div class="when">' + (b.date || '') + '</div><div class="meta">' + when + '</div>' + (status ? ('<span class="tag" style="background:' + color + '33;color:' + color + '">' + status + '</span>') : '') + '</div>');
        body.appendChild(card);
      });
    });
  }

  /* ---------- الفعاليات ---------- */
  function screenEvents() {
    const node = el(
      '<div class="screen" style="padding:0">' +
      '<div class="topbar"><button class="back" id="back">→</button><h2>الفعاليات والورش</h2></div>' +
      '<div class="pagepad" id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => go('#/'));
    render(node);
    const body = node.querySelector('#body');
    Api.events().then(r => {
      body.innerHTML = '';
      const list = (r.data && (r.data.events || r.data)) || [];
      if (!r.ok) { body.appendChild(el('<div class="empty"><div class="ico">⚠️</div>' + (r.message || 'تعذّر التحميل') + '</div>')); return; }
      if (!Array.isArray(list) || !list.length) { body.appendChild(el('<div class="empty"><div class="ico">📅</div>لا توجد فعاليات متاحة حالياً.</div>')); return; }
      list.forEach(ev => {
        const card = el('<div class="bk"><div class="when">' + (ev.title || ev.name || 'فعالية') + '</div><div class="meta">' + (ev.starts_at_label || ev.date || '') + '</div></div>');
        body.appendChild(card);
      });
    });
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
      '<div class="topbar"><button class="back" id="back">→</button><h2>رمز الدخول</h2></div>' +
      '<div class="pagepad center" id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => go('#/'));
    render(node);
    const body = node.querySelector('#body');

    async function load() {
      body.innerHTML = '<div class="loading-full" style="padding:30px 0"><div class="spin"></div></div>';
      const r = await Api.szQrCode();
      let payload = null, imageUrl = null;
      if (r.ok && r.data) {
        const d = r.data;
        imageUrl = d.qr_image || d.image || d.image_url || d.qr_image_url || null;
        payload = d.qr_code || d.qr || d.code || d.token || d.content || d.value || d.url || (typeof d === 'string' ? d : null);
      }
      let userCode = (Api.getProfile() || {}).user_code || null;
      if (!payload && !imageUrl) {
        if (!userCode) { const me = await Api.me(); if (me.ok && me.data) { userCode = me.data.user_code; Api.saveProfile(me.data); } }
        payload = userCode;
      }
      body.innerHTML = '';
      if (!payload && !imageUrl) {
        body.appendChild(el('<div class="empty"><div class="ico">⚠️</div>' + (r.message || 'تعذّر جلب رمز الدخول') + '</div>'));
        return;
      }
      body.appendChild(el('<p class="sub center">أظهر هذا الرمز عند بوابة المركز ليُمسح عند الدخول.</p>'));
      const card = el('<div class="qrcard"></div>');
      body.appendChild(card);
      if (imageUrl) { const img = el('<img alt="QR" />'); img.src = imageUrl; img.style.width = '100%'; card.appendChild(img); }
      else { renderQR(card, payload); }
      if (userCode) body.appendChild(el('<div class="qrcode-txt">كود العضو: <b dir="ltr">' + userCode + '</b></div>'));
      const refresh = el('<button class="btn secondary block" id="rf">تحديث الرمز</button>');
      refresh.addEventListener('click', load);
      body.appendChild(refresh);
    }
    load();
  }

  /* ---------- الملف الشخصي ---------- */
  function screenProfile() {
    const node = el(
      '<div class="screen" style="padding:0">' +
      '<div class="topbar"><button class="back" id="back">→</button><h2>ملفي الشخصي</h2></div>' +
      '<div class="pagepad" id="body"><div class="loading-full" style="padding:30px 0"><div class="spin"></div></div></div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => go('#/'));
    render(node);
    const body = node.querySelector('#body');
    Api.me().then(r => {
      body.innerHTML = '';
      if (!r.ok || !r.data) { body.appendChild(el('<div class="empty"><div class="ico">⚠️</div>' + (r.message || 'تعذّر تحميل الملف') + '</div>')); return; }
      const d = r.data; Api.saveProfile(d);
      const avatar = d.avatar ? ('<img class="pf-av" src="' + d.avatar + '" alt="" />') : '<div class="pf-av pf-ph">' + ((d.first_name || '؟')[0]) + '</div>';
      body.appendChild(el('<div class="pf-head">' + avatar + '<div class="pf-name">' + (d.full_name || ((d.first_name || '') + ' ' + (d.last_name || ''))) + '</div>' + (d.user_type_label ? '<div class="pf-sub">' + d.user_type_label + '</div>' : '') + '</div>'));
      const rows = [
        ['كود العضو', d.user_code],
        ['رقم الهاتف', d.phone_number],
        ['الجنس', d.gender_label],
        ['الحالة', d.marital_status_label],
        ['العنوان', d.address],
      ].filter(x => x[1]);
      const tbl = el('<div class="pf-tbl"></div>');
      rows.forEach(([k, v]) => tbl.appendChild(el('<div class="pf-row"><span class="pf-k">' + k + '</span><span class="pf-v" dir="auto">' + v + '</span></div>')));
      body.appendChild(tbl);
      const lo = el('<button class="btn secondary block mt" id="logout">تسجيل الخروج</button>');
      lo.addEventListener('click', async () => { try { await Api.logout(); } catch (e) {} Api.clearTokens(); try { sessionStorage.removeItem('dw_phone'); } catch (e) {} go('#/login'); });
      body.appendChild(lo);
    });
  }

  /* ---------- الموجّه ---------- */
  function route() {
    const h = location.hash || '#/';
    const authed = Api.isLoggedIn();
    if (!authed && h !== '#/login' && h !== '#/otp') { go('#/login'); return; }
    switch (h) {
      case '#/login': screenLogin(); break;
      case '#/otp': screenOtp(); break;
      case '#/': authed ? screenHome() : screenLogin(); break;
      case '#/study-zone': screenStudyZone(); break;
      case '#/events': screenEvents(); break;
      case '#/bookings': screenBookings(); break;
      case '#/qr': screenQr(); break;
      case '#/profile': screenProfile(); break;
      default: authed ? screenHome() : screenLogin();
    }
  }

  window.addEventListener('hashchange', route);
  window.addEventListener('DOMContentLoaded', route);
  if (document.readyState !== 'loading') route();

  // تسجيل Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  window.__dw = { toast, go, Api };
})();
