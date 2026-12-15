/**
 * reports.js
 * Personal finance reports, accurate SVG charts, and CSV / PDF exports.
 */

const ReportsModule = (() => {
  function getReportFilters() {
    const period = document.getElementById('report-period')?.value || 'monthly';
    const focusType = document.getElementById('report-type')?.value || 'all';
    const accountId = document.getElementById('report-account')?.value || 'all';
    const now = new Date();
    const todayKey = Utils.toLocalDateKey(now.toISOString());

    let start = '1970-01-01';
    let end = '2999-12-31';
    let dayCount = 30;

    if (period === 'daily') {
      start = todayKey;
      end = todayKey;
      dayCount = 1;
    } else if (period === 'weekly') {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      start = Utils.toLocalDateKey(d.toISOString());
      end = todayKey;
      dayCount = 7;
    } else if (period === 'monthly') {
      start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      end = todayKey;
      dayCount = Math.max(now.getDate(), 1);
    } else if (period === 'yearly') {
      start = `${now.getFullYear()}-01-01`;
      end = todayKey;
      const startOfYear = new Date(now.getFullYear(), 0, 1);
      dayCount = Math.max(Math.ceil((now - startOfYear) / 86400000), 1);
    } else if (period === 'custom') {
      start = document.getElementById('report-start-date')?.value || '1970-01-01';
      end = document.getElementById('report-end-date')?.value || '2999-12-31';
      if (start !== '1970-01-01' && end !== '2999-12-31') {
        const diff = (new Date(end) - new Date(start)) / 86400000;
        dayCount = Math.max(Math.round(diff) + 1, 1);
      }
    }

    return { period, focusType, accountId, start, end, dayCount };
  }

  function getFilteredReportTransactions() {
    const f = getReportFilters();
    return StorageService.getTransactions().filter((tx) => {
      if (tx.type === 'transfer') return false;
      if (f.focusType !== 'all' && tx.type !== f.focusType) return false;
      if (f.accountId !== 'all' && tx.accountId !== f.accountId) return false;

      const dayKey = Utils.toLocalDateKey(tx.date);
      return dayKey >= f.start && dayKey <= f.end;
    });
  }

  function computeReportData() {
    const filters = getReportFilters();
    const txs = getFilteredReportTransactions();
    const accountMap = AccountsModule.getAccountMap();
    const balanceMap = AccountsModule.getAccountBalanceMap();

    let incPaise = 0;
    let expPaise = 0;
    let maxExp = 0;
    let maxInc = 0;

    const byCategory = {};
    const byAccount = {};

    for (const tx of txs) {
      const p = Utils.toPaise(tx.amount);
      if (tx.type === 'income') {
        incPaise += p;
        if (tx.amount > maxInc) maxInc = tx.amount;
      } else if (tx.type === 'expense') {
        expPaise += p;
        if (tx.amount > maxExp) maxExp = tx.amount;
      }

      const catKey = `${tx.type}:${tx.category}`;
      if (!byCategory[catKey]) {
        byCategory[catKey] = { category: tx.category, type: tx.type, count: 0, paise: 0 };
      }
      byCategory[catKey].count += 1;
      byCategory[catKey].paise += p;

      if (!byAccount[tx.accountId]) {
        byAccount[tx.accountId] = {
          accountId: tx.accountId,
          name: AccountsModule.getAccountName(tx.accountId, accountMap),
          incPaise: 0,
          expPaise: 0
        };
      }
      if (tx.type === 'income') byAccount[tx.accountId].incPaise += p;
      if (tx.type === 'expense') byAccount[tx.accountId].expPaise += p;
    }

    return {
      filters,
      balanceMap,
      transactions: txs,
      totalIncome: Utils.fromPaise(incPaise),
      totalExpense: Utils.fromPaise(expPaise),
      netBalance: Utils.fromPaise(incPaise - expPaise),
      txCount: txs.length,
      maxExpense: maxExp,
      maxIncome: maxInc,
      avgDailySpend: Utils.fromPaise(Math.round(expPaise / filters.dayCount)),
      categories: Object.values(byCategory)
        .map((c) => ({ ...c, amount: Utils.fromPaise(c.paise) }))
        .sort((a, b) => b.amount - a.amount),
      accountsSummary: Object.values(byAccount).map((a) => ({
        ...a,
        income: Utils.fromPaise(a.incPaise),
        expense: Utils.fromPaise(a.expPaise),
        net: Utils.fromPaise(a.incPaise - a.expPaise),
        currentBalance: balanceMap.get(a.accountId) || 0
      }))
    };
  }

  function renderBarChart(container, income, expense) {
    const baseline = 148;
    const maxH = 112;
    const maxVal = Math.max(income, expense, 1);
    const hInc = income > 0 ? Math.max(Math.round((income / maxVal) * maxH), 6) : 3;
    const hExp = expense > 0 ? Math.max(Math.round((expense / maxVal) * maxH), 6) : 3;

    container.innerHTML = `
      <svg viewBox="0 0 320 185" width="100%" height="185">
        <line x1="36" y1="36" x2="284" y2="36" stroke="var(--border-subtle)" stroke-dasharray="3 4" />
        <line x1="36" y1="92" x2="284" y2="92" stroke="var(--border-subtle)" stroke-dasharray="3 4" />
        <line x1="36" y1="${baseline}" x2="284" y2="${baseline}" stroke="var(--border-default)" stroke-width="1.5" />

        <rect x="74" y="${baseline - hInc}" width="58" height="${hInc}" rx="7" fill="var(--color-income)" opacity="${income > 0 ? 1 : 0.3}" />
        <text x="103" y="${baseline - hInc - 8}" text-anchor="middle" fill="var(--text-primary)" font-size="11" font-weight="700">${Utils.formatCurrency(income)}</text>
        <text x="103" y="168" text-anchor="middle" fill="var(--text-secondary)" font-size="12">Income</text>

        <rect x="188" y="${baseline - hExp}" width="58" height="${hExp}" rx="7" fill="var(--color-expense)" opacity="${expense > 0 ? 1 : 0.3}" />
        <text x="217" y="${baseline - hExp - 8}" text-anchor="middle" fill="var(--text-primary)" font-size="11" font-weight="700">${Utils.formatCurrency(expense)}</text>
        <text x="217" y="168" text-anchor="middle" fill="var(--text-secondary)" font-size="12">Expense</text>
      </svg>
    `;
  }

  function renderDoughnutChart(container, categories) {
    const expenseCats = categories.filter((c) => c.type === 'expense');
    const rawList = expenseCats.length > 0 ? expenseCats : categories;
    if (!rawList.length) {
      container.innerHTML = `<p class="muted-text">No category data for selected filters.</p>`;
      return;
    }

    // Group categories beyond top 5 into "Other" so the ring always sums to 100%
    const list = rawList.slice(0, 5);
    if (rawList.length > 5) {
      const otherAmt = rawList.slice(5).reduce((s, c) => s + c.amount, 0);
      list.push({ category: 'Other', amount: otherAmt });
    }

    const total = list.reduce((s, c) => s + c.amount, 0) || 1;
    const colors = ['var(--accent)', '#10b981', '#f59e0b', '#f43f5e', '#38bdf8', '#94a3b8'];
    const radius = 54;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    const slices = list.map((item, idx) => {
      const fraction = item.amount / total;
      const dash = fraction * circumference;
      const circle = `
        <circle cx="85" cy="90" r="${radius}" fill="transparent"
          stroke="${colors[idx % colors.length]}" stroke-width="20"
          stroke-dasharray="${dash} ${circumference - dash}"
          stroke-dashoffset="${-offset}" />
      `;
      offset += dash;
      return circle;
    }).join('');

    const legend = list.map((item, idx) => `
      <div style="display:flex; align-items:center; justify-content:space-between; font-size:0.79rem; gap:0.5rem; margin-bottom:0.35rem;">
        <span style="display:flex; align-items:center; gap:0.4rem; min-width:0;">
          <i style="width:9px; height:9px; border-radius:50%; background:${colors[idx % colors.length]}; display:inline-block; flex-shrink:0;"></i>
          <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${Utils.escapeHtml(item.category)}</span>
        </span>
        <strong>${Math.round((item.amount / total) * 100)}%</strong>
      </div>
    `).join('');

    container.innerHTML = `
      <div style="display:flex; align-items:center; gap:1rem; width:100%; flex-wrap:wrap; justify-content:center;">
        <svg viewBox="0 0 170 180" width="158" height="168">
          <g transform="rotate(-90 85 90)">${slices}</g>
          <text x="85" y="87" text-anchor="middle" fill="var(--text-secondary)" font-size="10" font-weight="600">Categories</text>
          <text x="85" y="103" text-anchor="middle" fill="var(--text-primary)" font-size="13" font-weight="800">${rawList.length}</text>
        </svg>
        <div style="flex:1; min-width:145px;">${legend}</div>
      </div>
    `;
  }

  function renderMonthlyTrendChart(container) {
    const allTxs = StorageService.getTransactions();
    const now = new Date();
    const monthBuckets = new Map();
    const months = [];

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short' });
      const entry = { key, label, paise: 0 };
      monthBuckets.set(key, entry);
      months.push(entry);
    }

    for (const tx of allTxs) {
      if (tx.type !== 'expense') continue;
      const prefix = Utils.toLocalDateKey(tx.date).slice(0, 7);
      const bucket = monthBuckets.get(prefix);
      if (bucket) bucket.paise += Utils.toPaise(tx.amount);
    }

    const amounts = months.map((m) => Utils.fromPaise(m.paise));
    const maxAmt = Math.max(...amounts, 1);
    const baseline = 142;

    const bars = months.map((m, i) => {
      const amt = amounts[i];
      const x = 28 + i * 48;
      const h = amt > 0 ? Math.max(Math.round((amt / maxAmt) * 102), 6) : 3;
      const y = baseline - h;
      return `
        <rect x="${x}" y="${y}" width="26" height="${h}" rx="6" fill="var(--accent)" opacity="${amt > 0 ? 1 : 0.25}">
          <title>${m.label}: ${Utils.formatCurrency(amt)}</title>
        </rect>
        <text x="${x + 13}" y="164" text-anchor="middle" fill="var(--text-secondary)" font-size="11">${m.label}</text>
      `;
    }).join('');

    container.innerHTML = `
      <svg viewBox="0 0 330 180" width="100%" height="180">
        <line x1="20" y1="40" x2="310" y2="40" stroke="var(--border-subtle)" stroke-dasharray="3 4" />
        <line x1="20" y1="91" x2="310" y2="91" stroke="var(--border-subtle)" stroke-dasharray="3 4" />
        <line x1="20" y1="${baseline}" x2="310" y2="${baseline}" stroke="var(--border-default)" stroke-width="1.5" />
        ${bars}
      </svg>
    `;
  }

  function renderAccountComparisonChart(container, balanceMap) {
    const accounts = StorageService.getAccounts();
    if (!accounts.length) {
      container.innerHTML = `<p class="muted-text">No accounts available.</p>`;
      return;
    }

    const items = accounts.map((a) => ({
      name: a.name,
      balance: balanceMap.get(a.id) || 0
    }));
    const maxAbs = Math.max(...items.map((b) => Math.abs(b.balance)), 1);

    container.innerHTML = `<div style="width:100%;">` + items.map((b) => {
      const pct = b.balance === 0 ? 0 : Math.max(Math.round((Math.abs(b.balance) / maxAbs) * 100), 3);
      const isNeg = b.balance < 0;
      return `
        <div style="margin-bottom:0.72rem;">
          <div style="display:flex; justify-content:space-between; font-size:0.83rem; margin-bottom:0.22rem;">
            <strong>${Utils.escapeHtml(b.name)}</strong>
            <span class="${isNeg ? 'text-expense' : ''}" style="font-variant-numeric:tabular-nums; font-weight:700;">${Utils.formatCurrency(b.balance)}</span>
          </div>
          <div class="progress-track" style="margin:0;">
            <div class="progress-fill ${isNeg ? 'over' : ''}" style="width:${pct}%;"></div>
          </div>
        </div>
      `;
    }).join('') + `</div>`;
  }

  function renderReportsView() {
    const accSel = document.getElementById('report-account');
    if (accSel) {
      const prev = accSel.value;
      accSel.innerHTML = `<option value="all">All Accounts</option>` +
        StorageService.getAccounts().map((a) => `<option value="${a.id}">${Utils.escapeHtml(a.name)}</option>`).join('');
      accSel.value = [...accSel.options].some((o) => o.value === prev) ? prev : 'all';
    }

    const data = computeReportData();

    document.getElementById('rep-total-inc').textContent = Utils.formatCurrency(data.totalIncome);
    document.getElementById('rep-total-exp').textContent = Utils.formatCurrency(data.totalExpense);

    const netEl = document.getElementById('rep-net-bal');
    netEl.textContent = Utils.formatCurrency(data.netBalance, null, true);
    netEl.className = `stat-val ${data.netBalance >= 0 ? 'text-income' : 'text-expense'}`;

    document.getElementById('rep-tx-count').textContent = data.txCount;
    document.getElementById('rep-max-exp').textContent = Utils.formatCurrency(data.maxExpense);
    document.getElementById('rep-avg-daily').textContent = Utils.formatCurrency(data.avgDailySpend);

    renderBarChart(document.getElementById('rep-bar-chart'), data.totalIncome, data.totalExpense);
    renderDoughnutChart(document.getElementById('rep-doughnut-chart'), data.categories);
    renderMonthlyTrendChart(document.getElementById('rep-trend-chart'));
    renderAccountComparisonChart(document.getElementById('rep-account-chart'), data.balanceMap);

    const catTable = document.getElementById('rep-category-table');
    if (data.categories.length === 0) {
      catTable.innerHTML = `<p class="muted-text">No category transactions in this period.</p>`;
    } else {
      catTable.innerHTML = `
        <table class="data-table">
          <thead><tr><th>Category</th><th>Type</th><th>Entries</th><th>Total</th></tr></thead>
          <tbody>
            ${data.categories.map((c) => `
              <tr>
                <td><strong>${Utils.escapeHtml(c.category)}</strong></td>
                <td style="text-transform:capitalize;">${c.type}</td>
                <td>${c.count}</td>
                <td class="${c.type === 'income' ? 'text-income' : 'text-expense'}"><strong>${Utils.formatCurrency(c.amount)}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    }

    const allAccounts = StorageService.getAccounts();
    const accTable = document.getElementById('rep-account-table');
    accTable.innerHTML = `
      <table class="data-table">
        <thead><tr><th>Account</th><th>Period In</th><th>Period Out</th><th>Current Balance</th></tr></thead>
        <tbody>
          ${allAccounts.map((acc) => {
            const match = data.accountsSummary.find((s) => s.accountId === acc.id) || { income: 0, expense: 0 };
            const curBal = data.balanceMap.get(acc.id) || 0;
            return `
              <tr>
                <td><strong>${Utils.escapeHtml(acc.name)}</strong></td>
                <td class="text-income">${Utils.formatCurrency(match.income)}</td>
                <td class="text-expense">${Utils.formatCurrency(match.expense)}</td>
                <td class="${curBal < 0 ? 'text-expense' : ''}"><strong>${Utils.formatCurrency(curBal)}</strong></td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  }

  function downloadCsvFile(filename, rows) {
    const csvContent = rows
      .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportFilteredTransactionsCSV() {
    const accountMap = AccountsModule.getAccountMap();
    const txs = getFilteredReportTransactions().sort((a, b) => new Date(b.date) - new Date(a.date));
    const header = ['Date', 'Type', 'Category', 'Account', 'Description', 'Amount'];
    const rows = txs.map((tx) => [
      Utils.formatDate(tx.date, 'YYYY-MM-DD', true),
      tx.type.toUpperCase(),
      tx.category,
      AccountsModule.getAccountName(tx.accountId, accountMap),
      tx.description || '',
      tx.amount.toFixed(2)
    ]);

    downloadCsvFile(`RupeeLedger_Report_${Utils.toLocalDateKey(new Date().toISOString())}.csv`, [header, ...rows]);
    Utils.showToast('CSV report exported for Excel.', 'success');
  }

  function exportAccountWiseCSV() {
    const data = computeReportData();
    const header = ['Account Name', 'Account Type', 'Opening Balance', 'Period Income', 'Period Expense', 'Current Balance'];
    const rows = StorageService.getAccounts().map((acc) => {
      const match = data.accountsSummary.find((s) => s.accountId === acc.id) || { income: 0, expense: 0 };
      const curBal = data.balanceMap.get(acc.id) || 0;
      return [
        acc.name,
        acc.accountType,
        acc.openingBalance.toFixed(2),
        match.income.toFixed(2),
        match.expense.toFixed(2),
        curBal.toFixed(2)
      ];
    });

    downloadCsvFile(`RupeeLedger_Accounts_${Utils.toLocalDateKey(new Date().toISOString())}.csv`, [header, ...rows]);
    Utils.showToast('Account summary CSV exported.', 'success');
  }

  function bindEvents() {
    document.getElementById('report-period')?.addEventListener('change', (e) => {
      const isCustom = e.target.value === 'custom';
      document.getElementById('report-custom-dates').classList.toggle('hidden', !isCustom);
      if (isCustom) {
        const sEl = document.getElementById('report-start-date');
        const eEl = document.getElementById('report-end-date');
        const today = Utils.toLocalDateKey(new Date().toISOString());
        if (!sEl.value) sEl.value = `${today.slice(0, 8)}01`;
        if (!eEl.value) eEl.value = today;
      } else {
        renderReportsView();
      }
    });

    document.getElementById('report-type')?.addEventListener('change', renderReportsView);
    document.getElementById('report-account')?.addEventListener('change', renderReportsView);

    document.getElementById('report-apply-custom')?.addEventListener('click', () => {
      const s = document.getElementById('report-start-date').value;
      const e = document.getElementById('report-end-date').value;
      if (s && e && s > e) {
        Utils.showToast('Start date cannot be after end date.', 'error');
        return;
      }
      renderReportsView();
    });

    document.getElementById('export-csv-btn')?.addEventListener('click', exportFilteredTransactionsCSV);
    document.getElementById('export-account-csv-btn')?.addEventListener('click', exportAccountWiseCSV);
    document.getElementById('export-pdf-btn')?.addEventListener('click', () => window.print());
  }

  return {
    computeReportData,
    renderReportsView,
    bindEvents
  };
})();