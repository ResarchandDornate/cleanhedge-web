/*
 * Spam protection for the Zoho lead forms.
 * Runs BEFORE each form's own onSubmit check. When a submission passes,
 * the form's existing validation and reCAPTCHA logic run unchanged.
 *
 * These are browser-side checks: a bot posting straight to Zoho skips them.
 */
(function () {
  'use strict';

  var FORMS = 'form[action*="WebToLeadForm"]';
  var MIN_FILL_MS = 3000;                 // faster than this after page load = bot
  var DUPLICATE_WINDOW_MS = 5 * 60 * 1000; // same email + mobile blocked for 5 min
  var STORE_KEY = 'ch_form_sent';
  var loadedAt = Date.now();

  var DISPOSABLE = [
    '10minutemail.com', '10minutemail.net', '20minutemail.com', 'discard.email',
    'discardmail.com', 'dispostable.com', 'emailondeck.com', 'fakeinbox.com',
    'fakemail.net', 'getairmail.com', 'getnada.com', 'grr.la', 'guerrillamail.com',
    'guerrillamail.net', 'guerrillamail.org', 'maildrop.cc', 'mailinator.com',
    'mailnesia.com', 'mailsac.com', 'mintemail.com', 'moakt.com', 'mohmal.com',
    'mytemp.email', 'sharklasers.com', 'spam4.me', 'spamgourmet.com',
    'temp-mail.io', 'temp-mail.org', 'tempail.com', 'tempmail.com', 'tempmail.net',
    'tempmailo.com', 'throwawaymail.com', 'trashmail.com', 'trashmail.net',
    'yopmail.com', 'yopmail.fr', 'yopmail.net'
  ];

  function value(form, name) {
    var field = form.querySelector('[name="' + name + '"]');
    return field ? field.value.trim() : '';
  }

  function isDisposable(email) {
    var domain = email.split('@').pop().toLowerCase();
    return DISPOSABLE.some(function (d) {
      return domain === d || domain.slice(-(d.length + 1)) === '.' + d;
    });
  }

  // Short hash so the visitor's email and phone are not stored in plain text
  function fingerprint(form) {
    var text = (value(form, 'Email') + '|' + value(form, 'Mobile')).toLowerCase();
    var hash = 0;
    for (var i = 0; i < text.length; i++) {
      hash = (hash * 31 + text.charCodeAt(i)) | 0;
    }
    return String(hash);
  }

  function recentSubmissions() {
    var recent = {};
    try {
      var saved = JSON.parse(localStorage.getItem(STORE_KEY)) || {};
      Object.keys(saved).forEach(function (key) {
        if (Date.now() - saved[key] < DUPLICATE_WINDOW_MS) recent[key] = saved[key];
      });
    } catch (e) { /* storage blocked: skip the duplicate check */ }
    return recent;
  }

  // Extra hidden field that people never see. It has no "name", so it is never sent to Zoho.
  function addHoneypot(form) {
    var wrap = document.createElement('div');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden;';
    var trap = document.createElement('input');
    trap.type = 'text';
    trap.className = 'fg-trap';
    trap.tabIndex = -1;
    trap.autocomplete = 'off';
    wrap.appendChild(trap);
    form.appendChild(wrap);
  }

  function problemWith(form) {
    var trap = form.querySelector('.fg-trap');
    if (trap && trap.value) {
      return 'Your message could not be sent. Please contact us by phone or email.';
    }
    if (Date.now() - loadedAt < MIN_FILL_MS) {
      return 'That was very quick. Please wait a few seconds and try again.';
    }
    var email = value(form, 'Email');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return 'Please enter a valid email address.';
    }
    if (email && isDisposable(email)) {
      return 'Temporary email addresses are not accepted. Please use your work or personal email.';
    }
    if (recentSubmissions()[fingerprint(form)]) {
      return 'We have already received your request. Please wait a few minutes before sending it again.';
    }
    return '';
  }

  function isLeadForm(el) {
    return el && el.matches && el.matches(FORMS);
  }

  // Capture phase: runs before the form's inline onSubmit
  document.addEventListener('submit', function (event) {
    if (!isLeadForm(event.target)) return;
    var problem = problemWith(event.target);
    if (problem) {
      event.preventDefault();
      event.stopImmediatePropagation();
      alert(problem);
    }
  }, true);

  // Bubble phase: record only submissions the existing validation also allowed
  window.addEventListener('submit', function (event) {
    if (!isLeadForm(event.target) || event.defaultPrevented) return;
    var recent = recentSubmissions();
    recent[fingerprint(event.target)] = Date.now();
    try { localStorage.setItem(STORE_KEY, JSON.stringify(recent)); } catch (e) { }
  });

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll(FORMS), addHoneypot);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
