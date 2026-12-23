/* =========================================================================
 * Luồng đăng ký / đăng nhập (Figma: "Luồng đăng ký/đăng nhập")
 *
 *  Nhập SĐT ──(chưa có TK)──► Đăng ký để tiếp tục ─► Xác nhận OTP ─► Tạo mã PIN ─► Đã đăng nhập
 *           └─(đã có TK)────► Xin chào, <SĐT> – nhập mã PIN ───────────────────► Đã đăng nhập
 *
 * `mockApi` bên dưới giả lập backend để chạy thử. Khi có API thật, chỉ cần
 * thay các hàm trong `mockApi` (giữ nguyên chữ ký, trả về Promise).
 * ========================================================================= */

const DEMO = {
  // Tài khoản có sẵn để thử nhánh "đã có tài khoản".
  account: { phone: '0378388868', pin: '123456' },
  // OTP hợp lệ trong môi trường giả lập.
  otp: '123456',
};

const OTP_LENGTH = 6;
const PIN_LENGTH = 6;
const OTP_RESEND_SECONDS = 150;
const OTP_MAX_ATTEMPTS = 5;
const PIN_ATTEMPTS_PER_ROUND = 3;
const PIN_LOCK_SECONDS = 60;
const PIN_MAX_ROUNDS = 2; // sau 2 lượt khoá tạm (6 lần sai) → khoá tài khoản

const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* bỏ qua */ }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch { /* bỏ qua */ }
  },
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const mockApi = {
  accounts() {
    return { [DEMO.account.phone]: { pin: DEMO.account.pin }, ...store.get('gp.accounts', {}) };
  },
  async checkPhone(phone) {
    await wait(300);
    return { exists: Boolean(this.accounts()[phone]) };
  },
  async sendOtp(phone) {
    await wait(300);
    return { ok: true, phone };
  },
  async verifyOtp(phone, otp) {
    await wait(300);
    return { ok: otp === DEMO.otp };
  },
  async createAccount(phone, pin) {
    await wait(300);
    const accounts = store.get('gp.accounts', {});
    accounts[phone] = { pin };
    store.set('gp.accounts', accounts);
    return { ok: true };
  },
  async login(phone, pin) {
    await wait(300);
    const acc = this.accounts()[phone];
    return { ok: Boolean(acc && acc.pin === pin) };
  },
};

/* ---------- Helpers ---------- */
const PHONE_RE = /^0[35789]\d{8}$/;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function helpText(msg) {
  return msg
    ? `<p class="help-text" role="alert"><img src="assets/ic-alert.svg" width="12" height="12" alt="" /><span>${esc(msg)}</span></p>`
    : '';
}

function codeBoxes(name, length, { mask = false, disabled = false, label = '' } = {}) {
  const boxes = Array.from({ length }, (_, i) =>
    `<input class="code-box" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1"
      ${i === 0 && !mask ? 'autocomplete="one-time-code"' : 'autocomplete="off"'}
      aria-label="${esc(label || name)} ký tự ${i + 1}" ${disabled ? 'disabled' : ''} />`
  ).join('');
  return `<div class="code-input${mask ? ' is-masked' : ''}" data-code="${name}" data-length="${length}">${boxes}</div>`;
}

/**
 * Gắn hành vi cho nhóm ô nhập mã: tự nhảy ô, Backspace lùi ô, dán cả mã,
 * che ký tự bằng "*" (với mã PIN). Gọi onChange(value) mỗi lần đổi.
 */
