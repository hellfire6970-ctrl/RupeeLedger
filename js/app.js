/**
 * app.js
 * SPA router with full-screen Settings mode and lazy active-view rendering.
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
  let lastNonSettingsView = 'dashboard';

  function navigateTo(viewName) {
    if (!VIEW_TITLES[viewName]) return;
    if (viewName !== 'settings') {
      lastNonSettingsView = viewName;
    }
    activeView = viewName;

    const isSettings = viewName === 'settings';
    document.getElementById('app-shell')?.classList.toggle('settings-open', isSettings);
    // document.getElementById('topbar-settings-btn')?.classList.toggle('hidden', isSettings);
    document.getElementById('close-settings-btn')?.classList.toggle('hidden', !isSettings);

    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });

    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    document.getElementById('page-title').textContent = VIEW_TITLES[viewName];
    closeFabMenu();
    refreshAllViews();
  }

  function refreshAllViews() {
    SearchModule.syncAccountFilterDropdown();
    if (activeView === 'dashboard') DashboardModule.renderDashboard();
    else if (activeView === 'transactions') TransactionsModule.renderTransactionsView();
    else if (activeView === 'accounts') AccountsModule.renderAccountsView();
    else if (activeView === 'reports') ReportsModule.renderReportsView();
    else if (activeView === 'settings') SettingsModule.renderSettingsView();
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
      if (e.target.closest('#close-settings-btn')) {
        return navigateTo(lastNonSettingsView || 'dashboard');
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

      if (!e.target.closest('#fab-wrapper')) closeFabMenu();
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
        const openModals = [...document.querySelectorAll('.modal-backdrop:not(.hidden)')];
        if (openModals.length > 0) {
          openModals.forEach((m) => m.classList.add('hidden'));
        } else if (activeView === 'settings') {
          navigateTo(lastNonSettingsView || 'dashboard');
        }
      }
    });
  }

  function init() {
    StorageService.init();
    SettingsModule.applySavedTheme();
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
