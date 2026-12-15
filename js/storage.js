/**
 * storage.js
 * LocalStorage state store (accounts, transactions, budgets, settings) + IndexedDB receipts.
 */

const StorageService = (() => {
  const STORAGE_KEY = 'rupeeledger_personal_v1';
  const IDB_NAME = 'RupeeLedgerReceiptsDB';
  const IDB_STORE = 'receipts';

  const DEFAULT_SETTINGS = {
    theme: 'obsidian-indigo',
    accentColor: '',
    currency: '₹',
    numberFormat: 'en-IN',
    dateFormat: 'DD MMM YYYY',
    defaultAccount: 'acc_cash',
    defaultCategory: 'Food & Dining',
    pinEnabled: false,
    pinCode: ''
  };

  let state = { accounts: [], transactions: [], budgets: [], settings: { ...DEFAULT_SETTINGS } };
  let dbPromise = null;

  function createSeedState() {
    const now = new Date();
    const isoDaysAgo = (days, hour = 10) => {
      const d = new Date(now);
      d.setDate(d.getDate() - days);
      d.setHours(hour, 15, 0, 0);
      return d.toISOString();
    };

    return {
      accounts: [
        { id: 'acc_cash', name: 'Cash Wallet', accountType: 'Cash', openingBalance: 4500, createdAt: isoDaysAgo(30) },
        { id: 'acc_bank', name: 'Primary Bank', accountType: 'Bank', openingBalance: 42000, createdAt: isoDaysAgo(30) },
        { id: 'acc_savings', name: 'Savings Vault', accountType: 'Savings', openingBalance: 85000, createdAt: isoDaysAgo(30) },
        { id: 'acc_upi', name: 'UPI Wallet', accountType: 'UPI / Wallet', openingBalance: 3200, createdAt: isoDaysAgo(30) }
      ],
      transactions: [
        { id: 'tx_seed_1', type: 'income', amount: 65000, date: isoDaysAgo(6, 9), accountId: 'acc_bank', sourceAccountId: null, destinationAccountId: null, category: 'Salary', description: 'Monthly Salary Credit', receiptId: null, createdAt: isoDaysAgo(6, 9), updatedAt: isoDaysAgo(6, 9) },
        { id: 'tx_seed_2', type: 'transfer', amount: 15000, date: isoDaysAgo(5, 11), accountId: null, sourceAccountId: 'acc_bank', destinationAccountId: 'acc_savings', category: 'Transfer', description: 'Personal Savings Transfer', receiptId: null, createdAt: isoDaysAgo(5, 11), updatedAt: isoDaysAgo(5, 11) },
        { id: 'tx_seed_3', type: 'expense', amount: 14500, date: isoDaysAgo(4, 14), accountId: 'acc_bank', sourceAccountId: null, destinationAccountId: null, category: 'Rent & Utilities', description: 'Home Rent & Electricity', receiptId: null, createdAt: isoDaysAgo(4, 14), updatedAt: isoDaysAgo(4, 14) },
        { id: 'tx_seed_4', type: 'expense', amount: 2340, date: isoDaysAgo(2, 18), accountId: 'acc_upi', sourceAccountId: null, destinationAccountId: null, category: 'Groceries', description: 'Weekly Household Groceries', receiptId: null, createdAt: isoDaysAgo(2, 18), updatedAt: isoDaysAgo(2, 18) },
        { id: 'tx_seed_5', type: 'expense', amount: 320, date: isoDaysAgo(0, 9), accountId: 'acc_cash', sourceAccountId: null, destinationAccountId: null, category: 'Food & Dining', description: 'Breakfast & Coffee', receiptId: null, createdAt: isoDaysAgo(0, 9), updatedAt: isoDaysAgo(0, 9) },
        { id: 'tx_seed_6', type: 'income', amount: 1200, date: isoDaysAgo(0, 12), accountId: 'acc_upi', sourceAccountId: null, destinationAccountId: null, category: 'Cashback & Refunds', description: 'UPI Cashback Reward', receiptId: null, createdAt: isoDaysAgo(0, 12), updatedAt: isoDaysAgo(0, 12) }
      ],
      budgets: [
        { id: 'bud_1', category: 'Food & Dining', limitAmount: 6000 },
        { id: 'bud_2', category: 'Groceries', limitAmount: 8000 },
        { id: 'bud_3', category: 'Rent & Utilities', limitAmount: 18000 }
      ],
      settings: { ...DEFAULT_SETTINGS }
    };
  }

  function init() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        state = createSeedState();
        persist();
      } else {
        const parsed = JSON.parse(raw);
        state = {
          accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
          transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
          budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) }
        };
      }
    } catch {
      state = createSeedState();
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      Utils.showToast('Storage full. Export a JSON backup.', 'error');
    }
  }

  function openReceiptDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = (e) => {
        if (!e.target.result.objectStoreNames.contains(IDB_STORE)) {
          e.target.result.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        reject(req.error);
      };
    });
    return dbPromise;
  }

  async function saveReceipt(id, dataUrl, fileName = 'receipt.jpg') {
    const db = await openReceiptDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ id, dataUrl, fileName, savedAt: new Date().toISOString() });
      tx.oncomplete = () => resolve(id);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getReceipt(id) {
    if (!id) return null;
    try {
      const db = await openReceiptDB();
      return new Promise((resolve) => {
        const req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  async function deleteReceipt(id) {
    if (!id) return;
    try {
      const db = await openReceiptDB();
      return new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(id);
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    } catch {}
  }

  return {
    init,
    getAccounts: () => state.accounts,
    getTransactions: () => state.transactions,
    getBudgets: () => state.budgets,
    getSettings: () => ({ ...state.settings }),
    getFullSnapshot: () => JSON.parse(JSON.stringify(state)),
    setAccounts: (accounts) => { state.accounts = [...accounts]; persist(); },
    setTransactions: (transactions) => { state.transactions = [...transactions]; persist(); },
    setBudgets: (budgets) => { state.budgets = [...budgets]; persist(); },
    updateSettings: (partial) => { state.settings = { ...state.settings, ...partial }; persist(); },
    replaceAllData: (snap) => {
      state = {
        accounts: Array.isArray(snap.accounts) ? snap.accounts : [],
        transactions: Array.isArray(snap.transactions) ? snap.transactions : [],
        budgets: Array.isArray(snap.budgets) ? snap.budgets : [],
        settings: { ...DEFAULT_SETTINGS, ...(snap.settings || {}) }
      };
      persist();
    },
    resetToSampleData: () => { state = createSeedState(); persist(); },
    clearAllData: () => {
      const defId = Utils.generateId('acc');
      state = {
        accounts: [{ id: defId, name: 'Cash Wallet', accountType: 'Cash', openingBalance: 0, createdAt: new Date().toISOString() }],
        transactions: [],
        budgets: [],
        settings: { ...state.settings, defaultAccount: defId }
      };
      persist();
    },
    saveReceipt,
    getReceipt,
    deleteReceipt
  };
})();