function bindCode(root, onChange, onComplete) {
  const boxes = Array.from(root.querySelectorAll('.code-box'));
  const masked = root.classList.contains('is-masked');
  const values = boxes.map(() => '');

  const render = () => boxes.forEach((b, i) => { b.value = values[i] ? (masked ? '*' : values[i]) : ''; });
  const value = () => values.join('');
  const emit = () => {
    onChange?.(value());
    if (value().length === boxes.length) onComplete?.(value());
  };

  const fill = (start, digits) => {
    let i = start;
    for (const d of digits) { if (i >= boxes.length) break; values[i++] = d; }
    render();
    boxes[Math.min(i, boxes.length - 1)].focus();
    emit();
  };

  boxes.forEach((box, i) => {
    box.addEventListener('focus', () => {
      // Luôn đưa con trỏ về ô trống đầu tiên, giống thiết kế (ô đang nhập có viền đậm).
      const first = values.findIndex((v) => !v);
      if (first !== -1 && first < i) boxes[first].focus();
      else box.select();
    });
    box.addEventListener('input', () => {
      const digits = box.value.replace(/\D/g, '').replace(/\*/g, '');
      if (!digits) { values[i] = ''; render(); emit(); return; }
      fill(i, digits);
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace') {
        e.preventDefault();
        if (values[i]) values[i] = '';
        else if (i > 0) { values[i - 1] = ''; boxes[i - 1].focus(); }
        render(); emit();
      } else if (e.key === 'ArrowLeft' && i > 0) boxes[i - 1].focus();
      else if (e.key === 'ArrowRight' && i < boxes.length - 1) boxes[i + 1].focus();
    });
    box.addEventListener('paste', (e) => {
      e.preventDefault();
      const digits = (e.clipboardData?.getData('text') || '').replace(/\D/g, '');
      if (digits) fill(i, digits);
    });
  });

  return {
    focus: () => boxes[Math.max(0, values.findIndex((v) => !v))]?.focus() ?? boxes.at(-1).focus(),
    clear: () => { values.fill(''); render(); emit(); },
    value,
  };
}

