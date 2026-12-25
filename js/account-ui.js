// The account screens. They all live in the bottom sheet, one at a time.

export function makeAccountUi({ account, store, esc, icon, openSheet, closeSheet, toast }) {
  let screen = null, email = '', password = '', error = '', note = '', busy = false;

  const ago = (t) => { const m = Math.round((Date.now() - t) / 60_000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `at ${new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`; };
  function syncLine() {
    const s = account.status();
    if (s.busy) return 'Saving…';
    if (s.error) return s.pending ? 'Not saved to your account yet. Wayword will try again; your progress is safe on this device' : 'Couldn’t check for changes. Wayword will try again';
    return s.last ? `Saved to your account ${ago(s.last)}` : 'Waiting to save';
  }
  const rowSub = () => (account.email() ? syncLine() : account.status().ended ? 'You’ve been signed out. Sign in to keep saving to your account' : 'Optional. Keep your progress if you change or lose your phone');
  const homeLine = () => (!account.on ? '' : `<p class="fine">${account.email()
    ? 'Progress is saved on this device and in your account.'
    : `${account.status().ended ? 'You’ve been signed out, so progress is saved on this device only.' : 'Progress is saved on this device only.'} <button class="link-btn" data-action="account">Sign in or create an account</button> to keep it somewhere safe.`}</p>`);

  const emailField = () => `<label class="acct-field"><span>Email</span><input name="email" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" inputmode="email" required value="${esc(email)}"></label>`;
  const passwordField = (isNew) => `<label class="acct-field"><span>${isNew ? 'New password' : 'Password'}</span><input name="password" type="password" autocomplete="${isNew ? 'new-password' : 'current-password'}" required ${isNew ? 'minlength="10"' : ''}>${isNew ? '<small>At least 10 characters. A few random words work well.</small>' : ''}</label>`;
  const codeField = () => '<label class="acct-field"><span>Code from the email</span><input name="code" inputmode="numeric" autocomplete="one-time-code" required maxlength="12"></label>';
  const submit = (label) => `<button class="cta" type="submit" ${busy ? 'disabled' : ''}>${busy ? 'One moment…' : label}</button>`;
  const other = (action, label) => `<button class="more-btn" type="button" data-action="${action}" ${busy ? 'disabled' : ''}>${label}</button>`;
  const privacy = '<p class="fine"><a class="link-btn" href="privacy.html" target="_blank" rel="noopener">What Wayword stores</a></p>';
  const count = (n) => `${n} phrase${n === 1 ? '' : 's'}`;

  const SCREENS = {
    in: () => ['Sign in', 'Your progress comes with you to any device.',
      `<form data-account>${emailField()}${passwordField(false)}${submit('Sign in')}</form>
       ${other('acct-up', 'Create an account')}${other('acct-forgot', 'Forgot your password?')}${privacy}`],
    up: () => ['Create an account', 'It’s optional. It keeps a copy of your progress, so you can change phones without losing it.',
      `<form data-account>${emailField()}${passwordField(true)}${submit('Create account')}</form>
       ${other('acct-in', 'I already have an account')}${privacy}`],
    confirm: () => ['Check your email', `We sent a code to <b>${esc(email)}</b>. If it isn’t there in a minute, look in spam.`,
      `<form data-account>${codeField()}${submit('Confirm')}</form>${other('acct-resend', 'Send a new code')}${other('acct-up', 'Use a different email')}`],
    forgot: () => ['Forgot your password?', 'We’ll email you a code to set a new one.',
      `<form data-account>${emailField()}${submit('Send the code')}</form>${other('acct-in', 'Back to sign in')}`],
    reset: () => ['Set a new password', `If <b>${esc(email)}</b> has an account, a code is on its way there. Look in spam too.`,
      `<form data-account>${codeField()}${passwordField(true)}${submit('Save and sign in')}</form>${other('acct-forgot', 'Send a new code')}`],
    choose: () => {
      const here = Object.keys(store.get().learned).length;
      const there = account.choice()?.theirs || 0;
      return ['Keep the progress on this device?', `This device has ${count(here)} started. The account <b>${esc(account.choice()?.email)}</b> has ${there ? count(there) : 'none'}.`,
        `${other('acct-merge', '<b>Put them together</b><small>Where both have a phrase, the latest review counts</small>')}
         ${other('acct-replace', `<b>Use only the account’s progress</b><small>Removes the ${count(here)} from this device</small>`)}
         ${other('acct-cancel', 'Cancel, and don’t sign in')}`];
    },
    home: () => ['Your account', `Signed in as <b>${esc(account.email())}</b>`,
      `<p class="acct-status" id="acct-status">${esc(syncLine())}.</p>
       <button class="cta" data-action="acct-sync" ${busy ? 'disabled' : ''}>Save now</button>
       ${other('acct-out', 'Sign out')}${other('acct-delete', 'Delete my account')}
       <p class="fine">Signing out leaves your progress on this device. <a class="link-btn" href="privacy.html" target="_blank" rel="noopener">What Wayword stores</a></p>`],
    delete: () => ['Delete your account?', 'This deletes your account and the copy of your progress stored with it. It can’t be undone.',
      `<p class="help-lead">Progress already on your devices stays there.</p>
       <button class="cta danger" data-action="acct-delete-yes" ${busy ? 'disabled' : ''}>${busy ? 'Deleting…' : 'Delete my account'}</button>${other('acct-home', 'Keep my account')}`],
  };

  function draw() {
    const typed = document.querySelector('#sheet form[data-account] [name="code"]')?.value; // a wrong password shouldn't cost you the code
    const [title, lead, body] = SCREENS[screen]();
    openSheet(`<div class="acct"><div class="sheet-head"><h2>${title}</h2><button class="icon-btn quiet" data-action="close-sheet" aria-label="Close">${icon('x')}</button></div>
      <p class="help-lead">${lead}</p>
      ${error ? `<p class="acct-error" role="alert">${esc(error)}</p>` : note ? `<p class="acct-note" role="status">${esc(note)}</p>` : ''}
      ${body}</div>`);
    const code = document.querySelector('#sheet form[data-account] [name="code"]');
    if (code && typed) code.value = typed;
    const pass = document.querySelector('#sheet form[data-account] [name="password"]');
    if (pass && password) pass.value = password;
  }
  const show = (name, message = '') => { screen = name; error = ''; note = message; draw(); };

  // One thing at a time: buttons are off while it runs, and a failure is shown on the same screen.
  async function attempt(fn) {
    if (busy) return;
    busy = true; error = ''; note = '';
    const at = screen;
    draw();
    try { await fn(); } catch (e) {
      error = e.code ? e.message : 'Something went wrong. Try again.';
      if (!e.code) console.error(e);
      if (e.code === 'UserNotConfirmedException') { await account.resend(email).catch(() => {}); screen = 'confirm'; error = ''; note = 'Confirm your email first. We’ve sent you a new code.'; }
    } finally {
      busy = false;
      if (screen) draw(); else if (error && at) toast(error);
    }
  }
  async function signIn() {
    const r = await account.signIn(email, password);
    password = '';
    if (r === 'choose') { if (screen) screen = 'choose'; else account.cancel(); } else done();
  }
  function done() {
    toast('Signed in. Your progress is saved to your account as you learn.');
    if (screen) closeSheet();
  }

  const SUBMIT = {
    in: signIn,
    up: async () => { if (await account.signUp(email, password) === 'confirmed') await signIn(); else screen = 'confirm'; },
    confirm: async (f) => {
      await account.confirm(email, f.get('code'));
      if (password) await signIn(); else { screen = 'in'; note = 'Email confirmed. Now sign in.'; }
    },
    forgot: async () => { await account.forgot(email); screen = 'reset'; },
    reset: async (f) => { await account.reset(email, f.get('code'), password); await signIn(); },
  };
  document.addEventListener('submit', (e) => {
    if (!e.target.matches('[data-account]')) return;
    e.preventDefault();
    const f = new FormData(e.target);
    if (f.has('email')) email = f.get('email').trim();
    if (f.has('password')) password = f.get('password');
    attempt(() => SUBMIT[screen](f));
  });

  const CLICK = {
    account: () => show(account.email() ? 'home' : 'in'),
    'acct-home': () => show('home'),
    'acct-in': () => show('in'),
    'acct-up': () => show('up'),
    'acct-forgot': () => show('forgot'),
    'acct-delete': () => show('delete'),
    'acct-resend': () => attempt(async () => { await account.resend(email); note = 'A new code is on its way.'; }),
    'acct-sync': () => attempt(async () => { await account.sync(); if (!account.email()) screen = 'in'; }),
    'acct-merge': () => attempt(async () => { await account.choose(true); done(); }),
    'acct-replace': () => { if (window.confirm('Remove the progress on this device and use the account’s instead?')) attempt(async () => { await account.choose(false); done(); }); },
    'acct-cancel': () => closeSheet(),
    'acct-out': () => attempt(async () => { await account.signOut(); toast('Signed out. Your progress is still on this device.'); if (screen) closeSheet(); }),
    'acct-delete-yes': () => attempt(async () => { await account.remove(); toast('Account deleted. The progress on this device is still here.'); if (screen) closeSheet(); }),
  };

  account.subscribe(() => {
    const el = document.getElementById('acct-status');
    if (el && screen === 'home' && account.email()) el.textContent = `${syncLine()}.`;
  });

  return {
    rowSub, homeLine,
    click(action) { if (!Object.hasOwn(CLICK, action)) return false; CLICK[action](); return true; },
    closed() { if (!screen) return; screen = null; password = ''; error = ''; note = ''; if (!busy) account.cancel(); },
  };
}
