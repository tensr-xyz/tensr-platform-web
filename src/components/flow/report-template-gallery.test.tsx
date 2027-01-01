/**
 * @jest-environment jsdom
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { ReportTemplateGallery } from '@/components/flow/report-template-gallery';
import { ReportTemplateEntry } from '@/components/flow/report-template-entry';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

const catalog = {
  templates: [
    {
      id: 'audience_profile',
      name: 'Audience profile',
      description: 'Pick a saved audience or a filter.',
      available: true,
      reason: '',
      audiences: [
        { name: 'alpha', label: 'Alpha buyers' },
        { name: 'beta', label: 'Beta buyers' },
        { name: 'gamma', label: 'Gamma buyers' },
      ],
    },
    {
      id: 'comparison',
      name: 'Comparison',
      description: 'Pick 2–4 groups side by side.',
      available: true,
      reason: '',
      audiences: [
        { name: 'alpha', label: 'Alpha buyers' },
        { name: 'beta', label: 'Beta buyers' },
        { name: 'gamma', label: 'Gamma buyers' },
      ],
      min_groups: 2,
      max_groups: 4,
    },
  ],
};

describe('ReportTemplateGallery', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('greys unavailable templates and keeps the reason visible', async () => {
    flowJson.mockResolvedValueOnce({
      templates: [
        {
          id: 'audience_profile',
          name: 'Audience profile',
          description: 'Pick a saved audience.',
          available: false,
          reason: 'Needs a saved audience or a filter.',
          audiences: [],
        },
        {
          id: 'comparison',
          name: 'Comparison',
          description: 'Pick 2–4 groups.',
          available: false,
          reason: 'This file has no profile questions.',
          audiences: [],
        },
      ],
    });
    render(<ReportTemplateGallery open onOpenChange={() => undefined} datasetId="ds-1" />);
    await screen.findByText('Needs a saved audience or a filter.');
    expect(screen.getByText('This file has no profile questions.')).toBeTruthy();
    const cards = screen.getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    expect(cards.every(card => card.hasAttribute('disabled'))).toBe(true);
  });

  it('draws a layout sketch in each template thumb', async () => {
    flowJson.mockResolvedValueOnce(catalog);
    render(<ReportTemplateGallery open onOpenChange={() => undefined} datasetId="ds-1" />);
    const cards = await screen.findAllByRole('listitem');
    expect(cards).toHaveLength(2);
    for (const card of cards) {
      const thumb = card.querySelector('.report-template-gallery-thumb');
      expect(thumb).toBeTruthy();
      expect(thumb?.querySelectorAll('.report-template-gallery-thumb-bar').length).toBeGreaterThan(
        0
      );
    }
  });

  it('filters audience chips by search and keeps one audience selected', async () => {
    flowJson.mockResolvedValueOnce(catalog);
    render(<ReportTemplateGallery open onOpenChange={() => undefined} datasetId="ds-1" />);
    const cards = await screen.findAllByRole('listitem');
    fireEvent.click(cards[0]!);
    fireEvent.click(screen.getByRole('button', { name: /^Continue$/i }));
    const search = await screen.findByLabelText('Search audiences');
    expect(screen.getByRole('button', { name: 'Alpha buyers' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Beta buyers' })).toBeTruthy();
    fireEvent.change(search, { target: { value: 'beta' } });
    expect(screen.queryByRole('button', { name: 'Alpha buyers' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Beta buyers' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Beta buyers' }));
    fireEvent.change(search, { target: { value: 'gamma' } });
    expect(screen.queryByRole('button', { name: 'Beta buyers' })).toBeNull();
    fireEvent.change(search, { target: { value: '' } });
    expect(screen.getByRole('button', { name: 'Beta buyers' })).toHaveAttribute(
      'data-active',
      'true'
    );
    const chips = screen
      .getByRole('button', { name: 'Beta buyers' })
      .closest('.report-template-gallery-chips');
    expect(chips).toBeTruthy();
    const css = readFileSync(join(__dirname, 'report-template-gallery.css'), 'utf8');
    expect(css).toMatch(
      /\.report-template-gallery-chips,\s*\.report-template-gallery-groups\s*\{[^}]*overflow:\s*auto/
    );
    expect(screen.getByRole('button', { name: 'Alpha buyers' })).toHaveAttribute(
      'data-active',
      'false'
    );
  });

  it('filters comparison groups by search and keeps ticked groups', async () => {
    flowJson.mockResolvedValueOnce(catalog);
    render(<ReportTemplateGallery open onOpenChange={() => undefined} datasetId="ds-1" />);
    const cards = await screen.findAllByRole('listitem');
    fireEvent.click(cards[1]!);
    fireEvent.click(screen.getByRole('button', { name: /^Continue$/i }));
    const dialog = await screen.findByTestId('report-template-gallery');
    fireEvent.click(within(dialog).getByLabelText('Alpha buyers'));
    const search = within(dialog).getByLabelText('Search groups');
    fireEvent.change(search, { target: { value: 'gamma' } });
    expect(within(dialog).queryByLabelText('Alpha buyers')).toBeNull();
    expect(within(dialog).getByLabelText('Gamma buyers')).toBeTruthy();
    fireEvent.click(within(dialog).getByLabelText('Gamma buyers'));
    fireEvent.change(search, { target: { value: '' } });
    expect(within(dialog).getByLabelText('Alpha buyers')).toBeChecked();
    expect(within(dialog).getByLabelText('Gamma buyers')).toBeChecked();
    expect(within(dialog).getByLabelText('Beta buyers')).not.toBeChecked();
  });

  it.each([
    { label: 'Alpha buyers', name: 'alpha' },
    { label: 'Beta buyers', name: 'beta' },
    { label: 'Gamma buyers', name: 'gamma' },
  ])('builds Audience profile for $label', async ({ label, name }) => {
    flowJson
      .mockResolvedValueOnce(catalog)
      .mockResolvedValueOnce({ pages_added: 2, section: `Audience profile · ${label}` });
    const onBuilt = jest.fn();
    render(
      <ReportTemplateGallery
        open
        onOpenChange={() => undefined}
        datasetId="ds-1"
        onBuilt={onBuilt}
      />
    );
    const cards = await screen.findAllByRole('listitem');
    fireEvent.click(cards[0]!);
    fireEvent.click(screen.getByRole('button', { name: /^Continue$/i }));
    fireEvent.click(await screen.findByRole('button', { name: label }));
    fireEvent.click(screen.getByRole('button', { name: /Build pages/i }));
    await waitFor(() => expect(onBuilt).toHaveBeenCalled());
    expect(flowJson).toHaveBeenLastCalledWith(
      '/datasets/ds-1/report/templates/audience-profile',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ audience: name }),
      })
    );
  });

  it('builds Comparison for three group sets', async () => {
    flowJson.mockResolvedValueOnce(catalog).mockResolvedValueOnce({
      pages_added: 3,
      section: 'Comparison · Alpha buyers / Beta buyers',
    });
    const onBuilt = jest.fn();
    render(
      <ReportTemplateGallery
        open
        onOpenChange={() => undefined}
        datasetId="ds-1"
        onBuilt={onBuilt}
      />
    );
    const cards = await screen.findAllByRole('listitem');
    fireEvent.click(cards[1]!);
    fireEvent.click(screen.getByRole('button', { name: /^Continue$/i }));
    const dialog = await screen.findByTestId('report-template-gallery');
    fireEvent.click(within(dialog).getByLabelText('Alpha buyers'));
    fireEvent.click(within(dialog).getByLabelText('Beta buyers'));
    fireEvent.click(screen.getByRole('button', { name: /Build pages/i }));
    await waitFor(() => expect(onBuilt).toHaveBeenCalled());
    expect(flowJson).toHaveBeenLastCalledWith(
      '/datasets/ds-1/report/templates/comparison',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ audiences: ['alpha', 'beta'] }),
      })
    );
  });

  it.each([
    {
      label: 'Woman',
      name: 'seg:gender:1',
      filter: { combine: 'and', filters: [{ column: 'gender', op: '=', value: '1' }] },
    },
    {
      label: 'Man',
      name: 'seg:gender:2',
      filter: { combine: 'and', filters: [{ column: 'gender', op: '=', value: '2' }] },
    },
    {
      label: 'Leaders [NET]',
      name: 'seg:c_suite:1',
      filter: { combine: 'and', filters: [{ column: 'c_suite', op: '=', value: '1' }] },
    },
  ])('builds Audience profile from segment group $label', async ({ label, name, filter }) => {
    flowJson
      .mockResolvedValueOnce({
        templates: [
          {
            id: 'audience_profile',
            name: 'Audience profile',
            description: 'Pick a segment.',
            available: true,
            reason: '',
            audiences: [{ name, label, kind: 'segment', filter }],
          },
          {
            id: 'comparison',
            name: 'Comparison',
            description: 'Pick groups.',
            available: false,
            reason: 'Needs 2–4 groups (saved audiences, segments or filters).',
            audiences: [{ name, label, kind: 'segment', filter }],
          },
        ],
      })
      .mockResolvedValueOnce({ pages_added: 2, section: `Audience profile · ${label}` });
    const onBuilt = jest.fn();
    render(
      <ReportTemplateGallery
        open
        onOpenChange={() => undefined}
        datasetId="ds-1"
        onBuilt={onBuilt}
      />
    );
    const cards = await screen.findAllByRole('listitem');
    expect(cards[0]).not.toHaveAttribute('disabled');
    fireEvent.click(cards[0]!);
    fireEvent.click(screen.getByRole('button', { name: /^Continue$/i }));
    fireEvent.click(await screen.findByRole('button', { name: label }));
    fireEvent.click(screen.getByRole('button', { name: /Build pages/i }));
    await waitFor(() => expect(onBuilt).toHaveBeenCalled());
    expect(flowJson).toHaveBeenLastCalledWith(
      '/datasets/ds-1/report/templates/audience-profile',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ filter, filter_label: label }),
      })
    );
  });

  it('names the question on each comparison group and keeps the list scrollable', async () => {
    flowJson.mockResolvedValueOnce({
      templates: [
        catalog.templates[0],
        {
          ...catalog.templates[1],
          audiences: [
            { name: 'seg:gender:1', label: 'Woman', question: 'Gender' },
            { name: 'seg:gender:2', label: 'Man', question: 'Gender' },
            { name: 'seg:market:1', label: 'United States', question: 'Market' },
          ],
        },
      ],
    });
    render(<ReportTemplateGallery open onOpenChange={() => undefined} datasetId="ds-1" />);
    const cards = await screen.findAllByRole('listitem');
    fireEvent.click(cards[1]!);
    fireEvent.click(screen.getByRole('button', { name: /^Continue$/i }));
    expect(await screen.findByLabelText('Gender: Woman')).toBeTruthy();
    expect(screen.getByLabelText('Market: United States')).toBeTruthy();
    const groups = screen
      .getByLabelText('Gender: Woman')
      .closest('.report-template-gallery-groups');
    expect(groups).toBeTruthy();
  });
});

describe('ReportTemplateEntry', () => {
  it('opens the gallery from New from template', async () => {
    flowJson.mockResolvedValueOnce(catalog);
    render(<ReportTemplateEntry datasetId="ds-1" />);
    fireEvent.click(screen.getByTestId('report-new-from-template'));
    expect(await screen.findByTestId('report-template-gallery')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'New from template' })).toBeTruthy();
  });
});
