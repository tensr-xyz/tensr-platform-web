/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { TemporaryStudyBanner } from './temporary-study-banner';

const flowJson = jest.fn();

jest.mock('@/lib/flow-api', () => ({
  flowJson: (...args: unknown[]) => flowJson(...args),
}));

describe('TemporaryStudyBanner', () => {
  beforeEach(() => {
    flowJson.mockReset();
  });

  it('is hidden when the study is not temporary', () => {
    const { container } = render(<TemporaryStudyBanner datasetId="d1" idleMinutes={0} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the idle copy and Keep for a temporary study', () => {
    render(
      <TemporaryStudyBanner
        datasetId="temp-1"
        idleMinutes={60}
        lastUsedAt={new Date().toISOString()}
      />
    );
    expect(screen.getByTestId('temporary-study-banner')).toHaveTextContent(
      /Temporary study, deleted after \d+ min idle/
    );
    expect(screen.getByTestId('temporary-study-keep')).toHaveTextContent('Keep');
  });

  it('keeps the study through the temporary-study keep route', async () => {
    flowJson.mockResolvedValue({ temporary: false, kept: true });
    const onKept = jest.fn();
    render(<TemporaryStudyBanner datasetId="temp-2" idleMinutes={30} onKept={onKept} />);
    fireEvent.click(screen.getByTestId('temporary-study-keep'));
    await waitFor(() => expect(flowJson).toHaveBeenCalled());
    expect(flowJson.mock.calls[0][0]).toContain('/datasets/temp-2/temporary-study/keep');
    expect(flowJson.mock.calls[0][1]).toMatchObject({ method: 'POST' });
    await waitFor(() => expect(onKept).toHaveBeenCalledWith('temp-2'));
    expect(screen.queryByTestId('temporary-study-banner')).toBeNull();
  });
});
