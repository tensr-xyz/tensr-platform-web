import { render, screen } from '@testing-library/react';
import { ChatEvidencePanel } from './chat-evidence-panel';

describe('ChatEvidencePanel', () => {
  it('lists why each person was picked with transcript links', () => {
    render(
      <ChatEvidencePanel
        panel={{
          title: 'Why each person was picked',
          people: [
            {
              person_label: 'P01',
              why: 'Price · 18-34 · Quoted when cited',
              href: '/interviews?interview=iv1&passage=p1',
            },
          ],
        }}
        markdown={'Lead\n\n- **P01** — Price'}
      />
    );
    expect(screen.getByText('Why each person was picked')).toBeTruthy();
    expect(screen.getByText(/Price · 18-34/)).toBeTruthy();
    expect(screen.getByText('Open transcript').getAttribute('href')).toContain('interview=iv1');
    expect(screen.getByText('Copy as markdown with links')).toBeTruthy();
  });
});
