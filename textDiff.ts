export interface DiffToken {
  type: 'same' | 'add' | 'remove';
  text: string;
}

export interface DiffResult {
  tokens: DiffToken[];
  addedWords: number;
  removedWords: number;
}

function tokenize(text: string): string[] {
  if (!text) return [];
  return text.split(/(\s+)/).filter((part) => part.length > 0);
}

function countNonWhitespaceTokens(tokens: DiffToken[], kind: 'add' | 'remove'): number {
  let total = 0;
  for (const token of tokens) {
    if (token.type === kind && token.text.trim().length > 0) {
      total += token.text.trim().split(/\s+/).length;
    }
  }
  return total;
}

function mergeConsecutiveTokens(raw: DiffToken[]): DiffToken[] {
  const merged: DiffToken[] = [];
  for (const item of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === item.type) {
      prev.text += item.text;
    } else {
      merged.push({ ...item });
    }
  }
  return merged;
}

function lcsDiff(a: string[], b: string[]): DiffToken[] {
  const n = a.length;
  const m = b.length;

  // Build DP table using flat Int32Array for memory & speed
  const cols = m + 1;
  const dp = new Int32Array((n + 1) * cols);

  for (let i = n - 1; i >= 0; i -= 1) {
    const rowOffset = i * cols;
    const nextRowOffset = (i + 1) * cols;
    const tokenA = a[i];
    for (let j = m - 1; j >= 0; j -= 1) {
      if (tokenA === b[j]) {
        dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
      } else {
        const down = dp[nextRowOffset + j];
        const right = dp[rowOffset + j + 1];
        dp[rowOffset + j] = down >= right ? down : right;
      }
    }
  }

  const result: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      result.push({ type: 'same', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
      result.push({ type: 'remove', text: a[i] });
      i += 1;
    } else {
      result.push({ type: 'add', text: b[j] });
      j += 1;
    }
  }
  while (i < n) {
    result.push({ type: 'remove', text: a[i] });
    i += 1;
  }
  while (j < m) {
    result.push({ type: 'add', text: b[j] });
    j += 1;
  }

  return mergeConsecutiveTokens(result);
}

/**
 * Computes a readable word-level diff (falling back to line-level LCS on very large manuscripts).
 */
export function computeTextDiff(baseText: string, targetText: string): DiffResult {
  if (baseText === targetText) {
    return {
      tokens: baseText ? [{ type: 'same', text: baseText }] : [],
      addedWords: 0,
      removedWords: 0,
    };
  }

  const tokensA = tokenize(baseText);
  const tokensB = tokenize(targetText);

  let diffTokens: DiffToken[];

  // Cap word-level DP matrix at ~6M cells to keep UI instantaneous
  if (tokensA.length * tokensB.length <= 6_000_000) {
    diffTokens = lcsDiff(tokensA, tokensB);
  } else {
    const linesA = baseText.split(/(\n)/);
    const linesB = targetText.split(/(\n)/);
    diffTokens = lcsDiff(linesA, linesB);
  }

  return {
    tokens: diffTokens,
    addedWords: countNonWhitespaceTokens(diffTokens, 'add'),
    removedWords: countNonWhitespaceTokens(diffTokens, 'remove'),
  };
}
