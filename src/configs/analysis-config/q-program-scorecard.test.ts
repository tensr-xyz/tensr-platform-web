import { PRODUCTION_MENU_ITEMS } from './production-menu';
import { isDialogMenuItem, getMenuItemComponent } from './menu-registry';
import { ACCEPTED_UPLOAD_ACCEPT, isAcceptedUploadExtension } from '@/lib/accepted-upload-types';
import { DEFAULT_SUBSCRIPTION_PRICING } from '@/configs/pricing';
import { Q_PROCEDURES, isQAgentAnalysisType } from './q-program-catalog';
import { isAgentRunnableAnalysisType } from '@/lib/run-agent-analysis-plan';

const REQUIRED_DIALOGS = [
  'Custom Tables',
  'Batch Tables',
  'Rake Weights',
  'Fuse Waves',
  'Open-text coding',
  'TURF',
  'Driver Analysis',
  'Correspondence Analysis',
  'Van Westendorp',
  'Gabor-Granger',
  'NPS',
  'Calibrated purchase intent',
  'Share of wallet',
  'Brand Funnel',
  'MaxDiff',
  'Conjoint',
];

function flattenMenuLabels(): string[] {
  const labels: string[] = [];
  for (const item of Object.values(PRODUCTION_MENU_ITEMS)) {
    for (const names of Object.values(item.sections)) {
      labels.push(...names);
    }
  }
  return labels;
}

describe('Q-page + billing scorecard (UI is wired)', () => {
  it('puts every new Q procedure on the production menu as a real dialog', () => {
    const labels = flattenMenuLabels();
    for (const name of REQUIRED_DIALOGS) {
      expect(labels).toContain(name);
      expect(isDialogMenuItem(name)).toBe(true);
      expect(getMenuItemComponent(name)).not.toBeNull();
    }
  });

  it('accepts SPSS, Stata, and Triple-S uploads', () => {
    expect(isAcceptedUploadExtension('wave.sav')).toBe(true);
    expect(isAcceptedUploadExtension('wave.zsav')).toBe(true);
    expect(isAcceptedUploadExtension('wave.tsv')).toBe(true);
    expect(isAcceptedUploadExtension('wave.dta')).toBe(true);
    expect(isAcceptedUploadExtension('wave.sss')).toBe(true);
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.sav');
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.zsav');
    expect(ACCEPTED_UPLOAD_ACCEPT).toContain('.tsv');
  });

  it('does not put referral copy on the pricing catalogue', () => {
    const blob = JSON.stringify(DEFAULT_SUBSCRIPTION_PRICING).toLowerCase();
    expect(blob).not.toMatch(/referral|refer a friend|TENSR-/i);
  });

  it('lets the agent execute Q analysis types instead of dropping the plan', () => {
    expect(isQAgentAnalysisType('nps')).toBe(true);
    expect(isQAgentAnalysisType('maxdiff_count')).toBe(true);
    expect(isQAgentAnalysisType('fuse_waves')).toBe(true);
    expect(isQAgentAnalysisType('mcnemar')).toBe(false);
    expect(isAgentRunnableAnalysisType('nps')).toBe(true);
    expect(isAgentRunnableAnalysisType('maxdiff_mnl')).toBe(true);
    expect(isAgentRunnableAnalysisType('choice_simulator')).toBe(true);
    expect(isAgentRunnableAnalysisType('made_up_test')).toBe(false);
  });
});
