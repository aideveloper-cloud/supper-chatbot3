// ───────── Normalize + fuzzy text matching for customer chat ─────────
// ลูกค้ามักพิมพ์ผิดเล็กน้อย เช่น "เเนะนำ" แทน "แนะนำ" หรือ "คับ" แทน "ครับ"
// Helper นี้แก้เฉพาะความคลาดเคลื่อนที่พบบ่อย และ fuzzy match แบบระวังเพื่อลด false positive

export function normalizeUserText(input: unknown): string {
  return String(input ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/เเ/g, 'แ')
    .replace(/เแ/g, 'แ')
    .replace(/ํา/g, 'ำ')
    .replace(/คับผม/g, 'ครับ')
    .replace(/ครัช/g, 'ครับ')
    .replace(/คับ/g, 'ครับ')
    .replace(/มั๊ย|มั้ย/g, 'ไหม')
    .replace(/รึเปล่า|ป่าว/g, 'หรือเปล่า')
    .replace(/สเป็ค/g, 'สเปก')
    .replace(/chain\s*link/g, 'chainlink')
    .trim();
}

export function normalizeCompactText(input: unknown): string {
  return normalizeUserText(input)
    .replace(/[!,.。?？()[\]{}"'“”‘’|/\\:;_-]/g, '')
    .replace(/\s+/g, '');
}

export function textIncludes(haystack: unknown, needle: unknown): boolean {
  const h = normalizeCompactText(haystack);
  const n = normalizeCompactText(needle);
  return !!n && h.includes(n);
}

function editDistanceWithin(a: string, b: string, maxDistance: number): number {
  if (Math.abs(a.length - b.length) > maxDistance) return maxDistance + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = cur[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > maxDistance) return maxDistance + 1;
    prev = cur;
  }
  return prev[b.length];
}

export function fuzzyIncludes(
  haystack: unknown,
  needle: unknown,
  opts: { minLength?: number; maxDistance?: number } = {},
): boolean {
  if (textIncludes(haystack, needle)) return true;
  const h = normalizeCompactText(haystack);
  const n = normalizeCompactText(needle);
  const minLength = opts.minLength ?? 5;
  if (n.length < minLength || h.length < minLength) return false;

  const maxDistance = opts.maxDistance ?? (n.length >= 9 ? 2 : 1);
  const minWindow = Math.max(minLength, n.length - maxDistance);
  const maxWindow = Math.min(h.length, n.length + maxDistance);
  for (let size = minWindow; size <= maxWindow; size++) {
    for (let i = 0; i <= h.length - size; i++) {
      if (editDistanceWithin(h.slice(i, i + size), n, maxDistance) <= maxDistance) return true;
    }
  }
  return false;
}
