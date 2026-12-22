/* Spokane Resource Bridge — on-device directory. No analytics, no accounts. */
(function () {
  const EMAIL = 'spokanerenewalresources@gmail.com';
  const WEB_URL = 'https://1224etrent.github.io/spokane-resource-bridge/';
  const TOUR_KEY = 'srb-tour-complete';
  const SOBER_KEY = 'srb-sober-start';
  const FAV_KEY = 'srb-favorites';
  const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAY_WORD = 'sunday|monday|tuesday|wednesday|thursday|friday|saturday|thurs|thur|tues|mon|wed|fri|sat|sun|thu|tue';

  const state = {
    data: null,
    error: '',
    query: '',
    category: 'all',
    filters: { lowBarrier: false, allDay: false, families: false, weekends: false },
    mealDay: new Date().getDay(),
    tourOpen: false,
    tourStep: 0,
    returnTo: '#/directory',
    scrollTo: '',
    favorites: []
  };

  const TOUR = [
    {
      title: 'This app is free and private',
      body: 'Spokane Resource Bridge is a directory of local help. It stays on your device. There is no account, and we do not track what you open.'
    },
    {
      title: 'Help is at the top',
      body: 'Call or text 988 any time. If someone is in immediate danger, call 911. Those buttons are always at the top of the screen.'
    },
    {
      title: 'Search, filter, or check meals',
      body: 'Search or filter the directory to find what you need. Meals Today groups meal listings by the days listed in their hours. Call ahead to confirm a site is open.'
    },
    {
      title: 'Guides, and your home screen',
      body: 'Help Guides & Info covers Apple Health, IDs, food stamps, and more. To keep this on an iPhone, open it in Safari, tap Share, then Add to Home Screen.'
    }
  ];

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function storageGet(key) {
    try { return localStorage.getItem(key); } catch (error) { return null; }
  }

  function storageSet(key, value) {
    try { localStorage.setItem(key, value); return true; } catch (error) { return false; }
  }

  function storageRemove(key) {
    try { localStorage.removeItem(key); } catch (error) { /* private mode */ }
  }

  function parseFavoriteIds(raw) {
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const ids = [];
      parsed.forEach(function (id) {
        const value = String(id || '').trim();
        if (value && ids.indexOf(value) === -1) ids.push(value);
      });
      return ids;
    } catch (error) {
      return [];
    }
  }

  function loadFavorites() {
    state.favorites = parseFavoriteIds(storageGet(FAV_KEY));
  }

  function saveFavorites(ids) {
    state.favorites = ids.slice();
    if (!ids.length) storageRemove(FAV_KEY);
    else storageSet(FAV_KEY, JSON.stringify(ids));
  }

  function isFavorite(id) {
    return state.favorites.indexOf(id) !== -1;
  }

  function favoriteOrgs() {
    return sortedOrgs(state.favorites.map(orgById).filter(Boolean));
  }

  function favButton(org) {
    if (!org || !org.id) return '';
    const on = isFavorite(org.id);
    const label = (on ? 'Remove ' : 'Save ') + org.name + (on ? ' from Favorites' : ' to Favorites');
    return '<button type="button" class="fav-btn" data-action="toggle-fav" data-id="' + esc(org.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc(label) + '"><span aria-hidden="true">' + (on ? '★' : '☆') + '</span></button>';
  }

  function toggleFavorite(id) {
    const org = orgById(id);
    if (!org) return;
    const ids = state.favorites.slice();
    const index = ids.indexOf(id);
    if (index === -1) {
      ids.push(id);
      announce(org.name + ' saved to Favorites on this device.');
    } else {
      ids.splice(index, 1);
      announce(org.name + ' removed from Favorites.');
    }
    saveFavorites(ids);
    render();
  }

  function announce(message) {
    const el = document.getElementById('live');
    if (!el) return;
    el.textContent = '';
    window.setTimeout(function () { el.textContent = message; }, 30);
  }

  function formatDate(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    if (!match) return '';
    const date = new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]));
    return new Intl.DateTimeFormat('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
    }).format(date);
  }

  function todayISO() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return now.getFullYear() + '-' + month + '-' + day;
  }

  function soberCount(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!match) return null;
    const start = new Date(+match[1], +match[2] - 1, +match[3]);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.round((today - start) / 86400000);
    if (diff < 0) return null;
    return diff + 1;
  }

  function safeHttp(url) {
    const text = String(url || '').trim();
    if (!/^https?:\/\//i.test(text)) return '';
    try {
      const parsed = new URL(text);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.href;
    } catch (error) { /* ignore */ }
    return '';
  }

  function safeEmail(value) {
    const email = String(value || '').trim();
    if (!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) return '';
    return email;
  }

  function telHref(phone) {
    const raw = String(phone || '').trim();
    if (!raw || /^n\/?a\b/i.test(raw)) return '';
    const match = raw.match(/\+?\d[\d\s().-]{1,}\d|\b\d{3}\b/);
    if (!match) return '';
    const digits = match[0].replace(/\D/g, '');
    if (digits.length < 3 || digits.length > 15) return '';
    return 'tel:' + digits;
  }

  function safeColor(value) {
    return /^#[0-9a-fA-F]{6}$/.test(value || '') ? value : '#14532d';
  }

  function explainAcronyms(text) {
    if (!text) return '';
    const rules = [
      ['MOUD', 'MOUD (medication for opioid use)'],
      ['SSDI', 'SSDI (Social Security disability insurance)'],
      ['FQHC', 'FQHC (community health center)'],
      ['LIHEAP', 'LIHEAP (heating bill help)'],
      ['TANF', 'TANF (cash assistance for families)'],
      ['AREN', 'AREN (emergency cash help)'],
      ['ASAM', 'ASAM (a level-of-care scale)'],
      ['SOAR', 'SOAR (help applying for disability benefits)'],
      ['OTP', 'OTP (opioid treatment program)'],
      ['FCS', 'FCS (Foundational Community Supports)'],
      ['SUD', 'SUD (substance use disorder)'],
      ['MAT', 'MAT (medication-assisted treatment)'],
      ['DSHS', 'DSHS (Washington social services)'],
      ['SSI', 'SSI (Supplemental Security Income)'],
      ['HIV', 'HIV (human immunodeficiency virus)'],
      ['HCV', 'HCV (hepatitis C)'],
      ['DV', 'DV (domestic violence)'],
      ['Narcan', 'Narcan (naloxone)']
    ];
    return String(text).split(/(https?:\/\/\S+)/g).map(function (part, index) {
      if (index % 2 === 1) return part;
      return rules.reduce(function (out, rule) {
        const re = new RegExp('\\b' + rule[0] + '\\b(?!\\s*\\()', 'g');
        return out.replace(re, rule[1]);
      }, part);
    }).join('');
  }

  function insuranceList(org) {
    if (Array.isArray(org.insurance)) return org.insurance.filter(Boolean);
    if (typeof org.insurance === 'string' && org.insurance.trim()) return [org.insurance.trim()];
    return [];
  }

  function streetMatches(text) {
    if (!text) return [];
    const re = /\b\d{2,6}\s+(?:[NSEW]\.?\s+)?(?:\d{1,3}(?:st|nd|rd|th)\b|[A-Z][A-Za-z0-9.'-]*)(?:\s+[A-Z][A-Za-z0-9.'-]*){0,3}/g;
    return text.match(re) || [];
  }

  function addressPolicy(org) {
    const text = String(org.address || '').trim();
    const dv = org.category === 'dv' || (org.alsoIn || []).indexOf('dv') !== -1;
    if (dv || /confidential/i.test(text)) {
      return { mode: 'hidden', show: false, copy: false, directions: false, text: '' };
    }
    if (org.category === 'freephones') {
      return { mode: 'nogeo', show: Boolean(text), copy: false, directions: false, text: text };
    }
    const matches = streetMatches(text);
    if (matches.length >= 1) {
      const blocked = /call for location|call for locations|call for current|no permanent|upon intake|telehealth|p\.?o\.?\s*box|mailing address|\bmobile\b|street outreach|\bonline\b/i.test(text);
      return {
        mode: matches.length === 1 ? 'street' : 'multi',
        show: true,
        copy: true,
        directions: matches.length === 1 && !blocked,
        text: text
      };
    }
    return { mode: 'nogeo', show: Boolean(text), copy: false, directions: false, text: text };
  }

  function isLowBarrier(org) {
    const insurance = insuranceList(org).join(' ');
    const text = []
      .concat(org.tags || [], org.notes || '', org.services || '', insurance)
      .join(' ');
    return /low[\s-]?barrier/i.test(text);
  }

  function is24(org) {
    return /\b24\s*\/\s*7\b/i.test([].concat(org.tags || [], org.hours || '').join(' '));
  }

  function isFamilies(org) {
    const text = [org.name, org.notes || '', org.services || ''].concat(org.tags || []).join(' ');
    return /\b(children|kids|child care|childcare)\b|women\s*(?:&|and)\s*children|\bfamilies\b/i.test(text);
  }

  function openWeekends(hours) {
    const text = String(hours || '').toLowerCase().replace(/[–—]/g, '-');
    if (!text.trim()) return false;
    if (/no weekend|closed[^.]{0,40}weekend|not open[^.]{0,40}weekend/.test(text)) return false;
    if (/\b24\s*\/\s*7\b|\bevery day\b|\bopen daily\b|\bdaily\b|\b7 days\b/.test(text)) return true;
    return /\b(sat|sun|saturday|sunday)\b/.test(text);
  }

  function isWalkIn(org) {
    const text = [].concat(org.tags || [], org.hours || '', org.notes || '', org.services || '').join(' ');
    return /walk[\s-]?in|no appointment/i.test(text);
  }

  function isNoId(org) {
    const text = [].concat(org.tags || [], org.notes || '', org.services || '').join(' ');
    return /no id(?:entification)?(?:\s+(?:needed|required))?|without (?:an )?id|id not required/i.test(text);
  }

  function isFree(org) {
    if ((org.tags || []).some(function (tag) { return /^free$/i.test(tag) || /no cost/i.test(tag); })) return true;
    return insuranceList(org).some(function (item) { return /^free\b/i.test(item); });
  }

  function isSliding(org) {
    if ((org.tags || []).some(function (tag) { return /sliding/i.test(tag); })) return true;
    return insuranceList(org).some(function (item) { return /sliding/i.test(item); });
  }

  function forLovedOnes(org) {
    const text = [org.name, org.notes || '', org.services || ''].concat(org.tags || []).join(' ');
    return /family support|loved one|their families|friends and family|for families of/i.test(text);
  }

  function ageRanges(text) {
    const found = [];
    const re = /\bages?\s*(\d{1,2})\s*[–-]\s*(\d{1,2})\b/gi;
    let match;
    while ((match = re.exec(text))) {
      const start = +match[1];
      const end = +match[2];
      if (start < end && start <= 25 && end <= 30) found.push('Ages ' + start + '–' + end);
    }
    return found.filter(function (label, index) { return found.indexOf(label) === index; });
  }

  function youthBadges(org) {
    const fromTags = ageRanges((org.tags || []).join(' · '));
    if (fromTags.length) return fromTags.slice(0, 2);
    const rest = [org.notes || '', org.hours || '', org.services || ''].join(' · ');
    const found = ageRanges(rest);
    const under = rest.match(/\bunder\s+(\d{1,2})\b/i);
    if (under && +under[1] <= 25 && /youth|young|teen|child|lgbtq/i.test(rest)) found.push('Under ' + under[1]);
    return found.filter(function (label, index) { return found.indexOf(label) === index; }).slice(0, 2);
  }

  function badgesFor(org) {
    const badges = [];
    if (isFree(org)) badges.push(['Free', 'good']);
    if (isSliding(org)) badges.push(['Sliding scale', 'good']);
    if (isWalkIn(org)) badges.push(['Walk-in', 'warm']);
    if (isNoId(org)) badges.push(['No ID needed', 'warm']);
    if (forLovedOnes(org)) badges.push(['For family & loved ones', 'calm']);
    youthBadges(org).forEach(function (label) { badges.push([label, 'calm']); });
    if (isLowBarrier(org)) badges.push(['Low-barrier', '']);
    if (is24(org)) badges.push(['24/7', '']);
    return badges;
  }

  function badgeHtml(org) {
    const badges = badgesFor(org);
    if (!badges.length) return '';
    return '<p class="badges">' + badges.map(function (badge) {
      return '<span class="badge ' + badge[1] + '">' + esc(badge[0]) + '</span>';
    }).join('') + '</p>';
  }

  function dayIndex(word) {
    const value = String(word || '').toLowerCase();
    if (value.indexOf('sat') === 0) return 6;
    if (value.indexOf('sun') === 0) return 0;
    if (value.indexOf('mon') === 0) return 1;
    if (value.indexOf('tue') === 0) return 2;
    if (value.indexOf('wed') === 0) return 3;
    if (value.indexOf('thu') === 0) return 4;
    if (value.indexOf('fri') === 0) return 5;
    return -1;
  }

  function parseMealDays(hours) {
    const text = String(hours || '').toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
    const call = /call to confirm|select days|periodic|may vary|hours vary|check local|varies/.test(text);
    if (!text) return { days: [], call: true };
    if (/\b24\s*\/\s*7\b|\bevery day\b|\bopen daily\b|\bdaily\b|\b7 days\b|\beach day\b/.test(text) && !/no weekend/.test(text)) {
      return { days: [0, 1, 2, 3, 4, 5, 6], call: call };
    }
    const days = [];
    function add(day) {
      if (day >= 0 && days.indexOf(day) === -1) days.push(day);
    }
    const rangeRe = new RegExp('\\b(' + DAY_WORD + ')\\b\\s*(?:-|to)\\s*\\b(' + DAY_WORD + ')\\b', 'g');
    let match;
    while ((match = rangeRe.exec(text))) {
      const start = dayIndex(match[1]);
      const end = dayIndex(match[2]);
      if (start < 0 || end < 0) continue;
      if (start <= end) {
        for (let i = start; i <= end; i += 1) add(i);
      } else {
        for (let i = start; i <= 6; i += 1) add(i);
        for (let i = 0; i <= end; i += 1) add(i);
      }
    }
    const wordRe = new RegExp('\\b(' + DAY_WORD + ')\\b', 'g');
    while ((match = wordRe.exec(text))) add(dayIndex(match[1]));
    return { days: days, call: call || days.length === 0 };
  }

  function categoryById(id) {
    return (state.data.categories || []).filter(function (cat) { return cat.id === id; })[0] || null;
  }

  function categoryName(id) {
    const cat = categoryById(id);
    return cat ? cat.name : '';
  }

  function orgById(id) {
    return (state.data.organizations || []).filter(function (org) { return org.id === id; })[0] || null;
  }

  function haystack(org) {
    const policy = addressPolicy(org);
    const parts = [org.name, org.services, org.notes, org.hours, org.phone, categoryName(org.category)].concat(org.tags || []);
    if (policy.show) parts.push(policy.text);
    return parts.filter(Boolean).join(' ').toLowerCase();
  }

  function matches(org) {
    if (state.category !== 'all' && org.category !== state.category && (org.alsoIn || []).indexOf(state.category) === -1) return false;
    if (state.filters.lowBarrier && !isLowBarrier(org)) return false;
    if (state.filters.allDay && !is24(org)) return false;
    if (state.filters.families && !isFamilies(org)) return false;
    if (state.filters.weekends && !openWeekends(org.hours)) return false;
    const query = state.query.trim().toLowerCase();
    if (!query) return true;
    const hay = haystack(org);
    return query.split(/\s+/).every(function (token) { return hay.indexOf(token) !== -1; });
  }

  // Listing order: Compassionate Addiction Treatment first, then everyone else A–Z (case-insensitive).
  function isCatOrg(org) {
    if (!org) return false;
    return /^cat-/.test(String(org.id || '')) || /\bCAT Spokane\b|Compassionate Addiction Treatment/i.test(String(org.name || ''));
  }

  function compareOrgs(a, b) {
    const catA = isCatOrg(a);
    const catB = isCatOrg(b);
    if (catA !== catB) return catA ? -1 : 1;
    return String(a.name || '').localeCompare(String(b.name || ''), 'en', { sensitivity: 'base' });
  }

  function sortedOrgs(list) {
    return (list || []).slice().sort(compareOrgs);
  }

  function visibleOrgs() {
    return sortedOrgs((state.data.organizations || []).filter(matches));
  }

  function route() {
    const raw = (location.hash || '').replace(/^#/, '');
    const path = raw.charAt(0) === '/' ? raw : (raw ? '/' + raw : '/');
    const seg = path.split('/').filter(Boolean);
    if (!seg.length) return { name: 'home' };
    if (seg[0] === 'directory') return { name: 'directory' };
    if (seg[0] === 'meals') return { name: 'meals' };
    if (seg[0] === 'about') return { name: 'about' };
    if (seg[0] === 'guides' && seg[1]) return { name: 'guide', id: decodeURIComponent(seg[1]) };
    if (seg[0] === 'guides') return { name: 'guides' };
    if (seg[0] === 'org' && seg[1]) return { name: 'org', id: decodeURIComponent(seg[1]) };
    if (seg[0] === 'favorites') return { name: 'favorites' };
    if (seg[0] === 'meetings') return { name: 'meetings' };
    return { name: 'home' };
  }

  function go(hash) {
    if ((location.hash || '#/') === hash) {
      render();
      return;
    }
    location.hash = hash;
  }

  function mailHref(subject, body) {
    return 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  }

  function emailShown() {
    const at = EMAIL.indexOf('@');
    if (at < 0) return esc(EMAIL);
    return esc(EMAIL.slice(0, at)) + '<wbr>@' + esc(EMAIL.slice(at + 1));
  }

  function emailBlock() {
    return '<div class="email-fallback"><p>If email does not open, copy this address and write from your own email app. Nothing is sent until you send it.</p><p class="email-address">' + emailShown() + '</p><button type="button" class="btn" data-action="copy-email">Copy Email</button></div>';
  }

  function mailButton(label, subject, body, primary) {
    return '<a class="btn' + (primary ? ' primary' : '') + '" href="' + esc(mailHref(subject, body)) + '">' + esc(label) + '</a>';
  }

  function suggestBlock() {
    const suggestBody = [
      'Organization name:',
      '',
      'What they offer:',
      '',
      'Phone:',
      '',
      'Neighborhood or city (leave the street blank for domestic violence programs):',
      '',
      'Website:',
      '',
      'Anything else:',
      ''
    ].join('\n');
    const reportBody = [
      'Organization name:',
      '',
      'What looks wrong:',
      '',
      'Your name and a way to reach you are optional.',
      ''
    ].join('\n');
    const updateBody = [
      'Organization name:',
      '',
      'Information to add or update:',
      '',
      ''
    ].join('\n');
    const removalBody = [
      'Organization name:',
      '',
      'Reason/request:',
      '',
      'Your name and a way to reach you are optional.',
      ''
    ].join('\n');
    const buttons = [
      mailButton('Suggest a missing organization', 'Suggest a missing organization', suggestBody, true),
      mailButton('Report wrong info', 'Report wrong info', reportBody, false),
      mailButton('Add more info or update a listing', 'Add more info / update listing', updateBody, false),
      mailButton('Want your organization removed?', 'Request listing removal', removalBody, false)
    ].join('');
    return '<section class="panel feedback-panel"><h2>Suggest, report, or update a listing</h2><p>Choose one. Your email app opens a draft to ' + emailShown() + '. Nothing is sent until you send it. Do not include a street address for a domestic violence program.</p><div class="stack">' + buttons + '</div>' + emailBlock() + '</section>';
  }

  function searchForm() {
    return '<form class="search" id="search-form" role="search"><label for="q">Search organizations</label><div class="search-row"><input id="q" name="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Name or service" value="' + esc(state.query) + '"><button class="btn slim" type="submit">Search</button></div></form>';
  }

  function homeSearchForm() {
    return '<form class="search home-search" id="search-form" role="search"><label class="sr-only" for="q">Search organizations</label><input id="q" name="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Search" value="' + esc(state.query) + '"></form>';
  }

  function extLink(url, label) {
    const href = safeHttp(url);
    if (!href) return esc(label || '');
    return '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(label || href) + '</a>';
  }

  function orgLinkCard(id, blurb) {
    const org = orgById(id);
    if (!org) return '';
    return '<div class="guide-org">' + favButton(org) + '<a class="guide-org-link" href="#/org/' + esc(id) + '"><span class="kicker">' + esc(categoryName(org.category) || 'In the directory') + '</span><span class="name">' + esc(org.name) + '</span><span class="blurb fine">' + esc(blurb) + '</span></a></div>';
  }

  function homeView() {
    const updated = formatDate(state.data.updatedAt);
    return '<div data-view="home">' +
      '<div class="home-help" aria-label="Emergency and help lines">' +
      '<a class="help-btn help-988" href="tel:988">Call 988</a>' +
      '<a class="help-btn help-988" href="sms:988">Text 988</a>' +
      '<a class="help-btn help-911" href="tel:911"><strong>911</strong><span>Emergency</span></a>' +
      '<a class="help-btn help-211" href="tel:211"><strong>211</strong><span>Find help</span></a>' +
      '</div>' +
      '<h1>Spokane Resource Bridge</h1>' +
      '<p class="home-subtitle">Find a place to sleep, food, or treatment. Call ahead when you can.</p>' +
      (updated ? '<p class="home-updated">Directory updated ' + esc(updated) + '</p>' : '') +
      homeSearchForm() +
      '<div class="home-stack">' +
      '<button type="button" class="home-card" data-action="category" data-id="shelter"><strong>A place to sleep tonight</strong><span>Shelters</span></button>' +
      '<a class="home-card" href="#/meals"><strong>Food</strong><span>A meal today or a food bank</span></a>' +
      '<button type="button" class="home-card" data-action="category" data-id="sud"><strong>Detox or treatment</strong><span>Detox, treatment, residential</span></button>' +
      '<button type="button" class="home-card" data-action="category" data-id="mentalhealth"><strong>Mental health</strong><span>Counseling and crisis care</span></button>' +
      '</div>' +
      '<div class="home-outlines">' +
      '<a class="home-outline" href="#/directory" data-action="show-all">Resource Directory</a>' +
      '<a class="home-outline" href="#/guides">What Do I Need?</a>' +
      '</div>' +
      '<section class="shelterme-card"><h2>ShelterMe Spokane</h2><p>Live open-bed counts for Spokane shelters, including a low-barrier filter. Updated by ShelterMe, not by this app.</p><a class="btn primary shelterme-btn" href="https://sheltermespokane.org" target="_blank" rel="noopener noreferrer">Live bed counts</a></section>' +
      '<p class="home-links"><a href="#/meetings">AA, NA, and other meetings</a><a href="#/about">About and privacy</a></p>' +
      '<p class="home-disclaimer">Directory updated from the published file. This app does not guarantee the information is current.</p>' +
      '</div>';
  }

  function meetingsView() {
    const meetings = state.data.meetings || [];
    const items = meetings.map(function (meeting) {
      const url = safeHttp(meeting.url || '');
      const tel = telHref(meeting.phone || '');
      return '<li><strong>' + esc(meeting.name || '') + '</strong>' +
        (meeting.description ? '<p>' + esc(meeting.description) + '</p>' : '') +
        (url ? '<p>' + extLink(url, 'Meeting schedule') + '</p>' : '') +
        (tel ? '<p><a href="' + esc(tel) + '">' + esc(meeting.phone) + '</a></p>' : '') +
        (meeting.note ? '<p class="fine">' + esc(meeting.note) + '</p>' : '') +
        '</li>';
    }).join('') || '<li>Meeting links are not available right now.</li>';
    return '<div data-view="meetings"><a class="back" href="#/">Back to Home</a><h1>AA, NA, and other meetings</h1><p>Each link opens the group’s own website for current meeting schedules.</p><ul class="meetings">' + items + '</ul></div>';
  }

  function directoryView() {
    const list = visibleOrgs();
    const total = (state.data.organizations || []).length;
    const cats = (state.data.categories || []).filter(function (cat) { return cat.id !== 'crisis_resources'; });
    const options = '<option value="all">All categories</option>' + cats.map(function (cat) {
      return '<option value="' + esc(cat.id) + '"' + (state.category === cat.id ? ' selected' : '') + '>' + esc(cat.name) + '</option>';
    }).join('');
    const chips = [
      ['lowBarrier', 'Low-barrier'],
      ['allDay', '24/7'],
      ['families', 'Families with kids'],
      ['weekends', 'Open weekends']
    ].map(function (chip) {
      const on = state.filters[chip[0]];
      return '<button type="button" class="chip" data-action="filter" data-filter="' + chip[0] + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + chip[1] + '</button>';
    }).join('');
    const active = state.query || state.category !== 'all' || state.filters.lowBarrier || state.filters.allDay || state.filters.families || state.filters.weekends;
    const cards = list.map(cardHtml).join('') || '<p class="panel">No listings match. Clear a filter or try a different word.</p>';
    return '<div data-view="directory"><h1>Resource Directory</h1><a class="btn primary guide-entry" href="#/guides">Help Guides &amp; Info</a><p class="fine">Guides for Apple Health, ID, food stamps, Narcan, MAT, legal info, and family support. Available offline. No tracking.</p>' +
      pdfDownload() +
      searchForm() +
      '<label class="select-label" for="category">Category</label><select id="category">' + options + '</select>' +
      '<div class="filters"><div class="chips" role="group" aria-label="Filters">' + chips + '</div></div>' +
      (active ? '<p><button type="button" class="btn slim" data-action="clear-filters">Clear filters</button></p>' : '') +
      '<p id="results-count" data-count="' + list.length + '" tabindex="-1">Showing ' + list.length + ' of ' + total + '</p>' +
      cards + suggestBlock() + '</div>';
  }

  function categoryPill(org) {
    const name = categoryName(org.category);
    if (!name) return '';
    const cat = categoryById(org.category);
    const color = safeColor(cat && cat.color);
    return '<p class="cat-label"><span class="cat-pill" style="--cat:' + color + '"><span class="sr-only">Category: </span>' + esc(name) + '</span></p>';
  }

  function cardHtml(org) {
    const policy = addressPolicy(org);
    const tel = telHref(org.phone || '');
    const phone = tel ? '<p><a href="' + esc(tel) + '">' + esc(org.phone) + '</a></p>' : '';
    const where = policy.show ? '<p class="fine">' + esc(policy.text) + '</p>' : '';
    const services = org.services ? '<p class="clamp">' + esc(explainAcronyms(org.services)) + '</p>' : '';
    const hours = org.hours ? '<p class="fine">' + esc(org.hours) + '</p>' : '';
    return '<article class="card" data-org-id="' + esc(org.id) + '" data-address-mode="' + policy.mode + '"><div class="card-top">' + favButton(org) + categoryPill(org) + '</div><h2><a href="#/org/' + esc(org.id) + '">' + esc(org.name) + '</a></h2>' + badgeHtml(org) + services + hours + where + phone + '</article>';
  }

  function favoritesView() {
    const list = favoriteOrgs();
    const empty = '<p class="panel">Tap the star on any organization to save it here for quick access. Saved only on this device — never sent anywhere.</p>';
    const cards = list.map(cardHtml).join('') || empty;
    return '<div data-view="favorites"><h1>Favorites</h1><p class="lead">Saved only on this device. Never sent anywhere.</p>' +
      (list.length ? '<p id="results-count" data-count="' + list.length + '">' + list.length + (list.length === 1 ? ' saved listing' : ' saved listings') + '</p>' : '') +
      cards + '</div>';
  }

  function mealsView() {
    const meals = sortedOrgs((state.data.organizations || []).filter(function (org) { return org.category === 'meals'; }));
    const parsed = meals.map(function (org) { return { org: org, when: parseMealDays(org.hours) }; });
    const selected = state.mealDay;
    const pills = ['all'].concat(DAY_SHORT.map(function (_, index) { return String(index); }), ['call']).map(function (id) {
      const label = id === 'all' ? 'All' : (id === 'call' ? 'Call to confirm' : DAY_SHORT[+id]);
      const pressed = String(selected) === String(id);
      return '<button type="button" class="pill" data-action="meal-day" data-day="' + id + '" aria-pressed="' + (pressed ? 'true' : 'false') + '">' + label + '</button>';
    }).join('');
    const shown = parsed.filter(function (item) {
      if (selected === 'all') return true;
      if (selected === 'call') return item.when.call;
      return item.when.days.indexOf(+selected) !== -1;
    });
    const heading = selected === 'all'
      ? 'All meal listings'
      : (selected === 'call' ? 'Call to confirm the day' : 'Meals listed for ' + DAY_LONG[+selected]);
    const cards = shown.map(function (item) {
      const parts = ['Breakfast', 'Lunch', 'Dinner'].filter(function (part) {
        return new RegExp(part, 'i').test((item.org.services || '') + ' ' + (item.org.hours || ''));
      });
      const note = item.when.call ? '<p class="fine">Call to confirm the day and time.</p>' : '';
      return cardHtml(item.org).replace('</article>', (parts.length ? '<p class="badges">' + parts.map(function (part) {
        return '<span class="badge">' + part + '</span>';
      }).join('') + '</p>' : '') + note + '</article>');
    }).join('') || '<p class="panel">No meal listing mentions this day. Try All, or call 211 if you need food help.</p>';
    return '<div data-view="meals"><h1>Meals Today</h1><p class="lead">' + esc(heading) + '. Days are based on the hours listed in the directory, not a live check of who is open. Call before you go.</p><div class="pills" role="group" aria-label="Day of week">' + pills + '</div>' + cards + '</div>';
  }

  const GUIDE_LIST = [
    ['apple-health', 'How to Get Apple Health', 'Washington Medicaid, and local places that can help you start.'],
    ['replace-id', 'How to Replace an ID or Birth Certificate', 'Local offices that help with ID and vital records.'],
    ['snap', 'How to Apply for Food Stamps / SNAP', 'Basic Food in Washington, and who can help with the application.'],
    ['narcan', 'Where to Get Free Narcan', 'Local places that offer free Narcan. No medical advice.'],
    ['mat', 'Suboxone & Methadone (MAT) Overview', 'Local MAT providers in plain language. Not medical advice.'],
    ['rights', 'Official Rights & Legal Info', 'Legal aid and official help. Not legal advice.'],
    ['family', 'Guide for Family & Loved Ones', 'Support for people who care about someone using drugs or alcohol.']
  ];

  function guidesView() {
    const links = GUIDE_LIST.map(function (guide) {
      return '<a class="guide-link" href="#/guides/' + guide[0] + '"><strong>' + esc(guide[1]) + '</strong><span class="fine">' + esc(guide[2]) + '</span></a>';
    }).join('');
    return '<div data-view="guides"><h1>Help Guides &amp; Info</h1><p class="lead">Seven guides saved in this app. They work offline, collect no information, and do not give medical advice.</p>' + pdfDownload() + links + soberBlock() + '</div>';
  }

  function soberBlock() {
    const saved = storageGet(SOBER_KEY) || '';
    const count = soberCount(saved);
    const number = count == null
      ? '<p class="sober-count" id="sober-number">—</p><p>No start date on this device.</p>'
      : '<p class="sober-count" id="sober-number">' + count + '</p><p>' + (count === 1 ? 'day, counting the start date.' : 'days, counting the start date.') + ' Started ' + esc(formatDate(saved)) + '.</p>';
    return '<section class="tool-card" id="sober-days"><p class="kicker">On this device only</p><h2>Sober Days</h2><p>Optional. The start date is saved in this browser only. We never receive it. Clearing site data, or using another phone, removes it. This is not treatment and not medical advice.</p>' + number +
      '<label class="select-label" for="sober-date">Start date</label><input id="sober-date" type="date" value="' + esc(saved) + '" max="' + esc(todayISO()) + '"><div class="row-actions"><button type="button" class="btn primary" data-action="save-sober">Save on this device</button><button type="button" class="btn" data-action="clear-sober">Clear</button></div></section>';
  }

  function guideView(id) {
    const found = GUIDE_LIST.filter(function (guide) { return guide[0] === id; })[0];
    if (!found) {
      return '<div data-view="guide"><a class="back" href="#/guides">Back to guides</a><h1>Guide not found</h1><p><a href="#/guides">Return to Help Guides &amp; Info</a></p></div>';
    }
    const bodies = {
      'apple-health': appleHealth,
      'replace-id': idGuide,
      snap: snapGuide,
      narcan: narcanGuide,
      mat: matGuide,
      rights: rightsGuide,
      family: familyGuide
    };
    return '<div data-view="guide" data-guide="' + esc(id) + '"><a class="back" href="#/guides">Back to guides</a><h1>' + esc(found[1]) + '</h1>' + bodies[id]() + '</div>';
  }

  function guideCards(ids, blurbs) {
    const orgs = sortedOrgs(ids.map(orgById).filter(Boolean));
    return orgs.map(function (org) { return orgLinkCard(org.id, blurbs[org.id]); }).join('');
  }

  function appleHealth() {
    return '<p>Apple Health is Washington’s Medicaid program. It can help pay for doctor visits, mental health care, and treatment for substance use.</p><p>This page is general information. It is not an application. Nothing you read or tap here is sent to us.</p><h2>People in Spokane who can help you start</h2>' +
      guideCards(['cat-sud', 'hc1', 'fa4'], {
        'cat-sud': 'Compassionate Addiction Treatment can help you get Apple Health started. Tap for the phone number and hours.',
        hc1: 'CHAS Health sees people with Apple Health, other insurance, or no insurance. Ask them about sliding-scale fees.',
        fa4: 'DSHS (Washington social services) takes applications for Apple Health and other benefits.'
      }) +
      '<h2>Official places to apply or ask</h2><ul class="plain"><li>Call <a href="tel:18559234633">1-855-923-4633</a></li><li>Website: ' + extLink('https://www.wahealthplanfinder.org', 'wahealthplanfinder.org') + '</li></ul><p>Only a health plan or a state agency can say if you qualify. This app cannot.</p>';
  }

  function idGuide() {
    return '<p>Replacing an ID or a birth certificate usually means more than one office. You do not have to sort that out alone.</p><p>This list comes from the directory. It does not collect your documents or your name.</p><h2>Start here</h2>' +
      guideCards(['cat-sud', 'cat-housing'], {
        'cat-sud': 'Compassionate Addiction Treatment can help with an ID or a birth certificate if you sign up for services.',
        'cat-housing': 'Compassionate Addiction Treatment’s housing team helps unhoused people in Spokane County who sign up for services get an ID, a birth certificate, and a Social Security card.'
      }) +
      '<h2>Other local offices in the directory</h2>' +
      guideCards(['vd1', 'vd2', 'vd5', 'vd4', 'vd3'], {
        vd1: 'Spokane Resource Center brings several kinds of document help into one place.',
        vd2: 'The Spokane Regional Health District vital records office issues Washington birth certificates. Fees may be waived when a provider requests it.',
        vd5: 'Washington Department of Health handles fee-waived birth certificates. A provider sends the request; this is not a walk-in office.',
        vd4: 'Washington Department of Licensing issues state IDs and driver licenses. Visit dol.wa.gov to find the nearest office.',
        vd3: 'The Social Security Administration issues replacement Social Security cards. An appointment is required.'
      }) +
      '<p>Call before you go. Fees and rules change. This app cannot tell you which papers an office will ask for.</p>';
  }

  function snapGuide() {
    return '<p>Basic Food is Washington’s name for SNAP (food stamps). It helps a household buy groceries.</p><p>This page tells you where to apply. It is not the application, and it does not ask for your income.</p><h2>Where to apply or get help</h2>' +
      guideCards(['u4', 'u3', 'fa4', 'u5'], {
        u4: 'Washington Connection is the official online application for Basic Food and other benefits.',
        u3: 'DSHS Spokane Community Services Office offers in-person help with Basic Food (SNAP).',
        fa4: 'DSHS also lists SNAP food benefits along with cash assistance and Apple Health.',
        u5: 'Second Harvest Basic Food Outreach can help you find out if you may qualify. Food is not handed out at the warehouse.'
      }) +
      '<p>Official site: ' + extLink('https://www.washingtonconnection.org', 'washingtonconnection.org') + '</p><p>A case worker decides eligibility. This app cannot.</p>';
  }

  function narcanGuide() {
    const ids = ['narc1', 'cat-sud', 'narc2', 'narc3', 'narc4', 'narc5'];
    const blurbs = {
      narc1: 'CAT Spokane offers free Narcan kits. Call to confirm hours.',
      'cat-sud': 'Compassionate Addiction Treatment also offers free Narcan.',
      narc2: 'Spokane Regional Health District offers free Narcan through its syringe services program.',
      narc3: 'Street outreach across Spokane. Call for current outreach locations.',
      narc4: 'Free Narcan mailed to Washington residents.',
      narc5: 'Apple Health covers Narcan at participating pharmacies.'
    };
    return '<div class="disclaimer"><p><strong>No medical advice.</strong> This page only lists places in Spokane that offer Narcan (naloxone) at no cost. For questions about Narcan, ask the staff where you get it or a licensed health care provider. In an emergency, call <a href="tel:911">911</a>.</p></div><p>Hours change. Open the listing and call before you go.</p>' +
      guideCards(ids, blurbs);
  }

  function matGuide() {
    const others = (state.data.organizations || [])
      .filter(function (org) { return org.category === 'mat' && org.id !== 'cat-mat' && org.id !== 'cat-sud'; })
      .sort(compareOrgs);
    const cat = orgById('cat-mat');
    const catButton = cat ? '<div class="stack mat-buttons"><a class="btn primary" href="#/org/cat-mat">' + esc(cat.name) + '</a></div>' : '';
    const otherButtons = others.map(function (org) {
      return '<a class="btn mat-other" href="#/org/' + esc(org.id) + '">' + esc(org.name) + '</a>';
    }).join('');
    return '<div class="disclaimer"><p><strong>No medical advice.</strong> This page lists local MAT providers. It does not recommend any medication or program. Talk with a licensed medical provider about your options.</p></div><p>MAT (medication-assisted treatment) is care in which a clinic combines medication with counseling and other support for opioid use disorder. Two names people in Spokane often hear are Suboxone (a brand of buprenorphine) and methadone.</p><h2>Compassionate Addiction Treatment — Recommended First Steps</h2>' +
      catButton +
      '<h2>Other MAT providers in Spokane</h2><p>These local providers also offer MAT. Open a listing for the phone number, hours, and services.</p><div class="stack mat-buttons">' +
      otherButtons + '</div>';
  }

  function rightsGuide() {
    const blurbs = {
      la2: 'Statewide phone line for civil legal questions. A good place to start.',
      la1: 'Northwest Justice Project office in Spokane. Start with the CLEAR hotline before visiting.',
      la3: 'A phone line for eviction defense screening.',
      la4: 'Tenant clinics in the Spokane area. Schedules can change, so check ahead.',
      la5: 'Mediation when people are in a dispute and want a path besides court.',
      la6: 'Additional mediation services. Ask about fees when you contact them.',
      la7: 'Help vacating or sealing some criminal records. Intake is online.'
    };
    return '<div class="disclaimer"><p><strong>Not legal advice.</strong> Laws change. These links point you to legal aid or an official page. This app cannot tell you what the law means for your case.</p></div>' +
      guideCards(['la2', 'la1', 'la3', 'la4', 'la5', 'la6', 'la7'], blurbs) +
      '<p>Domestic violence listings are in the directory under Domestic Violence. Those listings do not show street addresses.</p>';
  }

  function familyGuide() {
    const meetings = (state.data.meetings || []).filter(function (meeting) {
      return /famil|loved|codepend|friend/i.test((meeting.name || '') + ' ' + (meeting.description || ''));
    });
    const items = meetings.map(function (meeting) {
      const phone = telHref(meeting.phone || '');
      const phoneHtml = phone ? ' · <a href="' + esc(phone) + '">' + esc(meeting.phone) + '</a>' : '';
      return '<li><p><strong>' + extLink(meeting.url, meeting.name) + '</strong>' + phoneHtml + '</p><p>' + esc(meeting.description || '') + '</p></li>';
    }).join('');
    return '<p>If someone you love is using drugs or alcohol, you deserve support too. You did not cause their addiction, and you do not have to figure this out by yourself.</p><p>This page is information and links. It is not counseling and it is not medical advice.</p><p>If you are in danger, call <a href="tel:911">911</a>. If you need someone to talk with right now, call or text 988 at the top of this app.</p><h2>Local listings</h2>' +
      guideCards(['sud14', 'peer3', 'mh6'], {
        sud14: 'Passages Family Support offers support for families and loved ones of people in recovery.',
        peer3: 'Passages peer support, which also offers support for families.',
        mh6: 'NAMI Spokane offers free information and groups for people with mental health conditions and their families.'
      }) +
      '<h2>Meetings for family and loved ones</h2><p>Each link opens the group’s own website for current meeting schedules. Al-Anon is for friends and family. It is separate from Alcoholics Anonymous.</p><ul class="meetings">' + items + '</ul>';
  }

  function detailsText(org) {
    const policy = addressPolicy(org);
    return [
      org.name,
      categoryName(org.category),
      org.phone ? 'Phone: ' + org.phone : '',
      policy.show ? 'Address: ' + policy.text : '',
      org.hours ? 'Hours: ' + org.hours : '',
      org.services ? 'Services: ' + org.services : '',
      safeHttp(org.website || '') ? 'Website: ' + safeHttp(org.website) : '',
      org.notes ? 'Notes: ' + org.notes : '',
      'From Spokane Resource Bridge'
    ].filter(Boolean).join('\n');
  }

  function reportPanel(org) {
    const kinds = [
      ['Report wrong info', 'Report wrong info', 'What looks wrong:'],
      ['Add more info', 'Add more info', 'Information to add:'],
      ['Want your organization removed?', 'Request listing removal', 'Why this listing should be removed:']
    ];
    const links = kinds.map(function (kind) {
      const subject = kind[1] + ': ' + org.name;
      const body = ['Listing: ' + org.name, 'Listing id: ' + org.id, '', kind[2], '', '', 'Your name and a way to reach you are optional. Do not include someone else’s private information.'].join('\n');
      return mailButton(kind[0], subject, body, false);
    }).join('');
    return '<section class="panel"><h2>Report or update this listing</h2><p>Choose one. Your email app opens a draft to ' + emailShown() + '. We only see it if you send it.</p><div class="stack">' + links + '</div>' + emailBlock() + '</section>';
  }

  function orgView(id) {
    const org = orgById(id);
    if (!org) {
      return '<div data-view="org"><a class="back" href="#/directory">Back to directory</a><h1>Listing not found</h1></div>';
    }
    const policy = addressPolicy(org);
    const backHref = state.returnTo && state.returnTo.indexOf('#/org/') !== 0 ? state.returnTo : '#/directory';
    const backLabel = backHref.indexOf('#/guides') === 0 ? 'Back' : (backHref.indexOf('#/favorites') === 0 ? 'Back to Favorites' : 'Back to directory');
    const tel = telHref(org.phone || '');
    const buttons = [];
    if (tel) buttons.push('<a class="btn primary" href="' + esc(tel) + '">Call</a>');
    const web = safeHttp(org.website || '');
    if (web) buttons.push('<a class="btn" href="' + esc(web) + '" target="_blank" rel="noopener noreferrer">Website</a>');
    const email = safeEmail(org.email || '');
    if (email) buttons.push('<a class="btn" href="mailto:' + esc(email) + '">Email</a>');
    if (tel) buttons.push('<button type="button" class="btn" data-action="copy-phone">Copy phone</button>');
    if (policy.copy) buttons.push('<button type="button" class="btn" data-action="copy-address">Copy address</button>');
    buttons.push('<button type="button" class="btn" data-action="copy-all">Copy all details</button>');
    buttons.push('<button type="button" class="btn" data-action="share">Share</button>');
    if (policy.directions) {
      buttons.push('<a class="btn" data-action="directions" href="' + esc('https://maps.apple.com/?q=' + encodeURIComponent(policy.text)) + '" target="_blank" rel="noopener noreferrer">Directions</a>');
    }
    let place = '';
    if (policy.mode === 'hidden') {
      place = '<p>This listing does not include a street address.</p>';
    } else if (policy.show && policy.mode === 'street') {
      place = '<h2>Address</h2><p>' + esc(policy.text) + '</p>';
    } else if (policy.show && policy.mode === 'multi') {
      place = '<h2>Locations</h2><p>' + esc(policy.text) + '</p><p class="fine">More than one address is listed, so this page does not open directions.</p>';
    } else if (policy.show) {
      place = '<h2>Location note</h2><p>' + esc(policy.text) + '</p>';
    }
    const insurance = insuranceList(org);
    const tags = org.tags || [];
    const checked = org.lastVerified ? '<p class="fine">Listing checked ' + esc(formatDate(org.lastVerified)) + '.</p>' : '';
    const source = safeHttp(org.sourceUrl || '');
    return '<article data-view="org" data-org-id="' + esc(org.id) + '" data-address-mode="' + policy.mode + '"><a class="back" href="' + esc(backHref) + '">' + esc(backLabel) + '</a><div class="card-top">' + favButton(org) + '<p class="kicker">' + esc(categoryName(org.category)) + '</p></div><h1>' + esc(org.name) + '</h1>' +
      badgeHtml(org) +
      (org.callFirst ? '<p class="call-first">Call before you go.</p>' : '') +
      (tel ? '<p><a href="' + esc(tel) + '">' + esc(org.phone) + '</a></p>' : (org.phone ? '<p>' + esc(org.phone) + '</p>' : '')) +
      '<div class="stack">' + buttons.join('') + '</div>' +
      place +
      (org.hours ? '<h2>Hours</h2><p>' + esc(org.hours) + '</p>' : '') +
      (org.services ? '<h2>Services</h2><p>' + esc(explainAcronyms(org.services)) + '</p>' : '') +
      (insurance.length ? '<h2>Cost or coverage</h2><p>' + esc(explainAcronyms(insurance.join('; '))) + '</p>' : '') +
      (org.notes ? '<h2>Notes</h2><p>' + esc(explainAcronyms(org.notes)) + '</p>' : '') +
      (tags.length ? '<h2>Tags</h2><ul class="tag-list">' + tags.map(function (tag) { return '<li>' + esc(explainAcronyms(tag)) + '</li>'; }).join('') + '</ul>' : '') +
      checked +
      (source ? '<p>' + extLink(source, 'Source used for this listing') + '</p>' : '') +
      reportPanel(org) +
      '</article>';
  }

  function pdfDownload() {
    return '<section class="panel" id="printable-pdfs"><h2>Printable PDFs</h2><p>Download a paper copy of the directory, or the separate Adult Family Homes list.</p><div class="stack"><a class="btn primary" href="./Spokane_Resource_Bridge_Directory_2026-12-22.pdf" download>Download Printable PDF Directory (121 pages)</a><a class="btn" href="./Spokane_Adult_Family_Homes_Directory_2026-12-19.pdf" download>Download Adult Family Homes PDF</a></div></section>';
  }

  function offlineNoticeEl() {
    let el = document.getElementById('offline-notice');
    if (el) return el;
    const chrome = document.querySelector('.chrome-inner');
    if (!chrome) return null;
    el = document.createElement('p');
    el.id = 'offline-notice';
    el.className = 'offline-notice';
    el.setAttribute('role', 'status');
    el.hidden = true;
    el.textContent = 'You are offline. You are viewing the saved Spokane Resource Bridge directory on this device.';
    chrome.appendChild(el);
    return el;
  }

  function syncOfflineNotice() {
    const el = offlineNoticeEl();
    if (!el) return;
    const offline = navigator.onLine === false;
    el.hidden = !offline;
    if (offline) announce('You are offline. You are viewing the saved Spokane Resource Bridge directory on this device.');
  }

  function shareCard() {
    return '<section class="panel share-card"><h2>Share with iPhone &amp; Web Users</h2><p>Point an iPhone camera, or another camera, at this code to open the directory in a browser.</p><div class="qr-frame"><img src="./icons/srb-web-qr.svg" width="246" height="246" alt="QR code for ' + esc(WEB_URL) + '"></div><p class="share-url"><a href="' + esc(WEB_URL) + '">' + esc(WEB_URL) + '</a></p><div class="stack"><button type="button" class="btn" data-action="copy-link">Copy Link</button></div></section>';
  }

  function aboutView() {
    const updated = formatDate(state.data.updatedAt);
    return '<div data-view="about"><h1>About</h1><p>Spokane Resource Bridge is a free directory of shelter, food, treatment, and other help in Spokane.</p>' +
      (updated ? '<p class="updated">Directory updated ' + esc(updated) + '</p>' : '') +
      pdfDownload() +
      shareCard() +
      '<section class="panel"><h2>No data collection</h2><p>This web app does not use analytics, tracking, cookies, or accounts. It does not ask for your location. The organization list is a public file. Optional items stay in local storage on this device only: whether you have finished the welcome tour, a Sober Days start date, and saved Favorites.</p><p>The only message we can receive is an email you choose to send from your own email app.</p><p><a href="./privacy.html">Privacy policy</a></p></section>' +
      '<section class="panel"><h2>Install on iPhone</h2><p>In Safari, tap Share, then Add to Home Screen.</p><p class="fine">After that, the icon opens like an app and the directory can still be read offline.</p></section>' +
      '<div class="stack"><a class="btn" href="#/guides">Help Guides &amp; Info</a><a class="btn" href="#/guides" data-action="show-sober">Sober Days counter</a><button type="button" class="btn" data-action="tour-replay">Replay welcome tour</button></div>' +
      suggestBlock() +
      '<p class="fine">The same directory is also published as an Android app: <a href="https://play.google.com/store/apps/details?id=com.spokaneresourcebridge" target="_blank" rel="noopener noreferrer">Spokane Resource Bridge on Google Play</a>.</p></div>';
  }

  function shellError() {
    return '<div data-view="error"><h1>Directory unavailable</h1><p class="error">' + esc(state.error) + '</p><button type="button" class="btn primary" data-action="retry">Try again</button></div>';
  }

  function viewHtml() {
    if (state.error) return shellError();
    if (!state.data) return '<p class="loading">Loading the directory…</p>';
    const current = route();
    if (current.name === 'home') return homeView();
    if (current.name === 'directory') return directoryView();
    if (current.name === 'meals') return mealsView();
    if (current.name === 'guides') return guidesView();
    if (current.name === 'guide') return guideView(current.id);
    if (current.name === 'org') return orgView(current.id);
    if (current.name === 'favorites') return favoritesView();
    if (current.name === 'meetings') return meetingsView();
    if (current.name === 'about') return aboutView();
    return homeView();
  }

  function titleFor() {
    const current = route();
    const suffix = 'Spokane Resource Bridge';
    if (!state.data && !state.error) return suffix;
    if (current.name === 'directory') return 'Resource Directory — ' + suffix;
    if (current.name === 'meals') return 'Meals Today — ' + suffix;
    if (current.name === 'guides') return 'Help Guides & Info — ' + suffix;
    if (current.name === 'about') return 'About — ' + suffix;
    if (current.name === 'favorites') return 'Favorites — ' + suffix;
    if (current.name === 'meetings') return 'Meetings — ' + suffix;
    if (current.name === 'guide') {
      const found = GUIDE_LIST.filter(function (guide) { return guide[0] === current.id; })[0];
      return (found ? found[1] : 'Guide') + ' — ' + suffix;
    }
    if (current.name === 'org' && state.data) {
      const org = orgById(current.id);
      return (org ? org.name : 'Listing') + ' — ' + suffix;
    }
    return suffix;
  }

  function renderTour() {
    const root = document.getElementById('tour');
    if (!root) return;
    if (!state.tourOpen) {
      root.hidden = true;
      root.innerHTML = '';
      return;
    }
    const active = document.activeElement;
    const previous = active && root.contains(active) && active.dataset ? active.dataset.action : '';
    const step = TOUR[state.tourStep];
    root.hidden = false;
    root.innerHTML = '<div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title"><p class="steps">Step ' + (state.tourStep + 1) + ' of ' + TOUR.length + '</p><h2 id="tour-title">' + esc(step.title) + '</h2><p>' + esc(step.body) + '</p><div class="tour-actions">' +
      '<button type="button" class="btn" data-action="tour-skip">Skip</button>' +
      (state.tourStep > 0 ? '<button type="button" class="btn" data-action="tour-back">Back</button>' : '') +
      '<button type="button" class="btn primary" data-action="tour-next">' + (state.tourStep === TOUR.length - 1 ? 'Done' : 'Next') + '</button></div></div>';
    const again = previous ? root.querySelector('[data-action="' + previous + '"]') : null;
    const focusEl = again || root.querySelector('[data-action="tour-next"]');
    if (focusEl) focusEl.focus();
  }

  function render() {
    const focus = document.activeElement;
    const focusId = focus && focus.id;
    const selection = focusId === 'q' ? [focus.selectionStart, focus.selectionEnd] : null;
    const filter = focus && focus.dataset ? focus.dataset.filter : '';
    const meal = focus && focus.dataset ? focus.dataset.day : '';
    const favId = focus && focus.dataset && focus.dataset.action === 'toggle-fav' ? focus.dataset.id : '';
    document.getElementById('main').innerHTML = viewHtml();
    document.title = titleFor();
    const current = route();
    document.body.classList.toggle('is-home', current.name === 'home');
    const tab = current.name === 'meals' ? 'meals' : (current.name === 'about' ? 'about' : (current.name === 'favorites' ? 'favorites' : (current.name === 'home' ? 'home' : 'directory')));
    document.querySelectorAll('.tabs a').forEach(function (link) {
      if (link.dataset.tab === tab) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    const field = document.getElementById('q');
    if (field && selection) {
      field.focus();
      try { field.setSelectionRange(selection[0], selection[1]); } catch (error) { /* search inputs vary */ }
    } else if (filter) {
      const chip = document.querySelector('[data-action="filter"][data-filter="' + filter + '"]');
      if (chip) chip.focus();
    } else if (meal) {
      const pill = document.querySelector('[data-action="meal-day"][data-day="' + meal + '"]');
      if (pill) pill.focus();
    } else if (favId) {
      const star = document.querySelector('[data-action="toggle-fav"][data-id="' + favId + '"]');
      if (star) star.focus();
    }
    if (state.scrollTo) {
      const target = document.getElementById(state.scrollTo);
      state.scrollTo = '';
      if (target) target.scrollIntoView({ block: 'start' });
    }
    renderTour();
    updateTop();
  }

  function updateTop() {
    const button = document.getElementById('toTop');
    if (!button) return;
    button.hidden = window.scrollY < 480;
  }

  function openTour() {
    state.tourOpen = true;
    state.tourStep = 0;
    renderTour();
  }

  function closeTour() {
    state.tourOpen = false;
    storageSet(TOUR_KEY, '1');
    renderTour();
    const main = document.getElementById('main');
    if (main) main.focus();
  }

  async function copyText(text, label) {
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (error) { ok = false; }
    if (!ok) {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      try { ok = document.execCommand('copy'); } catch (error) { ok = false; }
      area.remove();
    }
    announce(ok ? label : 'Copy did not work. Select the text and copy it.');
    return ok;
  }

  function currentOrg() {
    const current = route();
    if (!state.data || current.name !== 'org') return null;
    return orgById(current.id);
  }

  async function onClick(event) {
    const link = event.target.closest('a[href^="#/org/"]');
    if (link) state.returnTo = location.hash || '#/';
    const el = event.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    if (action === 'category') {
      state.category = el.dataset.id || 'all';
      state.query = '';
      go('#/directory');
    } else if (action === 'show-all') {
      state.category = 'all';
      state.query = '';
      state.filters = { lowBarrier: false, allDay: false, families: false, weekends: false };
    } else if (action === 'filter') {
      const key = el.dataset.filter;
      state.filters[key] = !state.filters[key];
      render();
    } else if (action === 'clear-filters') {
      state.query = '';
      state.category = 'all';
      state.filters = { lowBarrier: false, allDay: false, families: false, weekends: false };
      render();
    } else if (action === 'meal-day') {
      state.mealDay = el.dataset.day === 'all' || el.dataset.day === 'call' ? el.dataset.day : +el.dataset.day;
      render();
    } else if (action === 'copy-email') {
      copyText(EMAIL, 'Email address copied');
    } else if (action === 'copy-link') {
      const ok = await copyText(WEB_URL, 'Link copied');
      const original = 'Copy Link';
      const stamp = String(Date.now());
      el.dataset.copied = stamp;
      el.textContent = ok ? 'Link copied' : 'Select the link and copy it';
      window.setTimeout(function () {
        if (el.isConnected && el.dataset.copied === stamp) el.textContent = original;
      }, 2500);
    } else if (action === 'copy-phone' || action === 'copy-address' || action === 'copy-all' || action === 'share') {
      const org = currentOrg();
      if (!org) return;
      const policy = addressPolicy(org);
      if (action === 'copy-phone') copyText(org.phone || '', 'Phone number copied');
      if (action === 'copy-address' && policy.copy) copyText(policy.text, 'Address copied');
      if (action === 'copy-all') copyText(detailsText(org), 'Listing details copied');
      if (action === 'share') {
        const text = detailsText(org);
        if (navigator.share) {
          try {
            await navigator.share({ title: org.name, text: text });
            return;
          } catch (error) {
            if (error && error.name === 'AbortError') return;
          }
        }
        copyText(text, 'Listing details copied');
      }
    } else if (action === 'save-sober') {
      const input = document.getElementById('sober-date');
      const value = input ? input.value : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value > todayISO()) {
        announce('Choose today or a past date.');
        return;
      }
      storageSet(SOBER_KEY, value);
      announce('Start date saved on this device only.');
      render();
    } else if (action === 'clear-sober') {
      storageRemove(SOBER_KEY);
      announce('Sober Days date removed from this device.');
      render();
    } else if (action === 'show-sober') {
      state.scrollTo = 'sober-days';
      if ((location.hash || '') === '#/guides') render();
    } else if (action === 'tour-replay') {
      storageRemove(TOUR_KEY);
      openTour();
    } else if (action === 'tour-skip') {
      closeTour();
    } else if (action === 'tour-back') {
      state.tourStep = Math.max(0, state.tourStep - 1);
      renderTour();
    } else if (action === 'tour-next') {
      if (state.tourStep >= TOUR.length - 1) closeTour();
      else {
        state.tourStep += 1;
        renderTour();
      }
    } else if (action === 'toggle-fav') {
      toggleFavorite(el.dataset.id || '');
    } else if (action === 'retry') {
      load();
    }
  }

  function onSubmit(event) {
    if (event.target.id !== 'search-form') return;
    event.preventDefault();
    const field = document.getElementById('q');
    state.query = field ? field.value : state.query;
    go('#/directory');
  }

  function onInput(event) {
    if (event.target.id !== 'q') return;
    state.query = event.target.value;
    if (route().name === 'directory') render();
  }

  function onChange(event) {
    if (event.target.id === 'category') {
      state.category = event.target.value;
      render();
    }
  }

  function onKeydown(event) {
    if (!state.tourOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeTour();
      return;
    }
    if (event.key !== 'Tab') return;
    const root = document.getElementById('tour');
    const items = Array.from(root.querySelectorAll('button, a'));
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function load() {
    state.error = '';
    render();
    try {
      const response = await fetch('./organizations.json');
      if (!response.ok) throw new Error('status');
      const data = await response.json();
      if (!data || !Array.isArray(data.organizations)) throw new Error('shape');
      state.data = data;
    } catch (error) {
      state.data = null;
      state.error = 'The directory did not load. Connect once so a copy can be saved on this device, then try again.';
    }
    render();
    if (state.data && storageGet(TOUR_KEY) !== '1' && !state.tourOpen) openTour();
  }

  document.addEventListener('click', onClick);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  document.addEventListener('keydown', onKeydown);
  window.addEventListener('hashchange', function () {
    if (!state.scrollTo) window.scrollTo(0, 0);
    render();
  });
  window.addEventListener('scroll', updateTop, { passive: true });
  document.getElementById('toTop').addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.getElementById('main').focus();
  });
  window.addEventListener('online', syncOfflineNotice);
  window.addEventListener('offline', syncOfflineNotice);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(function () {});
    });
  }

  loadFavorites();
  syncOfflineNotice();
  load();
})();
