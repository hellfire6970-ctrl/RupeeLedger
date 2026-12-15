/**
 * dashboard.js
 * Personal finance summary metrics, Accounts slide carousel, and crisp SVG charts.
 */

const DashboardModule = (() => {
  let activeRange = 'month';
  let customStart = '';
  let customEnd = '';

  const ACCOUNT_ICONS = {
    'Cash': '₹',
    'Bank': '🏦',
    'Savings': '◈',
    'UPI / Wallet': '⚡',
    'Credit Card': '▭'
  };

  function getRangeBounds(range = activeRange, startOverride = customStart, endOverride = customEnd) {
    const now = new Date();
    const todayStr = Utils.toLocalDateKey(now.toISOString());

    if (range === 'today') return { start: todayStr, end: todayStr, label: 'Today' };

    if (range === 'week') {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      return { start: Utils.toLocalDateKey(d.toISOString()), end: todayStr, label: 'This Week' };
    }

    if (range === 'month') {
      const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      return { start, end: todayStr, label: 'This Month' };
    }

    if (range === 'year') {
      return { start: `${now.getFullYear()}-01-01`, end: todayStr, label: 'This Year' };
    }

    if (range === 'custom') {
      return {
        start: startOverride || '1970-01-01',
        end: endOverride || '2999-12-31',
        label: 'Custom Range'
      };
    }

    return { start: '1970-01-01', end: '2999-12-31', label: 'All Time' };
  }

  function computeDashboardMetrics(balanceMap = null) {
    const transactions = StorageService.getTransactions();
    const now = new Date();
    const todayKey = Utils.toLocalDateKey(now.toISOString());
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const bounds = getRangeBounds();

    let rangeIncPaise = 0;
    let rangeExpPaise = 0;
    let todayIncPaise = 0;
    let todayExpPaise = 0;
    let monthIncPaise = 0;
    let monthExpPaise = 0;
    const categoryTotalsPaise = {};

    for (const tx of transactions) {
      if (tx.type === 'transfer') continue;

      const dayKey = Utils.toLocalDateKey(tx.date);
      const amtPaise = Utils.toPaise(tx.amount);

      if (dayKey === todayKey) {
        if (tx.type === 'income') todayIncPaise += amtPaise;
        else if (tx.type === 'expense') todayExpPaise += amtPaise;
      }

      if (dayKey.startsWith(monthPrefix)) {
        if (tx.type === 'income') monthIncPaise += amtPaise;
        else if (tx.type === 'expense') monthExpPaise += amtPaise;
      }

      if (dayKey >= bounds.start && dayKey <= bounds.end) {
        if (tx.type === 'income') {
          rangeIncPaise += amtPaise;
        } else if (tx.type === 'expense') {
          rangeExpPaise += amtPaise;
          categoryTotalsPaise[tx.category] = (categoryTotalsPaise[tx.category] || 0) + amtPaise;
        }
      }
    }

    return {
      totalBalance: AccountsModule.calculateCombinedBalance(balanceMap),
      rangeLabel: bounds.label,
      rangeIncome: Utils.fromPaise(rangeIncPaise),
      rangeExpense: Utils.fromPaise(rangeExpPaise),
      rangeNet: Utils.fromPaise(rangeIncPaise - rangeExpPaise),
      todayIncome: Utils.fromPaise(todayIncPaise),
      todayExpense: Utils.fromPaise(todayExpPaise),
      monthIncome: Utils.fromPaise(monthIncPaise),
      monthExpense: Utils.fromPaise(monthExpPaise),
      categoryBreakdown: Object.entries(categoryTotalsPaise)
        .map(([category, paise]) => ({ category, amount: Utils.fromPaise(paise) }))
        .sort((a, b) => b.amount - a.amount)
    };
  }

  function renderIncomeExpenseSVG(container, income, expense) {
    const baseline = 148;
    const maxH = 112;
    const maxVal = Math.max(income, expense, 1);

    const incH = income > 0 ? Math.max(Math.round((income / maxVal) * maxH), 6) : 3;
    const expH = expense > 0 ? Math.max(Math.round((expense / maxVal) * maxH), 6) : 3;
    const incY = baseline - incH;
    const expY = baseline - expH;

    container.innerHTML = `
      <svg viewBox="0 0 320 185" width="100%" height="185" role="img" aria-label="Income versus Expense Chart">
        <line x1="36" y1="36" x2="284" y2="36" stroke="var(--border-subtle)" stroke-dasharray="3 4" />
        <line x1="36" y1="92" x2="284" y2="92" stroke="var(--border-subtle)" stroke-dasharray="3 4" />
        <line x1="36" y1="${baseline}" x2="284" y2="${baseline}" stroke="var(--border-default)" stroke-width="1.5" />

        <rect x="74" y="${incY}" width="58" height="${incH}" rx="7" fill="var(--color-income)" opacity="${income > 0 ? 1 : 0.3}" />
        <text x="103" y="${incY - 8}" text-anchor="middle" fill="var(--text-primary)" font-size="11" font-weight="700">
          ${Utils.formatCurrency(income)}
        </text>
        <text x="103" y="168" text-anchor="middle" fill="var(--text-secondary)" font-size="12" font-weight="600">Income</text>

        <rect x="188" y="${expY}" width="58" height="${expH}" rx="7" fill="var(--color-expense)" opacity="${expense > 0 ? 1 : 0.3}" />
        <text x="217" y="${expY - 8}" text-anchor="middle" fill="var(--text-primary)" font-size="11" font-weight="700">
          ${Utils.formatCurrency(expense)}
        </text>
        <text x="217" y="168" text-anchor="middle" fill="var(--text-secondary)" font-size="12" font-weight="600">Expenses</text>
      </svg>
    `;
  }

  function renderSpendingOverviewSVG(container, categoryBreakdown) {
    if (!categoryBreakdown.length) {
      container.innerHTML = `<p class="muted-text">No expenses recorded in this period.</p>`;
      return;
    }

    const top = categoryBreakdown.slice(0, 5);
    const total = categoryBreakdown.reduce((sum, item) => sum + item.amount, 0) || 1;
    const palette = ['var(--accent)', '#10b981', '#f59e0b', '#f43f5e', '#38bdf8'];

    const rowsHtml = top.map((item, idx) => {
      const pct = Math.max(Math.round((item.amount / total) * 100), 1);
      const color = palette[idx % palette.length];
      return `
        <div style="margin-bottom:0.65rem; width:100%;">
          <div style="display:flex; justify-content:space-between; font-size:0.82rem; margin-bottom:0.22rem;">
            <span><strong>${Utils.escapeHtml(item.category)}</strong> <span class="muted-text">(${pct}%)</span></span>
            <strong style="font-variant-numeric:tabular-nums;">${Utils.formatCurrency(item.amount)}</strong>
          </div>
          <div class="progress-track" style="margin:0;">
            <div class="progress-fill" style="width:${pct}%; background:${color};"></div>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = `<div style="width:100%;">${rowsHtml}</div>`;
  }

  function renderBudgetAlertPreview() {
    const box = document.getElementById('dash-budget-preview');
    if (!box) return;
    const statuses = SettingsModule.getBudgetStatuses();
    const warnings = statuses.filter((s) => s.percent >= 80);

    if (warnings.length === 0) {
      box.classList.add('hidden');
      return;
    }

    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="card-header" style="margin-bottom:0.4rem;">
        <h3>Budget Alerts</h3>
        <button type="button" class="link-btn" data-open-budgets>Manage Budgets</button>
      </div>
      ${warnings.map((w) => `
        <p class="muted-text" style="margin-top:0.25rem;">
          <strong class="${w.percent >= 100 ? 'text-expense' : ''}">${Utils.escapeHtml(w.category)}</strong>:
          Spent ${Utils.formatCurrency(w.spent)} of ${Utils.formatCurrency(w.limitAmount)} (${w.percent}%)
        </p>
      `).join('')}
    `;
  }

  function updateSliderIndicators() {
    const track = document.getElementById('dash-accounts-list');
    const dotsWrap = document.getElementById('dash-accounts-dots');
    const prevBtn = document.getElementById('dash-acc-prev');
    const nextBtn = document.getElementById('dash-acc-next');
    if (!track) return;

    const cards = track.querySelectorAll('.acc-slide-card');
    if (prevBtn && nextBtn) {
      prevBtn.disabled = track.scrollLeft <= 4;
      nextBtn.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    }

    if (!dotsWrap || cards.length <= 1) return;
    const cardWidth = cards[0].offsetWidth + 12.8;
    const activeIndex = Math.min(
      Math.max(Math.round(track.scrollLeft / Math.max(cardWidth, 1)), 0),
      cards.length - 1
    );

    dotsWrap.querySelectorAll('.slider-dot').forEach((dot, idx) => {
      dot.classList.toggle('active', idx === activeIndex);
    });
  }

  function renderAccountsSlider(balanceMap) {
    const accounts = StorageService.getAccounts();
    const txCountMap = AccountsModule.getAccountTxCountMap();
    const track = document.getElementById('dash-accounts-list');
    const dotsWrap = document.getElementById('dash-accounts-dots');
    if (!track) return;

    track.innerHTML = accounts.map((acc) => {
      const bal = balanceMap.get(acc.id) || 0;
      const count = txCountMap.get(acc.id) || 0;
      const icon = ACCOUNT_ICONS[acc.accountType] || '●';

      return `
        <div class="acc-slide-card" data-dash-acc="${acc.id}" data-acc-type="${Utils.escapeHtml(acc.accountType)}" role="button" tabindex="0">
          <div class="acc-slide-top">
            <span class="acc-mini-type">${Utils.escapeHtml(acc.accountType)}</span>
            <span class="acc-slide-icon">${icon}</span>
          </div>
          <div class="acc-mini-name">${Utils.escapeHtml(acc.name)}</div>
          <div class="acc-slide-footer">
            <div class="acc-mini-bal ${bal < 0 ? 'text-expense' : ''}">${Utils.formatCurrency(bal)}</div>
            <span class="acc-slide-meta">${count} ${count === 1 ? 'entry' : 'entries'}</span>
          </div>
        </div>
      `;
    }).join('');

    if (dotsWrap) {
      dotsWrap.innerHTML = accounts.length > 1
        ? accounts.map((_, idx) => `<button type="button" class="slider-dot ${idx === 0 ? 'active' : ''}" data-slide-dot="${idx}" aria-label="Go to account ${idx + 1}"></button>`).join('')
        : '';
    }

    requestAnimationFrame(updateSliderIndicators);
  }

  function renderDashboard() {
    const balanceMap = AccountsModule.getAccountBalanceMap();
    const accountMap = AccountsModule.getAccountMap();
    const metrics = computeDashboardMetrics(balanceMap);

    document.getElementById('dash-total-balance').textContent = Utils.formatCurrency(metrics.totalBalance);

    const netPill = document.getElementById('dash-range-net');
    if (netPill) {
      netPill.textContent = `${metrics.rangeLabel}: ${Utils.formatCurrency(metrics.rangeNet, null, true)}`;
      netPill.className = `hero-net-pill ${metrics.rangeNet > 0 ? 'text-income' : metrics.rangeNet < 0 ? 'text-expense' : ''}`;
    }

    document.getElementById('dash-range-inc-label').textContent = `${metrics.rangeLabel} Income`;
    document.getElementById('dash-range-exp-label').textContent = `${metrics.rangeLabel} Expenses`;
    document.getElementById('dash-chart-period-badge').textContent = metrics.rangeLabel;

    document.getElementById('dash-range-income').textContent = Utils.formatCurrency(metrics.rangeIncome);
    document.getElementById('dash-range-expense').textContent = Utils.formatCurrency(metrics.rangeExpense);
    document.getElementById('dash-today-income').textContent = Utils.formatCurrency(metrics.todayIncome);
    document.getElementById('dash-today-expense').textContent = Utils.formatCurrency(metrics.todayExpense);
    document.getElementById('dash-month-income').textContent = Utils.formatCurrency(metrics.monthIncome);
    document.getElementById('dash-month-expense').textContent = Utils.formatCurrency(metrics.monthExpense);

    renderAccountsSlider(balanceMap);

    renderIncomeExpenseSVG(
      document.getElementById('dash-inc-exp-chart'),
      metrics.rangeIncome,
      metrics.rangeExpense
    );
    renderSpendingOverviewSVG(
      document.getElementById('dash-spending-chart'),
      metrics.categoryBreakdown
    );

    renderBudgetAlertPreview();

    const recent = [...StorageService.getTransactions()]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 5);

    const recentContainer = document.getElementById('dash-recent-transactions');
    if (recent.length === 0) {
      recentContainer.innerHTML = `
        <div class="empty-state">
          <h4>Your personal cash book is empty</h4>
          <p>Tap "+ Income" or "− Expense" above to log your first transaction.</p>
        </div>
      `;
    } else {
      recentContainer.innerHTML = recent.map((tx) => TransactionsModule.renderTransactionRowHTML(tx, null, accountMap)).join('');
    }
  }

  function slideAccountsBy(direction) {
    const track = document.getElementById('dash-accounts-list');
    if (!track) return;
    const card = track.querySelector('.acc-slide-card');
    const step = card ? card.offsetWidth + 13 : 260;
    track.scrollBy({ left: direction * step, behavior: 'smooth' });
  }

  function bindEvents() {
    document.getElementById('dashboard-range-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      activeRange = btn.dataset.range;
      document.querySelectorAll('#dashboard-range-tabs .seg-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });

      const customBox = document.getElementById('dashboard-custom-dates');
      customBox.classList.toggle('hidden', activeRange !== 'custom');

      if (activeRange === 'custom') {
        const startEl = document.getElementById('dash-start-date');
        const endEl = document.getElementById('dash-end-date');
        const today = Utils.toLocalDateKey(new Date().toISOString());
        if (!startEl.value) startEl.value = `${today.slice(0, 8)}01`;
        if (!endEl.value) endEl.value = today;
      } else {
        renderDashboard();
      }
    });

    document.getElementById('dash-apply-custom')?.addEventListener('click', () => {
      const s = document.getElementById('dash-start-date').value;
      const e = document.getElementById('dash-end-date').value;
      if (s && e && s > e) {
        Utils.showToast('Start date cannot be after end date.', 'error');
        return;
      }
      customStart = s;
      customEnd = e;
      renderDashboard();
    });

    // Accounts slide carousel interactions
    const track = document.getElementById('dash-accounts-list');
    if (track) {
      let scrollTicking = false;
      track.addEventListener('scroll', () => {
        if (!scrollTicking) {
          scrollTicking = true;
          requestAnimationFrame(() => {
            updateSliderIndicators();
            scrollTicking = false;
          });
        }
      }, { passive: true });

      track.addEventListener('click', (e) => {
        const card = e.target.closest('[data-dash-acc]');
        if (!card) return;
        App.navigateTo('accounts');
        AccountsModule.openAccountLedger(card.dataset.dashAcc);
      });

      track.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const card = e.target.closest('[data-dash-acc]');
        if (!card) return;
        e.preventDefault();
        App.navigateTo('accounts');
        AccountsModule.openAccountLedger(card.dataset.dashAcc);
      });
    }

    document.getElementById('dash-acc-prev')?.addEventListener('click', () => slideAccountsBy(-1));
    document.getElementById('dash-acc-next')?.addEventListener('click', () => slideAccountsBy(1));

    document.getElementById('dash-accounts-dots')?.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-slide-dot]');
      if (!dot || !track) return;
      const idx = Number(dot.dataset.slideDot);
      const cards = track.querySelectorAll('.acc-slide-card');
      if (cards[idx]) {
        cards[idx].scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
      }
    });

    window.addEventListener('resize', Utils.debounce(updateSliderIndicators, 150));
  }

  return {
    computeDashboardMetrics,
    renderDashboard,
    bindEvents
  };
})();