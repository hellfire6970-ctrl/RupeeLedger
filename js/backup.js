/**
 * backup.js
 * Local JSON Backup & Restore with schema validation and confirmation prompt.
 */

const BackupModule = (() => {
  const VALID_TX_TYPES = new Set(['income', 'expense', 'transfer']);

  function downloadJsonBackup() {
    const snapshot = StorageService.getFullSnapshot();
    const payload = {
      app: 'RupeeLedger',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      data: snapshot
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RupeeLedger_Backup_${Utils.toLocalDateKey(new Date().toISOString())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    Utils.showToast('Local JSON backup downloaded.', 'success');
  }

  function validateBackupPayload(parsed) {
    if (!parsed || typeof parsed !== 'object') return false;
    const data = parsed.data || parsed;
    if (!Array.isArray(data.accounts) || data.accounts.length === 0) return false;
    if (!Array.isArray(data.transactions)) return false;

    const validAccounts = data.accounts.every(
      (a) => a && typeof a.id === 'string' && typeof a.name === 'string' && Number.isFinite(a.openingBalance)
    );
    const validTxs = data.transactions.every(
      (t) => t && typeof t.id === 'string' && VALID_TX_TYPES.has(t.type) && Number.isFinite(t.amount) && t.amount > 0 && Boolean(t.date)
    );

    return validAccounts && validTxs;
  }

  function importJsonBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!validateBackupPayload(parsed)) {
          Utils.showToast('Invalid backup file format.', 'error');
          return;
        }

        const data = parsed.data || parsed;
        const confirmed = window.confirm(
          `Restore ${data.accounts.length} account(s) and ${data.transactions.length} transaction(s)? This will replace your current local data.`
        );
        if (!confirmed) return;

        StorageService.replaceAllData(data);
        SettingsModule.applySavedTheme();
        Utils.syncCurrencyLabels();
        App.refreshAllViews();
        Utils.showToast('Backup restored successfully.', 'success');
      } catch {
        Utils.showToast('Could not read JSON backup file.', 'error');
      }
    };
    reader.readAsText(file);
  }

  function bindEvents() {
    document.getElementById('backup-export-json')?.addEventListener('click', downloadJsonBackup);

    document.getElementById('backup-import-json')?.addEventListener('change', (e) => {
      importJsonBackup(e.target.files[0]);
      e.target.value = '';
    });

    document.getElementById('load-sample-data-btn')?.addEventListener('click', () => {
      if (window.confirm('Replace current data with sample personal finance data?')) {
        StorageService.resetToSampleData();
        SettingsModule.applySavedTheme();
        Utils.syncCurrencyLabels();
        App.refreshAllViews();
        Utils.showToast('Sample data loaded.', 'success');
      }
    });

    document.getElementById('clear-all-data-btn')?.addEventListener('click', () => {
      if (window.confirm('Clear all transactions, budgets, and extra accounts?')) {
        StorageService.clearAllData();
        SettingsModule.applySavedTheme();
        Utils.syncCurrencyLabels();
        App.refreshAllViews();
        Utils.showToast('All data cleared.', 'success');
      }
    });
  }

  return {
    downloadJsonBackup,
    importJsonBackup,
    bindEvents
  };
})();