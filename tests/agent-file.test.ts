// Decision 14: the agent file has a budget of 250 words. These tests hold AGENTS.md to it, and
// prove the check fires on a file that is over.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const BUDGET_WORDS = 250;

// What is wrong with an agent file's size, or undefined when it is within its budget.
const overBudget = (text: string): string | undefined => {
  const words = text.split(/\s+/).filter((word) => word !== '').length;
  if (words <= BUDGET_WORDS) {
    return undefined;
  }
  return `AGENTS.md has ${String(words)} words and its budget is ${String(BUDGET_WORDS)} (decision 14). Remove a line, or move its rule into a tool (decision 13).`;
};

describe('the agent file has a budget (decision 14)', () => {
  it('fails a file one word over its budget, and says what to do', () => {
    const text = Array.from({ length: BUDGET_WORDS + 1 }, () => 'word').join(' ');

    expect(overBudget(text)).toBe(
      'AGENTS.md has 251 words and its budget is 250 (decision 14). Remove a line, or move its rule into a tool (decision 13).',
    );
  });

  it('lets a file of exactly its budget', () => {
    const text = Array.from({ length: BUDGET_WORDS }, () => 'word').join(' ');

    expect(overBudget(text)).toBeUndefined();
  });

  it('lets AGENTS.md as it stands', () => {
    expect(overBudget(readFileSync('AGENTS.md', 'utf8'))).toBeUndefined();
  });
});
