import { INITIAL_HARDWARE_CATEGORIES } from '@buildmate/shared-constants';

export const SEED_PARENT_CATEGORIES = INITIAL_HARDWARE_CATEGORIES;

export const SEED_CHILD_CATEGORIES = [
  // Power Tools and Machinery
  { parentSlug: 'power-tools-and-machinery', slug: 'drills-and-drivers', name: 'Drills & Impact Drivers', sortOrder: 1 },
  { parentSlug: 'power-tools-and-machinery', slug: 'angle-grinders', name: 'Angle Grinders', sortOrder: 2 },
  { parentSlug: 'power-tools-and-machinery', slug: 'saws-and-cutters', name: 'Saws & Cutters', sortOrder: 3 },
  { parentSlug: 'power-tools-and-machinery', slug: 'welding-machines', name: 'Welding Machines', sortOrder: 4 },

  // Electrical Components
  { parentSlug: 'electrical-components', slug: 'cables-and-wires', name: 'Cables & Wires', sortOrder: 1 },
  { parentSlug: 'electrical-components', slug: 'switches-and-sockets', name: 'Switches & Sockets', sortOrder: 2 },
  { parentSlug: 'electrical-components', slug: 'mcbs-and-distribution-boards', name: 'MCBs & Distribution Boards', sortOrder: 3 },
  { parentSlug: 'electrical-components', slug: 'lighting-and-fixtures', name: 'Lighting & Fixtures', sortOrder: 4 },

  // Plumbing and Sanitary
  { parentSlug: 'plumbing-and-sanitary', slug: 'pipes-and-fittings', name: 'Pipes & Fittings', sortOrder: 1 },
  { parentSlug: 'plumbing-and-sanitary', slug: 'faucets-and-mixers', name: 'Faucets & Mixers', sortOrder: 2 },
  { parentSlug: 'plumbing-and-sanitary', slug: 'water-tanks', name: 'Water Tanks', sortOrder: 3 },
  { parentSlug: 'plumbing-and-sanitary', slug: 'sanitaryware', name: 'Sanitaryware', sortOrder: 4 },

  // Construction Materials
  { parentSlug: 'construction-materials', slug: 'cement', name: 'Cement (OPC / PPC)', sortOrder: 1 },
  { parentSlug: 'construction-materials', slug: 'tmt-rebar-and-steel', name: 'TMT Rebar & Steel', sortOrder: 2 },
  { parentSlug: 'construction-materials', slug: 'sand-and-aggregates', name: 'Sand & Aggregates', sortOrder: 3 },
  { parentSlug: 'construction-materials', slug: 'bricks-and-blocks', name: 'Bricks & AAC Blocks', sortOrder: 4 },
  { parentSlug: 'construction-materials', slug: 'waterproofing-chemicals', name: 'Waterproofing Chemicals', sortOrder: 5 },

  // Paints and Coatings
  { parentSlug: 'paints-and-coatings', slug: 'interior-emulsions', name: 'Interior Emulsions', sortOrder: 1 },
  { parentSlug: 'paints-and-coatings', slug: 'exterior-paints', name: 'Exterior Weatherproof Paints', sortOrder: 2 },
  { parentSlug: 'paints-and-coatings', slug: 'primers-and-putty', name: 'Primers & Wall Putty', sortOrder: 3 },
  { parentSlug: 'paints-and-coatings', slug: 'wood-and-metal-coatings', name: 'Wood & Metal Coatings', sortOrder: 4 },

  // Fasteners and Fixings
  { parentSlug: 'fasteners-and-fixings', slug: 'screws-and-bolts', name: 'Screws, Nuts & Bolts', sortOrder: 1 },
  { parentSlug: 'fasteners-and-fixings', slug: 'nails-and-anchors', name: 'Nails & Anchors', sortOrder: 2 },
] as const;

