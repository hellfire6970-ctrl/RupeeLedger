/**
 * utilities.js
 * Pure domain helpers for integer-paise arithmetic, date formatting,
 * color contrast calculation, debouncing, and UI feedback.
 */

const Utils = (() => {
  const EXPENSE_CATEGORIES = [
    'Food & Dining',
    'Groceries',
    'Transport & Fuel',
    'Rent & Utilities',
    'Shopping',
    'Health & Medical',
    'Bills & Recharge',
    'Entertainment',
    'Education',
    'Travel',
    'Personal Care',
    'Other Expense'
  ];

  const INCOME_CATEGORIES = [
    'Salary',
    'Allowance / Pocket Money',
    'Investments & Dividends',
    'Cashback & Refunds',
    'Gifts',
    'Other Income'
  ];

  function toPaise(amount) {
    const num = Number(amount);
    if (!Number.isFinite(num)) return 0;
    return Math.round(num * 100);
  }

  function fromPaise(paise) {
    return (Number(paise) || 0) / 100;
  }

  function formatCurrency(amount, settings = null, showPlus = false) {
    const cfg = settings || (window.StorageService ? StorageService.getSettings() : {
      currency: '₹',
      numberFormat: 'en-IN'
    });
    const num = Number(amount) || 0;
    const absFormatted = Math.abs(num).toLocaleString(cfg.numberFormat || 'en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    const sign = num < 0 ? '-' : (showPlus && num > 0 ? '+' : '');
    return `${sign}${cfg.currency || '₹'}${absFormatted}`;
  }

  function syncCurrencyLabels() {
    const symbol = window.StorageService ? (StorageService.getSettings().currency || '₹') : '₹';
    document.querySelectorAll('.currency-symbol-label').forEach((el) => {
      el.textContent = symbol;
    });
    const budgetInput = document.getElementById('budget-limit');
    if (budgetInput) budgetInput.placeholder = `Monthly limit (${symbol})`;
  }

  function formatDate(isoString, formatOverride = null, includeTime = false) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;

    const cfg = window.StorageService ? StorageService.getSettings() : { dateFormat: 'DD MMM YYYY' };
    const fmt = formatOverride || cfg.dateFormat || 'DD MMM YYYY';

    const day = String(d.getDate()).padStart(2, '0');
    const monthNum = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const monthShort = d.toLocaleString('en-US', { month: 'short' });

    let datePart = `${day} ${monthShort} ${year}`;
    if (fmt === 'DD/MM/YYYY') datePart = `${day}/${monthNum}/${year}`;
    if (fmt === 'YYYY-MM-DD') datePart = `${year}-${monthNum}-${day}`;

    if (!includeTime) return datePart;

    const timePart = d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
    return `${datePart}, ${timePart}`;
  }

  function toLocalDateKey(isoString) {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '1970-01-01';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getNowDateTimeLocal(dateObj = new Date()) {
    const tzOffset = dateObj.getTimezoneOffset() * 60000;
    return new Date(dateObj.getTime() - tzOffset).toISOString().slice(0, 16);
  }

  function generateId(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function hexToRgba(hex, alpha = 1) {
    const clean = String(hex || '').replace('#', '').trim();
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `rgba(99, 102, 241, ${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function getContrastColor(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#ffffff';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const yiq = (r * 299 + g * 587 + b * 114) / 1000;
    return yiq >= 160 ? '#0b0f19' : '#ffffff';
  }

  function debounce(fn, delay = 120) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.18s ease';
      setTimeout(() => toast.remove(), 200);
    }, 2600);
  }

  return {
    EXPENSE_CATEGORIES,
    INCOME_CATEGORIES,
    toPaise,
    fromPaise,
    formatCurrency,
    syncCurrencyLabels,
    formatDate,
    toLocalDateKey,
    getNowDateTimeLocal,
    generateId,
    escapeHtml,
    hexToRgba,
    getContrastColor,
    debounce,
    showToast
  };
})();
