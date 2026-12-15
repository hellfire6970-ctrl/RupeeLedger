/**
 * storage.js
 * Normalized persistence layer for Accounts, Transactions, Budgets, Settings,
 * and IndexedDB receipt image storage.
 */

const StorageService = (() => {
  const STORAGE_KEY = 'rupeeledger_db_v1';
  const IDB_NAME = 'RupeeLedgerReceiptsDB';
  const IDB_STORE = 'receipts';

  const DEFAULT_SETTINGS = {
    theme: 'ultraviolet',
    accentColor: '',
    currency: '₹',
    numberFormat: 'en-IN',
    dateFormat: 'DD MMM YYYY',
    defaultAccount: 'acc_cash',
    defaultCategory: 'Food & Dining',
    pinEnabled: false,
    pinCode: ''
  };

  let state = {
    accounts: [],
    transactions: [],
    budgets: [],
    settings: { ...DEFAULT_SETTINGS }
  };

  function createInitialState() {
    const now = new Date().toISOString();
    return {
      accounts: [
        {
          id: 'acc_cash',
          name: 'Cash Wallet',
          accountType: 'Cash',
          openingBalance: 0,
          createdAt: now
        },
        {
          id: 'acc_bank',
          name: 'Bank Account',
          accountType: 'Bank',
          openingBalance: 0,
          createdAt: now
        }
      ],
      transactions: [],
      budgets: [],
      settings: { ...DEFAULT_SETTINGS }
    };
  }

  function init() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        state = createInitialState();
        persist();
      } else {
        const parsed = JSON.parse(raw);
        state = {
          accounts: Array.isArray(parsed.accounts) && parsed.accounts.length
            ? parsed.accounts
            : createInitialState().accounts,
          transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
          budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) }
        };
      }
    } catch {
      state = createInitialState();
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      Utils.showToast('Storage limit reached. Please export a JSON backup.', 'error');
    }
  }

  const getAccounts = () => [...state.accounts];
  const getTransactions = () => [...state.transactions];
  const getBudgets = () => [...state.budgets];
  const getSettings = () => ({ ...state.settings });
  const getFullSnapshot = () => JSON.parse(JSON.stringify(state));

  function setAccounts(accounts) {
    state.accounts = accounts;
    persist();
  }

  function setTransactions(transactions) {
    state.transactions = transactions;
    persist();
  }

  function setBudgets(budgets) {
    state.budgets = budgets;
    persist();
  }

  function updateSettings(partial) {
    state.settings = { ...state.settings, ...partial };
    persist();
  }

  function replaceAllData(newSnapshot) {
    state = {
      accounts: newSnapshot.accounts || createInitialState().accounts,
      transactions: newSnapshot.transactions || [],
      budgets: newSnapshot.budgets || [],
      settings: { ...DEFAULT_SETTINGS, ...(newSnapshot.settings || {}) }
    };
    persist();
  }

  function clearAllData() {
    state = createInitialState();
    persist();
  }

  // IndexedDB Receipt Storage
  let dbPromise = null;
  function openReceiptDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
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

  async function saveReceipt(receiptId, dataUrl, fileName = 'receipt.jpg') {
    const db = await openReceiptDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({
        id: receiptId,
        dataUrl,
        fileName,
        savedAt: new Date().toISOString()
      });
      tx.oncomplete = () => resolve(receiptId);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getReceipt(receiptId) {
    if (!receiptId) return null;
    try {
      const db = await openReceiptDB();
      return new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(receiptId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  async function deleteReceipt(receiptId) {
    if (!receiptId) return;
    try {
      const db = await openReceiptDB();
      return new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(receiptId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Ignore cleanup error
    }
  }

  return {
    init,
    getAccounts,
    getTransactions,
    getBudgets,
    getSettings,
    getFullSnapshot,
    setAccounts,
    setTransactions,
    setBudgets,
    updateSettings,
    replaceAllData,
    clearAllData,
    saveReceipt,
    getReceipt,
    deleteReceipt
  };
})();
