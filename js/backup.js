/**
 * backup.js
 * Local JSON Backup & Restore with schema validation.
 */

const BackupModule = (() => {
  function downloadJsonBackup() {
    const payload = {
      app: 'RupeeLedger',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      data: StorageService.getFullSnapshot()
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RupeeLedger_Backup_${Utils.toLocalDateKey(new Date().toISOString())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    Utils.showToast('JSON backup exported.', 'success');
  }

  function validateBackupPayload(parsed) {
    if (!parsed || typeof parsed !== 'object') return false;
    const data = parsed.data || parsed;
    if (!Array.isArray(data.accounts) || data.accounts.length === 0) return false;
    if (!Array.isArray(data.transactions)) return false;
    return (
      data.accounts.every((a) => a.id && a.name && typeof a.openingBalance === 'number') &&
      data.transactions.every((t) => t.id && t.type && typeof t.amount === 'number' && t.date)
    );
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
        if (!window.confirm(`Restore ${data.accounts.length} account(s) and ${data.transactions.length} transaction(s)? Current data will be replaced.`)) {
          return;
        }
        StorageService.replaceAllData(data);
        SettingsModule.applySavedTheme();
        App.refreshAllViews();
        Utils.showToast('Backup restored.', 'success');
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

    document.getElementById('clear-all-data-btn')?.addEventListener('click', () => {
      if (window.confirm('Reset all accounts, transactions, and budgets? This cannot be undone unless you have a backup.')) {
        StorageService.clearAllData();
        SettingsModule.applySavedTheme();
        App.refreshAllViews();
        Utils.showToast('All data reset.', 'success');
      }
    });
  }

  return { downloadJsonBackup, importJsonBackup, bindEvents };
})();
