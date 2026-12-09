/**
 * TEN-251:C1 — Project Settings (Details) Style picker lists every academic style,
 * saves the choice, and opens its list above any dialog overlay (z > 200).
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { OUTPUT_STYLES, OUTPUT_STYLE_ORDER } from '@/lib/output-styles';
import { ProjectOutputStylePanel } from './project-output-style';

jest.mock('@/lib/flow-api', () => ({
  flowJson: jest.fn(),
}));

import { flowJson } from '@/lib/flow-api';

const mockedFlowJson = flowJson as jest.MockedFunction<typeof flowJson>;

function layerFromClass(el: Element): number {
  const className = typeof el.className === 'string' ? el.className : String(el.className);
  const bracket = className.match(/(?:^|\s)z-\[(\d+)\](?:\s|$)/);
  if (bracket) return Number(bracket[1]);
  const plain = className.match(/(?:^|\s)z-(\d+)(?:\s|$)/);
  return plain ? Number(plain[1]) : 0;
}

function renderPanel(ui: React.ReactElement = <ProjectOutputStylePanel projectId="proj-1" />) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

async function openStylePicker() {
  const trigger = await screen.findByRole('combobox', { name: 'Project output style' });
  await waitFor(() => expect(trigger).not.toBeDisabled());
  await act(async () => {
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: 'mouse' });
    fireEvent.click(trigger);
  });
  return screen.findByRole('listbox');
}

describe('Project Settings · Style picker (TEN-251:C1)', () => {
  beforeEach(() => {
    mockedFlowJson.mockReset();
    window.localStorage.clear();
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => undefined;
    Element.prototype.releasePointerCapture = () => undefined;
    Element.prototype.scrollIntoView = () => undefined;
  });

  it('lists APA 7, Harvard, MLA, Chicago and SPSS-style on Details', async () => {
    mockedFlowJson.mockResolvedValueOnce({ project: { output_style: 'apa7' } });
    renderPanel();

    const list = await openStylePicker();
    for (const id of OUTPUT_STYLE_ORDER) {
      expect(within(list).getByRole('option', { name: OUTPUT_STYLES[id].label })).toBeTruthy();
    }
  });

  it.each([
    ['harvard', 'Harvard'],
    ['mla', 'MLA'],
    ['chicago', 'Chicago'],
    ['spss', 'SPSS-style table'],
  ] as const)('picking %s patches the project style', async (styleId, label) => {
    mockedFlowJson
      .mockResolvedValueOnce({ project: { output_style: 'apa7' } })
      .mockResolvedValueOnce({ project: { output_style: styleId } });
    renderPanel();

    const list = await openStylePicker();
    await act(async () => {
      fireEvent.click(within(list).getByRole('option', { name: label }));
    });

    await waitFor(() =>
      expect(mockedFlowJson).toHaveBeenCalledWith(
        '/api/projects/proj-1',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ output_style: styleId }),
        })
      )
    );
    expect(screen.getByRole('combobox', { name: 'Project output style' })).toHaveTextContent(label);
  });

  it('opens the Style list above a dialog overlay (z > 200)', async () => {
    mockedFlowJson.mockResolvedValueOnce({ project: { output_style: 'apa7' } });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Dialog open>
          <DialogContent className="z-[200]">
            <ProjectOutputStylePanel projectId="proj-1" />
          </DialogContent>
        </Dialog>
      </QueryClientProvider>
    );

    const dialog = await screen.findByRole('dialog');
    expect(layerFromClass(dialog)).toBeGreaterThanOrEqual(200);

    const list = await openStylePicker();
    expect(layerFromClass(list)).toBeGreaterThan(layerFromClass(dialog));
    expect(within(list).getByRole('option', { name: 'Harvard' })).toBeTruthy();
    expect(within(list).getByRole('option', { name: 'SPSS-style table' })).toBeTruthy();
  });
});
