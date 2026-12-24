import { describe, it, expect } from 'vitest';
import { CodeHarnessBuilder } from '../../src/modules/coding/runner/codeHarness';
import { DriverGenerator } from '../../src/modules/coding/runner/driverGenerator';
import { TestCaseComparator } from '../../src/modules/coding/runner/testCaseComparator';

describe('Coding Judge Harness, Driver & Comparator (no code execution)', () => {
  it('CodeHarnessBuilder: returns raw code when driverCode is absent', () => {
    const raw = 'int main() { return 0; }';
    expect(CodeHarnessBuilder.assemble('cpp', raw)).toBe(raw);
  });

  it('CodeHarnessBuilder: strips duplicate C++ main() and injects <bits/stdc++.h>', () => {
    const user = 'class Solution { public: int f(int x) { return x; } };\nint main() { return 99; }';
    const driver = 'int main() { cout << Solution().f(5); return 0; }';
    const out = CodeHarnessBuilder.assemble('cpp', user, driver);
    expect(out).toContain('#include <bits/stdc++.h>');
    expect((out.match(/\bint\s+main\s*\(/g) || []).length).toBe(1);
    expect(out).toContain('Solution().f(5)');
  });

  it('CodeHarnessBuilder: normalizes Java public class Solution', () => {
    const user = 'public class Solution { public int f(int x) { return x; } }';
    const driver = 'public class Main { public static void main(String[] args) {} }';
    const out = CodeHarnessBuilder.assemble('java', user, driver);
    expect(out).not.toContain('public class Solution');
    expect(out).toContain('class Solution');
    expect(out).toContain('public class Main');
  });

  it('DriverGenerator: infers Two Sum multi-param types (int[], int -> int[])', () => {
    const bundle = DriverGenerator.generateFromCases('Two Sum', [
      { input: '[2,7,11,15]\n9', expectedOutput: '[0, 1]' },
    ]);
    expect(bundle.methodName).toBe('twoSum');
    expect(bundle.params).toEqual([
      { name: 'arg0', type: 'int[]' },
      { name: 'arg1', type: 'int' },
    ]);
    expect(bundle.returnType).toBe('int[]');
    expect(bundle.starterCode.some((s) => s.language === 'cpp' && s.driverCode)).toBe(true);
    expect(bundle.starterCode.some((s) => s.language === 'python' && s.driverCode)).toBe(true);
    expect(bundle.starterCode.some((s) => s.language === 'javascript' && s.driverCode)).toBe(true);
  });

  it('DriverGenerator: infers string param for Decode Ways', () => {
    const bundle = DriverGenerator.generateFromCases(
      'Decode Ways',
      [{ input: '12', expectedOutput: '2' }],
      'A string contains digits where 1 maps to A.'
    );
    expect(bundle.params[0].type).toBe('string');
    expect(bundle.returnType).toBe('int');
  });

  it('DriverGenerator: infers 2D matrix for Merge Intervals', () => {
    const bundle = DriverGenerator.generateFromCases('Merge Intervals', [
      { input: '[[1,3],[2,6]]', expectedOutput: '[[1, 6]]' },
    ]);
    expect(bundle.params[0].type).toBe('int[][]');
    expect(bundle.returnType).toBe('int[][]');
  });

  it('TestCaseComparator: handles whitespace and trailing newlines', () => {
    expect(TestCaseComparator.compare('[0, 1]\n', '[0, 1]')).toBe(true);
    expect(TestCaseComparator.compare('true\r\n', 'true')).toBe(true);
    expect(TestCaseComparator.compare('6', '12')).toBe(false);
  });
});
