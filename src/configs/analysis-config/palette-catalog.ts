/**
 * Extra ⌘K sections beyond production-menu.
 * Sprint 1–4 shipped analyses live in production-menu under Data · Analyze · Transform.
 */
import type { MenuSection } from './index';

type PaletteCatalog = Record<string, { sections: MenuSection }>;

export const PALETTE_CATALOG: PaletteCatalog = {
  transform: {
    sections: {
      Transform: ['Rank Cases'],
    },
  },
  visualization: {
    sections: {
      Charts: [
        'Bar Chart',
        'Line Chart',
        'Scatter Chart',
        'Histogram',
        'Boxplot',
        'Pie Chart',
        'Area Chart',
        'Density Plot',
        'Violin Plot',
        'Sankey',
        'Bump Chart',
        'Stream',
        'Sparklines',
        'Time Window',
        'Venn',
        'Palm',
        'Parallel Coordinates',
        'Labelled Scatter',
        'Labelled Bubble',
        'Pyramid',
        'Mekko',
        'Diverging Bar',
        'Bar with Skews',
        'Bean Plot',
        '2D Histogram',
        'Categorised Histogram',
        'Bar Crosstab',
        'Bar Race',
      ],
    },
  },
  data: {
    sections: {
      'Data preparation': ['Standardize Values', 'Data Quality Report'],
      Interviews: ['Bulk translate to English', 'Bulk transcribe'],
    },
  },
};

/** Section titles that show a coming-soon badge. Kept empty — we do not advertise unfinished work. */
export const COMING_SOON_SECTIONS = new Set<string>();
