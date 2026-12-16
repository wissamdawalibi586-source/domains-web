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
      '<div class="grid">' +
      '  <div class="card" data-nav="#/study-zone"><div class="ico">📚</div><h3>حجز منطقة الدراسة</h3></div>' +
      '  <div class="card" data-nav="#/events"><div class="ico">📅</div><h3>الفعاليات والورش</h3></div>' +
      '  <div class="card" data-nav="#/profile"><div class="ico">👤</div><h3>ملفي الشخصي</h3></div>' +
      '  <div class="card" data-nav="#/bookings"><div class="ico">🎟️</div><h3>حجوزاتي</h3></div>' +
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

  /* ---------- شاشة تشخيص مؤقتة: تعرض ردود الخادم الخام لبناء الحجز ---------- */
  function screenDebug() {
    const probes = [
      ['GET', 'profile/academic'],
      ['GET', 'academic/enums'],
      ['GET', 'study-zone/bookings/booking-rules'],
      ['GET', 'study-zone/bookings/availability'],
      ['GET', 'study-zone/bookings/timeline'],
      ['GET', 'study-zone/bookings'],
      ['GET', 'study-zone/token-transactions'],
      ['GET', 'study-zone/breaks'],
      ['GET', 'activity-events/enums'],
      ['GET', 'events'],
      ['GET', 'activity-events'],
      ['GET', 'workshops'],
    ];
    const node = el(
      '<div class="screen">' +
      '<div class="topbar"><button class="back" id="back">→</button><h2>تشخيص (مؤقت)</h2></div>' +
      '<p class="sub">صوّر هذه الصفحة وأرسلها، ثم سنحذفها. لا تحتوي بياناتك الحساسة.</p>' +
      '<div id="out"></div></div>'
    );
    node.querySelector('#back').addEventListener('click', () => go('#/'));
    render(node);
    const out = node.querySelector('#out');
    probes.forEach(async ([m, p]) => {
      const box = el('<div class="note" style="white-space:pre-wrap;word-break:break-word;direction:ltr;text-align:left;font-family:monospace;font-size:11px"></div>');
      box.textContent = m + ' ' + p + ' …';
      out.appendChild(box);
      const r = await Api.request(p, { method: m, auth: true });
      let body = '';
      try { body = JSON.stringify(r.data !== undefined ? r.data : r.raw); } catch (e) { body = String(r.message); }
      if (body && body.length > 600) body = body.slice(0, 600) + '…';
      box.textContent = '[' + r.status + '] ' + m + ' ' + p + '\n' + (r.message ? ('msg: ' + r.message + '\n') : '') + body;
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
      case '#/study-zone': screenStub('حجز منطقة الدراسة'); break;
      case '#/events': screenStub('الفعاليات والورش'); break;
      case '#/bookings': screenStub('حجوزاتي'); break;
      case '#/profile': screenStub('ملفي الشخصي'); break;
      case '#/debug': authed ? screenDebug() : screenLogin(); break;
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
