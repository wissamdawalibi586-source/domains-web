/* Domains Web — API client
 * يتصل مباشرة بخادم التطبيق نفسه. CORS مفتوح، فلا حاجة لخادم وسيط.
 */
(function (global) {
  'use strict';

  const BASE = 'https://system.domains-sy.com/api/mobile';
  const LS = {
    access: 'dw_access_token',
    refresh: 'dw_refresh_token',
    lang: 'dw_lang',
    profile: 'dw_profile',
  };

  function getLang() {
    try { return localStorage.getItem(LS.lang) || 'ar'; } catch (e) { return 'ar'; }
  }
  function setLang(l) { try { localStorage.setItem(LS.lang, l); } catch (e) {} }

  function getToken() {
    try { return localStorage.getItem(LS.access) || ''; } catch (e) { return ''; }
  }
  function setTokens(access, refresh) {
    try {
      if (access) localStorage.setItem(LS.access, access);
      if (refresh) localStorage.setItem(LS.refresh, refresh);
    } catch (e) {}
  }
  function clearTokens() {
    try {
      localStorage.removeItem(LS.access);
      localStorage.removeItem(LS.refresh);
      localStorage.removeItem(LS.profile);
    } catch (e) {}
  }
  function isLoggedIn() { return !!getToken(); }

  function saveProfile(p) {
    try { localStorage.setItem(LS.profile, JSON.stringify(p || {})); } catch (e) {}
  }
  function getProfile() {
    try { return JSON.parse(localStorage.getItem(LS.profile) || '{}'); } catch (e) { return {}; }
  }

  /* يوحّد رقم الهاتف السوري: 09xxxxxxxx -> يبقى كما هو افتراضياً.
     يقبل مسافات/شرطات، ويحذفها. يحوّل +963 أو 00963 إلى 0 محلي. */
  function normalizePhone(raw) {
    let p = (raw || '').trim().replace(/[\s\-()]/g, '');
    if (p.startsWith('+963')) p = '0' + p.slice(4);
    else if (p.startsWith('00963')) p = '0' + p.slice(5);
    else if (p.startsWith('963')) p = '0' + p.slice(3);
    return p;
  }

  /* الطلب الأساسي. يعيد {ok, status, data, message, errors, raw} */
  async function request(path, { method = 'GET', body = null, auth = false, lang, timeout = 20000 } = {}) {
    const isForm = (typeof FormData !== 'undefined') && (body instanceof FormData);
    const headers = { 'Accept': 'application/json', 'Accept-Language': lang || getLang() };
    if (body != null && !isForm) headers['Content-Type'] = 'application/json';
    if (auth) {
      const t = getToken();
      if (t) headers['Authorization'] = 'Bearer ' + t;
    }
    let res, json;
    const ctrl = ('AbortController' in global) ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeout) : null;
    try {
      res = await fetch(BASE + '/' + path.replace(/^\//, ''), {
        method,
        headers,
        body: body != null ? (isForm ? body : JSON.stringify(body)) : undefined,
        signal: ctrl ? ctrl.signal : undefined,
        cache: 'no-store',
      });
    } catch (e) {
      if (timer) clearTimeout(timer);
      const aborted = e && e.name === 'AbortError';
      return {
        ok: false,
        status: 0,
        networkError: true,
        timeout: aborted,
        message: aborted
          ? 'الخادم لا يستجيب. قد تحجب شبكتك الاتصال — جرّب شبكة أخرى (بيانات الجوّال بدل الواي‑فاي، أو العكس).'
          : 'تعذّر الاتصال بالخادم. تحقّق من الإنترنت.',
      };
    }
    if (timer) clearTimeout(timer);
    const text = await res.text();
    try { json = text ? JSON.parse(text) : {}; } catch (e) { json = { message: text }; }

    const out = {
      ok: res.ok && json.success !== false,
      status: res.status,
      data: json.data,
      message: json.message || (json.error && json.error.message) || '',
      errors: json.errors || (json.error && json.error.details) || null,
      errorCode: json.error && json.error.error_code,
      raw: json,
    };
    // انتهاء الجلسة (دخول من جهاز آخر / توكِن غير صالح)
    if (auth && getToken() && res.status === 401 && typeof onUnauthorized === 'function') {
      try { onUnauthorized(out); } catch (e) {}
    }
    return out;
  }

  let onUnauthorized = null;

  const CATALOG = {
    workshops: { path: 'activities', mine: 'enrollments' },
    events: { path: 'activity-events', mine: 'activity-event-enrollments' },
    projects: { path: 'activity-projects' },
    volunteers: { path: 'activity-volunteers', mine: 'activity-volunteer-enrollments' },
  };
  // القائمة قد تأتي مباشرةً أو داخل مفتاح (activities / data / items …)
  function catalogItems(d) {
    if (Array.isArray(d)) return d.slice();
    if (!d || typeof d !== 'object') return [];
    const known = ['activities', 'workshops', 'events', 'activity_events', 'projects', 'activity_projects', 'volunteers', 'activity_volunteers', 'items', 'data'];
    for (const k of known) {
      if (Array.isArray(d[k])) return d[k].slice();
      if (d[k] && Array.isArray(d[k].data)) return d[k].data.slice();
    }
    return [];
  }
  function catalogLastPage(r) {
    const d = r.data || {}, raw = r.raw || {};
    const m = [d.pagination, d.meta, d, raw.meta, raw.pagination, d.activities].find(x => x && x.last_page);
    return m ? Number(m.last_page) || 1 : 1;
  }

  const Api = {
    BASE,
    LS,
    getLang, setLang,
    getToken, setTokens, clearTokens, isLoggedIn,
    saveProfile, getProfile,
    normalizePhone,
    request,
    setUnauthorizedHandler: (fn) => { onUnauthorized = fn; },

    /* ---------- بيانات عامة (بدون توثيق) ---------- */
    governorates: () => request('locations/governorates'),
    areas: (govId) => request('locations/areas' + (govId ? ('?governorate_id=' + encodeURIComponent(govId)) : '')),
    workFields: () => request('work/fields'),
    workTypes: () => request('work/types'),

    /* ---------- المصادقة (هاتف أو بريد) ---------- */
    _idBody: (identifier, channel) => (channel === 'email'
      ? { email: (identifier || '').trim(), channel: 'email' }
      : { phone_number: normalizePhone(identifier), channel: 'phone' }),
    // يرسل رمز تحقق (للتسجيل والدخول معاً)
    sendCode: (identifier, channel) => request('auth/register-phone-number', {
      method: 'POST', body: Api._idBody(identifier, channel || 'phone'),
    }),
    // إعادة إرسال الرمز
    resendCode: (identifier, channel) => request('auth/resend-code-for-user', {
      method: 'POST', body: Api._idBody(identifier, channel || 'phone'),
    }),
    // يؤكّد الرمز ويعيد التوكِن. ملاحظة: الطريقة PUT.
    verifyCode: (identifier, code, channel) => request('auth/verify-code', {
      method: 'PUT', body: Object.assign(Api._idBody(identifier, channel || 'phone'), { code: String(code) }),
    }),
    logout: () => request('auth/logout', { method: 'POST', auth: true }),

    /* ---------- بيانات المستخدم (بتوثيق) ---------- */
    me: () => request('profile/academic', { auth: true }),
    academicEnums: () => request('academic/enums', { auth: true }),
    updateProfile: (body) => request('profile/academic', { method: 'PUT', auth: true, body }),
    // حفظ الملف مع صورة أو وثائق. الملفات لا تُقرأ في طلب PUT، لذلك يُرسَل POST مع _method=PUT كما في التطبيق الأصلي
    saveProfileForm: (body, { avatar, documents = [], kept = [] } = {}) => {
      if (!avatar && !documents.length) return Api.updateProfile(body);
      const fd = new FormData();
      fd.set('_method', 'PUT');
      Object.keys(body).forEach(k => { const v = body[k]; if (v !== null && v !== undefined) fd.set(k, v === true ? '1' : v === false ? '0' : v); });
      if (avatar) fd.set('avatar', avatar);
      documents.forEach(f => fd.append('verification_documents[]', f));
      kept.forEach(id => fd.append('kept_document_ids[]', id));
      return request('profile/academic', { method: 'POST', auth: true, body: fd, timeout: 120000 });
    },

    /* ---------- البريد الإلكتروني ---------- */
    setEmail: (email) => request('profile/email', { method: 'PUT', auth: true, body: { email: (email || '').trim() } }),
    sendEmailCode: () => request('profile/email/send-verification', { method: 'POST', auth: true }),
    verifyEmail: (code) => request('profile/email/verify', { method: 'POST', auth: true, body: { code: String(code) } }),

    /* ---------- تغيير نوع الحساب ---------- */
    convertibleTypes: () => request('profile/academic/convertible-types', { auth: true }),

    /* ---------- سجل الإنجازات (الشارات/الشهادات) ---------- */
    achievements: () => request('achievements-record', { auth: true }),

    /* ---------- منطقة الدراسة ---------- */
    szTimeline: (date) => request('study-zone/bookings/timeline' + (date ? ('?date=' + encodeURIComponent(date)) : ''), { auth: true }),
    szAvailability: () => request('study-zone/bookings/availability', { auth: true }),
    szTokens: () => request('study-zone/token-transactions', { auth: true }),
    szMyBookings: () => request('study-zone/bookings', { auth: true }),
    szBook: (startsAt, endsAt, acceptedTerms) => request('study-zone/bookings', { method: 'POST', auth: true, body: Object.assign({ starts_at: startsAt, ends_at: endsAt }, acceptedTerms ? { accepted_terms: true, agree_terms: true, terms_accepted: true } : {}) }),
    szCancel: (id) => request('study-zone/bookings/' + id, { method: 'DELETE', auth: true }),
    // تعديل حجز قائم (تغيير وقت البدء/الانتهاء). المسار في التطبيق: study-zone/booking/edit
    szEditBooking: (id, startsAt, endsAt) => request('study-zone/bookings/' + id, { method: 'PUT', auth: true, body: { starts_at: startsAt, ends_at: endsAt } }),
    szRules: (libraryId) => request('study-zone/bookings/booking-rules/' + (libraryId || 1), { auth: true }),
    // الاستراحة: طلب ثم مسح رمز الخروج عند الاستقبال؛ والحذف يلغي الطلب
    breakStart: () => request('study-zone/breaks', { method: 'POST', auth: true, body: {} }),
    breakCancel: (id) => request('study-zone/breaks/' + id, { method: 'DELETE', auth: true }),
    // الرئيسية: أقسام بمفاتيح (الأخبار، حالة المكتبة، الإشعارات، الرصيد…)
    homepage: async () => {
      const r = await request('homepage', { auth: true });
      const sections = {};
      ((r.ok && r.data && r.data.sections) || []).forEach(x => { sections[x.key] = x.data; });
      r.sections = sections;
      return r;
    },
    szQrCode: () => request('study-zone/qr-code', { auth: true }),
    // كل محتوى الصفحات الثابتة في استدعاء واحد: {organization, application, legal, user}
    settings: () => request('settings', { auth: true }),
    // شروط منطقة الدراسة من الإعدادات الموحّدة (legal.study_zone_terms_of_service)
    szTermsText: async () => { const r = await request('settings', { auth: true }); const L = (r.ok && r.data && r.data.legal) || {}; return { ok: !!L.study_zone_terms_of_service, data: L.study_zone_terms_of_service || '' }; },
    bookingTermsText: () => Promise.resolve({ ok: false, data: '' }),
    // تسجيل الموافقة: إعادة حفظ الملف كاملًا مع حقول الموافقة (الطريقة المؤكَّدة التي تُسقِط البوّابة)
    acceptTerms: async () => {
      const me = await request('profile/academic', { auth: true });
      const d = (me.ok && me.data) || {};
      const body = {};
      Object.keys(d).forEach(k => { if (d[k] === null || typeof d[k] !== 'object') body[k] = d[k]; });
      ['id', 'user_code', 'avatar', 'full_name', 'gender_label', 'user_type_label', 'marital_status_label',
        'nationality', 'created_at', 'updated_at',
        'longitude', 'latitude', 'is_active', 'status', 'points'].forEach(k => delete body[k]);
      // التطبيق الأصلي يسجّل القبول بضبط الحقلين بتاريخ اليوم (يظهران على الخادم بلا ساعة)
      const x = new Date(); const p2 = n => String(n).padStart(2, '0');
      const today = x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate());
      Object.assign(body, {
        terms_accepted_at: today, study_zone_terms_accepted_at: today,
        accepted_terms: true, agree_terms: true, terms_accepted: true, accepted_general_terms: true, consent: true,
      });
      const r = await request('profile/academic', { method: 'PUT', auth: true, body });
      if (!r.ok) return r;
      // تحقّق فعلي: هل سجّل الخادم القبول؟
      const after = await request('profile/academic', { auth: true });
      const a = (after.ok && after.data) || {};
      r.termsRecorded = !!(a.terms_accepted_at && a.study_zone_terms_accepted_at);
      return r;
    },

    /* ---------- الفعاليات والأنشطة ---------- */
    // تسجيلاتي من الأقسام الثلاثة، وكل تسجيل يحمل قسمه (kind) ونشاطه (activity)
    myEnrollments: async () => {
      const kinds = Object.keys(CATALOG).filter(k => CATALOG[k].mine);
      const rs = await Promise.all(kinds.map(k => request(CATALOG[k].mine, { auth: true })));
      if (!rs[0].ok) return rs[0];
      const enrollments = [], stats = { attended_hours: 0, attended_activities_count: 0 };
      rs.forEach((r, i) => {
        if (!r.ok || !r.data) return;
        (r.data.enrollments || []).forEach(en => enrollments.push(Object.assign({}, en, {
          kind: kinds[i], activity: en.activity || en.activity_event || en.activity_volunteer || en.event || {},
        })));
        const st = r.data.stats || {};
        Object.keys(stats).forEach(k => { stats[k] += Number(st[k]) || 0; });
      });
      return Object.assign({}, rs[0], { data: { enrollments, stats } });
    },
    // الأقسام الأربعة كما في التطبيق الأصلي: لكل قسم مصدر مستقل على الخادم
    // (الورشات التدريبية = activities، وليست activity-events)
    catalogList: async (kind) => {
      const path = CATALOG[kind].path;
      const first = await request(path, { auth: true });
      if (!first.ok) return first;
      const items = catalogItems(first.data);
      const last = catalogLastPage(first);
      for (let p = 2; p <= Math.min(last, 15); p++) {
        const r = await request(path + '?page=' + p, { auth: true });
        if (!r.ok) break;
        items.push(...catalogItems(r.data));
      }
      const seen = new Set();
      first.items = items.filter(x => { if (!x || x.id == null) return !!x; if (seen.has(x.id)) return false; seen.add(x.id); return true; });
      return first;
    },
    catalogDetails: (kind, id) => request(CATALOG[kind].path + '/' + encodeURIComponent(id), { auth: true }),
    catalogEnroll: (kind, id) => request(CATALOG[kind].path + '/' + encodeURIComponent(id) + '/enroll', { method: 'POST', auth: true, body: {} }),
    mySessions: () => request('activities/my-sessions', { auth: true }),
    myTrainings: () => request('activities/my-trainings', { auth: true }),
    sessionQr: () => request('activities/my-sessions/qr-code', { auth: true }),
    // ---------- الميزة 4: مسح الحضور ----------
    attendanceScan: (code) => request('activities/attendance/scan', { method: 'POST', auth: true, body: { code: code } }),
    // ---------- الميزة 6: الشكاوى ----------
    // اسمها على الخادم «tickets»
    tickets: () => request('tickets', { auth: true }),
    ticketTypes: () => request('tickets/types', { auth: true }),
    supportEnums: () => request('support/enums', { auth: true }),
    newTicket: (body) => request('tickets', { method: 'POST', auth: true, body }),
    // ---------- الأخبار ----------
    news: () => request('news', { auth: true }),
    // لا يوجد مسار لخبر منفرد على الخادم: محتوى الخبر يأتي كاملًا مع القائمة
    newsDetails: async (id) => {
      const same = n => n && String(n.id) === String(id);
      const home = await Api.homepage();
      const hit = (((home.sections || {})['news.latest'] || {}).news || []).find(same);
      if (hit) return { ok: true, data: hit };
      let last = 1, r = home;
      for (let p = 1; p <= Math.min(last, 10); p++) {
        r = await request('news' + (p > 1 ? '?page=' + p : ''), { auth: true });
        if (!r.ok) return r;
        const d = r.data || {};
        const found = (Array.isArray(d) ? d : [].concat(d.news && d.news.data || d.news || d.data || [])).find(same);
        if (found) return { ok: true, data: found };
        last = catalogLastPage(r);
      }
      return { ok: false, message: 'لم يعد هذا الخبر متاحًا.' };
    },

    /* ---------- enums التسجيل ---------- */
    nationalities: () => request('locations/nationalities').then(r => r.ok ? r : request('nationalities')),
    certificateTypes: () => request('certificate-types', { auth: true }).then(r => r.ok ? r : request('certificate-syllabuses', { auth: true })),
    syllabusTypes: (certId) => request('syllabus-types' + (certId ? ('?certificate_type_id=' + certId) : ''), { auth: true }),
    maxMark: (certId, sylId) => request('certificate-syllabuses/max-mark?certificate_type_id=' + (certId || '') + '&syllabus_type_id=' + (sylId || ''), { auth: true }),
    universities: () => request('universities', { auth: true }),
    faculties: (uniId) => request('faculties' + (uniId ? ('?university_id=' + uniId) : ''), { auth: true }),
    facMajors: (facId) => request('faculties/' + facId + '/majors', { auth: true }).then(r => r.ok ? r : request('majors?faculty_id=' + facId, { auth: true })),

    /* ---------- إكمال الملف / الإشعارات / الإعدادات ---------- */
    registerAcademic: (body) => request('auth/register-academic', { method: 'POST', auth: true, body, timeout: body instanceof FormData ? 120000 : 20000 }),
    notifications: () => request('notifications', { auth: true }),
    notificationRead: (id) => request('notifications/' + encodeURIComponent(id) + '/read', { method: 'POST', auth: true }),
    notificationsReadAll: () => request('notifications/mark-all-read', { method: 'POST', auth: true }),
    deleteAccount: () => request('auth/delete-account', { method: 'DELETE', auth: true }),
  };

  global.Api = Api;
})(window);
