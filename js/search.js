/**
 * search.js
 * Debounced multi-criteria search & filtering engine with O(1) account lookups.
 */

const SearchModule = (() => {
  const filterState = {
    query: '',
    type: 'all',
    accountId: 'all',
    sort: 'newest',
    dateFrom: '',
    dateTo: '',
    minAmount: '',
    maxAmount: ''
  };

  function getFilteredTransactions() {
    const all = StorageService.getTransactions();
    const accountMap = AccountsModule.getAccountMap();
    const q = filterState.query.trim().toLowerCase();
    const minVal = filterState.minAmount !== '' ? Number(filterState.minAmount) : null;
    const maxVal = filterState.maxAmount !== '' ? Number(filterState.maxAmount) : null;

    const filtered = all.filter((tx) => {
      if (filterState.type !== 'all' && tx.type !== filterState.type) return false;

      if (filterState.accountId !== 'all') {
        if (tx.type === 'transfer') {
          if (tx.sourceAccountId !== filterState.accountId && tx.destinationAccountId !== filterState.accountId) {
            return false;
          }
        } else if (tx.accountId !== filterState.accountId) {
          return false;
        }
      }

      if (filterState.dateFrom || filterState.dateTo) {
        const txDay = Utils.toLocalDateKey(tx.date);
        if (filterState.dateFrom && txDay < filterState.dateFrom) return false;
        if (filterState.dateTo && txDay > filterState.dateTo) return false;
      }

      if (minVal !== null && Number(tx.amount) < minVal) return false;
      if (maxVal !== null && Number(tx.amount) > maxVal) return false;

      if (q) {
        const desc = (tx.description || '').toLowerCase();
        const cat = (tx.category || '').toLowerCase();
        const amtStr = String(tx.amount);
        const accNames = tx.type === 'transfer'
          ? `${AccountsModule.getAccountName(tx.sourceAccountId, accountMap)} ${AccountsModule.getAccountName(tx.destinationAccountId, accountMap)}`.toLowerCase()
          : AccountsModule.getAccountName(tx.accountId, accountMap).toLowerCase();

        if (!desc.includes(q) && !cat.includes(q) && !amtStr.includes(q) && !accNames.includes(q)) {
          return false;
        }
      }

      return true;
    });

    filtered.sort((a, b) => {
      if (filterState.sort === 'oldest') return new Date(a.date) - new Date(b.date);
      if (filterState.sort === 'highest') return b.amount - a.amount;
      if (filterState.sort === 'lowest') return a.amount - b.amount;
      return new Date(b.date) - new Date(a.date);
    });

    return filtered;
  }

  function syncAccountFilterDropdown() {
    const sel = document.getElementById('filter-account');
    if (!sel) return;
    const prev = sel.value;
    const accounts = StorageService.getAccounts();
    sel.innerHTML = `<option value="all">All Accounts</option>` +
      accounts.map((a) => `<option value="${a.id}">${Utils.escapeHtml(a.name)}</option>`).join('');
    sel.value = [...sel.options].some((o) => o.value === prev) ? prev : 'all';
    filterState.accountId = sel.value;
  }

  function resetFilters() {
    filterState.query = '';
    filterState.type = 'all';
    filterState.accountId = 'all';
    filterState.sort = 'newest';
    filterState.dateFrom = '';
    filterState.dateTo = '';
    filterState.minAmount = '';
    filterState.maxAmount = '';

    document.getElementById('tx-search-input').value = '';
    document.getElementById('filter-account').value = 'all';
    document.getElementById('filter-sort').value = 'newest';
    document.getElementById('filter-date-from').value = '';
    document.getElementById('filter-date-to').value = '';
    document.getElementById('filter-min-amt').value = '';
    document.getElementById('filter-max-amt').value = '';

    document.querySelectorAll('#tx-type-chips .filter-chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.type === 'all');
    });

    TransactionsModule.renderTransactionsView();
  }

  function bindEvents() {
    const debouncedRender = Utils.debounce(() => TransactionsModule.renderTransactionsView(), 120);

    document.getElementById('tx-search-input')?.addEventListener('input', (e) => {
      filterState.query = e.target.value;
      debouncedRender();
    });

    document.getElementById('toggle-advanced-filters')?.addEventListener('click', () => {
      document.getElementById('tx-advanced-filters').classList.toggle('hidden');
    });

    document.getElementById('clear-tx-filters')?.addEventListener('click', resetFilters);

    document.getElementById('tx-type-chips')?.addEventListener('click', (e) => {
      const chip = e.target.closest('.filter-chip');
      if (!chip) return;
      filterState.type = chip.dataset.type;
      document.querySelectorAll('#tx-type-chips .filter-chip').forEach((c) => {
        c.classList.toggle('active', c === chip);
      });
      TransactionsModule.renderTransactionsView();
    });

    document.getElementById('filter-account')?.addEventListener('change', (e) => {
      filterState.accountId = e.target.value;
      TransactionsModule.renderTransactionsView();
    });

    document.getElementById('filter-sort')?.addEventListener('change', (e) => {
      filterState.sort = e.target.value;
      TransactionsModule.renderTransactionsView();
    });

    document.getElementById('filter-date-from')?.addEventListener('change', (e) => {
      filterState.dateFrom = e.target.value;
      TransactionsModule.renderTransactionsView();
    });

    document.getElementById('filter-date-to')?.addEventListener('change', (e) => {
      filterState.dateTo = e.target.value;
      TransactionsModule.renderTransactionsView();
    });

    document.getElementById('filter-min-amt')?.addEventListener('input', (e) => {
      filterState.minAmount = e.target.value;
      debouncedRender();
    });

    document.getElementById('filter-max-amt')?.addEventListener('input', (e) => {
      filterState.maxAmount = e.target.value;
      debouncedRender();
    });
  }

  return {
    getFilteredTransactions,
    syncAccountFilterDropdown,
    resetFilters,
    bindEvents
  };
})();