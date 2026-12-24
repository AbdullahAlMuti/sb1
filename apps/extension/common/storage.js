// ═══════════════════════════════════════════════════════════
// Storage Helper Module - Chrome Storage Abstraction
// ═══════════════════════════════════════════════════════════

const StorageHelper = (() => {
  // Storage keys constants
  const KEYS = {
    WATERMARKED_IMAGES: 'watermarkedImages',
    USER_STICKERS: 'userStickers',
    THEME: 'snipeEditorTheme',
    ADMIN_AUTH: 'adminAuth',
    ADMIN_SETTINGS: 'adminSettings',
    ANALYTICS: 'analytics',
    FIRST_INSTALL: 'firstInstall',
    USER_ROLE: 'userRole',
    LICENSE_KEY: 'licenseKey',
    LISTED_COUNT: 'listedCount',
    AUTO_WATERMARK_ENABLED: 'autoWatermarkEnabled'
  };

  /**
   * Get data from chrome.storage.local
   * @param {string|string[]} keys - Single key or array of keys
   * @returns {Promise<any>} Retrieved data
   */
  async function getLocal(keys) {
    try {
      const result = await chrome.storage.local.get(keys);
      return Array.isArray(keys) ? result : result[keys];
    } catch (error) {
      console.error('Storage getLocal error:', error);
      throw error;
    }
  }

  /**
   * Set data in chrome.storage.local
   * @param {Object} items - Key-value pairs to store
   * @returns {Promise<void>}
   */
  async function setLocal(items) {
    try {
      await chrome.storage.local.set(items);
    } catch (error) {
      console.error('Storage setLocal error:', error);
      throw error;
    }
  }

  /**
   * Remove data from chrome.storage.local
   * @param {string|string[]} keys - Keys to remove
   * @returns {Promise<void>}
   */
  async function removeLocal(keys) {
    try {
      await chrome.storage.local.remove(keys);
    } catch (error) {
      console.error('Storage removeLocal error:', error);
      throw error;
    }
  }

  /**
   * Get data from chrome.storage.sync
   * @param {string|string[]} keys - Single key or array of keys
   * @returns {Promise<any>} Retrieved data
   */
  async function getSync(keys) {
    try {
      const result = await chrome.storage.sync.get(keys);
      return Array.isArray(keys) ? result : result[keys];
    } catch (error) {
      console.error('Storage getSync error:', error);
      throw error;
    }
  }

  /**
   * Set data in chrome.storage.sync
   * @param {Object} items - Key-value pairs to store
   * @returns {Promise<void>}
   */
  async function setSync(items) {
    try {
      await chrome.storage.sync.set(items);
    } catch (error) {
      console.error('Storage setSync error:', error);
      throw error;
    }
  }

  /**
   * Clear all chrome.storage.local data
   * @returns {Promise<void>}
   */
  async function clearLocal() {
    try {
      await chrome.storage.local.clear();
    } catch (error) {
      console.error('Storage clearLocal error:', error);
      throw error;
    }
  }

  /**
   * Export all settings as JSON
   * @returns {Promise<Object>} All settings
   */
  async function exportSettings() {
    try {
      const settings = await getLocal([
        KEYS.ADMIN_SETTINGS,
        KEYS.THEME,
        KEYS.USER_ROLE
      ]);
      return settings;
    } catch (error) {
      console.error('Export settings error:', error);
      throw error;
    }
  }

  /**
   * Import settings from JSON
   * @param {Object} settings - Settings object to import
   * @returns {Promise<void>}
   */
  async function importSettings(settings) {
    try {
      await setLocal(settings);
    } catch (error) {
      console.error('Import settings error:', error);
      throw error;
    }
  }

  // Public API
  return {
    KEYS,
    getLocal,
    setLocal,
    removeLocal,
    getSync,
    setSync,
    clearLocal,
    exportSettings,
    importSettings
  };
})();

// Make it available globally or as a module
if (typeof module !== 'undefined' && module.exports) {
  module.exports = StorageHelper;
}