export const SEED_ATTRIBUTES = [
  { code: 'material', name: 'Material', dataType: 'TEXT' as const, unitDimension: null, isFilterable: true, isSearchable: true },
  { code: 'grade', name: 'Grade / Standard', dataType: 'TEXT' as const, unitDimension: null, isFilterable: true, isSearchable: true },
  { code: 'color', name: 'Color', dataType: 'TEXT' as const, unitDimension: null, isFilterable: true, isSearchable: true },
  { code: 'finish', name: 'Finish', dataType: 'TEXT' as const, unitDimension: null, isFilterable: true, isSearchable: false },
  { code: 'voltage', name: 'Voltage (V)', dataType: 'DECIMAL' as const, unitDimension: null, isFilterable: true, isSearchable: true },
  { code: 'wattage', name: 'Power / Wattage (W)', dataType: 'DECIMAL' as const, unitDimension: null, isFilterable: true, isSearchable: true },
  { code: 'diameter', name: 'Diameter', dataType: 'DECIMAL' as const, unitDimension: 'LENGTH' as const, isFilterable: true, isSearchable: true },
  { code: 'length', name: 'Length', dataType: 'DECIMAL' as const, unitDimension: 'LENGTH' as const, isFilterable: true, isSearchable: true },
  { code: 'thickness', name: 'Thickness', dataType: 'DECIMAL' as const, unitDimension: 'LENGTH' as const, isFilterable: true, isSearchable: true },
  { code: 'weight', name: 'Weight', dataType: 'DECIMAL' as const, unitDimension: 'WEIGHT' as const, isFilterable: true, isSearchable: false },
  { code: 'capacity', name: 'Capacity / Volume', dataType: 'DECIMAL' as const, unitDimension: 'VOLUME' as const, isFilterable: true, isSearchable: false },
  { code: 'ip_rating', name: 'IP Protection Rating', dataType: 'SELECT' as const, unitDimension: null, isFilterable: true, isSearchable: true },
  { code: 'warranty_months', name: 'Warranty (Months)', dataType: 'NUMBER' as const, unitDimension: null, isFilterable: true, isSearchable: false },
  { code: 'country_of_origin', name: 'Country of Origin', dataType: 'TEXT' as const, unitDimension: null, isFilterable: true, isSearchable: false },
];

export const SEED_CATEGORY_ATTRIBUTES: Array<{
  categorySlug: string;
  attributeCode: string;
  isRequired: boolean;
  isVariantAxis: boolean;
  sortOrder: number;
  optionsJson?: string[];
}> = [
  // Power Tools
  { categorySlug: 'power-tools-and-machinery', attributeCode: 'voltage', isRequired: true, isVariantAxis: false, sortOrder: 1 },
  { categorySlug: 'power-tools-and-machinery', attributeCode: 'wattage', isRequired: true, isVariantAxis: false, sortOrder: 2 },
  { categorySlug: 'power-tools-and-machinery', attributeCode: 'warranty_months', isRequired: false, isVariantAxis: false, sortOrder: 3 },
  // Electrical
  { categorySlug: 'electrical-components', attributeCode: 'voltage', isRequired: false, isVariantAxis: false, sortOrder: 1 },
  { categorySlug: 'electrical-components', attributeCode: 'ip_rating', isRequired: false, isVariantAxis: false, sortOrder: 2, optionsJson: ['IP20', 'IP44', 'IP54', 'IP65', 'IP66', 'IP67'] },
  { categorySlug: 'electrical-components', attributeCode: 'color', isRequired: false, isVariantAxis: true, sortOrder: 3 },
  // Plumbing
  { categorySlug: 'plumbing-and-sanitary', attributeCode: 'material', isRequired: true, isVariantAxis: false, sortOrder: 1 },
  { categorySlug: 'plumbing-and-sanitary', attributeCode: 'diameter', isRequired: false, isVariantAxis: true, sortOrder: 2 },
  { categorySlug: 'plumbing-and-sanitary', attributeCode: 'length', isRequired: false, isVariantAxis: true, sortOrder: 3 },
  // Construction Materials
  { categorySlug: 'construction-materials', attributeCode: 'grade', isRequired: true, isVariantAxis: true, sortOrder: 1 },
  { categorySlug: 'construction-materials', attributeCode: 'weight', isRequired: false, isVariantAxis: true, sortOrder: 2 },
  { categorySlug: 'construction-materials', attributeCode: 'diameter', isRequired: false, isVariantAxis: true, sortOrder: 3 },
  // Paints & Coatings
  { categorySlug: 'paints-and-coatings', attributeCode: 'color', isRequired: false, isVariantAxis: true, sortOrder: 1 },
  { categorySlug: 'paints-and-coatings', attributeCode: 'finish', isRequired: false, isVariantAxis: true, sortOrder: 2 },
  { categorySlug: 'paints-and-coatings', attributeCode: 'capacity', isRequired: true, isVariantAxis: true, sortOrder: 3 },
  // Fasteners
  { categorySlug: 'fasteners-and-fixings', attributeCode: 'material', isRequired: true, isVariantAxis: false, sortOrder: 1 },
  { categorySlug: 'fasteners-and-fixings', attributeCode: 'diameter', isRequired: false, isVariantAxis: true, sortOrder: 2 },
  { categorySlug: 'fasteners-and-fixings', attributeCode: 'length', isRequired: false, isVariantAxis: true, sortOrder: 3 },
];
