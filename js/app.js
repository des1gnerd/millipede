(function (global) {
  'use strict';

  const {
    STORAGE_KEYS,
    DEFAULT_DECIMAL_PLACES,
    DEFAULT_MAX_DENOMINATOR,
    DEFAULT_CATEGORY_ORDER,
    SELECTABLE_DENOMINATOR_CAPS,
    UNITS,
    CATEGORIES,
    defaultCounterpart,
    Storage,
    CategoryConfig,
    HistoryStore,
    ConversionEngine
  } = global.Millipede;

  const MIN_CARDS = 2;
  const historyStore = new HistoryStore();

  const CHECK_SVG = '<svg class="dropdown-option-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 8.5 6.5 12 13 4.5"/></svg>';
  const CHEVRON_SVG = '<svg class="dropdown-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 6 8 10 12 6"/></svg>';

  const SETTING_OPTIONS = {
    theme: [
      { value: 'system', label: 'System' },
      { value: 'light', label: 'Light' },
      { value: 'dark', label: 'Dark' }
    ],
    decimals: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: String(n) })),
    fractionCap: SELECTABLE_DENOMINATOR_CAPS.map((cap) => ({ value: String(cap), label: `1/${cap}"` })),
    volumeStandard: [
      { value: 'us', label: 'US (236.6 mL/cup)' },
      { value: 'imperial', label: 'Imperial (284.1 mL/cup)' }
    ],
    copyFormat: [
      { value: 'numbersOnly', label: 'Numbers Only (25.33)' },
      { value: 'withUnits', label: 'With Units (25.33 mm)' }
    ]
  };

  const state = {
    appTheme: Storage.get(STORAGE_KEYS.appTheme, 'system'),
    decimalPlaces: Math.min(8, Math.max(1, parseInt(Storage.get(STORAGE_KEYS.decimalPlaces, String(DEFAULT_DECIMAL_PLACES)), 10) || DEFAULT_DECIMAL_PLACES)),
    copyFormat: Storage.get(STORAGE_KEYS.copyFormat, 'numbersOnly'),
    maxDenominator: parseInt(Storage.get(STORAGE_KEYS.maxDenominator, String(DEFAULT_MAX_DENOMINATOR)), 10) || DEFAULT_MAX_DENOMINATOR,
    volumeStandard: Storage.get(STORAGE_KEYS.volumeStandard, 'us'),

    activeCategory: DEFAULT_CATEGORY_ORDER[0],
    categoryUnits: {},
    categoryStates: {},
    toastTimer: null,
    autoSaveTimer: null,
    activeDropdownTrigger: null
  };

  DEFAULT_CATEGORY_ORDER.forEach((catId) => {
    const units = CategoryConfig.loadVisibleUnits(catId);
    state.categoryUnits[catId] = units;
    state.categoryStates[catId] = {
      activeUnit: units[0] || CATEGORIES[catId].defaultPair[0],
      rawText: ''
    };
  });

  function getUnits(catId) {
    return state.categoryUnits[catId] || CATEGORIES[catId].defaultPair.slice();
  }

  function getCatState(catId) {
    return state.categoryStates[catId];
  }

  function getActiveState() {
    return getCatState(state.activeCategory);
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // DOM References
  const dom = {
    themeColorMeta: document.getElementById('theme-color-meta'),
    toast: document.getElementById('toast'),
    miniWindowBtn: document.getElementById('mini-window-btn'),
    historyBtn: document.getElementById('history-btn'),
    settingsBtn: document.getElementById('settings-btn'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    categoryTrigger: document.getElementById('category-trigger'),
    categoryLabel: document.getElementById('category-label'),
    smartPasteBtn: document.getElementById('smart-paste-btn'),
    addUnitBtn: document.getElementById('add-unit-btn'),
    unitList: document.getElementById('unit-list'),
    helperKeys: document.getElementById('helper-keys'),
    dropdownBackdrop: document.getElementById('dropdown-backdrop'),
    dropdownMenu: document.getElementById('dropdown-menu'),
    historyModal: document.getElementById('history-modal'),
    historyClearBtn: document.getElementById('history-clear-btn'),
    historyBody: document.getElementById('history-body'),
    settingsModal: document.getElementById('settings-modal'),
    settingThemeBtn: document.getElementById('setting-theme-btn'),
    settingDecimalsBtn: document.getElementById('setting-decimals-btn'),
    settingFractionCapBtn: document.getElementById('setting-fraction-cap-btn'),
    settingVolumeStdBtn: document.getElementById('setting-volume-std-btn'),
    settingCopyFormatBtn: document.getElementById('setting-copy-format-btn')
  };

  // MARK: - Theme

  const systemDark = global.matchMedia ? global.matchMedia('(prefers-color-scheme: dark)') : null;

  function isDarkResolved() {
    const prefersDark = systemDark ? systemDark.matches : false;
    return state.appTheme === 'dark' || (state.appTheme === 'system' && prefersDark);
  }

  function applyTheme() {
    const dark = isDarkResolved();
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    if (dom.themeColorMeta) {
      dom.themeColorMeta.setAttribute('content', dark ? '#111214' : '#FAFAFA');
    }
  }

  if (systemDark && systemDark.addEventListener) {
    systemDark.addEventListener('change', () => {
      if (state.appTheme === 'system') applyTheme();
    });
  }

  // MARK: - Shared Theme-Aware Rounded Dropdown Component

  function closeDropdown() {
    if (state.activeDropdownTrigger) {
      state.activeDropdownTrigger.setAttribute('aria-expanded', 'false');
      state.activeDropdownTrigger = null;
    }
    dom.dropdownBackdrop.hidden = true;
    dom.dropdownMenu.hidden = true;
    dom.dropdownMenu.innerHTML = '';
  }

  /**
   * Opens a themed rounded dropdown anchored to `triggerEl`.
   * `sections` is an array of { label?: string, options: [{ value, label }] }.
   */
  function openDropdown({ triggerEl, sections, selectedValue, align = 'left', minWidth = 170, onSelect }) {
    if (state.activeDropdownTrigger === triggerEl) {
      closeDropdown();
      return;
    }
    closeDropdown();

    state.activeDropdownTrigger = triggerEl;
    triggerEl.setAttribute('aria-expanded', 'true');

    const htmlParts = [];
    sections.forEach((sec, idx) => {
      if (idx > 0) htmlParts.push('<div class="dropdown-divider"></div>');
      if (sec.label) htmlParts.push(`<div class="dropdown-group-label">${escapeHTML(sec.label)}</div>`);
      sec.options.forEach((opt) => {
        const isSel = String(opt.value) === String(selectedValue);
        htmlParts.push(`
          <button type="button" class="dropdown-option${isSel ? ' selected' : ''}" role="option" aria-selected="${isSel}" data-dd-val="${escapeHTML(opt.value)}">
            <span class="dropdown-option-label">${escapeHTML(opt.label)}</span>
            ${isSel ? CHECK_SVG : ''}
          </button>
        `);
      });
    });

    const menu = dom.dropdownMenu;
    menu.innerHTML = htmlParts.join('');
    menu.style.minWidth = `${Math.min(minWidth, Math.max(100, window.innerWidth - 16))}px`;
    menu.hidden = false;
    dom.dropdownBackdrop.hidden = false;

    // Position relative to trigger & clamp within viewport
    const anchor = triggerEl.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const pad = window.innerWidth <= 260 ? 6 : 12;

    let left = align === 'right' ? anchor.right - menuRect.width : anchor.left;
    left = Math.max(pad, Math.min(left, window.innerWidth - menuRect.width - pad));

    let top = anchor.bottom + 6;
    if (top + menuRect.height > window.innerHeight - pad) {
      const above = anchor.top - menuRect.height - 6;
      top = above >= pad ? above : Math.max(pad, window.innerHeight - menuRect.height - pad);
    }

    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;

    const optionButtons = Array.from(menu.querySelectorAll('.dropdown-option'));
    optionButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.ddVal;
        closeDropdown();
        onSelect(val);
      });
    });

    const selectedEl = menu.querySelector('.dropdown-option.selected');
    if (selectedEl) {
      selectedEl.scrollIntoView({ block: 'nearest' });
    }
  }

  dom.dropdownBackdrop.addEventListener('click', closeDropdown);
  window.addEventListener('resize', closeDropdown);

  // MARK: - Conversion Calculations

  function parsedInputValue(catId) {
    const s = getCatState(catId);
    return ConversionEngine.parseUnitText(s.rawText, s.activeUnit);
  }

  function baseValue(catId) {
    const s = getCatState(catId);
    const val = parsedInputValue(catId);
    return ConversionEngine.toBase(val ?? 0, s.activeUnit, state.volumeStandard);
  }

  function convertedValue(unitId, catId) {
    return ConversionEngine.fromBase(baseValue(catId), unitId, state.volumeStandard);
  }

  function hasExplicitInput(catId) {
    const s = getCatState(catId);
    return s.rawText.trim() !== '' && parsedInputValue(catId) !== null;
  }

  function displayValueForUnit(unitId, catId) {
    const s = getCatState(catId);
    if (unitId === s.activeUnit) return s.rawText;
    if (!hasExplicitInput(catId)) return '';
    return ConversionEngine.formatDisplay(convertedValue(unitId, catId), state.decimalPlaces);
  }

  function secondaryTextForUnit(unitId, catId) {
    const s = getCatState(catId);
    const isActive = unitId === s.activeUnit;
    const val = hasExplicitInput(catId) ? convertedValue(unitId, catId) : 0;

    switch (unitId) {
      case 'inch':
        if (isActive && s.rawText.includes('/')) {
          return `${ConversionEngine.formatDecimal(val, state.decimalPlaces)}"`;
        }
        return ConversionEngine.formatFraction(val, state.maxDenominator, true, true);
      case 'ftIn':
        if (isActive && s.rawText.includes("'")) {
          return `${ConversionEngine.formatDecimal(val, state.decimalPlaces)}'`;
        }
        return ConversionEngine.formatFeetInches(
          hasExplicitInput(catId) ? ConversionEngine.fromBase(baseValue(catId), 'inch', state.volumeStandard) : 0,
          state.maxDenominator,
          true
        );
      case 'lbOz':
        if (isActive && /\blb\b/i.test(s.rawText)) {
          return `${ConversionEngine.formatDecimal(val, state.decimalPlaces)} lb`;
        }
        return ConversionEngine.formatPoundsOunces(val, state.decimalPlaces);
      case 'flOz':
      case 'cup':
      case 'tbsp':
      case 'tsp':
        if (isActive && s.rawText.includes('/')) {
          return `${ConversionEngine.formatDecimal(val, state.decimalPlaces)}${UNITS[unitId].suffix}`;
        }
        return ConversionEngine.formatKitchenFraction(val, UNITS[unitId].suffix, true);
      default:
        return null;
    }
  }

  function copyStringsForUnit(unitId, catId) {
    const s = getCatState(catId);
    const isActive = unitId === s.activeUnit;
    const includeUnits = state.copyFormat === 'withUnits';
    const hasInput = hasExplicitInput(catId);

    if (catId !== 'temperature' && (!hasInput || !(baseValue(catId) > 0))) {
      return { main: null, secondary: null };
    }
    if (catId === 'temperature' && !hasInput) {
      return { main: null, secondary: null };
    }

    function decCopy(targetId) {
      const num = convertedValue(targetId, catId);
      if (catId !== 'temperature' && !(num > 0)) return null;
      const formatted = ConversionEngine.formatDecimal(num, state.decimalPlaces);
      if (catId !== 'temperature' && formatted === '0') return null;
      return includeUnits ? `${formatted}${UNITS[targetId].suffix}` : formatted;
    }

    switch (unitId) {
      case 'inch': {
        const dec = decCopy('inch');
        const rawFrac = ConversionEngine.formatFraction(convertedValue('inch', catId), state.maxDenominator, false, includeUnits);
        const frac = rawFrac === '0' || rawFrac === '0"' ? null : rawFrac;
        return isActive && s.rawText.includes('/') ? { main: frac, secondary: dec } : { main: dec, secondary: frac };
      }
      case 'ftIn': {
        const dec = decCopy('ftIn');
        const totalIn = ConversionEngine.fromBase(baseValue(catId), 'inch', state.volumeStandard);
        const raw = ConversionEngine.formatFeetInches(totalIn, state.maxDenominator, false);
        const ftIn = raw === `0' 0"` ? null : raw;
        return isActive && s.rawText.includes("'") ? { main: ftIn, secondary: dec } : { main: dec, secondary: ftIn };
      }
      case 'lbOz': {
        const dec = decCopy('lbOz');
        const raw = ConversionEngine.formatPoundsOunces(convertedValue('lbOz', catId), state.decimalPlaces);
        const lbOz = raw === '0 lb 0 oz' ? null : raw;
        return isActive && /\blb\b/i.test(s.rawText) ? { main: lbOz, secondary: dec } : { main: dec, secondary: lbOz };
      }
      case 'flOz':
      case 'cup':
      case 'tbsp':
      case 'tsp': {
        const dec = decCopy(unitId);
        const suffix = includeUnits ? UNITS[unitId].suffix : '';
        const rawFrac = ConversionEngine.formatKitchenFraction(convertedValue(unitId, catId), suffix, false);
        const frac = rawFrac === '0' || rawFrac === `0${suffix}` ? null : rawFrac;
        return isActive && s.rawText.includes('/') ? { main: frac, secondary: dec } : { main: dec, secondary: frac };
      }
      default:
        return { main: decCopy(unitId), secondary: null };
    }
  }

  function historyTargetUnit(catId) {
    const current = getCatState(catId).activeUnit;
    const others = getUnits(catId).filter((id) => id !== current);
    if (CATEGORIES[catId].groupsUnitsBySystem) {
      const opposite = others.find((id) => UNITS[id].system !== UNITS[current].system);
      if (opposite) return opposite;
    }
    return others[0] || defaultCounterpart(current);
  }

  // MARK: - Toast & Clipboard

  function showToast(msg) {
    if (state.toastTimer) clearTimeout(state.toastTimer);
    dom.toast.textContent = msg;
    dom.toast.classList.add('visible');
    dom.toast.setAttribute('aria-hidden', 'false');
    state.toastTimer = setTimeout(() => {
      dom.toast.classList.remove('visible');
      dom.toast.setAttribute('aria-hidden', 'true');
    }, 1800);
  }

  async function copyText(val, catId) {
    if (!val) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(val);
      } else {
        const ta = document.createElement('textarea');
        ta.value = val;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
    } catch (_) {}
    cancelAutoSave();
    saveCategoryToHistory(catId);
    showToast(`Copied ${val}`);
  }

  function applySmartPaste(raw, fallbackUnitId, fallbackCatId) {
    const parsed = ConversionEngine.parseSmartPaste(raw, state.decimalPlaces);
    if (!parsed) {
      showToast('No valid number to paste');
      return;
    }

    let targetUnit = fallbackUnitId;
    let targetCat = fallbackCatId;

    if (parsed.detectedUnit) {
      targetUnit = parsed.detectedUnit;
      targetCat = UNITS[parsed.detectedUnit].category;
    }

    if (targetCat !== state.activeCategory) {
      cancelAutoSave();
      saveCategoryToHistory(state.activeCategory);
      state.activeCategory = targetCat;
    }

    const units = getUnits(targetCat).slice();
    if (!units.includes(targetUnit)) {
      const idx = units.indexOf(fallbackUnitId);
      units[idx >= 0 ? idx : 0] = targetUnit;
      state.categoryUnits[targetCat] = units;
      CategoryConfig.saveVisibleUnits(units, targetCat);
    }

    state.categoryStates[targetCat] = {
      activeUnit: targetUnit,
      rawText: parsed.cleanInputText
    };

    cancelAutoSave();
    saveCategoryToHistory(targetCat);
    renderAll();
    focusActiveInput();

    const suffix =
      (targetUnit === 'ftIn' && parsed.cleanInputText.includes("'")) ||
      (targetUnit === 'lbOz' && /\boz\b/i.test(parsed.cleanInputText))
        ? ''
        : targetUnit === 'inch' && parsed.cleanInputText.includes('/')
        ? '"'
        : UNITS[targetUnit].suffix;
    showToast(`Pasted ${parsed.cleanInputText}${suffix}`);
  }

  async function pasteFromClipboard(fallbackUnitId, fallbackCatId) {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      showToast('Press Ctrl+V / ⌘V to paste');
      return;
    }
    try {
      const raw = await navigator.clipboard.readText();
      if (!raw || !raw.trim()) {
        showToast('Clipboard is empty');
        return;
      }
      applySmartPaste(raw, fallbackUnitId, fallbackCatId);
    } catch (_) {
      showToast('Press Ctrl+V / ⌘V to paste');
    }
  }

  // MARK: - Auto-Save History

  function cancelAutoSave() {
    if (state.autoSaveTimer) {
      clearTimeout(state.autoSaveTimer);
      state.autoSaveTimer = null;
    }
  }

  function scheduleAutoSave() {
    cancelAutoSave();
    const catId = state.activeCategory;
    if (!hasExplicitInput(catId)) return;
    if (catId !== 'temperature' && !(baseValue(catId) > 0)) return;
    state.autoSaveTimer = setTimeout(() => saveCategoryToHistory(catId), 2500);
  }

  function saveCategoryToHistory(catId) {
    if (!hasExplicitInput(catId)) return;
    const s = getCatState(catId);
    const base = baseValue(catId);
    if (catId !== 'temperature' && !(base > 0)) return;

    const cleaned = s.rawText.trim().replace(/^\.+|\.+$/g, '');
    if (!cleaned || cleaned === '-') return;
    if (catId !== 'temperature' && cleaned === '0') return;

    historyStore.record({
      category: catId,
      inputUnit: s.activeUnit,
      targetUnit: historyTargetUnit(catId),
      inputDisplay: cleaned,
      baseValue: base
    });
  }

  // MARK: - Helper Key Actions

  function focusActiveInput() {
    const activeUnit = getActiveState().activeUnit;
    const el = dom.unitList.querySelector(`.unit-input[data-unit="${activeUnit}"]`);
    if (el) {
      el.focus();
      const len = el.value.length;
      try {
        el.setSelectionRange(len, len);
      } catch (_) {}
    }
  }

  function updateActiveRawText(newText) {
    const s = getActiveState();
    s.rawText = newText;
    updateOutputsInPlace();
    renderHelperKeys();
    scheduleAutoSave();
    focusActiveInput();
  }

  function handleClear() {
    const s = getActiveState();
    if (!s.rawText) return;
    cancelAutoSave();
    saveCategoryToHistory(state.activeCategory);
    updateActiveRawText('');
  }

  function handleSignToggle() {
    const s = getActiveState();
    if (!UNITS[s.activeUnit].signed) return;
    let t = s.rawText;
    if (t.startsWith('-')) t = t.slice(1);
    else if (t === '' || t === '0') t = '-';
    else t = '-' + t;
    updateActiveRawText(t);
  }

  function handleFractionSeparator() {
    const s = getActiveState();
    const u = s.activeUnit;
    let t = s.rawText;

    if (u === 'ftIn') {
      if (!t.includes("'")) {
        const feet = t.trim() === '' ? '0' : t.trim();
        updateActiveRawText(`${feet}' `);
        return;
      }
      const idx = t.indexOf("'");
      const after = t.slice(idx + 1).replace(/"/g, '');
      if (after.includes('.') || after.includes('/')) return;
      if (after.trim() === '' || /\s$/.test(after)) return;
      const parts = after.trim().split(/\s+/);
      if (parts.length === 1) {
        updateActiveRawText(`${t.slice(0, idx + 1)} ${parts[0]} `);
      } else {
        updateActiveRawText(`${t.slice(0, idx + 1)} ${parts[0]} ${parts[1]}/`);
      }
      return;
    }

    if (!UNITS[u].frac) return;
    if (t.includes('.') || t.includes('/')) return;
    const trimmed = t.trim();
    if (trimmed === '' || trimmed === '0' || /\s$/.test(t)) return;
    const parts = trimmed.split(/\s+/);
    if (parts.length === 1) {
      updateActiveRawText(`${parts[0]} `);
    } else {
      updateActiveRawText(`${parts[0]} ${parts[1]}/`);
    }
  }

  function handleFeetInchesKey() {
    const s = getActiveState();
    if (s.activeUnit !== 'ftIn' || s.rawText.includes("'")) return;
    const ft = s.rawText.trim() === '' ? '0' : s.rawText.trim();
    updateActiveRawText(`${ft}' `);
  }

  function handlePoundsOuncesKey() {
    const s = getActiveState();
    if (s.activeUnit !== 'lbOz' || /\blb\b/i.test(s.rawText)) return;
    const lb = s.rawText.trim() === '' ? '0' : s.rawText.trim();
    updateActiveRawText(`${lb} lb `);
  }

  function handleDenominatorTap(denom) {
    const s = getActiveState();
    const u = s.activeUnit;

    if (u === 'ftIn') {
      let t = s.rawText;
      if (!t.includes("'")) {
        const ft = t.trim() === '' ? '0' : t.trim();
        t = `${ft}' `;
      }
      const idx = t.indexOf("'");
      const head = t.slice(0, idx + 1);
      let after = t.slice(idx + 1).replace(/"/g, '');
      if (after.includes('.')) return;

      if (/\/\d*$/.test(after.trim())) {
        after = after.trim().replace(/\/\d*$/, `/${denom}`);
      } else if (after.trim() === '' || after.trim() === '0') {
        after = `1/${denom}`;
      } else if (/\s$/.test(after)) {
        after = `${after.trim()} 1/${denom}`;
      } else {
        after = `${after.trim()}/${denom}`;
      }
      updateActiveRawText(`${head} ${after}"`);
      return;
    }

    if (!UNITS[u].frac) return;
    let t = s.rawText;
    if (t.includes('.')) return;

    if (/\/\d*$/.test(t.trim())) {
      t = t.trim().replace(/\/\d*$/, `/${denom}`);
    } else if (t.trim() === '' || t.trim() === '0') {
      t = `1/${denom}`;
    } else if (/\s$/.test(t)) {
      t = `${t.trim()} 1/${denom}`;
    } else {
      t = `${t.trim()}/${denom}`;
    }
    updateActiveRawText(t);
  }

  // MARK: - Unit & Category Actions

  function changeUnitSlot(oldUnitId, newUnitId) {
    const catId = state.activeCategory;
    const units = getUnits(catId).slice();
    const oldIdx = units.indexOf(oldUnitId);
    if (oldUnitId === newUnitId || oldIdx === -1) return;

    cancelAutoSave();
    saveCategoryToHistory(catId);

    const preservedBase = baseValue(catId);
    const hadInput = hasExplicitInput(catId);
    const wasActive = oldUnitId === getCatState(catId).activeUnit;

    const existingIdx = units.indexOf(newUnitId);
    if (existingIdx !== -1) {
      units[oldIdx] = newUnitId;
      units[existingIdx] = oldUnitId;
    } else {
      units[oldIdx] = newUnitId;
    }

    state.categoryUnits[catId] = units;
    CategoryConfig.saveVisibleUnits(units, catId);

    if (wasActive) {
      const converted = ConversionEngine.fromBase(preservedBase, newUnitId, state.volumeStandard);
      state.categoryStates[catId] = {
        activeUnit: newUnitId,
        rawText: hadInput ? ConversionEngine.formatDecimal(converted, state.decimalPlaces) : ''
      };
    }

    renderAll();
  }

  function addUnitSlot() {
    const catId = state.activeCategory;
    const cat = CATEGORIES[catId];
    const units = getUnits(catId);
    if (units.length >= cat.maxCards) return;

    const nextUnit = cat.defaultAdditionOrder.find((id) => !units.includes(id));
    if (!nextUnit) return;

    const updated = units.concat(nextUnit);
    state.categoryUnits[catId] = updated;
    CategoryConfig.saveVisibleUnits(updated, catId);
    renderAll();
  }

  function removeUnitSlot(unitId) {
    const catId = state.activeCategory;
    const units = getUnits(catId).slice();
    const idx = units.indexOf(unitId);
    if (units.length <= MIN_CARDS || idx === -1) return;

    const preservedBase = baseValue(catId);
    const hadInput = hasExplicitInput(catId);
    const wasActive = unitId === getCatState(catId).activeUnit;

    units.splice(idx, 1);
    state.categoryUnits[catId] = units;
    CategoryConfig.saveVisibleUnits(units, catId);

    if (wasActive && units[0]) {
      const fallback = units[0];
      const converted = ConversionEngine.fromBase(preservedBase, fallback, state.volumeStandard);
      state.categoryStates[catId] = {
        activeUnit: fallback,
        rawText: hadInput ? ConversionEngine.formatDecimal(converted, state.decimalPlaces) : ''
      };
    }

    renderAll();
  }

  function switchCategory(catId) {
    if (!CATEGORIES[catId] || catId === state.activeCategory) return;
    cancelAutoSave();
    saveCategoryToHistory(state.activeCategory);
    state.activeCategory = catId;
    renderAll();
  }

  // MARK: - Rendering

  function renderToolbar() {
    const cat = CATEGORIES[state.activeCategory];
    const units = getUnits(state.activeCategory);
    dom.categoryLabel.textContent = cat.title;
    dom.addUnitBtn.disabled = units.length >= cat.maxCards;
  }

  function unitSectionsForCategory(catId) {
    const cat = CATEGORIES[catId];
    const toOpt = (id) => ({ value: id, label: `${UNITS[id].name} (${UNITS[id].badge})` });
    if (cat.groupsUnitsBySystem) {
      return [
        { label: 'Metric', options: cat.metricUnits.map(toOpt) },
        { label: 'Imperial', options: cat.imperialUnits.map(toOpt) }
      ];
    }
    return [{ options: cat.units.map(toOpt) }];
  }

  function inputModeForUnit(unitId) {
    const u = UNITS[unitId];
    if (u.frac || u.signed || unitId === 'ftIn' || unitId === 'lbOz') return 'text';
    return 'decimal';
  }

  function placeholderForUnit(unitId) {
    if (unitId === 'inch') return '0 or 2 3/8';
    if (unitId === 'ftIn') return `0 or 5' 11"`;
    if (unitId === 'lbOz') return '0 or 2 lb 8 oz';
    if (UNITS[unitId].kitchen) return '0 or 1 1/2';
    return '0';
  }

  function renderUnitList() {
    const catId = state.activeCategory;
    const units = getUnits(catId);
    const s = getCatState(catId);
    const canRemove = units.length > MIN_CARDS;

    dom.unitList.innerHTML = units
      .map((unitId) => {
        const u = UNITS[unitId];
        const isActive = unitId === s.activeUnit;
        const val = displayValueForUnit(unitId, catId);
        const sec = secondaryTextForUnit(unitId, catId);
        const copies = copyStringsForUnit(unitId, catId);

        const secHTML = sec !== null
          ? `<button type="button" class="secondary-pill" data-action="copy-sec" data-unit="${unitId}" ${copies.secondary ? `title="Copy ${escapeHTML(copies.secondary)}"` : 'disabled'}>${escapeHTML(sec)}</button>`
          : `<span class="unit-badge">${escapeHTML(u.badge)}</span>`;

        const removeHTML = canRemove
          ? `<button type="button" class="row-action-btn remove-btn hover-reveal" data-action="remove" data-unit="${unitId}" title="Remove ${escapeHTML(u.name)}" aria-label="Remove ${escapeHTML(u.name)}">×</button>`
          : '';

        return `
          <div class="unit-row${isActive ? ' active' : ''}" data-row-unit="${unitId}">
            <div class="unit-row-top">
              <button type="button" class="dropdown-trigger unit-trigger" data-unit-trigger="${unitId}" aria-haspopup="listbox" aria-expanded="false" aria-label="Change unit, currently ${escapeHTML(u.name)}">
                <span class="unit-trigger-label">${escapeHTML(u.name)} (${escapeHTML(u.badge)})</span>
                ${CHEVRON_SVG}
              </button>
              <div class="unit-row-actions">
                <button type="button" class="row-action-btn hover-reveal" data-action="copy-main" data-unit="${unitId}" ${copies.main ? `title="Copy ${escapeHTML(copies.main)}"` : 'disabled'}>Copy</button>
                ${removeHTML}
              </div>
            </div>
            <div class="unit-row-main">
              <input
                type="text"
                class="unit-input"
                data-unit="${unitId}"
                value="${escapeHTML(val)}"
                placeholder="${escapeHTML(placeholderForUnit(unitId))}"
                inputmode="${inputModeForUnit(unitId)}"
                autocomplete="off"
                autocorrect="off"
                spellcheck="false"
                aria-label="${escapeHTML(u.name)} value"
              >
              <div class="unit-meta-right">${secHTML}</div>
            </div>
          </div>
        `;
      })
      .join('');

    dom.unitList.querySelectorAll('.unit-input').forEach((input) => {
      const unitId = input.dataset.unit;

      input.addEventListener('focus', () => {
        if (getActiveState().activeUnit !== unitId) {
          const cat = state.activeCategory;
          const hadInput = hasExplicitInput(cat);
          const carried = convertedValue(unitId, cat);
          cancelAutoSave();
          saveCategoryToHistory(cat);

          getActiveState().activeUnit = unitId;
          getActiveState().rawText = hadInput
            ? (cat !== 'temperature' && carried === 0 ? '' : ConversionEngine.formatDecimal(carried, state.decimalPlaces))
            : '';

          dom.unitList.querySelectorAll('.unit-row').forEach((row) => {
            row.classList.toggle('active', row.dataset.rowUnit === unitId);
          });
          input.value = getActiveState().rawText;
          updateOutputsInPlace();
          renderHelperKeys();
        }
      });

      input.addEventListener('input', () => {
        const sCurr = getActiveState();
        sCurr.activeUnit = unitId;
        sCurr.rawText = input.value;
        updateOutputsInPlace();
        renderHelperKeys();
        scheduleAutoSave();
      });
    });

    dom.unitList.querySelectorAll('[data-unit-trigger]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const currentUnit = btn.dataset.unitTrigger;
        openDropdown({
          triggerEl: btn,
          sections: unitSectionsForCategory(state.activeCategory),
          selectedValue: currentUnit,
          align: 'left',
          minWidth: 215,
          onSelect: (newUnit) => changeUnitSlot(currentUnit, newUnit)
        });
      });
    });

    dom.unitList.querySelectorAll('[data-action="copy-main"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const copies = copyStringsForUnit(btn.dataset.unit, state.activeCategory);
        if (copies.main) copyText(copies.main, state.activeCategory);
      });
    });

    dom.unitList.querySelectorAll('[data-action="copy-sec"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const copies = copyStringsForUnit(btn.dataset.unit, state.activeCategory);
        if (copies.secondary) copyText(copies.secondary, state.activeCategory);
      });
    });

    dom.unitList.querySelectorAll('[data-action="remove"]').forEach((btn) => {
      btn.addEventListener('click', () => removeUnitSlot(btn.dataset.unit));
    });
  }

  function updateOutputsInPlace() {
    const catId = state.activeCategory;
    const s = getCatState(catId);
    const units = getUnits(catId);

    units.forEach((unitId) => {
      const row = dom.unitList.querySelector(`.unit-row[data-row-unit="${unitId}"]`);
      if (!row) return;
      row.classList.toggle('active', unitId === s.activeUnit);

      const input = row.querySelector('.unit-input');
      if (input) {
        if (unitId !== s.activeUnit) {
          input.value = displayValueForUnit(unitId, catId);
        } else if (document.activeElement !== input && input.value !== s.rawText) {
          input.value = s.rawText;
        }
      }

      const copies = copyStringsForUnit(unitId, catId);
      const copyBtn = row.querySelector('[data-action="copy-main"]');
      if (copyBtn) {
        copyBtn.disabled = !copies.main;
        copyBtn.title = copies.main ? `Copy ${copies.main}` : '';
      }

      const secPill = row.querySelector('[data-action="copy-sec"]');
      if (secPill) {
        const sec = secondaryTextForUnit(unitId, catId);
        secPill.textContent = sec ?? '';
        secPill.disabled = !copies.secondary;
        secPill.title = copies.secondary ? `Copy ${copies.secondary}` : '';
      }
    });
  }

  function renderHelperKeys() {
    const catId = state.activeCategory;
    const s = getActiveState();
    const u = UNITS[s.activeUnit];
    const actionBtns = [];

    actionBtns.push(`<button type="button" class="helper-key clear-key" data-hkey="clear" ${s.rawText ? '' : 'disabled'} title="Clear (Esc)">C</button>`);

    if (catId === 'temperature') {
      actionBtns.push(`<button type="button" class="helper-key" data-hkey="sign" ${u.signed ? '' : 'disabled'} title="Toggle positive/negative">±</button>`);
    }

    if (s.activeUnit === 'ftIn' && !s.rawText.includes("'")) {
      actionBtns.push(`<button type="button" class="helper-key" data-hkey="ftin" title="Insert feet & inches">ft' in"</button>`);
    }

    if (s.activeUnit === 'lbOz') {
      const disabled = /\blb\b/i.test(s.rawText) ? 'disabled' : '';
      actionBtns.push(`<button type="button" class="helper-key" data-hkey="lboz" ${disabled} title="Insert pounds & ounces">lb oz</button>`);
    }

    const showFractions = u.frac || (s.activeUnit === 'ftIn' && s.rawText.includes("'"));
    let fractionsHTML = '';

    if (showFractions) {
      const denoms = CATEGORIES[catId].denominators(state.maxDenominator);
      const fracDisabled = s.rawText.includes('.') ? 'disabled' : '';
      const sepDisabled = (s.rawText.trim() === '' || s.rawText.includes('.') || s.rawText.includes('/')) ? 'disabled' : '';
      const twoRowCols = Math.max(2, Math.ceil(denoms.length / 2));

      actionBtns.push(`<button type="button" class="helper-key" data-hkey="sep" ${sepDisabled} title="Insert fraction">x/x</button>`);

      const fracBtns = denoms.map(
        (d) => `<button type="button" class="helper-key frac-key" data-hkey="denom" data-denom="${d}" ${fracDisabled}>/${d}</button>`
      );

      fractionsHTML = `
        <span class="helper-divider" aria-hidden="true"></span>
        <div class="helper-fractions" style="--frac-cols: ${denoms.length}; --frac-half: ${twoRowCols};">${fracBtns.join('')}</div>
      `;
    }

    dom.helperKeys.classList.toggle('has-fractions', showFractions);
    dom.helperKeys.innerHTML = `<div class="helper-actions">${actionBtns.join('')}</div>${fractionsHTML}`;

    dom.helperKeys.querySelectorAll('.helper-key').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        const type = btn.dataset.hkey;
        if (type === 'clear') handleClear();
        else if (type === 'sign') handleSignToggle();
        else if (type === 'sep') handleFractionSeparator();
        else if (type === 'ftin') handleFeetInchesKey();
        else if (type === 'lboz') handlePoundsOuncesKey();
        else if (type === 'denom') handleDenominatorTap(parseInt(btn.dataset.denom, 10));
      });
    });
  }

  function renderAll() {
    renderToolbar();
    renderUnitList();
    renderHelperKeys();
  }

  // MARK: - History Modal

  function formatHistoryInput(rec) {
    if (rec.inputUnit === 'ftIn' && rec.inputDisplay.includes("'")) return rec.inputDisplay;
    if (rec.inputUnit === 'lbOz' && /\boz\b/i.test(rec.inputDisplay)) return rec.inputDisplay;
    if (rec.inputUnit === 'inch' && rec.inputDisplay.includes('/')) return `${rec.inputDisplay}"`;
    return `${rec.inputDisplay}${UNITS[rec.inputUnit].suffix}`;
  }

  function formatHistoryOutput(rec, targetId) {
    const val = ConversionEngine.fromBase(rec.baseValue, targetId, state.volumeStandard);
    if (targetId === 'ftIn') {
      const totalIn = ConversionEngine.fromBase(rec.baseValue, 'inch', state.volumeStandard);
      return ConversionEngine.formatFeetInches(totalIn, state.maxDenominator, true);
    }
    if (targetId === 'lbOz') return ConversionEngine.formatPoundsOunces(val, state.decimalPlaces);
    return `${ConversionEngine.formatDisplay(val, state.decimalPlaces)}${UNITS[targetId].suffix}`;
  }

  function relativeTime(ts) {
    const sec = Math.max(0, (Date.now() - ts) / 1000);
    const mins = Math.floor(sec / 60);
    if (mins < 1) return 'Just now';
    if (mins <= 99) return `${mins}m`;
    const hrs = Math.floor(sec / 3600);
    if (hrs < 48) return `${Math.max(2, Math.round(sec / 3600))}h`;
    const days = Math.floor(sec / 86400);
    return days <= 30 ? `${days}d` : '';
  }

  function renderHistory() {
    const recs = historyStore.records;
    dom.historyClearBtn.hidden = recs.length === 0;
    if (recs.length === 0) {
      dom.historyBody.innerHTML = '<div class="history-empty">No recent conversions yet.</div>';
      return;
    }

    dom.historyBody.innerHTML = `<div class="history-list">${recs
      .map((rec, idx) => {
        const target = historyStore.resolveTargetUnit(rec);
        return `
          <button type="button" class="history-item" data-hidx="${idx}">
            <div class="history-main">
              <div class="history-line">
                <span class="history-in">${escapeHTML(formatHistoryInput(rec))}</span>
                <span class="history-arrow">→</span>
                <span class="history-out">${escapeHTML(formatHistoryOutput(rec, target))}</span>
              </div>
              <div class="history-cat">${escapeHTML(CATEGORIES[rec.category].title)}</div>
            </div>
            <span class="history-time">${escapeHTML(relativeTime(rec.timestamp))}</span>
          </button>
        `;
      })
      .join('')}</div>`;

    dom.historyBody.querySelectorAll('[data-hidx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = historyStore.records[parseInt(btn.dataset.hidx, 10)];
        if (!rec) return;
        const units = getUnits(rec.category).slice();
        if (!units.includes(rec.inputUnit)) {
          units[0] = rec.inputUnit;
          state.categoryUnits[rec.category] = units;
          CategoryConfig.saveVisibleUnits(units, rec.category);
        }
        state.activeCategory = rec.category;
        state.categoryStates[rec.category] = { activeUnit: rec.inputUnit, rawText: rec.inputDisplay };
        dom.historyModal.hidden = true;
        renderAll();
        focusActiveInput();
      });
    });
  }

  // MARK: - Settings Modal

  function labelForOption(list, val) {
    const found = list.find((item) => String(item.value) === String(val));
    return found ? found.label : String(val);
  }

  function syncSettingsLabels() {
    dom.settingThemeBtn.querySelector('.setting-trigger-text').textContent = labelForOption(SETTING_OPTIONS.theme, state.appTheme);
    dom.settingDecimalsBtn.querySelector('.setting-trigger-text').textContent = labelForOption(SETTING_OPTIONS.decimals, state.decimalPlaces);
    dom.settingFractionCapBtn.querySelector('.setting-trigger-text').textContent = labelForOption(SETTING_OPTIONS.fractionCap, state.maxDenominator);
    dom.settingVolumeStdBtn.querySelector('.setting-trigger-text').textContent = labelForOption(SETTING_OPTIONS.volumeStandard, state.volumeStandard);
    dom.settingCopyFormatBtn.querySelector('.setting-trigger-text').textContent = labelForOption(SETTING_OPTIONS.copyFormat, state.copyFormat);
  }

  function openSettings() {
    closeDropdown();
    syncSettingsLabels();
    dom.settingsModal.hidden = false;
  }

  function closeSettings() {
    closeDropdown();
    dom.settingsModal.hidden = true;
  }

  // MARK: - Event Listeners

  dom.categoryTrigger.addEventListener('click', () => {
    openDropdown({
      triggerEl: dom.categoryTrigger,
      sections: [
        {
          options: DEFAULT_CATEGORY_ORDER.map((id) => ({ value: id, label: CATEGORIES[id].title }))
        }
      ],
      selectedValue: state.activeCategory,
      align: 'left',
      minWidth: 165,
      onSelect: (catId) => switchCategory(catId)
    });
  });

  dom.addUnitBtn.addEventListener('click', addUnitSlot);
  dom.smartPasteBtn.addEventListener('click', () => {
    pasteFromClipboard(getActiveState().activeUnit, state.activeCategory);
  });

  dom.themeToggleBtn.addEventListener('click', () => {
    state.appTheme = isDarkResolved() ? 'light' : 'dark';
    Storage.set(STORAGE_KEYS.appTheme, state.appTheme);
    applyTheme();
    syncSettingsLabels();
  });

  // Mini Window Pop-Out (Bypasses Chrome/Edge Windows 500px PWA min-width limit)
  const isMiniPopup = new URLSearchParams(window.location.search).get('mini') === '1';
  if (dom.miniWindowBtn) {
    if (isMiniPopup) {
      dom.miniWindowBtn.hidden = true;
    } else {
      dom.miniWindowBtn.addEventListener('click', () => {
        const url = new URL(window.location.href);
        url.searchParams.set('mini', '1');
        const popup = window.open(
          url.toString(),
          'millipede_mini',
          'popup=yes,width=270,height=360,resizable=yes,scrollbars=yes'
        );
        if (!popup) {
          showToast('Allow popups to open Mini Window');
        } else {
          try { popup.focus(); } catch (_) {}
        }
      });
    }
  }

  dom.historyBtn.addEventListener('click', () => {
    closeDropdown();
    renderHistory();
    dom.historyModal.hidden = false;
  });

  dom.historyClearBtn.addEventListener('click', () => {
    historyStore.clearAll();
    renderHistory();
  });

  dom.settingsBtn.addEventListener('click', openSettings);

  document.querySelectorAll('[data-close="history"]').forEach((el) => {
    el.addEventListener('click', () => { dom.historyModal.hidden = true; });
  });
  document.querySelectorAll('[data-close="settings"]').forEach((el) => {
    el.addEventListener('click', closeSettings);
  });

  // Settings Custom Dropdown Triggers
  dom.settingThemeBtn.addEventListener('click', () => {
    openDropdown({
      triggerEl: dom.settingThemeBtn,
      sections: [{ options: SETTING_OPTIONS.theme }],
      selectedValue: state.appTheme,
      align: 'right',
      minWidth: 145,
      onSelect: (val) => {
        state.appTheme = val;
        Storage.set(STORAGE_KEYS.appTheme, val);
        applyTheme();
        syncSettingsLabels();
      }
    });
  });

  dom.settingDecimalsBtn.addEventListener('click', () => {
    openDropdown({
      triggerEl: dom.settingDecimalsBtn,
      sections: [{ options: SETTING_OPTIONS.decimals }],
      selectedValue: String(state.decimalPlaces),
      align: 'right',
      minWidth: 110,
      onSelect: (val) => {
        state.decimalPlaces = parseInt(val, 10) || DEFAULT_DECIMAL_PLACES;
        Storage.set(STORAGE_KEYS.decimalPlaces, state.decimalPlaces);
        syncSettingsLabels();
        updateOutputsInPlace();
      }
    });
  });

  dom.settingFractionCapBtn.addEventListener('click', () => {
    openDropdown({
      triggerEl: dom.settingFractionCapBtn,
      sections: [{ options: SETTING_OPTIONS.fractionCap }],
      selectedValue: String(state.maxDenominator),
      align: 'right',
      minWidth: 120,
      onSelect: (val) => {
        const cap = parseInt(val, 10) || DEFAULT_MAX_DENOMINATOR;
        state.maxDenominator = cap;
        Storage.set(STORAGE_KEYS.maxDenominator, cap);
        if (cap === 64) {
          state.decimalPlaces = 6;
          Storage.set(STORAGE_KEYS.decimalPlaces, 6);
        } else if (cap === 128) {
          state.decimalPlaces = 8;
          Storage.set(STORAGE_KEYS.decimalPlaces, 8);
        }
        syncSettingsLabels();
        updateOutputsInPlace();
        renderHelperKeys();
      }
    });
  });

  dom.settingVolumeStdBtn.addEventListener('click', () => {
    openDropdown({
      triggerEl: dom.settingVolumeStdBtn,
      sections: [{ options: SETTING_OPTIONS.volumeStandard }],
      selectedValue: state.volumeStandard,
      align: 'right',
      minWidth: 215,
      onSelect: (val) => {
        state.volumeStandard = val;
        Storage.set(STORAGE_KEYS.volumeStandard, val);
        syncSettingsLabels();
        updateOutputsInPlace();
      }
    });
  });

  dom.settingCopyFormatBtn.addEventListener('click', () => {
    openDropdown({
      triggerEl: dom.settingCopyFormatBtn,
      sections: [{ options: SETTING_OPTIONS.copyFormat }],
      selectedValue: state.copyFormat,
      align: 'right',
      minWidth: 215,
      onSelect: (val) => {
        state.copyFormat = val;
        Storage.set(STORAGE_KEYS.copyFormat, val);
        syncSettingsLabels();
        updateOutputsInPlace();
      }
    });
  });

  // Keyboard Navigation (Escape + Arrow Keys in Open Dropdown)
  document.addEventListener('keydown', (e) => {
    if (!dom.dropdownMenu.hidden) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDropdown();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const opts = Array.from(dom.dropdownMenu.querySelectorAll('.dropdown-option'));
        if (!opts.length) return;
        const currIdx = opts.indexOf(document.activeElement);
        let nextIdx;
        if (currIdx === -1) {
          nextIdx = e.key === 'ArrowDown' ? 0 : opts.length - 1;
        } else {
          nextIdx = e.key === 'ArrowDown'
            ? (currIdx + 1) % opts.length
            : (currIdx - 1 + opts.length) % opts.length;
        }
        opts[nextIdx].focus();
        return;
      }
    }

    if (e.key === 'Escape') {
      if (!dom.historyModal.hidden) {
        dom.historyModal.hidden = true;
      } else if (!dom.settingsModal.hidden) {
        closeSettings();
      } else {
        handleClear();
      }
    }
  });

  // Global Smart Paste
  window.addEventListener('paste', (e) => {
    if (!dom.historyModal.hidden || !dom.settingsModal.hidden) return;
    const text = (e.clipboardData || window.clipboardData)?.getData('text');
    if (!text) return;
    const parsed = ConversionEngine.parseSmartPaste(text, state.decimalPlaces);
    if (!parsed) return;
    const inInput = document.activeElement && document.activeElement.classList.contains('unit-input');
    if (!inInput || parsed.detectedUnit || /[a-z°'"]/i.test(text)) {
      e.preventDefault();
      applySmartPaste(text, getActiveState().activeUnit, state.activeCategory);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      cancelAutoSave();
      saveCategoryToHistory(state.activeCategory);
    }
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // Init
  applyTheme();
  renderAll();
})(window);
