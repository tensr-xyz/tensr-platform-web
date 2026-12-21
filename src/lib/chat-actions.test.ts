import type { FilterOperator } from './chat-actions';

describe('spreadsheet filter operators', () => {
  it('keeps the operator names the grid already uses', () => {
    const operators: FilterOperator[] = ['equals', 'contains', 'greaterThan', 'lessThan'];
    expect(operators).toHaveLength(4);
  });
});
