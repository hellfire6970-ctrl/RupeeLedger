/**
 * app.js
 * High-speed SPA router with lazy/dirty view rendering and single delegated event controller.
 */

const App = (() => {
  const VIEW_TITLES = {
    dashboard: 'Dashboard',
    transactions: 'History',
    accounts: 'Accounts',
    reports: 'Reports',
    settings: 'Settings'
  };

  let activeView = 'dashboard';
  const dirtyViews = new Set(Object.keys(VIEW_TITLES));

  function renderView(viewName) {
    if (viewName === 'dashboard') DashboardModule.renderDashboard();
    else if (viewName === 'transactions') TransactionsModule.renderTransactionsView();
    else if (viewName === 'accounts') AccountsModule.renderAccountsView();
    else if (viewName === 'reports') ReportsModule.renderReportsView();
    else if (viewName === 'settings') SettingsModule.renderSettingsView();
    dirtyViews.delete(viewName);
  }

  function navigateTo(viewName) {
    if (!VIEW_TITLES[viewName]) return;
    activeView = viewName;

    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });

    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    document.getElementById('page-title').textContent = VIEW_TITLES[viewName];
    closeFabMenu();
    SettingsModule.closeThemeDropdown();

    if (dirtyViews.has(viewName)) {
      renderView(viewName);
    }
  }

  // Marks all views dirty, but only renders the currently visible view right now
  function refreshAllViews() {
    Object.keys(VIEW_TITLES).forEach((v) => dirtyViews.add(v));
    renderView(activeView);
  }

  function toggleFabMenu() {
    const menu = document.getElementById('fab-menu');
    const mainBtn = document.getElementById('fab-main-btn');
    const willOpen = menu.classList.contains('hidden');
    menu.classList.toggle('hidden', !willOpen);
    mainBtn.classList.toggle('open', willOpen);
    mainBtn.setAttribute('aria-expanded', String(willOpen));
  }

  function closeFabMenu() {
    document.getElementById('fab-menu')?.classList.add('hidden');
    const mainBtn = document.getElementById('fab-main-btn');
    if (mainBtn) {
      mainBtn.classList.remove('open');
      mainBtn.setAttribute('aria-expanded', 'false');
    }
  }

  function bindGlobalEvents() {
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#theme-dropdown-wrap')) {
        SettingsModule.closeThemeDropdown();
      }
      if (!e.target.closest('#fab-wrapper')) {
        closeFabMenu();
      }

      const viewBtn = e.target.closest('[data-view]');
      if (viewBtn) return navigateTo(viewBtn.dataset.view);

      const navTarget = e.target.closest('[data-nav-target]');
      if (navTarget) return navigateTo(navTarget.dataset.navTarget);

      const fabAction = e.target.closest('[data-fab-action]');
      if (fabAction) {
        closeFabMenu();
        return TransactionsModule.openTransactionModal({ type: fabAction.dataset.fabAction });
      }

      const quickTx = e.target.closest('[data-quick-tx]');
      if (quickTx) return TransactionsModule.openTransactionModal({ type: quickTx.dataset.quickTx });

      if (e.target.closest('[data-open-budgets]')) return SettingsModule.openBudgetModal();

      const closeModal = e.target.closest('[data-close-modal]');
      if (closeModal) return document.getElementById(closeModal.dataset.closeModal)?.classList.add('hidden');

      if (e.target.classList.contains('modal-backdrop')) return e.target.classList.add('hidden');
    });

    document.getElementById('sidebar-toggle')?.addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('collapsed');
    });

    document.getElementById('fab-main-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFabMenu();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeFabMenu();
        SettingsModule.closeThemeDropdown();
        document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
      }
    });
  }

  function init() {
    StorageService.init();
    SettingsModule.applySavedTheme();
    Utils.syncCurrencyLabels();
    SettingsModule.checkInitialPinLock();

    DashboardModule.bindEvents();
    TransactionsModule.bindEvents();
    AccountsModule.bindEvents();
    SearchModule.bindEvents();
    ReportsModule.bindEvents();
    BackupModule.bindEvents();
    SettingsModule.bindEvents();
    bindGlobalEvents();

    refreshAllViews();
  }

  return { init, navigateTo, refreshAllViews };
})();

document.addEventListener('DOMContentLoaded', App.init);