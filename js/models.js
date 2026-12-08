(function (global) {
  'use strict';

  const Millipede = (global.Millipede = global.Millipede || {});

  const STORAGE_KEYS = {
    appTheme: 'millipede_web_theme',
    decimalPlaces: 'millipede_web_decimals_v3',
    copyFormat: 'millipede_web_copy_format',
    maxDenominator: 'millipede_web_max_denom_v3',
    volumeStandard: 'millipede_web_vol_std',
    history: 'millipede_web_history',
    visibleUnitsPrefix: 'millipede_web_units_'
  };

  const DEFAULT_DECIMAL_PLACES = 6;
  const DEFAULT_MAX_DENOMINATOR = 64;

  const DEFAULT_CATEGORY_ORDER = [
    'length',
    'weight',
    'temperature',
    'volume',
    'area',
    'pressure',
    'torque'
  ];

  const ALL_LENGTH_DENOMINATORS = [2, 4, 8, 16, 32, 64, 128];
  const KITCHEN_DENOMINATORS = [2, 3, 4, 8];
  const SELECTABLE_DENOMINATOR_CAPS = [4, 8, 16, 32, 64, 128];

  const UNITS = {
    // Length -> mm
    mm:   { id: 'mm',   category: 'length', system: 'metric',   name: 'Millimeters',  badge: 'mm',    suffix: ' mm',   frac: false, kitchen: false, signed: false, scale: () => 1.0 },
    cm:   { id: 'cm',   category: 'length', system: 'metric',   name: 'Centimeters',  badge: 'cm',    suffix: ' cm',   frac: false, kitchen: false, signed: false, scale: () => 10.0 },
    m:    { id: 'm',    category: 'length', system: 'metric',   name: 'Meters',       badge: 'm',     suffix: ' m',    frac: false, kitchen: false, signed: false, scale: () => 1000.0 },
    inch: { id: 'inch', category: 'length', system: 'imperial', name: 'Inches',       badge: 'in',    suffix: ' in',   frac: true,  kitchen: false, signed: false, scale: () => 25.4 },
    ftIn: { id: 'ftIn', category: 'length', system: 'imperial', name: 'Feet & Inches',badge: 'ft-in', suffix: "'",     frac: false, kitchen: false, signed: false, scale: () => 304.8 },
    thou: { id: 'thou', category: 'length', system: 'imperial', name: 'Thousandths',  badge: 'thou',  suffix: ' thou', frac: false, kitchen: false, signed: false, scale: () => 0.0254 },

    // Weight -> g
    g:    { id: 'g',    category: 'weight', system: 'metric',   name: 'Grams',          badge: 'g',     suffix: ' g',  frac: false, kitchen: false, signed: false, scale: () => 1.0 },
    kg:   { id: 'kg',   category: 'weight', system: 'metric',   name: 'Kilograms',      badge: 'kg',    suffix: ' kg', frac: false, kitchen: false, signed: false, scale: () => 1000.0 },
    mg:   { id: 'mg',   category: 'weight', system: 'metric',   name: 'Milligrams',     badge: 'mg',    suffix: ' mg', frac: false, kitchen: false, signed: false, scale: () => 0.001 },
    oz:   { id: 'oz',   category: 'weight', system: 'imperial', name: 'Ounces',         badge: 'oz',    suffix: ' oz', frac: false, kitchen: false, signed: false, scale: () => 28.349523125 },
    lb:   { id: 'lb',   category: 'weight', system: 'imperial', name: 'Pounds',         badge: 'lb',    suffix: ' lb', frac: false, kitchen: false, signed: false, scale: () => 453.59237 },
    lbOz: { id: 'lbOz', category: 'weight', system: 'imperial', name: 'Pounds & Ounces',badge: 'lb-oz', suffix: ' lb', frac: false, kitchen: false, signed: false, scale: () => 453.59237 },

    // Temperature -> °C (affine)
    celsius:    { id: 'celsius',    category: 'temperature', system: 'universal', name: 'Celsius',    badge: '°C', suffix: ' °C', frac: false, kitchen: false, signed: true,  scale: () => 1.0 },
    fahrenheit: { id: 'fahrenheit', category: 'temperature', system: 'universal', name: 'Fahrenheit', badge: '°F', suffix: ' °F', frac: false, kitchen: false, signed: true,  scale: () => 1.0 },
    kelvin:     { id: 'kelvin',     category: 'temperature', system: 'universal', name: 'Kelvin',     badge: 'K',  suffix: ' K',  frac: false, kitchen: false, signed: false, scale: () => 1.0 },

    // Volume -> mL
    mL:   { id: 'mL',   category: 'volume', system: 'metric',   name: 'Milliliters',  badge: 'mL',    suffix: ' mL',    frac: false, kitchen: false, signed: false, scale: () => 1.0 },
    L:    { id: 'L',    category: 'volume', system: 'metric',   name: 'Liters',       badge: 'L',     suffix: ' L',     frac: false, kitchen: false, signed: false, scale: () => 1000.0 },
    m3:   { id: 'm3',   category: 'volume', system: 'metric',   name: 'Cubic Meters', badge: 'm³',    suffix: ' m³',    frac: false, kitchen: false, signed: false, scale: () => 1000000.0 },
    flOz: { id: 'flOz', category: 'volume', system: 'imperial', name: 'Fluid Ounces', badge: 'fl oz', suffix: ' fl oz', frac: true,  kitchen: true,  signed: false, scale: (std) => (std === 'imperial' ? 28.4130625 : 29.5735295625) },
    cup:  { id: 'cup',  category: 'volume', system: 'imperial', name: 'Cups',         badge: 'cup',   suffix: ' cup',   frac: true,  kitchen: true,  signed: false, scale: (std) => (std === 'imperial' ? 284.130625 : 236.5882365) },
    tbsp: { id: 'tbsp', category: 'volume', system: 'imperial', name: 'Tablespoons',  badge: 'tbsp',  suffix: ' tbsp',  frac: true,  kitchen: true,  signed: false, scale: (std) => (std === 'imperial' ? 17.7581640625 : 14.78676478125) },
    tsp:  { id: 'tsp',  category: 'volume', system: 'imperial', name: 'Teaspoons',    badge: 'tsp',   suffix: ' tsp',   frac: true,  kitchen: true,  signed: false, scale: (std) => (std === 'imperial' ? 5.919388020833333 : 4.92892159375) },
    ft3:  { id: 'ft3',  category: 'volume', system: 'imperial', name: 'Cubic Feet',   badge: 'ft³',   suffix: ' ft³',   frac: false, kitchen: false, signed: false, scale: () => 28316.846592 },

    // Area -> m²
    mm2:     { id: 'mm2',     category: 'area', system: 'metric',   name: 'Square Millimeters', badge: 'mm²',  suffix: ' mm²',  frac: false, kitchen: false, signed: false, scale: () => 0.000001 },
    cm2:     { id: 'cm2',     category: 'area', system: 'metric',   name: 'Square Centimeters', badge: 'cm²',  suffix: ' cm²',  frac: false, kitchen: false, signed: false, scale: () => 0.0001 },
    m2:      { id: 'm2',      category: 'area', system: 'metric',   name: 'Square Meters',      badge: 'm²',   suffix: ' m²',   frac: false, kitchen: false, signed: false, scale: () => 1.0 },
    are:     { id: 'are',     category: 'area', system: 'metric',   name: 'Ares',               badge: 'a',    suffix: ' a',    frac: false, kitchen: false, signed: false, scale: () => 100.0 },
    hectare: { id: 'hectare', category: 'area', system: 'metric',   name: 'Hectares',           badge: 'ha',   suffix: ' ha',   frac: false, kitchen: false, signed: false, scale: () => 10000.0 },
    km2:     { id: 'km2',     category: 'area', system: 'metric',   name: 'Square Kilometers',  badge: 'km²',  suffix: ' km²',  frac: false, kitchen: false, signed: false, scale: () => 1000000.0 },
    in2:     { id: 'in2',     category: 'area', system: 'imperial', name: 'Square Inches',      badge: 'in²',  suffix: ' in²',  frac: false, kitchen: false, signed: false, scale: () => 0.00064516 },
    ft2:     { id: 'ft2',     category: 'area', system: 'imperial', name: 'Square Feet',        badge: 'ft²',  suffix: ' ft²',  frac: false, kitchen: false, signed: false, scale: () => 0.09290304 },
    yd2:     { id: 'yd2',     category: 'area', system: 'imperial', name: 'Square Yards',       badge: 'yd²',  suffix: ' yd²',  frac: false, kitchen: false, signed: false, scale: () => 0.83612736 },
    acre:    { id: 'acre',    category: 'area', system: 'imperial', name: 'Acres',              badge: 'ac',   suffix: ' ac',   frac: false, kitchen: false, signed: false, scale: () => 4046.8564224 },
    cent:    { id: 'cent',    category: 'area', system: 'imperial', name: 'Cents',              badge: 'cent', suffix: ' cent', frac: false, kitchen: false, signed: false, scale: () => 40.468564224 },

    // Pressure -> kPa
    psi: { id: 'psi', category: 'pressure', system: 'universal', name: 'Pounds per Sq Inch', badge: 'psi', suffix: ' psi', frac: false, kitchen: false, signed: false, scale: () => 6.894757293168361 },
    bar: { id: 'bar', category: 'pressure', system: 'universal', name: 'Bar',                badge: 'bar', suffix: ' bar', frac: false, kitchen: false, signed: false, scale: () => 100.0 },
    kPa: { id: 'kPa', category: 'pressure', system: 'universal', name: 'Kilopascals',        badge: 'kPa', suffix: ' kPa', frac: false, kitchen: false, signed: false, scale: () => 1.0 },
    MPa: { id: 'MPa', category: 'pressure', system: 'universal', name: 'Megapascals',        badge: 'MPa', suffix: ' MPa', frac: false, kitchen: false, signed: false, scale: () => 1000.0 },
    atm: { id: 'atm', category: 'pressure', system: 'universal', name: 'Atmospheres',        badge: 'atm', suffix: ' atm', frac: false, kitchen: false, signed: false, scale: () => 101.325 },

    // Torque -> N·m
    Nm:    { id: 'Nm',    category: 'torque', system: 'metric',   name: 'Newton-meters',           badge: 'N·m',    suffix: ' N·m',    frac: false, kitchen: false, signed: false, scale: () => 1.0 },
    kgfM:  { id: 'kgfM',  category: 'torque', system: 'metric',   name: 'Kilogram-force Meters',   badge: 'kgf·m',  suffix: ' kgf·m',  frac: false, kitchen: false, signed: false, scale: () => 9.80665 },
    kgfCm: { id: 'kgfCm', category: 'torque', system: 'metric',   name: 'Kilogram-force Cm',       badge: 'kgf·cm', suffix: ' kgf·cm', frac: false, kitchen: false, signed: false, scale: () => 0.0980665 },
    ftLb:  { id: 'ftLb',  category: 'torque', system: 'imperial', name: 'Foot-pounds',             badge: 'ft·lb',  suffix: ' ft·lb',  frac: false, kitchen: false, signed: false, scale: () => 1.3558179483314004 },
    inLb:  { id: 'inLb',  category: 'torque', system: 'imperial', name: 'Inch-pounds',             badge: 'in·lb',  suffix: ' in·lb',  frac: false, kitchen: false, signed: false, scale: () => 0.1129848290276167 },
    ozIn:  { id: 'ozIn',  category: 'torque', system: 'imperial', name: 'Ounce-inches',            badge: 'oz·in',  suffix: ' oz·in',  frac: false, kitchen: false, signed: false, scale: () => 0.007061551814226044 }
  };

  const CATEGORIES = {
    length: {
      id: 'length', title: 'Length',
      units: ['mm', 'cm', 'm', 'inch', 'ftIn', 'thou'],
      defaultAdditionOrder: ['mm', 'inch', 'cm', 'ftIn', 'm', 'thou'],
      defaultPair: ['mm', 'inch'],
      groupsUnitsBySystem: true
    },
    weight: {
      id: 'weight', title: 'Weight',
      units: ['g', 'kg', 'mg', 'oz', 'lb', 'lbOz'],
      defaultAdditionOrder: ['g', 'oz', 'kg', 'lb', 'mg', 'lbOz'],
      defaultPair: ['g', 'oz'],
      groupsUnitsBySystem: true
    },
    temperature: {
      id: 'temperature', title: 'Temperature',
      units: ['celsius', 'fahrenheit', 'kelvin'],
      defaultAdditionOrder: ['celsius', 'fahrenheit', 'kelvin'],
      defaultPair: ['celsius', 'fahrenheit'],
      groupsUnitsBySystem: false
    },
    volume: {
      id: 'volume', title: 'Volume',
      units: ['mL', 'L', 'm3', 'flOz', 'cup', 'tbsp', 'tsp', 'ft3'],
      defaultAdditionOrder: ['mL', 'flOz', 'L', 'cup', 'tbsp', 'tsp', 'm3', 'ft3'],
      defaultPair: ['mL', 'flOz'],
      groupsUnitsBySystem: true
    },
    area: {
      id: 'area', title: 'Area',
      units: ['mm2', 'cm2', 'm2', 'are', 'hectare', 'km2', 'in2', 'ft2', 'yd2', 'acre', 'cent'],
      defaultAdditionOrder: ['m2', 'ft2', 'cm2', 'in2', 'mm2', 'yd2', 'are', 'hectare', 'km2', 'acre', 'cent'],
      defaultPair: ['m2', 'ft2'],
      groupsUnitsBySystem: true
    },
    pressure: {
      id: 'pressure', title: 'Pressure',
      units: ['psi', 'bar', 'kPa', 'MPa', 'atm'],
      defaultAdditionOrder: ['psi', 'bar', 'kPa', 'MPa', 'atm'],
      defaultPair: ['psi', 'bar'],
      groupsUnitsBySystem: false
    },
    torque: {
      id: 'torque', title: 'Torque',
      units: ['Nm', 'kgfM', 'kgfCm', 'ftLb', 'inLb', 'ozIn'],
      defaultAdditionOrder: ['Nm', 'ftLb', 'inLb', 'kgfM', 'kgfCm', 'ozIn'],
      defaultPair: ['Nm', 'ftLb'],
      groupsUnitsBySystem: true
    }
  };

  Object.values(CATEGORIES).forEach((cat) => {
    cat.maxCards = Math.min(6, cat.units.length);
    cat.metricUnits = cat.units.filter((id) => UNITS[id].system === 'metric');
    cat.imperialUnits = cat.units.filter((id) => UNITS[id].system === 'imperial');
    cat.denominators = (maxLengthDenom) => {
      if (cat.id === 'length') return ALL_LENGTH_DENOMINATORS.filter((d) => d <= maxLengthDenom);
      if (cat.id === 'volume') return KITCHEN_DENOMINATORS.slice();
      return [];
    };
  });

  function defaultCounterpart(unitId) {
    const u = UNITS[unitId];
    if (!u) return unitId;
    const pair = CATEGORIES[u.category].defaultPair;
    return pair[0] === unitId ? pair[1] : pair[0];
  }

  const Storage = {
    get(key, fallback) {
      try {
        const v = global.localStorage.getItem(key);
        return v === null ? fallback : v;
      } catch (_) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        global.localStorage.setItem(key, String(value));
      } catch (_) {}
    }
  };

  const CategoryConfig = {
    loadVisibleUnits(catId) {
      const cat = CATEGORIES[catId];
      if (!cat) return ['mm', 'inch'];
      const saved = Storage.get(STORAGE_KEYS.visibleUnitsPrefix + catId, null);
      if (!saved) return cat.defaultPair.slice();
      const seen = new Set();
      const parsed = [];
      saved.split(',').forEach((t) => {
        const id = t.trim();
        if (UNITS[id] && UNITS[id].category === catId && !seen.has(id)) {
          seen.add(id);
          parsed.push(id);
        }
      });
      return parsed.length >= 2 ? parsed.slice(0, cat.maxCards) : cat.defaultPair.slice();
    },
    saveVisibleUnits(units, catId) {
      Storage.set(STORAGE_KEYS.visibleUnitsPrefix + catId, units.join(','));
    }
  };

  class HistoryStore {
    constructor() {
      this.maxCount = 12;
      this.records = [];
      this.load();
    }
    record({ category, inputUnit, targetUnit, inputDisplay, baseValue }) {
      const cleaned = String(inputDisplay || '').trim();
      if (!cleaned || cleaned === '-') return;
      if (category !== 'temperature' && (!(baseValue > 0) || cleaned === '0')) return;

      this.records = this.records.filter(
        (r) =>
          !(
            r.category === category &&
            r.inputUnit === inputUnit &&
            this.resolveTargetUnit(r) === targetUnit &&
            r.inputDisplay === cleaned
          )
      );

      this.records.unshift({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        category,
        inputUnit,
        targetUnit,
        inputDisplay: cleaned,
        baseValue,
        timestamp: Date.now()
      });

      if (this.records.length > this.maxCount) {
        this.records = this.records.slice(0, this.maxCount);
      }
      this.save();
    }
    resolveTargetUnit(rec) {
      if (rec.targetUnit && UNITS[rec.targetUnit] && UNITS[rec.targetUnit].category === rec.category) {
        return rec.targetUnit;
      }
      return defaultCounterpart(rec.inputUnit);
    }
    clearAll() {
      this.records = [];
      this.save();
    }
    save() {
      Storage.set(STORAGE_KEYS.history, JSON.stringify(this.records));
    }
    load() {
      const raw = Storage.get(STORAGE_KEYS.history, null);
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.records = parsed
            .filter((r) => r && UNITS[r.inputUnit] && CATEGORIES[r.category])
            .slice(0, this.maxCount);
        }
      } catch (_) {
        this.records = [];
      }
    }
  }

  Millipede.STORAGE_KEYS = STORAGE_KEYS;
  Millipede.DEFAULT_DECIMAL_PLACES = DEFAULT_DECIMAL_PLACES;
  Millipede.DEFAULT_MAX_DENOMINATOR = DEFAULT_MAX_DENOMINATOR;
  Millipede.DEFAULT_CATEGORY_ORDER = DEFAULT_CATEGORY_ORDER;
  Millipede.ALL_LENGTH_DENOMINATORS = ALL_LENGTH_DENOMINATORS;
  Millipede.KITCHEN_DENOMINATORS = KITCHEN_DENOMINATORS;
  Millipede.SELECTABLE_DENOMINATOR_CAPS = SELECTABLE_DENOMINATOR_CAPS;
  Millipede.UNITS = UNITS;
  Millipede.CATEGORIES = CATEGORIES;
  Millipede.defaultCounterpart = defaultCounterpart;
  Millipede.Storage = Storage;
  Millipede.CategoryConfig = CategoryConfig;
  Millipede.HistoryStore = HistoryStore;
})(typeof window !== 'undefined' ? window : globalThis);
