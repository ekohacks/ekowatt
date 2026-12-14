// Decision 13: rules a tool can check are lint rules. These tests prove each rule fires, by linting
// a small snippet that breaks it. The snippets are never written to disk.
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

// The project's own config, with the snippets' made up paths let into the type checker.
const eslint = new ESLint({
  overrideConfig: {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: [
            'src/*.ts',
            'src/infrastructure/*.ts',
            'tests/*.ts',
            'tests/infrastructure/*.ts',
            'katas/*/*.ts',
          ],
        },
      },
    },
  },
});

const lint = async (filePath: string, code: string) => {
  const results = await eslint.lintText(code, { filePath });
  const messages = results
    .flatMap((r) => r.messages)
    .map(({ ruleId, message, fatal }) => ({
      ruleId,
      message,
      fatal,
    }));
  // A snippet that does not parse reports no rule at all, so a "lets" test would pass for the wrong reason.
  expect(messages.filter((m) => m.fatal)).toEqual([]);
  return messages;
};

// ESLint's first call loads the config and the type checker: about a second on a quiet machine,
// fifteen on a busy one, which is past a test's five. It is paid here once, with room, so each
// test times its rule and not the start up. The path is one a test below uses: the type checker
// takes at most 8 made up paths, and the tests already use 8.
const START_UP_MS = 60_000;
beforeAll(async () => {
  await lint('tests/mocking.test.ts', "import { it } from 'vitest';\nit.todo('warms up');\n");
}, START_UP_MS);

describe('no mocks (decision 2)', () => {
  it('fails a test that uses vi.fn, vi.spyOn or vi.mock', async () => {
    const messages = await lint(
      'tests/mocking.test.ts',
      [
        "import { it, vi } from 'vitest';",
        "vi.mock('../src/readings.ts');",
        "it('mocks', () => { vi.fn(); vi.spyOn(console, 'log'); });",
      ].join('\n'),
    );

    const noMocks = messages.filter((m) => m.ruleId === 'no-restricted-syntax');
    expect(noMocks).toHaveLength(3);
    expect(noMocks[0]?.message).toContain('Use a Nullable');
  });
});

describe('A-Frame: logic never imports infrastructure (decision 2)', () => {
  it('fails logic that imports a wrapper', async () => {
    const messages = await lint(
      'src/pricing.ts',
      "import { Clock } from './infrastructure/clock.ts';\nexport const clock = Clock;\n",
    );

    expect(messages).toContainEqual(
      expect.objectContaining({
        ruleId: 'no-restricted-imports',
        message: expect.stringContaining('Logic never imports infrastructure') as unknown,
      }),
    );
  });

  it('lets a test import a wrapper', async () => {
    const messages = await lint(
      'tests/infrastructure/clock.test.ts',
      "import { Clock } from '../../src/infrastructure/clock.ts';\nexport const clock = Clock;\n",
    );

    expect(messages.map((m) => m.ruleId)).not.toContain('no-restricted-imports');
  });
});

describe('tests take time and randomness from their inputs (decisions 10 and 12)', () => {
  const restricted = (messages: { ruleId: string | null; message: string }[]) =>
    messages.filter(
      (m) => m.ruleId === 'no-restricted-syntax' && m.message.includes('decisions 10 and 12'),
    );

  it('fails a test that reads the clock or Math.random', async () => {
    const messages = await lint(
      'tests/clock.test.ts',
      'export const a = Math.random();\nexport const b = Date.now();\nexport const c = new Date();\n',
    );

    expect(restricted(messages)).toHaveLength(3);
  });

  it('fails a kata test that reads the clock', async () => {
    const messages = await lint(
      'katas/01-price-a-day/clock.test.ts',
      'export const now = Date.now();\n',
    );

    expect(restricted(messages)).toHaveLength(1);
  });

  it('lets a test build a fixed date', async () => {
    const messages = await lint(
      'tests/fixed-date.test.ts',
      'export const day = new Date(Date.UTC(2026, 10, 23));\n',
    );

    expect(messages.map((m) => m.ruleId)).not.toContain('no-restricted-syntax');
  });

  it('lets a wrapper read the clock', async () => {
    const messages = await lint(
      'src/infrastructure/clock.ts',
      'export const now = (): number => Date.now();\n',
    );

    expect(messages.map((m) => m.ruleId)).not.toContain('no-restricted-syntax');
  });
});

describe("time is read in UTC, never in the machine's local zone (decision 10)", () => {
  const localTime = (messages: { ruleId: string | null; message: string }[]) =>
    messages.filter(
      (m) => m.ruleId === 'no-restricted-syntax' && m.message.includes('decision 10'),
    );

  it('fails logic that reads local time', async () => {
    const messages = await lint(
      'src/pricing.ts',
      'export const hour = (d: Date): number => d.getHours();\nexport const day = (d: Date): number => d.getDate();\n',
    );

    expect(localTime(messages)).toHaveLength(2);
  });

  it('fails a test that reads local time', async () => {
    const messages = await lint(
      'tests/local-time.test.ts',
      'export const hour = new Date(Date.UTC(2026, 10, 23)).getHours();\n',
    );

    expect(localTime(messages)).toHaveLength(1);
  });

  it('lets code read UTC time', async () => {
    const messages = await lint(
      'src/pricing.ts',
      'export const hour = (d: Date): number => d.getUTCHours();\n',
    );

    expect(messages.map((m) => m.ruleId)).not.toContain('no-restricted-syntax');
  });
});
