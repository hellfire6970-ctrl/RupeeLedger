/**
 * settings.js
 * Unified 8-theme registry, interactive topbar dropdown picker, Settings theme gallery,
 * smart auto-contrast accent override, personal defaults, monthly budgets, and PIN lock.
 */

const SettingsModule = (() => {
  const THEMES = [
    { id: 'obsidian-indigo', name: 'Obsidian Indigo', sub: 'Deep slate & indigo', group: 'dark', accent: '#6366f1', swatch: 'linear-gradient(135deg, #090b14 35%, #6366f1 100%)' },
    { id: 'emerald-vault', name: 'Emerald Vault', sub: 'Private dark emerald', group: 'dark', accent: '#10b981', swatch: 'linear-gradient(135deg, #07100e 35%, #10b981 100%)' },
    { id: 'midnight-ocean', name: 'Midnight Ocean', sub: 'Abyssal navy & cyan', group: 'dark', accent: '#0ea5e9', swatch: 'linear-gradient(135deg, #060d18 35%, #0ea5e9 100%)' },
    { id: 'crimson-noir', name: 'Crimson Noir', sub: 'Obsidian & rose red', group: 'dark', accent: '#f43f5e', swatch: 'linear-gradient(135deg, #11090d 35%, #f43f5e 100%)' },
    { id: 'amber-gold', name: 'Amber Gold', sub: 'Onyx & brushed gold', group: 'dark', accent: '#f59e0b', swatch: 'linear-gradient(135deg, #100d09 35%, #f59e0b 100%)' },
    { id: 'alabaster-cobalt', name: 'Alabaster Cobalt', sub: 'Crisp porcelain & cobalt', group: 'light', accent: '#2563eb', swatch: 'linear-gradient(135deg, #f3f6fb 40%, #2563eb 100%)' },
    { id: 'nordic-mint', name: 'Nordic Mint', sub: 'Airy mist & teal', group: 'light', accent: '#0d9488', swatch: 'linear-gradient(135deg, #f0f6f4 40%, #0d9488 100%)' },
    { id: 'warm-sand', name: 'Warm Sand', sub: 'Editorial ivory & amber', group: 'light', accent: '#d97706', swatch: 'linear-gradient(135deg, #f8f4ee 40%, #d97706 100%)' },
    { id: 'system', name: 'System Auto', sub: 'Matches OS appearance', group: 'auto', accent: '#6366f1', swatch: 'linear-gradient(90deg, #f3f6fb 50%, #090b14 50%)' }
  ];

  const LEGACY_MAP = {
    'ultraviolet': 'obsidian-indigo',
    'sunny-citrus': 'warm-sand',
    'cyber-aurora': 'midnight-ocean',
    'sunset-magenta': 'crimson-noir',
    'frost-cobalt': 'alabaster-cobalt'
  };

  let pinBuffer = '';

  function normalizeThemeId(pref) {
    const mapped = LEGACY_MAP[pref] || pref;
    return THEMES.some((t) => t.id === mapped) ? mapped : 'obsidian-indigo';
  }

  function resolveEffectiveTheme(pref) {
    const id = normalizeThemeId(pref);
    if (id === 'system') {
      const isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      return isDark ? 'obsidian-indigo' : 'alabaster-cobalt';
    }
    return id;
  }

  function getThemeMeta(id) {
    return THEMES.find((t) => t.id === id) || THEMES[0];
  }

  function renderThemeDropdown(activePref) {
    const menu = document.getElementById('theme-dropdown-menu');
    const btnSwatch = document.getElementById('theme-btn-swatch');
    const btnLabel = document.getElementById('theme-btn-label');

    const activeMeta = getThemeMeta(activePref);
    if (btnSwatch) btnSwatch.style.background = activeMeta.swatch;
    if (btnLabel) btnLabel.textContent = activeMeta.name;
    if (!menu) return;

    const groups = [
      { key: 'dark', label: 'Dark Themes' },
      { key: 'light', label: 'Light Themes' },
      { key: 'auto', label: 'Adaptive' }
    ];

    const html = groups.map((g) => {
      const items = THEMES.filter((t) => t.group === g.key);
      return `
        <div class="theme-menu-group-label">${g.label}</div>
        ${items.map((t) => {
          const isActive = t.id === activePref;
          return `
            <button type="button" class="theme-menu-item ${isActive ? 'active' : ''}" data-theme-choice="${t.id}" role="menuitemradio" aria-checked="${isActive}">
              <span class="theme-menu-left">
                <span class="theme-swatch-pill" style="background:${t.swatch};"></span>
                <span>
                  <span class="theme-menu-name">${t.name}</span>
                  <span class="theme-menu-sub">${t.sub}</span>
                </span>
              </span>
              ${isActive ? '<span class="theme-menu-check">✓</span>' : ''}
            </button>
          `;
        }).join('')}
      `;
    }).join('');

    menu.innerHTML = `${html}
      <div class="theme-menu-footer">
        <button type="button" class="theme-menu-footer-btn" id="theme-menu-customize-btn">Customize Accent in Settings →</button>
      </div>
    `;
  }

  function renderSettingsThemeCards(activePref) {
    const grid = document.getElementById('theme-selector-cards');
    if (!grid) return;

    grid.innerHTML = THEMES.map((t) => `
      <button type="button" class="theme-preset-card ${t.id === activePref ? 'active' : ''}" data-theme-choice="${t.id}">
        <span class="swatch" style="background:${t.swatch};"></span>
        <strong>${t.name}</strong>
        <small>${t.sub}</small>
      </button>
    `).join('');
  }

  function applySavedTheme() {
    const settings = StorageService.getSettings();
    const pref = normalizeThemeId(settings.theme);
    const effective = resolveEffectiveTheme(pref);
    document.documentElement.setAttribute('data-theme', effective);

    const root = document.documentElement.style;
    const customVars = ['--accent', '--accent-secondary', '--accent-contrast', '--accent-soft', '--accent-ring', '--accent-glow'];

    if (settings.accentColor && /^#[0-9a-fA-F]{6}$/.test(settings.accentColor)) {
      const hex = settings.accentColor;
      root.setProperty('--accent', hex);
      root.setProperty('--accent-secondary', hex);
      root.setProperty('--accent-contrast', Utils.getContrastColor(hex));
      root.setProperty('--accent-soft', Utils.hexToRgba(hex, 0.16));
      root.setProperty('--accent-ring', `0 0 0 3px ${Utils.hexToRgba(hex, 0.28)}`);
      root.setProperty('--accent-glow', `0 8px 24px ${Utils.hexToRgba(hex, 0.32)}`);
    } else {
      customVars.forEach((v) => root.removeProperty(v));
    }

    const picker = document.getElementById('setting-accent-color');
    if (picker) picker.value = settings.accentColor || getThemeMeta(effective).accent;

    renderThemeDropdown(pref);
    renderSettingsThemeCards(pref);
  }

  function selectTheme(themeId, silent = false) {
    const valid = normalizeThemeId(themeId);
    StorageService.updateSettings({ theme: valid, accentColor: '' });
    applySavedTheme();
    closeThemeDropdown();
    if (!silent) Utils.showToast(`Theme: ${getThemeMeta(valid).name}`);
  }

  function toggleThemeDropdown() {
    const menu = document.getElementById('theme-dropdown-menu');
    const btn = document.getElementById('theme-dropdown-btn');
    if (!menu || !btn) return;
    const willOpen = menu.classList.contains('hidden');
    menu.classList.toggle('hidden', !willOpen);
    btn.setAttribute('aria-expanded', String(willOpen));
  }

  function closeThemeDropdown() {
    const menu = document.getElementById('theme-dropdown-menu');
    const btn = document.getElementById('theme-dropdown-btn');
    if (menu) menu.classList.add('hidden');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function renderSettingsView() {
    const settings = StorageService.getSettings();
    applySavedTheme();
    Utils.syncCurrencyLabels();

    document.getElementById('setting-currency').value = settings.currency || '₹';
    document.getElementById('setting-number-format').value = settings.numberFormat || 'en-IN';
    document.getElementById('setting-date-format').value = settings.dateFormat || 'DD MMM YYYY';

    const accSelect = document.getElementById('setting-default-account');
    accSelect.innerHTML = StorageService.getAccounts()
      .map((a) => `<option value="${a.id}">${Utils.escapeHtml(a.name)}</option>`)
      .join('');
    accSelect.value = settings.defaultAccount;

    const catSelect = document.getElementById('setting-default-category');
    catSelect.innerHTML = Utils.EXPENSE_CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join('');
    catSelect.value = settings.defaultCategory;

    const pinEnabled = Boolean(settings.pinEnabled);
    document.getElementById('setting-pin-enabled').checked = pinEnabled;
    document.getElementById('pin-setup-box').classList.toggle('hidden', !pinEnabled);
    document.getElementById('setting-pin-code').value = settings.pinCode || '';
  }

  function getBudgetStatuses() {
    const transactions = StorageService.getTransactions();
    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const spentByCategory = new Map();
    for (const t of transactions) {
      if (t.type !== 'expense') continue;
      if (!Utils.toLocalDateKey(t.date).startsWith(monthPrefix)) continue;
      spentByCategory.set(t.category, (spentByCategory.get(t.category) || 0) + Utils.toPaise(t.amount));
    }

    return StorageService.getBudgets().map((b) => {
      const spentPaise = spentByCategory.get(b.category) || 0;
      const spent = Utils.fromPaise(spentPaise);
      const remaining = Utils.fromPaise(Utils.toPaise(b.limitAmount) - spentPaise);
      const percent = b.limitAmount > 0 ? Math.round((spent / b.limitAmount) * 100) : 0;
      return { ...b, spent, remaining, percent };
    });
  }

  function renderBudgetList() {
    Utils.syncCurrencyLabels();
    const catSelect = document.getElementById('budget-category');
    if (catSelect) {
      catSelect.innerHTML = Utils.EXPENSE_CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join('');
    }

    const container = document.getElementById('budget-list-container');
    if (!container) return;
    const statuses = getBudgetStatuses();

    if (!statuses.length) {
      container.innerHTML = `<div class="empty-state"><p>No monthly budgets set yet.</p></div>`;
      return;
    }

    container.innerHTML = statuses.map((s) => {
      const fillClass = s.percent >= 100 ? 'over' : s.percent >= 80 ? 'warn' : '';
      const statusText = s.remaining < 0
        ? `<span class="text-expense">Over by ${Utils.formatCurrency(Math.abs(s.remaining))}</span>`
        : `Left: <strong>${Utils.formatCurrency(s.remaining)}</strong>`;

      return `
        <div class="budget-item">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong>${Utils.escapeHtml(s.category)} (${s.percent}%)</strong>
            <button type="button" class="btn btn-sm btn-ghost text-expense" data-del-budget="${s.id}">Remove</button>
          </div>
          <div class="progress-track"><div class="progress-fill ${fillClass}" style="width:${Math.min(s.percent, 100)}%;"></div></div>
          <div style="display:flex; justify-content:space-between; font-size:0.82rem;">
            <span>${Utils.formatCurrency(s.spent)} / ${Utils.formatCurrency(s.limitAmount)}</span>
            <span>${statusText}</span>
          </div>
        </div>
      `;
    }).join('');
  }

  function openBudgetModal() {
    renderBudgetList();
    document.getElementById('budget-modal').classList.remove('hidden');
  }

  function checkInitialPinLock() {
    const settings = StorageService.getSettings();
    if (settings.pinEnabled && /^\d{4}$/.test(settings.pinCode)) {
      pinBuffer = '';
      updatePinDots();
      document.getElementById('pin-lock-screen').classList.remove('hidden');
    }
  }

  function updatePinDots() {
    document.querySelectorAll('#pin-dots span').forEach((dot, idx) => {
      dot.classList.toggle('filled', idx < pinBuffer.length);
    });
  }

  function handlePinKey(key) {
    const err = document.getElementById('pin-error');
    err.classList.add('hidden');
    if (key === 'clear') pinBuffer = '';
    else if (key === 'back') pinBuffer = pinBuffer.slice(0, -1);
    else if (pinBuffer.length < 4 && /^\d$/.test(key)) pinBuffer += key;
    updatePinDots();

    if (pinBuffer.length === 4) {
      if (pinBuffer === StorageService.getSettings().pinCode) {
        document.getElementById('pin-lock-screen').classList.add('hidden');
        pinBuffer = '';
      } else {
        err.classList.remove('hidden');
        pinBuffer = '';
        setTimeout(updatePinDots, 240);
      }
    }
  }

  function bindEvents() {
  //   // Topbar Theme Dropdown toggle
  //   document.getElementById('topbar-theme-select')?.addEventListener('change', (e) => {
  //     const chosen = e.target.value;
  //     StorageService.updateSettings({ theme: chosen, accentColor: '' });
  //     applySavedTheme();
  //     const label = e.target.options[e.target.selectedIndex]?.text || chosen;
  //     Utils.showToast(`Theme: ${label}`);
  //   });

    // Theme selection inside dropdown menu
    document.getElementById('theme-dropdown-menu')?.addEventListener('click', (e) => {
      if (e.target.closest('#theme-menu-customize-btn')) {
        closeThemeDropdown();
        App.navigateTo('settings');
        return;
      }
      const item = e.target.closest('[data-theme-choice]');
      if (item) selectTheme(item.dataset.themeChoice);
    });

    // Theme selection inside Settings gallery
    document.getElementById('theme-selector-cards')?.addEventListener('click', (e) => {
      const card = e.target.closest('[data-theme-choice]');
      if (card) selectTheme(card.dataset.themeChoice);
    });

    // System OS dark/light change listener
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (mq?.addEventListener) {
      mq.addEventListener('change', () => {
        if (normalizeThemeId(StorageService.getSettings().theme) === 'system') {
          applySavedTheme();
        }
      });
    }

    document.getElementById('setting-accent-color')?.addEventListener('input', (e) => {
      StorageService.updateSettings({ accentColor: e.target.value });
      applySavedTheme();
    });

    document.getElementById('reset-accent-btn')?.addEventListener('click', () => {
      StorageService.updateSettings({ accentColor: '' });
      applySavedTheme();
      Utils.showToast('Accent reset to theme default.');
    });

    const settingBindings = [
      ['setting-currency', 'currency', true],
      ['setting-number-format', 'numberFormat', true],
      ['setting-date-format', 'dateFormat', true],
      ['setting-default-account', 'defaultAccount', false],
      ['setting-default-category', 'defaultCategory', false]
    ];

    settingBindings.forEach(([id, key, refresh]) => {
      document.getElementById(id)?.addEventListener('change', (e) => {
        StorageService.updateSettings({ [key]: e.target.value });
        Utils.syncCurrencyLabels();
        if (refresh) App.refreshAllViews();
      });
    });

    document.getElementById('setting-pin-enabled')?.addEventListener('change', (e) => {
      const enabled = e.target.checked;
      document.getElementById('pin-setup-box').classList.toggle('hidden', !enabled);
      if (!enabled) {
        StorageService.updateSettings({ pinEnabled: false });
        Utils.showToast('PIN lock disabled.');
      }
    });

    document.getElementById('save-pin-btn')?.addEventListener('click', () => {
      const val = document.getElementById('setting-pin-code').value.trim();
      if (!/^\d{4}$/.test(val)) return Utils.showToast('Enter a valid 4-digit PIN.', 'error');
      StorageService.updateSettings({ pinEnabled: true, pinCode: val });
      Utils.showToast('4-digit demo PIN saved.', 'success');
    });

    document.getElementById('pin-keypad')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-key]');
      if (btn) handlePinKey(btn.dataset.key);
    });

    // Desktop keyboard support for PIN lock overlay
    document.addEventListener('keydown', (e) => {
      const lockScreen = document.getElementById('pin-lock-screen');
      if (!lockScreen || lockScreen.classList.contains('hidden')) return;
      if (/^\d$/.test(e.key)) handlePinKey(e.key);
      else if (e.key === 'Backspace') handlePinKey('back');
      else if (e.key === 'Escape' || e.key === 'Delete') handlePinKey('clear');
    });

    document.getElementById('budget-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const category = document.getElementById('budget-category').value;
      const limitAmount = Number(document.getElementById('budget-limit').value);
      if (!category || !Number.isFinite(limitAmount) || limitAmount <= 0) return;

      const budgets = [...StorageService.getBudgets()];
      const idx = budgets.findIndex((b) => b.category === category);
      if (idx >= 0) budgets[idx] = { ...budgets[idx], limitAmount };
      else budgets.push({ id: Utils.generateId('bud'), category, limitAmount });

      StorageService.setBudgets(budgets);
      document.getElementById('budget-limit').value = '';
      renderBudgetList();
      App.refreshAllViews();
      Utils.showToast(`Budget saved for ${category}.`, 'success');
    });

    document.getElementById('budget-list-container')?.addEventListener('click', (e) => {
      const del = e.target.closest('[data-del-budget]');
      if (!del) return;
      StorageService.setBudgets(StorageService.getBudgets().filter((b) => b.id !== del.dataset.delBudget));
      renderBudgetList();
      App.refreshAllViews();
    });
  }

  return {
    applySavedTheme,
    closeThemeDropdown,
    renderSettingsView,
    getBudgetStatuses,
    openBudgetModal,
    checkInitialPinLock,
    bindEvents
  };
})();
