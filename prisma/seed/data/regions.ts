import { DEFAULT_MARKET_CONFIG } from '@buildmate/shared-constants';

export const SEED_CURRENCIES = [
  { code: 'NPR', name: 'Nepalese Rupee', symbol: 'NPR', minorUnitDigits: 2, isActive: true },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', minorUnitDigits: 2, isActive: false },
  { code: 'USD', name: 'US Dollar', symbol: '$', minorUnitDigits: 2, isActive: false },
] as const;

export const SEED_COUNTRIES = [
  {
    code: DEFAULT_MARKET_CONFIG.countryCode,
    name: 'Nepal',
    defaultCurrencyCode: DEFAULT_MARKET_CONFIG.currencyCode,
    defaultLocale: DEFAULT_MARKET_CONFIG.locale,
    timezone: DEFAULT_MARKET_CONFIG.timezone,
    measurementSystem: 'METRIC' as const,
    phoneCountryCode: '+977',
    phoneRegex: '^(\\+977)?9[6-8]\\d{8}$',
    isActive: true,
    addressSchemaJson: {
      levels: [
        { key: 'adminLevel1', label: 'Province', required: true },
        { key: 'adminLevel2', label: 'District', required: true },
        { key: 'adminLevel3', label: 'Municipality / Rural Municipality', required: true },
        { key: 'adminLevel4', label: 'Ward Number', required: true },
      ],
      postalCodeRequired: false,
      streetLabel: 'Tole / Street Address',
    },
  },
];

export const SEED_TAX_RULES = [
  {
    countryCode: 'NP',
    code: 'NP_VAT_13',
    name: 'Nepal Standard VAT (13%)',
    ratePercent: '13.0000',
    description: 'Statutory Value Added Tax for VAT-registered sellers in Nepal.',
    isDefault: true,
    isActive: true,
  },
  {
    countryCode: 'NP',
    code: 'NP_PAN_ZERO',
    name: 'Nepal PAN-Only / Tax Exempt (0%)',
    ratePercent: '0.0000',
    description: 'Zero VAT rate applied to PAN-only sellers below VAT threshold or exempt goods.',
    isDefault: false,
    isActive: true,
  },
] as const;