/* ---------- Auth modal ---------- */
const Auth = (() => {
  const modal = document.getElementById('auth-modal');
  const body = modal.querySelector('.auth-modal__body');
  const loginBtn = document.querySelector('.login-btn');
  const loginLabel = loginBtn.querySelector('.login-btn__label');
  const accountMenu = document.getElementById('account-menu');

  const state = { phone: '', otpAttempts: 0, otpLocked: false, timer: null, pinLockTimer: null };
  let lastFocus = null;
  let hideTimer = null;

  /* Header: hiển thị SĐT khi đã đăng nhập (Figma: "trạng thái đã đăng nhập, hiển thị sđt") */
  function renderHeader() {
    const session = store.get('gp.session', null);
    const loggedIn = Boolean(session);
    loginLabel.textContent = loggedIn ? session.phone : 'Đăng nhập';
    loginBtn.classList.toggle('is-logged-in', loggedIn);
    loginBtn.querySelector('.login-btn__icon').hidden = loggedIn;
    loginBtn.querySelector('.login-btn__avatar').hidden = !loggedIn;
    loginBtn.querySelector('.login-btn__chevron').hidden = !loggedIn;
    if (loggedIn) {
      loginBtn.setAttribute('aria-haspopup', 'menu');
      loginBtn.setAttribute('aria-controls', 'account-menu');
      loginBtn.setAttribute('aria-expanded', 'false');
    } else {
      ['aria-haspopup', 'aria-controls', 'aria-expanded'].forEach((a) => loginBtn.removeAttribute(a));
    }
    toggleMenu(false);
  }

  /* ---- Menu tài khoản (Figma: Đăng xuất › Hover/Pressed) ---- */
  function toggleMenu(show) {
    const open = show ?? accountMenu.hidden;
    accountMenu.hidden = !open;
    loginBtn.classList.toggle('is-menu-open', open);
    if (loginBtn.hasAttribute('aria-expanded')) loginBtn.setAttribute('aria-expanded', String(open));
    if (open) accountMenu.querySelector('[role="menuitem"]').focus();
  }

  /* ---- Xác nhận đăng xuất (Figma: logout confirm) ---- */
  function confirmLogout() {
    toggleMenu(false);
    loginBtn.focus();
    show();
    view(`
      <div class="auth">
        <div class="auth__group">
          ${head('Xác nhận đăng xuất?', 'Bạn sẽ cần nhập mật khẩu và mã OTP để đăng nhập lại.')}
          <div class="auth__fields">
            <button class="btn-secondary" type="button" data-close>Huỷ</button>
            <button class="btn-main" type="button" data-action="logout">Đăng xuất</button>
          </div>
        </div>
      </div>`, '[data-action="logout"]');
    body.querySelector('[data-action="logout"]').addEventListener('click', () => {
      store.remove('gp.session');
      renderHeader();
      close();
    });
  }

  function show() {
    clearTimeout(hideTimer);
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('modal-open');
    requestAnimationFrame(() => modal.classList.add('is-open'));
  }

  function open() {
    if (store.get('gp.session', null)) { toggleMenu(); return; }
    show();
    stepPhone();
  }

  function close() {
    clearTimers();
    modal.classList.remove('is-open');
    document.body.classList.remove('modal-open');
    hideTimer = setTimeout(() => { modal.hidden = true; body.innerHTML = ''; }, 200);
    lastFocus?.focus?.();
  }

  function clearTimers() {
    clearInterval(state.timer);
    clearInterval(state.pinLockTimer);
  }

  function view(html, focusSel) {
    clearTimers();
    body.innerHTML = html;
    const target = focusSel && body.querySelector(focusSel);
    // Trên mobile, focus ngay sẽ bật bàn phím số như thiết kế.
    target?.focus({ preventScroll: true });
  }

  const head = (title, desc) => `
    <header class="auth__head">
      <h2 class="auth__title" id="auth-title">${title}</h2>
      ${desc ? `<p class="auth__desc">${desc}</p>` : ''}
    </header>`;

  const setBusy = (btn, busy) => { if (btn) { btn.disabled = busy || btn.dataset.invalid === 'true'; btn.classList.toggle('is-busy', busy); } };

  /* ---- Bước 1: Nhập SĐT ---- */
  function stepPhone(prefill = '') {
    view(`
      <form class="auth" novalidate>
        <div class="auth__group">
          ${head('Đăng ký/Đăng nhập', 'Vui lòng nhập số điện thoại của bạn<br />để đăng ký hoặc đăng nhập.')}
          <div class="auth__fields">
            <div class="text-field">
              <div class="field">
                <input id="auth-phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="10"
                  placeholder="Nhập số điện thoại" aria-label="Số điện thoại" value="${esc(prefill)}" />
              </div>
              <div class="field-help"></div>
            </div>
            <button class="btn-main" type="submit" disabled>Xác nhận</button>
          </div>
        </div>
      </form>`, '#auth-phone');

    const form = body.querySelector('form');
    const input = form.querySelector('#auth-phone');
    const btn = form.querySelector('.btn-main');
    const help = form.querySelector('.field-help');

    const sync = () => {
      input.value = input.value.replace(/\D/g, '').slice(0, 10);
      const valid = PHONE_RE.test(input.value);
      btn.dataset.invalid = String(!valid);
      btn.disabled = !valid;
      help.innerHTML = input.value.length === 10 && !valid ? helpText('Số điện thoại không hợp lệ') : '';
    };
    input.addEventListener('input', sync);
    sync();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (btn.disabled) return;
      setBusy(btn, true);
      state.phone = input.value;
      const { exists } = await mockApi.checkPhone(state.phone);
      setBusy(btn, false);
      exists ? stepLogin() : stepRegister();
    });
  }

  /* ---- Bước 2a: Đăng ký để tiếp tục (SĐT + đồng ý điều khoản) ---- */
  function stepRegister() {
    view(`
      <form class="auth" novalidate>
        <div class="auth__group">
          ${head('Đăng ký để tiếp tục', 'Vui lòng nhập SĐT bên dưới, mã xác thực đăng ký sẽ được gửi đến SĐT của bạn')}
          <div class="auth__fields">
            <div class="text-field">
              <div class="field">
                <input id="auth-phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="10"
                  placeholder="Nhập số điện thoại" aria-label="Số điện thoại" value="${esc(state.phone)}" />
                <button class="field__clear" type="button" aria-label="Xoá số điện thoại">
                  <img src="assets/ic-clear.svg" width="20" height="20" alt="" />
                </button>
              </div>
              <div class="field-help"></div>
            </div>
            <label class="checkbox">
              <input type="checkbox" id="auth-consent" />
              <span class="checkbox__mark" aria-hidden="true"><img src="assets/ic-check.svg" width="12" height="12" alt="" /></span>
              <span class="checkbox__text">Tôi đã đọc và đồng ý với
                <a href="#" class="link-inline">Điều khoản, Chính sách người dùng</a> và
                <a href="#" class="link-inline">Chính sách về quyền riêng tư</a> của Ví GooPay.</span>
            </label>
            <button class="btn-main" type="submit" disabled>Xác nhận</button>
          </div>
        </div>
      </form>`, '#auth-phone');

    const form = body.querySelector('form');
    const input = form.querySelector('#auth-phone');
    const consent = form.querySelector('#auth-consent');
    const btn = form.querySelector('.btn-main');
    const clear = form.querySelector('.field__clear');

    const sync = () => {
      input.value = input.value.replace(/\D/g, '').slice(0, 10);
      const valid = PHONE_RE.test(input.value) && consent.checked;
      btn.dataset.invalid = String(!valid);
      btn.disabled = !valid;
      clear.hidden = !input.value;
    };
    input.addEventListener('input', sync);
    consent.addEventListener('change', sync);
    clear.addEventListener('click', () => { input.value = ''; sync(); input.focus(); });
    sync();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (btn.disabled) return;
      setBusy(btn, true);
      const phone = input.value;
      const { exists } = await mockApi.checkPhone(phone);
      state.phone = phone;
      if (exists) { stepLogin(); return; }
      await mockApi.sendOtp(phone);
      state.otpAttempts = 0;
      state.otpLocked = false;
      stepOtp();
    });
  }

  /* ---- Bước 3: Xác nhận OTP ---- */
  function stepOtp(error = '') {
    const locked = state.otpLocked;
    view(`
      <div class="auth">
        <div class="auth__group">
          ${head('Xác nhận OTP', `Nhập mã xác thực (OTP) 6 số được gửi đến<br />${esc(state.phone)} để đăng ký`)}
          <div class="code-field">
            ${codeBoxes('otp', OTP_LENGTH, { disabled: locked, label: 'Mã OTP' })}
            ${helpText(error)}
          </div>
          <p class="auth__note" aria-live="polite">${locked ? '' : `Gửi lại OTP sau <span data-countdown>${OTP_RESEND_SECONDS}</span> giây`}</p>
          <button class="link" type="button" data-action="change">Đổi tài khoản</button>
        </div>
      </div>`, locked ? null : '.code-box');

    body.querySelector('[data-action="change"]').addEventListener('click', () => stepPhone(state.phone));
    if (locked) return;

    const code = bindCode(body.querySelector('[data-code="otp"]'), null, async (otp) => {
      const { ok } = await mockApi.verifyOtp(state.phone, otp);
      if (ok) { stepCreatePin(); return; }
      state.otpAttempts += 1;
      const left = OTP_MAX_ATTEMPTS - state.otpAttempts;
      if (left <= 0) {
        state.otpLocked = true;
        stepOtp('Bạn đã nhập sai OTP nhiều lần, tạm thời không thể đăng ký trong vòng 1 ngày.');
      } else {
        stepOtp(`Mã xác thực OTP không chính xác, bạn còn ${left} lần thử.`);
      }
    });

    startResendCountdown();
    return code;
  }

  function startResendCountdown() {
    const note = body.querySelector('.auth__note');
    let left = OTP_RESEND_SECONDS;
    state.timer = setInterval(() => {
      left -= 1;
      const span = note.querySelector('[data-countdown]');
      if (left > 0 && span) { span.textContent = left; return; }
      clearInterval(state.timer);
      note.innerHTML = '<button class="link" type="button" data-action="resend">Gửi lại OTP</button>';
      note.querySelector('[data-action="resend"]').addEventListener('click', async () => {
        await mockApi.sendOtp(state.phone);
        note.innerHTML = `Gửi lại OTP sau <span data-countdown>${OTP_RESEND_SECONDS}</span> giây`;
        startResendCountdown();
      });
    }, 1000);
  }

  /* ---- Bước 4: Tạo mã PIN ---- */
  function stepCreatePin() {
    view(`
      <form class="auth" novalidate>
        <div class="auth__group">
          ${head('Tạo mã PIN', 'Mã PIN dùng để thay thế mật khẩu khi đăng nhập')}
          <div class="pin-fields">
            <div class="pin-field">
              <span class="input-label">Nhập mã PIN</span>
              ${codeBoxes('pin', PIN_LENGTH, { mask: true, label: 'Mã PIN' })}
            </div>
            <div class="pin-field">
              <span class="input-label">Nhập lại mã PIN</span>
              ${codeBoxes('pin2', PIN_LENGTH, { mask: true, label: 'Nhập lại mã PIN' })}
              <div class="field-help"></div>
            </div>
          </div>
        </div>
        <button class="btn-main" type="submit" disabled>Xác nhận</button>
      </form>`, '.code-box');

    const form = body.querySelector('form');
    const btn = form.querySelector('.btn-main');
    const help = form.querySelector('.field-help');
    let pin = '', pin2 = '';

    const sync = () => {
      const complete = pin.length === PIN_LENGTH && pin2.length === PIN_LENGTH;
      const mismatch = complete && pin !== pin2;
      help.innerHTML = mismatch ? helpText('Mã PIN nhập lại không đúng, vui lòng kiểm tra lại') : '';
      btn.disabled = !complete || mismatch;
    };
    const second = bindCode(form.querySelector('[data-code="pin2"]'), (v) => { pin2 = v; sync(); });
    bindCode(form.querySelector('[data-code="pin"]'), (v) => { pin = v; sync(); }, () => second.focus());

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (btn.disabled) return;
      setBusy(btn, true);
      await mockApi.createAccount(state.phone, pin);
      signIn(state.phone);
    });
  }

  /* ---- Bước 2b: Đã có tài khoản – nhập PIN đăng nhập ---- */
  function lockKey() { return `gp.pinLock.${state.phone}`; }

  function stepLogin(error = '') {
    const lock = store.get(lockKey(), { fails: 0, until: 0, blocked: false });
    const tempLocked = lock.until > Date.now();
    const disabled = lock.blocked || tempLocked;

    if (!error) {
      if (lock.blocked) error = 'Tài khoản đã bị khóa do nhập sai mật khẩu nhiều lần. Vui lòng liên hệ bộ phận CSKH để được trợ giúp!';
      else if (tempLocked) error = `Bạn đã nhập sai mật khẩu ${PIN_ATTEMPTS_PER_ROUND} lần, tạm thời không thể đăng nhập trong vòng 1 phút`;
    }

    view(`
      <div class="auth">
        <div class="auth__group">
          ${head(`Xin chào, ${esc(state.phone)}`, 'Nhập mã PIN để đăng nhập')}
          <div class="code-field">
            ${codeBoxes('login-pin', PIN_LENGTH, { mask: true, disabled, label: 'Mã PIN' })}
            ${helpText(error)}
          </div>
          <div class="auth__links">
            <a class="link" href="#" data-action="forgot">Quên mã PIN?</a>
            <button class="link" type="button" data-action="change">Đổi tài khoản</button>
          </div>
        </div>
      </div>`, disabled ? null : '.code-box');

    body.querySelector('[data-action="change"]').addEventListener('click', () => stepPhone());
    body.querySelector('[data-action="forgot"]').addEventListener('click', (e) => e.preventDefault()); // chưa có thiết kế

    if (tempLocked && !lock.blocked) {
      // Mở khoá tự động sau khi hết thời gian chờ.
      state.pinLockTimer = setInterval(() => {
        if (Date.now() >= lock.until) { clearInterval(state.pinLockTimer); stepLogin(); }
      }, 1000);
    }
    if (disabled) return;

    const code = bindCode(body.querySelector('[data-code="login-pin"]'), null, async (pin) => {
      const { ok } = await mockApi.login(state.phone, pin);
      if (ok) { store.remove(lockKey()); signIn(state.phone); return; }

      lock.fails += 1;
      if (lock.fails >= PIN_ATTEMPTS_PER_ROUND * PIN_MAX_ROUNDS) lock.blocked = true;
      else if (lock.fails % PIN_ATTEMPTS_PER_ROUND === 0) lock.until = Date.now() + PIN_LOCK_SECONDS * 1000;
      store.set(lockKey(), lock);

      const left = PIN_ATTEMPTS_PER_ROUND - (lock.fails % PIN_ATTEMPTS_PER_ROUND);
      stepLogin(lock.blocked || lock.until > Date.now() ? '' : `Mã PIN không chính xác, bạn còn ${left} lần thử.`);
    });
    return code;
  }

  /* ---- Thành công ---- */
  function signIn(phone) {
    store.set('gp.session', { phone });
    renderHeader();
    close();
    showToast('Đăng nhập thành công');
  }

  /* ---- Toast ---- */
  let toastTimer;
  function showToast(message) {
    let el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.innerHTML = '<span class="toast__icon" aria-hidden="true"><img src="assets/ic-check.svg" width="12" height="12" alt="" /></span><span class="toast__text"></span>';
      document.body.appendChild(el);
    }
    el.querySelector('.toast__text').textContent = message;
    clearTimeout(toastTimer);
    el.classList.remove('is-visible');
    void el.offsetWidth; // chạy lại hiệu ứng nếu toast đang hiện
    el.classList.add('is-visible');
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 3000);
  }

  /* ---- Wiring ---- */
  loginBtn.addEventListener('click', open);
  accountMenu.querySelector('[data-action="logout"]').addEventListener('click', confirmLogout);
  document.addEventListener('click', (e) => {
    if (!accountMenu.hidden && !e.target.closest('.account')) toggleMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !accountMenu.hidden) { toggleMenu(false); loginBtn.focus(); }
  });
  modal.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) close();
    // Giữ focus trong modal khi dùng Tab
    if (e.key === 'Tab' && !modal.hidden) {
      const f = Array.from(modal.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href]'))
        .filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  renderHeader();
  return { open, close, confirmLogout };
})();

window.GooPayAuth = Auth;
