/**
 * accounts.js
 * O(A + T) single-pass account balance engine + Accounts view rendering.
 */

const AccountsModule = (() => {
  let selectedLedgerAccountId = null;

  function getAccountMap(accountsList = null) {
    const accounts = accountsList || StorageService.getAccounts();
    const map = new Map();
    for (const acc of accounts) map.set(acc.id, acc);
    return map;
  }

  function getAccountBalanceMap(accountsList = null, txList = null) {
    const accounts = accountsList || StorageService.getAccounts();
    const transactions = txList || StorageService.getTransactions();
    const paiseMap = new Map();

    for (const acc of accounts) {
      paiseMap.set(acc.id, Utils.toPaise(acc.openingBalance));
    }

    for (const tx of transactions) {
      const amt = Utils.toPaise(tx.amount);
      if (tx.type === 'income') {
        if (paiseMap.has(tx.accountId)) paiseMap.set(tx.accountId, paiseMap.get(tx.accountId) + amt);
      } else if (tx.type === 'expense') {
        if (paiseMap.has(tx.accountId)) paiseMap.set(tx.accountId, paiseMap.get(tx.accountId) - amt);
      } else if (tx.type === 'transfer') {
        if (paiseMap.has(tx.sourceAccountId)) paiseMap.set(tx.sourceAccountId, paiseMap.get(tx.sourceAccountId) - amt);
        if (paiseMap.has(tx.destinationAccountId)) paiseMap.set(tx.destinationAccountId, paiseMap.get(tx.destinationAccountId) + amt);
      }
    }

    const result = new Map();
    for (const [id, p] of paiseMap.entries()) {
      result.set(id, Utils.fromPaise(p));
    }
    return result;
  }

  function getAccountTxCountMap() {
    const counts = new Map();
    for (const tx of StorageService.getTransactions()) {
      if (tx.type === 'transfer') {
        counts.set(tx.sourceAccountId, (counts.get(tx.sourceAccountId) || 0) + 1);
        if (tx.destinationAccountId !== tx.sourceAccountId) {
          counts.set(tx.destinationAccountId, (counts.get(tx.destinationAccountId) || 0) + 1);
        }
      } else {
        counts.set(tx.accountId, (counts.get(tx.accountId) || 0) + 1);
      }
    }
    return counts;
  }

  function calculateAccountBalance(accountId, accountsList = null, txList = null) {
    return getAccountBalanceMap(accountsList, txList).get(accountId) || 0;
  }

  function calculateCombinedBalance(balanceMap = null) {
    const map = balanceMap || getAccountBalanceMap();
    let totalPaise = 0;
    for (const bal of map.values()) {
      totalPaise += Utils.toPaise(bal);
    }
    return Utils.fromPaise(totalPaise);
  }

  function getTransactionsForAccount(accountId) {
    return StorageService.getTransactions().filter((tx) => {
      if (tx.type === 'transfer') {
        return tx.sourceAccountId === accountId || tx.destinationAccountId === accountId;
      }
      return tx.accountId === accountId;
    });
  }

  function getAccountName(accountId, accountMap = null) {
    if (accountMap) {
      return accountMap.get(accountId)?.name || 'Unknown Account';
    }
    const acc = StorageService.getAccounts().find((a) => a.id === accountId);
    return acc ? acc.name : 'Unknown Account';
  }

  function saveAccount({ id, name, accountType, openingBalance }) {
    const trimmedName = (name || '').trim();
    if (!trimmedName) return { ok: false, error: 'Account name is required.' };

    const openNum = Number(openingBalance);
    if (!Number.isFinite(openNum)) return { ok: false, error: 'Opening balance must be a valid number.' };

    const accounts = [...StorageService.getAccounts()];
    if (id) {
      const idx = accounts.findIndex((a) => a.id === id);
      if (idx === -1) return { ok: false, error: 'Account not found.' };
      accounts[idx] = {
        ...accounts[idx],
        name: trimmedName,
        accountType,
        openingBalance: Utils.fromPaise(Utils.toPaise(openNum))
      };
    } else {
      accounts.push({
        id: Utils.generateId('acc'),
        name: trimmedName,
        accountType,
        openingBalance: Utils.fromPaise(Utils.toPaise(openNum)),
        createdAt: new Date().toISOString()
      });
    }

    StorageService.setAccounts(accounts);
    return { ok: true };
  }

  function reassignAndDeleteAccount(accountId, targetAccountId) {
    const accounts = StorageService.getAccounts();
    if (accounts.length <= 1) return { ok: false, error: 'At least one account must remain.' };

    const linkedTx = getTransactionsForAccount(accountId);
    if (linkedTx.length > 0 && !targetAccountId) {
      return { ok: false, error: 'Please select an account to reassign existing transactions.' };
    }

    if (linkedTx.length > 0) {
      const updatedTx = StorageService.getTransactions().map((tx) => {
        if (tx.type === 'transfer') {
          const src = tx.sourceAccountId === accountId ? targetAccountId : tx.sourceAccountId;
          const dst = tx.destinationAccountId === accountId ? targetAccountId : tx.destinationAccountId;
          if (src === dst) {
            return {
              ...tx,
              sourceAccountId: src,
              destinationAccountId: dst,
              description: `${tx.description || 'Transfer'} (Merged)`
            };
          }
          return { ...tx, sourceAccountId: src, destinationAccountId: dst };
        }
        if (tx.accountId === accountId) return { ...tx, accountId: targetAccountId };
        return tx;
      });
      StorageService.setTransactions(updatedTx);
    }

    const remaining = accounts.filter((a) => a.id !== accountId);
    StorageService.setAccounts(remaining);

    const settings = StorageService.getSettings();
    if (settings.defaultAccount === accountId && remaining.length > 0) {
      StorageService.updateSettings({ defaultAccount: remaining[0].id });
    }

    if (selectedLedgerAccountId === accountId) {
      selectedLedgerAccountId = null;
      document.getElementById('account-ledger-panel')?.classList.add('hidden');
    }

    return { ok: true };
  }

  function renderAccountsView() {
    const accounts = StorageService.getAccounts();
    const balanceMap = getAccountBalanceMap();
    const txCountMap = getAccountTxCountMap();
    const combined = calculateCombinedBalance(balanceMap);

    const combinedEl = document.getElementById('acc-combined-balance');
    if (combinedEl) combinedEl.textContent = Utils.formatCurrency(combined);

    const grid = document.getElementById('accounts-cards-grid');
    if (!grid) return;

    grid.innerHTML = accounts.map((acc) => {
      const bal = balanceMap.get(acc.id) || 0;
      const txCount = txCountMap.get(acc.id) || 0;
      const balClass = bal < 0 ? 'text-expense' : '';

      return `
        <div class="account-card">
          <div class="account-card-top">
            <div style="min-width:0;">
              <span class="acc-mini-type">${Utils.escapeHtml(acc.accountType)}</span>
              <h3 style="margin-top:0.35rem;">${Utils.escapeHtml(acc.name)}</h3>
              <span class="muted-text">Opening: ${Utils.formatCurrency(acc.openingBalance)} · ${txCount} entries</span>
            </div>
            <strong class="tx-amount ${balClass}" style="font-size:1.18rem;">${Utils.formatCurrency(bal)}</strong>
          </div>
          <div class="account-card-actions">
            <button type="button" class="btn btn-sm btn-secondary" data-acc-history="${acc.id}">History</button>
            <button type="button" class="btn btn-sm btn-secondary" data-acc-transfer="${acc.id}">Transfer</button>
            <button type="button" class="btn btn-sm btn-ghost" data-acc-edit="${acc.id}">Edit</button>
            <button type="button" class="btn btn-sm btn-ghost text-expense" data-acc-delete="${acc.id}">Delete</button>
          </div>
        </div>
      `;
    }).join('');

    if (selectedLedgerAccountId) {
      openAccountLedger(selectedLedgerAccountId);
    }
  }

  function openAccountLedger(accountId) {
    const acc = StorageService.getAccounts().find((a) => a.id === accountId);
    const panel = document.getElementById('account-ledger-panel');
    if (!acc || !panel) return;

    selectedLedgerAccountId = accountId;
    panel.classList.remove('hidden');

    const accountMap = getAccountMap();
    document.getElementById('account-ledger-title').textContent = `${acc.name} — History`;
    document.getElementById('account-ledger-subtitle').textContent =
      `Current Balance: ${Utils.formatCurrency(calculateAccountBalance(accountId))} (Opening: ${Utils.formatCurrency(acc.openingBalance)})`;

    const txs = getTransactionsForAccount(accountId).sort((a, b) => new Date(b.date) - new Date(a.date));
    const listEl = document.getElementById('account-ledger-list');

    if (txs.length === 0) {
      listEl.innerHTML = `<div class="empty-state"><p>No transactions recorded for this account yet.</p></div>`;
      return;
    }

    listEl.innerHTML = `<div class="tx-group-card">` +
      txs.map((tx) => TransactionsModule.renderTransactionRowHTML(tx, accountId, accountMap)).join('') +
      `</div>`;
  }

  function openAccountModal(accountId = null) {
    const modal = document.getElementById('account-modal');
    const errorEl = document.getElementById('acc-form-error');
    errorEl.classList.add('hidden');
    Utils.syncCurrencyLabels();

    if (accountId) {
      const acc = StorageService.getAccounts().find((a) => a.id === accountId);
      if (!acc) return;
      document.getElementById('account-modal-title').textContent = 'Edit Account';
      document.getElementById('acc-id').value = acc.id;
      document.getElementById('acc-name').value = acc.name;
      document.getElementById('acc-type').value = acc.accountType;
      document.getElementById('acc-opening').value = acc.openingBalance;
    } else {
      document.getElementById('account-modal-title').textContent = 'New Account';
      document.getElementById('acc-id').value = '';
      document.getElementById('acc-name').value = '';
      document.getElementById('acc-type').value = 'Bank';
      document.getElementById('acc-opening').value = '0';
    }

    modal.classList.remove('hidden');
    setTimeout(() => document.getElementById('acc-name')?.focus(), 50);
  }

  function openDeleteAccountModal(accountId) {
    const accounts = StorageService.getAccounts();
    const acc = accounts.find((a) => a.id === accountId);
    if (!acc) return;

    if (accounts.length <= 1) {
      Utils.showToast('Cannot delete your only remaining account.', 'error');
      return;
    }

    const balanceMap = getAccountBalanceMap();
    const linkedCount = getTransactionsForAccount(accountId).length;
    const otherAccounts = accounts.filter((a) => a.id !== accountId);
    const body = document.getElementById('delete-account-body');

    if (linkedCount > 0) {
      body.innerHTML = `
        <p style="margin-bottom:0.75rem;">
          <strong>${Utils.escapeHtml(acc.name)}</strong> has <strong>${linkedCount}</strong> existing transaction(s).
          Choose another account to reassign these transactions before deletion:
        </p>
        <div class="form-group">
          <label for="reassign-target-account">Reassign Transactions To *</label>
          <select id="reassign-target-account">
            ${otherAccounts.map((o) => `<option value="${o.id}">${Utils.escapeHtml(o.name)} (${Utils.formatCurrency(balanceMap.get(o.id) || 0)})</option>`).join('')}
          </select>
        </div>
      `;
    } else {
      body.innerHTML = `<p>Are you sure you want to delete <strong>${Utils.escapeHtml(acc.name)}</strong>?</p>`;
    }

    const confirmBtn = document.getElementById('confirm-delete-account-btn');
    confirmBtn.dataset.accountId = accountId;
    document.getElementById('delete-account-modal').classList.remove('hidden');
  }

  function bindEvents() {
    document.getElementById('open-add-account-btn')?.addEventListener('click', () => openAccountModal());

    document.getElementById('close-account-ledger')?.addEventListener('click', () => {
      selectedLedgerAccountId = null;
      document.getElementById('account-ledger-panel').classList.add('hidden');
    });

    document.getElementById('account-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const res = saveAccount({
        id: document.getElementById('acc-id').value || null,
        name: document.getElementById('acc-name').value,
        accountType: document.getElementById('acc-type').value,
        openingBalance: document.getElementById('acc-opening').value
      });

      if (!res.ok) {
        const err = document.getElementById('acc-form-error');
        err.textContent = res.error;
        err.classList.remove('hidden');
        return;
      }

      document.getElementById('account-modal').classList.add('hidden');
      Utils.showToast('Account saved.', 'success');
      App.refreshAllViews();
    });

    document.getElementById('accounts-cards-grid')?.addEventListener('click', (e) => {
      const histBtn = e.target.closest('[data-acc-history]');
      if (histBtn) return openAccountLedger(histBtn.dataset.accHistory);

      const trfBtn = e.target.closest('[data-acc-transfer]');
      if (trfBtn) return TransactionsModule.openTransactionModal({ type: 'transfer', sourceAccountId: trfBtn.dataset.accTransfer });

      const editBtn = e.target.closest('[data-acc-edit]');
      if (editBtn) return openAccountModal(editBtn.dataset.accEdit);

      const delBtn = e.target.closest('[data-acc-delete]');
      if (delBtn) return openDeleteAccountModal(delBtn.dataset.accDelete);
    });

    document.getElementById('confirm-delete-account-btn')?.addEventListener('click', (e) => {
      const accountId = e.target.dataset.accountId;
      const targetSelect = document.getElementById('reassign-target-account');
      const targetId = targetSelect ? targetSelect.value : null;

      const res = reassignAndDeleteAccount(accountId, targetId);
      if (!res.ok) {
        Utils.showToast(res.error, 'error');
        return;
      }

      document.getElementById('delete-account-modal').classList.add('hidden');
      Utils.showToast('Account deleted and transactions preserved.', 'success');
      App.refreshAllViews();
    });
  }

  return {
    getAccountMap,
    getAccountBalanceMap,
    getAccountTxCountMap,
    calculateAccountBalance,
    calculateCombinedBalance,
    getTransactionsForAccount,
    getAccountName,
    saveAccount,
    reassignAndDeleteAccount,
    renderAccountsView,
    openAccountLedger,
    bindEvents
  };
})();