export const SEED_UNITS = [
  // Count / Packaging
  { code: 'PIECE', name: 'Piece', symbol: 'pcs', dimension: 'COUNT' as const, system: 'METRIC' as const, canonicalUnitCode: null, toCanonicalFactor: '1', allowsFractional: false },
  { code: 'PAIR', name: 'Pair', symbol: 'pair', dimension: 'COUNT' as const, system: 'METRIC' as const, canonicalUnitCode: 'PIECE', toCanonicalFactor: '2', allowsFractional: false },
  { code: 'SET', name: 'Set', symbol: 'set', dimension: 'COUNT' as const, system: 'METRIC' as const, canonicalUnitCode: null, toCanonicalFactor: '1', allowsFractional: false },
  { code: 'BOX', name: 'Box', symbol: 'box', dimension: 'PACKAGING' as const, system: 'METRIC' as const, canonicalUnitCode: null, toCanonicalFactor: '1', allowsFractional: false },
  { code: 'PACK', name: 'Pack', symbol: 'pack', dimension: 'PACKAGING' as const, system: 'METRIC' as const, canonicalUnitCode: null, toCanonicalFactor: '1', allowsFractional: false },
  { code: 'BUNDLE', name: 'Bundle', symbol: 'bdl', dimension: 'PACKAGING' as const, system: 'METRIC' as const, canonicalUnitCode: null, toCanonicalFactor: '1', allowsFractional: false },
  { code: 'BAG', name: 'Bag', symbol: 'bag', dimension: 'PACKAGING' as const, system: 'METRIC' as const, canonicalUnitCode: null, toCanonicalFactor: '1', allowsFractional: false },
  { code: 'ROLL', name: 'Roll', symbol: 'roll', dimension: 'PACKAGING' as const, system: 'METRIC' as const, canonicalUnitCode: null, toCanonicalFactor: '1', allowsFractional: false },
  { code: 'SHEET', name: 'Sheet', symbol: 'sht', dimension: 'PACKAGING' as const, system: 'METRIC' as const, canonicalUnitCode: null, toCanonicalFactor: '1', allowsFractional: false },
  { code: 'LENGTH', name: 'Standard Length', symbol: 'len', dimension: 'PACKAGING' as const, system: 'METRIC' as const, canonicalUnitCode: null, toCanonicalFactor: '1', allowsFractional: false },

  // Weight (canonical: KG)
  { code: 'KG', name: 'Kilogram', symbol: 'kg', dimension: 'WEIGHT' as const, system: 'METRIC' as const, canonicalUnitCode: null, toCanonicalFactor: '1', allowsFractional: true },
  { code: 'GRAM', name: 'Gram', symbol: 'g', dimension: 'WEIGHT' as const, system: 'METRIC' as const, canonicalUnitCode: 'KG', toCanonicalFactor: '0.001', allowsFractional: true },
  { code: 'QUINTAL', name: 'Quintal', symbol: 'qtl', dimension: 'WEIGHT' as const, system: 'METRIC' as const, canonicalUnitCode: 'KG', toCanonicalFactor: '100', allowsFractional: true },
  { code: 'TON', name: 'Metric Ton', symbol: 'MT', dimension: 'WEIGHT' as const, system: 'METRIC' as const, canonicalUnitCode: 'KG', toCanonicalFactor: '1000', allowsFractional: true },

  // Length (canonical: METER)
  { code: 'METER', name: 'Meter', symbol: 'm', dimension: 'LENGTH' as const, system: 'METRIC' as const, canonicalUnitCode: null, toCanonicalFactor: '1', allowsFractional: true },
  { code: 'CM', name: 'Centimeter', symbol: 'cm', dimension: 'LENGTH' as const, system: 'METRIC' as const, canonicalUnitCode: 'METER', toCanonicalFactor: '0.01', allowsFractional: true },
  { code: 'MM', name: 'Millimeter', symbol: 'mm', dimension: 'LENGTH' as const, system: 'METRIC' as const, canonicalUnitCode: 'METER', toCanonicalFactor: '0.001', allowsFractional: true },
  { code: 'FEET', name: 'Feet', symbol: 'ft', dimension: 'LENGTH' as const, system: 'IMPERIAL' as const, canonicalUnitCode: 'METER', toCanonicalFactor: '0.3048', allowsFractional: true },
  { code: 'INCH', name: 'Inch', symbol: 'in', dimension: 'LENGTH' as const, system: 'IMPERIAL' as const, canonicalUnitCode: 'METER', toCanonicalFactor: '0.0254', allowsFractional: true },

  // Area (canonical: SQM)
  { code: 'SQM', name: 'Square Meter', symbol: 'm²', dimension: 'AREA' as const, system: 'METRIC' as const, canonicalUnitCode: null, toCanonicalFactor: '1', allowsFractional: true },
  { code: 'SQFT', name: 'Square Feet', symbol: 'ft²', dimension: 'AREA' as const, system: 'IMPERIAL' as const, canonicalUnitCode: 'SQM', toCanonicalFactor: '0.092903', allowsFractional: true },

  // Volume (canonical: LITRE & CUM)
  { code: 'LITRE', name: 'Litre', symbol: 'L', dimension: 'VOLUME' as const, system: 'METRIC' as const, canonicalUnitCode: null, toCanonicalFactor: '1', allowsFractional: true },
  { code: 'ML', name: 'Millilitre', symbol: 'mL', dimension: 'VOLUME' as const, system: 'METRIC' as const, canonicalUnitCode: 'LITRE', toCanonicalFactor: '0.001', allowsFractional: true },
  { code: 'CUM', name: 'Cubic Meter', symbol: 'm³', dimension: 'VOLUME' as const, system: 'METRIC' as const, canonicalUnitCode: null, toCanonicalFactor: '1', allowsFractional: true },
  { code: 'CUFT', name: 'Cubic Feet', symbol: 'ft³', dimension: 'VOLUME' as const, system: 'IMPERIAL' as const, canonicalUnitCode: 'CUM', toCanonicalFactor: '0.028317', allowsFractional: true },
];
