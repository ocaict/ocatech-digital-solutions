(() => {
  const form = document.querySelector('#verify-form');
  const resultBox = document.querySelector('#verify-result');
  if (!form || !resultBox) return;

  const make = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };

  const showFound = (name, course, issued) => {
    const p = make('p', 'verify-found');
    p.append(make('strong', '', 'Certificate verified.'));
    p.append(document.createElement('br'), document.createTextNode('Name: ' + (name || '')));
    p.append(document.createElement('br'), document.createTextNode('Course: ' + (course || '')));
    p.append(document.createElement('br'), document.createTextNode('Issued: ' + (issued || '')));
    resultBox.replaceChildren(p);
  };

  const showError = (message) => {
    resultBox.replaceChildren(make('p', 'verify-error', message));
  };

  const check = async (code) => {
    resultBox.replaceChildren(make('p', '', 'Checking…'));
    try {
      const res = await fetch('/api/verify', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ code }) });
      const data = await res.json().catch(() => ({}));
      if (data.ok) showFound(data.name, data.course, data.issuedOn);
      else showError(data.message || 'No certificate found with that number.');
    } catch {
      showError('Could not connect. Please try again.');
    }
  };

  const params = new URLSearchParams(location.search);
  const result = params.get('result');
  const errorKey = params.get('error');

  if (result === 'found') {
    showFound(params.get('name'), params.get('course'), params.get('issued'));
  } else if (result === 'not-found') {
    showError('No certificate found with that number. Please check the number and try again, or contact us on WhatsApp.');
  } else if (errorKey === 'limit') {
    showError('Too many attempts. Please try again later.');
  } else if (errorKey === 'empty') {
    showError('Please enter a certificate number.');
  } else if (errorKey) {
    showError('Verification is not available right now. Please try again shortly.');
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const code = form.elements.code?.value?.trim();
    if (!code) return;
    check(code);
  });

  const prefillCode = (params.get('code') || '').trim();
  if (prefillCode && form.elements.code) {
    form.elements.code.value = prefillCode;
    check(prefillCode);
  }
})();