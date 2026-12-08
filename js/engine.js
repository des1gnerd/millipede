(function (global) {
  'use strict';

  const Millipede = (global.Millipede = global.Millipede || {});
  const { UNITS, KITCHEN_DENOMINATORS } = Millipede;

  const SUPERSCRIPT_MAP = {
    '-': '⁻',
    '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
    '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹'
  };

  const SUPER_TO_ASCII = {
    '⁻': '-', '⁺': '+',
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
    '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9'
  };

  function gcd(a, b) {
    a = Math.abs(Math.trunc(a));
    b = Math.abs(Math.trunc(b));
    return b === 0 ? a : gcd(b, a % b);
  }

  function toSuperscript(number) {
    return String(number).split('').map((ch) => SUPERSCRIPT_MAP[ch] || ch).join('');
  }

  function normalizeScientificNotation(text) {
    const replaced = text.replace(/\s*[×x*]\s*10\^?\s*([⁺⁻+-]?[⁰¹²³⁴⁵⁶⁷⁸⁹0-9]+)/gi, 'e$1');
    return replaced.split('').map((ch) => SUPER_TO_ASCII[ch] || ch).join('');
  }

  function matchesUnitSuffix(lower, token) {
    if (lower === token) return true;
    if (lower.endsWith(' ' + token)) return true;
    if (!lower.endsWith(token) || lower.length <= token.length) return false;
    const preceding = lower[lower.length - token.length - 1];
    return /[0-9. °]/.test(preceding);
  }

  function normalizeSpacesAndHyphenFraction(text) {
    return text.replace(/(\d)-(\d+\/\d+)/g, '$1 $2').split(/\s+/).filter(Boolean).join(' ');
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  const TOKENS_TO_STRIP = [
    'kilogram-force centimeters', 'kilogram-force centimeter', 'kilogram-force meters', 'kilogram-force meter',
    'newton-meters', 'newton-meter', 'newton meters', 'newton meter',
    'foot-pounds', 'foot-pound', 'foot pounds', 'foot pound',
    'inch-pounds', 'inch-pound', 'inch pounds', 'inch pound',
    'ounce-inches', 'ounce-inch', 'ounce inches', 'ounce inch',
    'kgf·cm', 'kgf-cm', 'kgf cm', 'kg·cm', 'kg-cm', 'kgcm',
    'kgf·m', 'kgf-m', 'kgf m', 'kg·m', 'kg-m', 'kgm',
    'lbf·ft', 'lbf-ft', 'ft·lbs', 'ft-lbs', 'ft lbs', 'ft·lb', 'ft-lb', 'ft lb', 'lb·ft', 'lb-ft', 'lb ft',
    'lbf·in', 'lbf-in', 'in·lbs', 'in-lbs', 'in lbs', 'in·lb', 'in-lb', 'in lb', 'lb·in', 'lb-in', 'lb in',
    'oz·in', 'oz-in', 'oz in', 'in·oz', 'in-oz', 'in oz',
    'n·m', 'n-m', 'n m', 'nm',
    'square millimeters', 'square millimeter', 'square centimeters', 'square centimeter',
    'square inches', 'square inch', 'square feet', 'square foot', 'square yards', 'square yard',
    'cubic meters', 'cubic meter', 'cubic metres', 'cubic metre', 'cubic feet', 'cubic foot',
    'cu.m', 'cu m', 'cbm', 'cu.ft', 'cu ft', 'cuft', 'cft', 'm³', 'm3', 'ft³', 'ft3',
    'square kilometers', 'square kilometer', 'square kilometres', 'square kilometre',
    'square meters', 'square meter', 'sq km', 'sqkm', 'sq mm', 'sq cm', 'sq in', 'sq ft', 'sq yd', 'sq m',
    'km²', 'km2', 'mm²', 'cm²', 'in²', 'ft²', 'yd²', 'm²', 'mm2', 'cm2', 'in2', 'ft2', 'yd2', 'm2',
    'hectares', 'hectare', 'acres', 'acre', 'ares', 'are', 'ha',
    'millimeters', 'millimetres', 'millimeter', 'millimetre',
    'centimeters', 'centimetres', 'centimeter', 'centimetre',
    'cents', 'cent',
    'thousandths', 'thousandth', 'thou', 'mils', 'mil',
    'milliliters', 'millilitres', 'milliliter', 'millilitre',
    'liters', 'litres', 'liter', 'litre',
    'fluid ounces', 'fluid ounce', 'fl. oz', 'fl oz',
    'tablespoons', 'tablespoon', 'teaspoons', 'teaspoon', 'cups', 'cup', 'tbsp', 'tsp',
    'kilograms', 'kilogram', 'milligrams', 'milligram', 'grams', 'gram',
    'pounds', 'pound', 'ounces', 'ounce', 'lbs', 'lb', 'oz', 'kg', 'mg',
    'megapascals', 'megapascal', 'kilopascals', 'kilopascal', 'atmospheres', 'atmosphere',
    'mpa', 'kpa', 'atm', 'psi', 'bar',
    'celsius', 'fahrenheit', 'kelvin', '°c', '°f', '°',
    'meters', 'metres', 'meter', 'metre',
    'inches', 'inch', 'feet', 'foot', 'ft',
    'mm', 'cm', 'ml', 'in', 'ac', 'm', 'g', 'l', 'k', 'c', 'f', 'a', "'", '"'
  ];

  const STRIP_REGEXES = TOKENS_TO_STRIP.map((t) => new RegExp(escapeRegExp(t), 'gi'));

  const ConversionEngine = {
    gcd,

    toBase(value, unitId, volumeStandard = 'us') {
      if (unitId === 'celsius') return value;
      if (unitId === 'fahrenheit') return ((value - 32.0) * 5.0) / 9.0;
      if (unitId === 'kelvin') return Math.max(0, value) - 273.15;
      const unit = UNITS[unitId];
      return unit ? value * unit.scale(volumeStandard) : value;
    },

    fromBase(baseValue, unitId, volumeStandard = 'us') {
      if (unitId === 'celsius') return baseValue;
      if (unitId === 'fahrenheit') return (baseValue * 9.0) / 5.0 + 32.0;
      if (unitId === 'kelvin') return Math.max(0, baseValue + 273.15);
      const unit = UNITS[unitId];
      return unit ? baseValue / unit.scale(volumeStandard) : baseValue;
    },

    parseFraction(text) {
      const parts = String(text || '').split('/');
      if (parts.length !== 2) return null;
      if (parts[0].trim() === '' || parts[1].trim() === '') return null;
      const num = Number(parts[0]);
      const den = Number(parts[1]);
      if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
      return num / den;
    },

    parseInput(text) {
      const trimmed = String(text || '').trim().replace(/,/g, '').replace(/−/g, '-');
      if (!trimmed || trimmed === '-' || trimmed === '.') return null;

      if (!trimmed.includes('/') && !trimmed.includes(' ')) {
        const val = Number(trimmed);
        return Number.isFinite(val) ? val : null;
      }

      const parts = trimmed.split(/\s+/).filter(Boolean);
      if (parts.length === 2) {
        const whole = Number(parts[0]);
        if (!Number.isFinite(whole)) return null;
        const frac = this.parseFraction(parts[1]);
        if (frac !== null) return whole < 0 ? whole - frac : whole + frac;
        return whole;
      }
      if (parts.length === 1) {
        return this.parseFraction(parts[0]);
      }
      return null;
    },

    parseUnitText(text, unitId) {
      const raw = String(text || '')
        .trim()
        .replace(/,/g, '')
        .replace(/−/g, '-')
        .replace(/[′’‘]/g, "'")
        .replace(/[″”“]/g, '"');
      if (!raw || raw === '-' || raw === '.') return null;

      if (unitId === 'ftIn' && raw.includes("'")) {
        const idx = raw.indexOf("'");
        const ftStr = raw.slice(0, idx).trim();
        const inStr = raw.slice(idx + 1).replace(/"/g, '').trim();
        const ftVal = ftStr === '' ? 0 : Number(ftStr);
        if (!Number.isFinite(ftVal) || ftVal < 0) return null;
        if (inStr === '') return ftVal;
        const inVal = this.parseInput(inStr);
        if (inVal === null || inVal < 0) return ftVal;
        return ftVal + inVal / 12.0;
      }

      if (unitId === 'lbOz' && /\blb\b/i.test(raw)) {
        const match = raw.match(/^(\d+(?:\.\d+)?)?\s*lb(?:\s+(\d+(?:\.\d+)?)?\s*(?:oz)?)?$/i);
        if (match) {
          const lbVal = match[1] ? Number(match[1]) : 0;
          const ozVal = match[2] ? Number(match[2]) : 0;
          if (!Number.isFinite(lbVal) || !Number.isFinite(ozVal)) return null;
          return lbVal + ozVal / 16.0;
        }
      }

      return this.parseInput(raw);
    },

    formatDecimal(value, maxDecimals) {
      if (!Number.isFinite(value) || Math.abs(value) < 1e-12) return '0';
      const clamped = Math.min(Math.max(Math.trunc(maxDecimals), 1), 8);
      const fixed = value.toFixed(clamped);
      const trimmed = fixed.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
      return trimmed === '-0' ? '0' : trimmed;
    },

    formatDisplay(value, maxDecimals) {
      if (!Number.isFinite(value)) return '0';
      const absVal = Math.abs(value);
      if (absVal < 1e-15) return '0';

      const clamped = Math.min(Math.max(Math.trunc(maxDecimals), 1), 8);
      const minRepresentable = Math.pow(10, -clamped);

      if (absVal >= 1000000.0 || absVal < minRepresentable) {
        return this.formatScientific(value, Math.min(clamped, 3));
      }
      return this.formatDecimal(value, clamped);
    },

    formatScientific(value, maxDecimals) {
      if (!Number.isFinite(value) || Math.abs(value) < 1e-15) return '0';
      const sign = value < 0 ? '-' : '';
      const absVal = Math.abs(value);
      let exponent = Math.floor(Math.log10(absVal));
      let mantissa = absVal / Math.pow(10, exponent);

      const places = Math.min(Math.max(Math.trunc(maxDecimals), 1), 6);
      const factor = Math.pow(10, places);
      mantissa = Math.round(mantissa * factor) / factor;

      if (mantissa >= 10.0 - 1e-9) {
        mantissa /= 10.0;
        exponent += 1;
      }

      return `${sign}${this.formatDecimal(mantissa, places)}×10${toSuperscript(exponent)}`;
    },

    formatFraction(value, maxDenominator, includeApproximation = true, includeUnit = true) {
      const unitSuffix = includeUnit ? '"' : '';
      if (!Number.isFinite(value) || value <= 0) return `0${unitSuffix}`;

      const cap = Math.max(2, Math.trunc(maxDenominator));
      const whole = Math.floor(value);
      const remainder = value - whole;
      let numerator = Math.round(remainder * cap);
      let finalWhole = whole;

      if (numerator === cap) {
        finalWhole += 1;
        numerator = 0;
      }

      const approxValue = finalWhole + numerator / cap;
      const isExact = Math.abs(value - approxValue) < 0.0001;
      const prefix = includeApproximation && !isExact ? '≈ ' : '';

      if (numerator === 0) return `${prefix}${finalWhole}${unitSuffix}`;

      const divisor = gcd(numerator, cap);
      const reducedNum = numerator / divisor;
      const reducedDen = cap / divisor;

      return finalWhole === 0
        ? `${prefix}${reducedNum}/${reducedDen}${unitSuffix}`
        : `${prefix}${finalWhole} ${reducedNum}/${reducedDen}${unitSuffix}`;
    },

    formatKitchenFraction(value, unitSuffix, includeApproximation = true) {
      if (!Number.isFinite(value) || value <= 0) return `0${unitSuffix}`;

      const whole = Math.floor(value);
      const remainder = value - whole;

      let bestNum = 0;
      let bestDen = 1;
      let bestError = remainder;

      if (1.0 - remainder < bestError) {
        bestNum = 1;
        bestDen = 1;
        bestError = 1.0 - remainder;
      }

      for (const den of KITCHEN_DENOMINATORS) {
        const num = Math.round(remainder * den);
        const approx = num / den;
        const err = Math.abs(remainder - approx);
        if (err + 1e-9 < bestError) {
          bestNum = num;
          bestDen = den;
          bestError = err;
        }
      }

      let finalWhole = whole;
      let finalNum = bestNum;
      let finalDen = bestDen;

      if (finalNum === finalDen) {
        finalWhole += 1;
        finalNum = 0;
        finalDen = 1;
      }

      const isExact = bestError < 0.001;
      const prefix = includeApproximation && !isExact ? '≈ ' : '';

      if (finalNum === 0) return `${prefix}${finalWhole}${unitSuffix}`;

      const divisor = gcd(finalNum, finalDen);
      const reducedNum = finalNum / divisor;
      const reducedDen = finalDen / divisor;

      return finalWhole === 0
        ? `${prefix}${reducedNum}/${reducedDen}${unitSuffix}`
        : `${prefix}${finalWhole} ${reducedNum}/${reducedDen}${unitSuffix}`;
    },

    formatFeetInches(totalInches, maxDenominator, includeApproximation = true) {
      if (!Number.isFinite(totalInches) || totalInches <= 0) return `0' 0"`;

      const cap = Math.max(2, Math.trunc(maxDenominator));
      let wholeInches = Math.floor(totalInches);
      const remainder = totalInches - wholeInches;
      let numerator = Math.round(remainder * cap);

      if (numerator === cap) {
        wholeInches += 1;
        numerator = 0;
      }

      const approxInches = wholeInches + numerator / cap;
      const isExact = Math.abs(totalInches - approxInches) < 0.0001;
      const prefix = includeApproximation && !isExact ? '≈ ' : '';

      const feet = Math.floor(wholeInches / 12);
      const inches = wholeInches % 12;

      if (numerator === 0) return `${prefix}${feet}' ${inches}"`;

      const divisor = gcd(numerator, cap);
      const reducedNum = numerator / divisor;
      const reducedDen = cap / divisor;

      return inches === 0
        ? `${prefix}${feet}' ${reducedNum}/${reducedDen}"`
        : `${prefix}${feet}' ${inches} ${reducedNum}/${reducedDen}"`;
    },

    formatPoundsOunces(totalPounds, maxDecimals) {
      if (!Number.isFinite(totalPounds) || totalPounds <= 0) return '0 lb 0 oz';

      const totalOunces = totalPounds * 16.0;
      const ozDecimals = Math.min(Math.max(Math.trunc(maxDecimals), 1), 2);
      const factor = Math.pow(10, ozDecimals);
      const roundedTotalOz = Math.round(totalOunces * factor) / factor;

      const pounds = Math.floor(roundedTotalOz / 16.0);
      let ounces = roundedTotalOz - pounds * 16.0;
      if (ounces >= 16.0 - 1e-9) return `${pounds + 1} lb 0 oz`;
      if (Math.abs(ounces) < 1e-9) ounces = 0;

      return `${pounds} lb ${this.formatDecimal(ounces, ozDecimals)} oz`;
    },

    parseCompoundFeetInchesPaste(text, maxDecimals) {
      const normalized = text.replace(/^(\d+)\s*(?:feet|foot|ft)\s+(.+)$/i, "$1' $2");
      const primeIdx = normalized.indexOf("'");
      if (primeIdx === -1) return null;

      const feetPart = normalized.slice(0, primeIdx).trim();
      let inchPart = normalized.slice(primeIdx + 1).trim();
      if (!inchPart) return null;

      ['inches', 'inch', 'in', '"'].forEach((tok) => {
        inchPart = inchPart.replace(new RegExp(escapeRegExp(tok), 'gi'), '');
      });
      inchPart = normalizeSpacesAndHyphenFraction(inchPart);

      if (!feetPart || !/^\d+$/.test(feetPart)) return null;
      const feetVal = Number(feetPart);
      const inchVal = this.parseInput(inchPart);
      if (inchVal === null || inchVal < 0) return null;

      const totalFeet = feetVal + inchVal / 12.0;
      if (!(totalFeet > 0) || !Number.isFinite(totalFeet)) return null;

      const formattedInches = inchPart.includes('/') ? inchPart : this.formatDecimal(inchVal, maxDecimals);
      return { value: totalFeet, detectedUnit: 'ftIn', cleanInputText: `${feetPart}' ${formattedInches}"` };
    },

    parseCompoundPoundsOuncesPaste(text, maxDecimals) {
      const match = text.match(/^(\d+)\s*(?:lbs?|pounds?)\s+(\d+(?:\.\d+)?)\s*(?:oz|ounces?)?$/i);
      if (!match) return null;

      const lbVal = Number(match[1]);
      const ozVal = Number(match[2]);
      if (!Number.isFinite(lbVal) || !Number.isFinite(ozVal)) return null;

      const totalPounds = lbVal + ozVal / 16.0;
      if (!(totalPounds > 0) || !Number.isFinite(totalPounds)) return null;

      return {
        value: totalPounds,
        detectedUnit: 'lbOz',
        cleanInputText: `${match[1]} lb ${this.formatDecimal(ozVal, maxDecimals)} oz`
      };
    },

    parseSmartPaste(raw, maxDecimals) {
      let working = String(raw || '')
        .trim()
        .replace(/≈/g, '')
        .replace(/,/g, '')
        .replace(/−/g, '-')
        .replace(/[′’‘]/g, "'")
        .replace(/[″”“]/g, '"')
        .trim();

      working = normalizeScientificNotation(working);
      if (!working) return null;

      const ftInRes = this.parseCompoundFeetInchesPaste(working, maxDecimals);
      if (ftInRes) return ftInRes;

      const lbOzRes = this.parseCompoundPoundsOuncesPaste(working, maxDecimals);
      if (lbOzRes) return lbOzRes;

      const lower = working.toLowerCase();
      let detectedUnit = null;

      if (lower.includes('kgf·cm') || lower.includes('kgf-cm') || lower.includes('kgf cm') || lower.includes('kg·cm') || lower.includes('kg-cm') || lower.includes('kgcm') || lower.includes('kilogram-force centimeter')) detectedUnit = 'kgfCm';
      else if (lower.includes('kgf·m') || lower.includes('kgf-m') || lower.includes('kgf m') || lower.includes('kg·m') || lower.includes('kg-m') || lower.includes('kgm') || lower.includes('kilogram-force meter')) detectedUnit = 'kgfM';
      else if (lower.includes('n·m') || lower.includes('n-m') || lower.includes('n m') || lower.includes('newton-meter') || lower.includes('newton meter') || matchesUnitSuffix(lower, 'nm')) detectedUnit = 'Nm';
      else if (lower.includes('ft·lb') || lower.includes('ft-lb') || lower.includes('ft lb') || lower.includes('lb·ft') || lower.includes('lb-ft') || lower.includes('lb ft') || lower.includes('lbf·ft') || lower.includes('lbf-ft') || lower.includes('foot-pound') || lower.includes('foot pound')) detectedUnit = 'ftLb';
      else if (lower.includes('in·lb') || lower.includes('in-lb') || lower.includes('in lb') || lower.includes('lb·in') || lower.includes('lb-in') || lower.includes('lb in') || lower.includes('lbf·in') || lower.includes('lbf-in') || lower.includes('inch-pound') || lower.includes('inch pound')) detectedUnit = 'inLb';
      else if (lower.includes('oz·in') || lower.includes('oz-in') || lower.includes('oz in') || lower.includes('in·oz') || lower.includes('in-oz') || lower.includes('in oz') || lower.includes('ounce-inch') || lower.includes('ounce inch')) detectedUnit = 'ozIn';
      else if (lower.includes('mm²') || lower.includes('mm2') || lower.includes('sq mm') || lower.includes('square millimeter')) detectedUnit = 'mm2';
      else if (lower.includes('cm²') || lower.includes('cm2') || lower.includes('sq cm') || lower.includes('square centimeter')) detectedUnit = 'cm2';
      else if (lower.includes('in²') || lower.includes('in2') || lower.includes('sq in') || lower.includes('square inch')) detectedUnit = 'in2';
      else if (lower.includes('ft²') || lower.includes('ft2') || lower.includes('sq ft') || lower.includes('square f')) detectedUnit = 'ft2';
      else if (lower.includes('yd²') || lower.includes('yd2') || lower.includes('sq yd') || lower.includes('square yard')) detectedUnit = 'yd2';
      else if (lower.includes('m³') || lower.includes('m3') || lower.includes('cu.m') || lower.includes('cu m') || lower.includes('cbm') || lower.includes('cubic meter') || lower.includes('cubic metre')) detectedUnit = 'm3';
      else if (lower.includes('ft³') || lower.includes('ft3') || lower.includes('cu.ft') || lower.includes('cu ft') || lower.includes('cuft') || lower.includes('cft') || lower.includes('cubic feet') || lower.includes('cubic foot')) detectedUnit = 'ft3';
      else if (lower.includes('km²') || lower.includes('km2') || lower.includes('sq km') || lower.includes('sqkm') || lower.includes('square kilometer') || lower.includes('square kilometre')) detectedUnit = 'km2';
      else if (lower.includes('hectare') || matchesUnitSuffix(lower, 'ha')) detectedUnit = 'hectare';
      else if (lower.includes('ares') || matchesUnitSuffix(lower, 'are') || matchesUnitSuffix(lower, 'a')) detectedUnit = 'are';
      else if (lower.includes('acre') || matchesUnitSuffix(lower, 'ac')) detectedUnit = 'acre';
      else if (matchesUnitSuffix(lower, 'cents') || matchesUnitSuffix(lower, 'cent')) detectedUnit = 'cent';
      else if (lower.includes('m²') || lower.includes('m2') || lower.includes('sq m') || lower.includes('square meter')) detectedUnit = 'm2';
      else if (lower.includes('°c') || lower.includes('celsius') || matchesUnitSuffix(lower, 'c')) detectedUnit = 'celsius';
      else if (lower.includes('°f') || lower.includes('fahrenheit') || matchesUnitSuffix(lower, 'f')) detectedUnit = 'fahrenheit';
      else if (lower.includes('kelvin') || matchesUnitSuffix(lower, 'k')) detectedUnit = 'kelvin';
      else if (lower.includes('fl oz') || lower.includes('fl. oz') || lower.includes('fluid ounce')) detectedUnit = 'flOz';
      else if (lower.includes('tablespoon') || matchesUnitSuffix(lower, 'tbsp')) detectedUnit = 'tbsp';
      else if (lower.includes('teaspoon') || matchesUnitSuffix(lower, 'tsp')) detectedUnit = 'tsp';
      else if (lower.includes('cups') || matchesUnitSuffix(lower, 'cup')) detectedUnit = 'cup';
      else if (lower.includes('milliliter') || lower.includes('millilitre') || matchesUnitSuffix(lower, 'ml')) detectedUnit = 'mL';
      else if (lower.includes('liter') || lower.includes('litre') || matchesUnitSuffix(lower, 'l')) detectedUnit = 'L';
      else if (lower.includes('megapascal') || matchesUnitSuffix(lower, 'mpa')) detectedUnit = 'MPa';
      else if (lower.includes('kilopascal') || matchesUnitSuffix(lower, 'kpa')) detectedUnit = 'kPa';
      else if (lower.includes('atmosphere') || matchesUnitSuffix(lower, 'atm')) detectedUnit = 'atm';
      else if (matchesUnitSuffix(lower, 'psi')) detectedUnit = 'psi';
      else if (matchesUnitSuffix(lower, 'bar')) detectedUnit = 'bar';
      else if (lower.includes('milligram') || matchesUnitSuffix(lower, 'mg')) detectedUnit = 'mg';
      else if (lower.includes('kilogram') || matchesUnitSuffix(lower, 'kg')) detectedUnit = 'kg';
      else if (lower.includes('ounce') || matchesUnitSuffix(lower, 'oz')) detectedUnit = 'oz';
      else if (lower.includes('pound') || matchesUnitSuffix(lower, 'lbs') || matchesUnitSuffix(lower, 'lb')) detectedUnit = 'lb';
      else if (lower.includes('gram') || matchesUnitSuffix(lower, 'g')) detectedUnit = 'g';
      else if (lower.includes('millimeter') || lower.includes('millimetre') || matchesUnitSuffix(lower, 'mm')) detectedUnit = 'mm';
      else if (lower.includes('centimeter') || lower.includes('centimetre') || matchesUnitSuffix(lower, 'cm')) detectedUnit = 'cm';
      else if (lower.includes('thousandth') || lower.includes('thou') || matchesUnitSuffix(lower, 'mils') || matchesUnitSuffix(lower, 'mil')) detectedUnit = 'thou';
      else if (lower.includes('feet') || lower.includes('foot') || lower.includes("'") || matchesUnitSuffix(lower, 'ft')) detectedUnit = 'ftIn';
      else if (lower.includes('inch') || lower.includes('"') || matchesUnitSuffix(lower, 'in')) detectedUnit = 'inch';
      else if (lower.includes('meter') || lower.includes('metre') || matchesUnitSuffix(lower, 'm')) detectedUnit = 'm';

      for (const regex of STRIP_REGEXES) {
        working = working.replace(regex, '');
      }
      working = normalizeSpacesAndHyphenFraction(working);

      const value = this.parseInput(working);
      if (value === null || !Number.isFinite(value)) return null;

      const allowsNegative = detectedUnit ? UNITS[detectedUnit].signed : false;
      if (!allowsNegative && value < 0) return null;

      return {
        value,
        detectedUnit,
        cleanInputText: working.includes('/') ? working : this.formatDecimal(value, maxDecimals)
      };
    }
  };

  Millipede.ConversionEngine = ConversionEngine;
})(typeof window !== 'undefined' ? window : globalThis);
