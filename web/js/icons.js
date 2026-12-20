/* Domains Web — نظام أيقونات SVG خطّية متّسقة (24×24، currentColor).
   الاستخدام: Icon('home') أو Icon('home','big'). */
(function (global) {
  'use strict';
  var P = {
    home: '<path d="M3 9.6 12 3l9 6.6V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    'calendar-event': '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><circle cx="12" cy="15" r="1.6" fill="currentColor" stroke="none"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><path d="M14 14h3v3h-3zM20 14v4M14 20h4v1"/>',
    settings: '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.2 8-6.2S20 17 20 21"/>',
    bell: '<path d="M18 8.5a6 6 0 0 0-12 0c0 6-2.5 7.5-2.5 7.5h17S18 14.5 18 8.5"/><path d="M13.7 20a2 2 0 0 1-3.4 0"/>',
    book: '<path d="M2.5 4.5H8a3 3 0 0 1 4 1.6A3 3 0 0 1 16 4.5h5.5v13H16a3 3 0 0 0-4 1.6 3 3 0 0 0-4-1.6H2.5z"/><path d="M12 6.1v12.9"/>',
    token: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.6"/>',
    graduation: '<path d="M2 9l10-4.6L22 9l-10 4.6z"/><path d="M6 10.6V16c0 1.4 2.7 2.6 6 2.6s6-1.2 6-2.6v-5.4"/><path d="M22 9v5"/>',
    briefcase: '<rect x="2.5" y="7.5" width="19" height="13" rx="2.2"/><path d="M8.5 7.5V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.5M2.5 13h19"/>',
    heart: '<path d="M12 20.5s-6.6-4.2-9-8.4A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 9 5.5c-2.4 4.2-9 8.4-9 8.4z"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    swap: '<path d="M17 2.5l3.5 3.5L17 9.5"/><path d="M3.5 10.5V9a3.5 3.5 0 0 1 3.5-3.5h13.5M7 21.5l-3.5-3.5L7 14.5"/><path d="M20.5 13v1.5A3.5 3.5 0 0 1 17 18H3.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    file: '<path d="M14 3v5h5"/><path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M8.5 13h7M8.5 17h7"/>',
    phone: '<path d="M5 3.5h3l2 5-2.2 1.1a12.5 12.5 0 0 0 5.6 5.6L16.5 14l5 2v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 3 5.7 2 2 0 0 1 5 3.5z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.2"/><path d="M3.5 7l8.5 5.5L20.5 7"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.2l3.2 1.9"/>',
    receipt: '<path d="M5 3.5v17l2-1 2 1 2-1 2 1 2-1 2 1v-17l-2 1-2-1-2 1-2-1-2 1z"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4"/>',
    ticket: '<path d="M4 7.5h16a1 1 0 0 1 1 1V11a2 2 0 0 0 0 2v2.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V13a2 2 0 0 0 0-2V8.5a1 1 0 0 1 1-1z"/><path d="M12 8v8" stroke-dasharray="1.5 2"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.2l2.8 2.8L16 9"/>',
    alert: '<path d="M12 3.5 21 19.5H3z"/><path d="M12 10v4.5M12 17h.01"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    moon: '<path d="M21 13A8 8 0 1 1 11 3a6.2 6.2 0 0 0 10 10z"/>',
    pause: '<rect x="6.5" y="5" width="3.5" height="14" rx="1.2"/><rect x="14" y="5" width="3.5" height="14" rx="1.2"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6 18.4 18.4"/>',
    wifi: '<path d="M4.5 11.5a11 11 0 0 1 15 0M8 15a6 6 0 0 1 8 0M12 18.5h.01"/>',
    coffee: '<path d="M4 8.5h13v4a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M17 9.5h2a2 2 0 0 1 0 4h-2M4 20.5h13"/>',
    list: '<path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12M3.5 6.5h.01M3.5 12h.01M3.5 17.5h.01"/>',
    award: '<circle cx="12" cy="9" r="5.5"/><path d="M8.6 13.5 7.3 20.5l4.7-2.7 4.7 2.7-1.3-7"/>',
    gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5V20.5h14v-8M12 8.5v12"/><path d="M12 8.5S10.4 4 8 4.8 9.3 8.5 12 8.5zM12 8.5s1.6-4.5 4-3.7S14.7 8.5 12 8.5z"/>',
    plus: '<path d="M12 5.5v13M5.5 12h13"/>',
    x: '<path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5"/>',
    refresh: '<path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1L20.5 7.5"/><path d="M20.5 3.5v4h-4"/>',
    back: '<path d="M4.5 12h15M12.5 6l6.5 6-6.5 6"/>',
    chevron: '<path d="M14.5 6.5 9 12l5.5 5.5"/>',
    pin: '<path d="M12 21s-6-5-6-10a6 6 0 0 1 12 0c0 5-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/>',
    building: '<path d="M3 21h18M5 21V7.5L12 3.5l7 4V21M9.5 9.5h.01M14.5 9.5h.01M9.5 13h.01M14.5 13h.01M10 21v-3.5h4V21"/>',
    hourglass: '<path d="M6 2.5h12M6 21.5h12M6.5 2.5c0 4.5 3 6.5 5.5 9.5M17.5 2.5c0 4.5-3 6.5-5.5 9.5M6.5 21.5c0-4.5 3-6.5 5.5-9.5M17.5 21.5c0-4.5-3-6.5-5.5-9.5"/>',
    users: '<circle cx="9" cy="8" r="3.8"/><path d="M2.5 21c0-3.8 3-5.8 6.5-5.8s6.5 2 6.5 5.8"/><path d="M16.5 4.3a3.8 3.8 0 0 1 0 7.4M21.5 21c0-3-1.8-4.8-4.5-5.4"/>',
    play: '<path d="M7.5 4.5 19 12 7.5 19.5z"/>',
    trash: '<path d="M4 7h16M9.5 7V5.2a1.2 1.2 0 0 1 1.2-1.2h2.6a1.2 1.2 0 0 1 1.2 1.2V7M6.5 7l1 12.2a1.2 1.2 0 0 0 1.2 1.1h6.6a1.2 1.2 0 0 0 1.2-1.1L18.5 7"/>',
    logout: '<path d="M9.5 21H5.5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 16.5l4.5-4.5L16 7.5M20.5 12h-11"/>',
    shield: '<path d="M12 3 20 6v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>',
    android: '<path d="M5 11a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 17z"/><path d="M9 10V8.5a3 3 0 0 1 6 0V10M3.5 12.5v3.5M20.5 12.5v3.5M9.5 18.5v2.5M14.5 18.5v2.5M8.5 7l-1.3-1.8M15.5 7l1.3-1.8"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
    share: '<path d="M12 15.5V3.5M8 7l4-4 4 4"/><path d="M5.5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-6.5"/>',
    wave: '<path d="M12 11V5.5a1.5 1.5 0 0 1 3 0V11M15 10V4.5a1.5 1.5 0 0 1 3 0V13a7 7 0 0 1-7 7 7 7 0 0 1-5-2l-3.2-3.4a1.6 1.6 0 0 1 2.3-2.2L9 14V6a1.5 1.5 0 0 1 3 0"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
    'arrow-left-right': '<path d="M8 4 4 8l4 4M4 8h16M16 20l4-4-4-4M20 16H4"/>',
    camera: '<path d="M3 8a2 2 0 0 1 2-2h2l1.5-2h7L19 6h0a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.4"/>',
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.5M12 19v2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M2.5 12H5M19 12h2.5M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"/>',
    scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M4 12h16"/>',
    star_fill: '<path d="M12 3.2l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.4l5.9-.9z" fill="currentColor" stroke="none"/>',
    megaphone: '<path d="M4 10v4a1 1 0 0 0 1 1h2l8 4V5L7 9H5a1 1 0 0 0-1 1z"/><path d="M15 9a3.5 3.5 0 0 1 0 6M8 15v3a1.5 1.5 0 0 0 3 0v-2"/>',
    newspaper: '<path d="M3 6a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v13a2 2 0 0 0 2-2V9h-2M4 19a1 1 0 0 0 1 1h12a2 2 0 0 0 2-2"/><path d="M7 8h7M7 12h7M7 16h4"/>',
    building2: '<path d="M3 21h18M6 21V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v16M14 9h3a2 2 0 0 1 2 2v10M9 7h.01M9 11h.01M9 15h.01"/>'
  };
  function Icon(name, cls) {
    var body = P[name] || P.info;
    return '<svg class="svgic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  }
  Icon.has = function (n) { return !!P[n]; };
  global.Icon = Icon;
})(window);
