// Performance settings
const UsawaPerformanceSettings = (() => {
  const STORAGE_KEY = 'usawa-performance-settings';
  
  const defaultSettings = {
    concurrency: 4,          // Parallel workers
    batchSize: 20,          // Batch size
    enableWorkers: true,     // Use workers
    progressThrottle: 100    // Progress interval (ms)
  };

  let settings = { ...defaultSettings };

  function loadSettings() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        settings = { ...defaultSettings, ...parsed };
        
        // Validate ranges
        settings.concurrency = Math.max(1, Math.min(32, settings.concurrency));
        settings.batchSize = Math.max(1, Math.min(100, settings.batchSize));
        settings.progressThrottle = Math.max(50, Math.min(1000, settings.progressThrottle));
      }
    } catch (e) {
      console.warn('Failed to load performance settings, using defaults');
      settings = { ...defaultSettings };
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (e) {
      console.warn('Failed to save performance settings');
    }
  }

  function get(key) {
    return key ? settings[key] : { ...settings };
  }

  function set(key, value) {
    if (typeof key === 'object') {
      // Bulk update
      Object.assign(settings, key);
    } else {
      settings[key] = value;
    }
    
    // Apply validation
    if (settings.concurrency !== undefined) {
      settings.concurrency = Math.max(1, Math.min(32, settings.concurrency));
    }
    if (settings.batchSize !== undefined) {
      settings.batchSize = Math.max(1, Math.min(100, settings.batchSize));
    }
    if (settings.progressThrottle !== undefined) {
      settings.progressThrottle = Math.max(50, Math.min(1000, settings.progressThrottle));
    }
    
    saveSettings();
    
    // Update worker manager if needed
    if (typeof UsawaWorkerManager !== 'undefined' && 
        (key === 'concurrency' || key.concurrency !== undefined)) {
      UsawaWorkerManager.setConcurrency(settings.concurrency);
    }
  }

  function reset() {
    settings = { ...defaultSettings };
    saveSettings();
    if (typeof UsawaWorkerManager !== 'undefined') {
      UsawaWorkerManager.setConcurrency(settings.concurrency);
    }
  }

  function createSettingsUI() {
    return `
      <div id="performance-settings" class="settings-panel">
        <h3>Performance Settings</h3>
        
        <div class="setting-group">
          <label for="concurrency-setting">Parallel Workers:</label>
          <input type="range" id="concurrency-setting" 
                 min="1" max="16" value="${settings.concurrency}">
          <span id="concurrency-value">${settings.concurrency}</span>
        </div>
        
        <div class="setting-group">
          <label for="batch-size-setting">Batch Size:</label>
          <input type="range" id="batch-size-setting" 
                 min="5" max="50" value="${settings.batchSize}">
          <span id="batch-size-value">${settings.batchSize}</span>
        </div>
        
        <div class="setting-group">
          <label for="enable-workers-setting">
            <input type="checkbox" id="enable-workers-setting" 
                   ${settings.enableWorkers ? 'checked' : ''}>
            Use Web Workers
          </label>
        </div>
        
        <button id="reset-settings">Reset to Defaults</button>
        <button id="apply-settings">Apply Settings</button>
        
        <div id="worker-stats" class="stats-display"></div>
      </div>
    `;
  }

  function bindSettingsUI() {
    const concurrencySlider = document.getElementById('concurrency-setting');
    const concurrencyValue = document.getElementById('concurrency-value');
    const batchSizeSlider = document.getElementById('batch-size-setting');
    const batchSizeValue = document.getElementById('batch-size-value');
    const enableWorkersCheck = document.getElementById('enable-workers-setting');
    const resetBtn = document.getElementById('reset-settings');
    const applyBtn = document.getElementById('apply-settings');

    if (concurrencySlider) {
      concurrencySlider.addEventListener('input', (e) => {
        concurrencyValue.textContent = e.target.value;
      });
    }

    if (batchSizeSlider) {
      batchSizeSlider.addEventListener('input', (e) => {
        batchSizeValue.textContent = e.target.value;
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        reset();
        updateSettingsUI();
      });
    }

    if (applyBtn) {
      applyBtn.addEventListener('click', () => {
        set({
          concurrency: parseInt(concurrencySlider?.value || settings.concurrency),
          batchSize: parseInt(batchSizeSlider?.value || settings.batchSize),
          enableWorkers: enableWorkersCheck?.checked ?? settings.enableWorkers
        });
        updateWorkerStats();
      });
    }

    updateWorkerStats();
  }

  function updateSettingsUI() {
    const concurrencySlider = document.getElementById('concurrency-setting');
    const concurrencyValue = document.getElementById('concurrency-value');
    const batchSizeSlider = document.getElementById('batch-size-setting');
    const batchSizeValue = document.getElementById('batch-size-value');
    const enableWorkersCheck = document.getElementById('enable-workers-setting');

    if (concurrencySlider) concurrencySlider.value = settings.concurrency;
    if (concurrencyValue) concurrencyValue.textContent = settings.concurrency;
    if (batchSizeSlider) batchSizeSlider.value = settings.batchSize;
    if (batchSizeValue) batchSizeValue.textContent = settings.batchSize;
    if (enableWorkersCheck) enableWorkersCheck.checked = settings.enableWorkers;
  }

  function updateWorkerStats() {
    const statsDiv = document.getElementById('worker-stats');
    if (!statsDiv || typeof UsawaWorkerManager === 'undefined') return;

    const stats = UsawaWorkerManager.getStats();
    statsDiv.innerHTML = `
      <div class="stats-row">
        <span>Active Workers: ${stats.busyWorkers}/${stats.totalWorkers}</span>
        <span>Queue: ${stats.queuedTasks}</span>
      </div>
    `;
  }

  // Initialize on load
  loadSettings();

  return {
    get,
    set,
    reset,
    loadSettings,
    saveSettings,
    createSettingsUI,
    bindSettingsUI,
    updateSettingsUI,
    updateWorkerStats
  };
})();