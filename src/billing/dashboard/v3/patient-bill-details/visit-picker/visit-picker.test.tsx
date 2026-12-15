import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import VisitPicker from './visit-picker.component';

jest.mock('@openmrs/esm-framework', () => ({
  formatDate: (d: Date) => d.toISOString(),
  parseDate: (s: string) => new Date(s),
}));

// Made-up visits
const visits = [
  { visit_uuid: 'v1', visit_type: 'OPD_VISIT', date_started: '2026-12-15T07:23:00Z', consent_token: 'tok' },
  { visit_uuid: 'v2', visit_type: 'LAB_VISIT', date_started: '2026-12-15T10:05:00Z', consent_token: '' },
] as any;

describe('VisitPicker', () => {
  it('shows one visit as a line, with nothing to choose', () => {
    render(<VisitPicker visits={[visits[0]]} selectedVisitUuid="v1" onSelect={jest.fn()} />);
    expect(screen.getByText('Opd visit')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('shows every visit as a choice and picks the clicked one', async () => {
    const onSelect = jest.fn();
    render(<VisitPicker visits={visits} selectedVisitUuid="v1" onSelect={onSelect} />);
    const cards = screen.getAllByRole('radio');
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveAttribute('aria-checked', 'true');
    expect(cards[1]).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(cards[1]);
    expect(onSelect).toHaveBeenCalledWith('v2');
  });

  it('moves the choice with the arrow keys', async () => {
    const onSelect = jest.fn();
    render(<VisitPicker visits={visits} selectedVisitUuid="v1" onSelect={onSelect} />);
    screen.getAllByRole('radio')[0].focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onSelect).toHaveBeenCalledWith('v2');
  });
});
