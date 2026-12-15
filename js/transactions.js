/**
 * transactions.js
 * Personal transaction CRUD operations (Income, Expense, Transfer) and grouped history UI.
 */

const TransactionsModule = (() => {
  let pendingReceiptDataUrl = null;
  let pendingReceiptFileName = '';
  let existingReceiptId = null;
  let removeExistingReceiptFlag = false;

  async function saveTransaction(payload) {
    const amountNum = Number(payload.amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      return { ok: false, error: 'Please enter a valid positive amount greater than 0.' };
    }
    if (!payload.date || Number.isNaN(new Date(payload.date).getTime())) {
      return { ok: false, error: 'Please select a valid date and time.' };
    }

    const cleanAmount = Utils.fromPaise(Utils.toPaise(amountNum));
    const accounts = StorageService.getAccounts();
    const transactions = [...StorageService.getTransactions()];
    const isEdit = Boolean(payload.id);
    const oldTx = isEdit ? transactions.find((t) => t.id === payload.id) : null;

    if (payload.type === 'transfer') {
      if (!payload.sourceAccountId || !payload.destinationAccountId) {
        return { ok: false, error: 'Both source and destination accounts are required.' };
      }
      if (payload.sourceAccountId === payload.destinationAccountId) {
        return { ok: false, error: 'Source and destination accounts cannot be the same.' };
      }

      // Accurately simulate balance without oldTx when editing any transaction type
      const txExcludingOld = oldTx ? transactions.filter((t) => t.id !== oldTx.id) : transactions;
      const available = AccountsModule.calculateAccountBalance(payload.sourceAccountId, accounts, txExcludingOld);

      if (Utils.toPaise(cleanAmount) > Utils.toPaise(available)) {
        return {
          ok: false,
          error: `Insufficient balance in ${AccountsModule.getAccountName(payload.sourceAccountId)} (Available: ${Utils.formatCurrency(available)}).`
        };
      }
    } else {
      if (!payload.accountId || !accounts.some((a) => a.id === payload.accountId)) {
        return { ok: false, error: 'Please select a valid account.' };
      }
      if (!payload.category) {
        return { ok: false, error: 'Please select a category.' };
      }
    }

    let finalReceiptId = oldTx ? oldTx.receiptId : null;
    if (payload.type === 'transfer') {
      if (finalReceiptId) {
        await StorageService.deleteReceipt(finalReceiptId);
        finalReceiptId = null;
      }
    } else {
      if (removeExistingReceiptFlag && finalReceiptId) {
        await StorageService.deleteReceipt(finalReceiptId);
        finalReceiptId = null;
      }
      if (pendingReceiptDataUrl) {
        const newRecId = finalReceiptId || Utils.generateId('rcpt');
        await StorageService.saveReceipt(newRecId, pendingReceiptDataUrl, pendingReceiptFileName || 'receipt.jpg');
        finalReceiptId = newRecId;
      }
    }

    const nowIso = new Date().toISOString();
    const record = {
      id: isEdit ? oldTx.id : Utils.generateId('tx'),
      type: payload.type,
      amount: cleanAmount,
      date: new Date(payload.date).toISOString(),
      accountId: payload.type === 'transfer' ? null : payload.accountId,
      sourceAccountId: payload.type === 'transfer' ? payload.sourceAccountId : null,
      destinationAccountId: payload.type === 'transfer' ? payload.destinationAccountId : null,
      category: payload.type === 'transfer' ? 'Transfer' : payload.category,
      description: (payload.description || '').trim(),
      receiptId: finalReceiptId,
      createdAt: isEdit ? oldTx.createdAt : nowIso,
      updatedAt: nowIso
    };

    if (isEdit) {
      const idx = transactions.findIndex((t) => t.id === record.id);
      if (idx >= 0) transactions[idx] = record;
    } else {
      transactions.push(record);
    }

    StorageService.setTransactions(transactions);
    return { ok: true, transaction: record };
  }

  async function deleteTransaction(txId) {
    const transactions = StorageService.getTransactions();
    const target = transactions.find((t) => t.id === txId);
    if (!target) return;

    if (target.receiptId) {
      await StorageService.deleteReceipt(target.receiptId);
    }

    StorageService.setTransactions(transactions.filter((t) => t.id !== txId));
  }

  function renderTransactionRowHTML(tx, contextAccountId = null, accountMap = null) {
    const isTransfer = tx.type === 'transfer';
    let title = tx.description || tx.category;
    let subtitle = '';
    let amountClass = '';
    let signPrefix = '';
    let iconChar = '↓';

    if (isTransfer) {
      const srcName = AccountsModule.getAccountName(tx.sourceAccountId, accountMap);
      const dstName = AccountsModule.getAccountName(tx.destinationAccountId, accountMap);
      title = tx.description || `${srcName} → ${dstName}`;
      subtitle = `${srcName} → ${dstName} · ${Utils.formatDate(tx.date, null, true)}`;
      iconChar = '⇄';

      if (contextAccountId) {
        if (tx.destinationAccountId === contextAccountId) {
          amountClass = 'text-income';
          signPrefix = '+';
        } else {
          amountClass = 'text-expense';
          signPrefix = '-';
        }
      } else {
        amountClass = 'text-transfer';
      }
    } else if (tx.type === 'income') {
      const accName = AccountsModule.getAccountName(tx.accountId, accountMap);
      subtitle = `${tx.category} · ${accName} · ${Utils.formatDate(tx.date, null, true)}`;
      amountClass = 'text-income';
      signPrefix = '+';
      iconChar = '↙';
    } else {
      const accName = AccountsModule.getAccountName(tx.accountId, accountMap);
      subtitle = `${tx.category} · ${accName} · ${Utils.formatDate(tx.date, null, true)}`;
      amountClass = 'text-expense';
      signPrefix = '-';
      iconChar = '↗';
    }

    const receiptBadge = tx.receiptId ? `<span class="receipt-pill">Receipt</span>` : '';

    return `
      <div class="tx-row" data-tx-detail="${tx.id}" role="button" tabindex="0">
        <div class="tx-left">
          <div class="tx-badge-icon ${tx.type}">${iconChar}</div>
          <div class="tx-info">
            <div class="tx-title">
              <span>${Utils.escapeHtml(title)}</span>
              ${receiptBadge}
            </div>
            <div class="tx-meta">${Utils.escapeHtml(subtitle)}</div>
          </div>
        </div>
        <div class="tx-right">
          <div class="tx-amount ${amountClass}">${signPrefix}${Utils.formatCurrency(tx.amount)}</div>
        </div>
      </div>
    `;
  }

  function renderTransactionsView() {
    SearchModule.syncAccountFilterDropdown();
    const filtered = SearchModule.getFilteredTransactions();
    const accountMap = AccountsModule.getAccountMap();

    let sumInPaise = 0;
    let sumOutPaise = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') sumInPaise += Utils.toPaise(tx.amount);
      if (tx.type === 'expense') sumOutPaise += Utils.toPaise(tx.amount);
    }

    document.getElementById('tx-count-badge').textContent = filtered.length;
    document.getElementById('tx-sum-in').textContent = Utils.formatCurrency(Utils.fromPaise(sumInPaise));
    document.getElementById('tx-sum-out').textContent = Utils.formatCurrency(Utils.fromPaise(sumOutPaise));

    const container = document.getElementById('tx-grouped-list');
    if (!container) return;

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="card empty-state">
          <h4>No matching transactions found</h4>
          <p>Try clearing filters or tap + to add an entry.</p>
        </div>
      `;
      return;
    }

    const groups = [];
    const groupMap = new Map();

    for (const tx of filtered) {
      const key = Utils.toLocalDateKey(tx.date);
      if (!groupMap.has(key)) {
        const entry = {
          dateKey: key,
          displayDate: Utils.formatDate(tx.date),
          items: [],
          netPaise: 0
        };
        groupMap.set(key, entry);
        groups.push(entry);
      }
      const g = groupMap.get(key);
      g.items.push(tx);
      if (tx.type === 'income') g.netPaise += Utils.toPaise(tx.amount);
      if (tx.type === 'expense') g.netPaise -= Utils.toPaise(tx.amount);
    }

    container.innerHTML = groups.map((g) => {
      const netVal = Utils.fromPaise(g.netPaise);
      const netLabel = `Net ${Utils.formatCurrency(netVal, null, true)}`;
      return `
        <div class="tx-date-group">
          <div class="tx-date-header">
            <span>${g.displayDate}</span>
            <span>${netLabel}</span>
          </div>
          <div class="tx-group-card">
            ${g.items.map((tx) => renderTransactionRowHTML(tx, null, accountMap)).join('')}
          </div>
        </div>
      `;
    }).join('');
  }

  function syncModalFormFields(type, selectedCategory = null) {
    const accounts = StorageService.getAccounts();
    const settings = StorageService.getSettings();
    const balanceMap = AccountsModule.getAccountBalanceMap();

    const singleAccSelect = document.getElementById('tx-account');
    const srcAccSelect = document.getElementById('tx-source-account');
    const dstAccSelect = document.getElementById('tx-dest-account');

    const accOptionsHtml = accounts
      .map((a) => `<option value="${a.id}">${Utils.escapeHtml(a.name)} (${Utils.formatCurrency(balanceMap.get(a.id) || 0)})</option>`)
      .join('');

    singleAccSelect.innerHTML = accOptionsHtml;
    srcAccSelect.innerHTML = accOptionsHtml;
    dstAccSelect.innerHTML = accOptionsHtml;

    if (accounts.some((a) => a.id === settings.defaultAccount)) {
      singleAccSelect.value = settings.defaultAccount;
    }
    if (accounts.length > 1) {
      dstAccSelect.selectedIndex = 1;
    }

    const isTransfer = type === 'transfer';
    document.getElementById('tx-single-account-group').classList.toggle('hidden', isTransfer);
    document.getElementById('tx-category-group').classList.toggle('hidden', isTransfer);
    document.getElementById('tx-receipt-group').classList.toggle('hidden', isTransfer);
    document.getElementById('tx-transfer-accounts-group').classList.toggle('hidden', !isTransfer);

    if (!isTransfer) {
      const cats = type === 'income' ? Utils.INCOME_CATEGORIES : Utils.EXPENSE_CATEGORIES;
      const catSelect = document.getElementById('tx-category');
      catSelect.innerHTML = cats.map((c) => `<option value="${c}">${c}</option>`).join('');
      if (selectedCategory && cats.includes(selectedCategory)) {
        catSelect.value = selectedCategory;
      } else if (type === 'expense' && cats.includes(settings.defaultCategory)) {
        catSelect.value = settings.defaultCategory;
      }
    }

    document.querySelectorAll('#tx-type-switcher .type-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.txType === type);
    });
  }

  async function openTransactionModal(options = {}) {
    const modal = document.getElementById('tx-modal');
    const errorEl = document.getElementById('tx-form-error');
    errorEl.classList.add('hidden');
    Utils.syncCurrencyLabels();

    pendingReceiptDataUrl = null;
    pendingReceiptFileName = '';
    existingReceiptId = null;
    removeExistingReceiptFlag = false;
    document.getElementById('tx-receipt-input').value = '';
    document.getElementById('tx-receipt-preview-wrap').classList.add('hidden');
    document.getElementById('tx-receipt-filename').textContent = 'Stored locally in IndexedDB';

    const editTx = options.editTxId
      ? StorageService.getTransactions().find((t) => t.id === options.editTxId)
      : null;

    if (editTx) {
      document.getElementById('tx-modal-title').textContent = 'Edit Transaction';
      document.getElementById('tx-id').value = editTx.id;
      syncModalFormFields(editTx.type, editTx.category);

      document.getElementById('tx-amount').value = editTx.amount;
      document.getElementById('tx-date').value = Utils.getNowDateTimeLocal(new Date(editTx.date));
      document.getElementById('tx-description').value = editTx.description || '';

      if (editTx.type === 'transfer') {
        document.getElementById('tx-source-account').value = editTx.sourceAccountId;
        document.getElementById('tx-dest-account').value = editTx.destinationAccountId;
      } else {
        document.getElementById('tx-account').value = editTx.accountId;
      }

      if (editTx.receiptId) {
        existingReceiptId = editTx.receiptId;
        const receipt = await StorageService.getReceipt(editTx.receiptId);
        if (receipt && receipt.dataUrl) {
          document.getElementById('tx-receipt-preview-img').src = receipt.dataUrl;
          document.getElementById('tx-receipt-preview-wrap').classList.remove('hidden');
          document.getElementById('tx-receipt-filename').textContent = receipt.fileName || 'Attached receipt';
        }
      }
    } else {
      const initialType = options.type || 'expense';
      document.getElementById('tx-modal-title').textContent =
        initialType === 'income' ? 'Add Income' : initialType === 'transfer' ? 'Transfer Funds' : 'Add Expense';
      document.getElementById('tx-id').value = '';
      syncModalFormFields(initialType);

      document.getElementById('tx-amount').value = options.amount || '';
      document.getElementById('tx-date').value = Utils.getNowDateTimeLocal();
      document.getElementById('tx-description').value = options.description || '';

      if (options.accountId) document.getElementById('tx-account').value = options.accountId;
      if (options.sourceAccountId) {
        const srcEl = document.getElementById('tx-source-account');
        const dstEl = document.getElementById('tx-dest-account');
        srcEl.value = options.sourceAccountId;
        if (dstEl.value === options.sourceAccountId) {
          const other = [...dstEl.options].find((o) => o.value !== options.sourceAccountId);
          if (other) dstEl.value = other.value;
        }
      }
    }

    modal.classList.remove('hidden');
    setTimeout(() => document.getElementById('tx-amount')?.focus(), 50);
  }

  async function openTransactionDetailModal(txId) {
    const tx = StorageService.getTransactions().find((t) => t.id === txId);
    if (!tx) return;

    const body = document.getElementById('tx-detail-body');
    const isTransfer = tx.type === 'transfer';

    const accountRows = isTransfer
      ? `
        <div class="setting-row"><span class="muted-text">From Account</span><strong>${Utils.escapeHtml(AccountsModule.getAccountName(tx.sourceAccountId))}</strong></div>
        <div class="setting-row"><span class="muted-text">To Account</span><strong>${Utils.escapeHtml(AccountsModule.getAccountName(tx.destinationAccountId))}</strong></div>
      `
      : `
        <div class="setting-row"><span class="muted-text">Account</span><strong>${Utils.escapeHtml(AccountsModule.getAccountName(tx.accountId))}</strong></div>
        <div class="setting-row"><span class="muted-text">Category</span><strong>${Utils.escapeHtml(tx.category)}</strong></div>
      `;

    let receiptHtml = '';
    if (tx.receiptId) {
      const rec = await StorageService.getReceipt(tx.receiptId);
      if (rec && rec.dataUrl) {
        receiptHtml = `
          <div style="margin-top:0.85rem;">
            <span class="stat-label">Attached Receipt (${Utils.escapeHtml(rec.fileName || 'Image')})</span>
            <img src="${rec.dataUrl}" alt="Transaction Receipt" style="width:100%; max-height:280px; object-fit:contain; border-radius:12px; border:1px solid var(--border-default); margin-top:0.4rem;" />
          </div>
        `;
      }
    }

    const colorClass = tx.type === 'income' ? 'text-income' : tx.type === 'expense' ? 'text-expense' : 'text-transfer';
    body.innerHTML = `
      <div style="text-align:center; padding:0.75rem 0 1rem;">
        <span class="badge-subtle" style="text-transform:uppercase;">${tx.type}</span>
        <h2 class="${colorClass}" style="font-size:2rem; margin-top:0.4rem; font-variant-numeric:tabular-nums;">${Utils.formatCurrency(tx.amount)}</h2>
        <p class="muted-text">${Utils.formatDate(tx.date, null, true)}</p>
      </div>
      ${accountRows}
      <div class="setting-row"><span class="muted-text">Notes</span><strong>${Utils.escapeHtml(tx.description || '—')}</strong></div>
      ${receiptHtml}
    `;

    document.getElementById('detail-edit-btn').onclick = () => {
      document.getElementById('tx-detail-modal').classList.add('hidden');
      openTransactionModal({ editTxId: tx.id });
    };

    document.getElementById('detail-delete-btn').onclick = async () => {
      if (window.confirm('Delete this transaction? Account balances will recalculate automatically.')) {
        await deleteTransaction(tx.id);
        document.getElementById('tx-detail-modal').classList.add('hidden');
        Utils.showToast('Transaction deleted.', 'success');
        App.refreshAllViews();
      }
    };

    document.getElementById('tx-detail-modal').classList.remove('hidden');
  }

  function handleReceiptFileSelect(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      Utils.showToast('Please select a valid image file (PNG, JPG, WebP).', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      pendingReceiptDataUrl = ev.target.result;
      pendingReceiptFileName = file.name;
      removeExistingReceiptFlag = false;

      document.getElementById('tx-receipt-preview-img').src = pendingReceiptDataUrl;
      document.getElementById('tx-receipt-preview-wrap').classList.remove('hidden');
      document.getElementById('tx-receipt-filename').textContent = file.name;
    };
    reader.readAsDataURL(file);
  }

  function bindEvents() {
    document.getElementById('tx-type-switcher')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.type-tab');
      if (!btn) return;
      const newType = btn.dataset.txType;
      syncModalFormFields(newType);
      if (!document.getElementById('tx-id').value) {
        document.getElementById('tx-modal-title').textContent =
          newType === 'income' ? 'Add Income' : newType === 'transfer' ? 'Transfer Funds' : 'Add Expense';
      }
    });

    document.getElementById('tx-choose-receipt-btn')?.addEventListener('click', () => {
      document.getElementById('tx-receipt-input').click();
    });
    document.getElementById('tx-replace-receipt-btn')?.addEventListener('click', () => {
      document.getElementById('tx-receipt-input').click();
    });
    document.getElementById('tx-receipt-input')?.addEventListener('change', (e) => {
      handleReceiptFileSelect(e.target.files[0]);
    });
    document.getElementById('tx-remove-receipt-btn')?.addEventListener('click', () => {
      pendingReceiptDataUrl = null;
      pendingReceiptFileName = '';
      removeExistingReceiptFlag = true;
      document.getElementById('tx-receipt-input').value = '';
      document.getElementById('tx-receipt-preview-wrap').classList.add('hidden');
      document.getElementById('tx-receipt-filename').textContent = 'Receipt removed';
    });

    document.getElementById('tx-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const activeType = document.querySelector('#tx-type-switcher .type-tab.active')?.dataset.txType || 'expense';

      const result = await saveTransaction({
        id: document.getElementById('tx-id').value || null,
        type: activeType,
        amount: document.getElementById('tx-amount').value,
        date: document.getElementById('tx-date').value,
        accountId: document.getElementById('tx-account').value,
        sourceAccountId: document.getElementById('tx-source-account').value,
        destinationAccountId: document.getElementById('tx-dest-account').value,
        category: document.getElementById('tx-category').value,
        description: document.getElementById('tx-description').value
      });

      if (!result.ok) {
        const err = document.getElementById('tx-form-error');
        err.textContent = result.error;
        err.classList.remove('hidden');
        return;
      }

      document.getElementById('tx-modal').classList.add('hidden');
      Utils.showToast('Transaction saved.', 'success');
      App.refreshAllViews();
    }); 

    document.body.addEventListener('click', (e) => {
      const row = e.target.closest('[data-tx-detail]');
      if (row) openTransactionDetailModal(row.dataset.txDetail);
    });

    document.body.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const row = e.target.closest('[data-tx-detail]');
      if (row) {
        e.preventDefault();
        openTransactionDetailModal(row.dataset.txDetail);
      }
    });
  }

  return {
    saveTransaction,
    deleteTransaction,
    renderTransactionRowHTML,
    renderTransactionsView,
    openTransactionModal,
    openTransactionDetailModal,
    bindEvents
  };
})();
