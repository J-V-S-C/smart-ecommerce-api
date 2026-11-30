import type { Product } from '@/application/domain/product';
import type { ProductSearchQuery } from '@/application/repositories/product.repository';

const normalize = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// The catalog and search terms use English; ignore only English connecting words.
const connectingWords = new Set(['a', 'an', 'the', 'and', 'of', 'in', 'on', 'with', 'for', 'to']);

function terms(value: string): string[] {
  return [
    ...new Set(
      normalize(value)
        .split(' ')
        .filter((term) => term && !connectingWords.has(term)),
    ),
  ];
}

function matchStrength(term: string, words: string[]): number {
  if (words.includes(term)) return 1;
  // Short terms require exact matches; prefixes preserve searches such as sung → sunglasses.
  return term.length >= 3 && words.some((word) => word.startsWith(term)) ? 0.5 : 0;
}

const fieldWeights = { name: 8, brand: 4, category: 3, description: 1 } as const;

type SearchField = keyof typeof fieldWeights;
const searchFields = Object.keys(fieldWeights) as SearchField[];

export function filterAndSortProducts(products: Product[], options: ProductSearchQuery): Product[] {
  const searchTerms = terms(options.query ?? '');
  const hasQuery = Boolean(options.query?.trim());
  const constraints = searchFields
    .filter((field) => options[field]?.trim())
    .map((field) => ({
      field,
      requiredTerms: terms(options[field] ?? ''),
    }));
  const ranked: { product: Product; score: number }[] = [];

  for (const product of products) {
    if (!product.isPublished) continue;
    const fields = Object.fromEntries(
      searchFields.map((field) => [field, terms(product[field])]),
    ) as Record<SearchField, string[]>;
    let constraintScore = 0;
    const satisfiesConstraints = constraints.every(({ field, requiredTerms }) => {
      if (requiredTerms.length === 0) return false;
      const strengths = requiredTerms.map((term) =>
        field === 'brand'
          ? Number(fields.brand.includes(term))
          : matchStrength(term, fields[field]),
      );
      constraintScore += strengths.reduce(
        (sum, strength) => sum + strength * fieldWeights[field],
        0,
      );
      return strengths.every((strength) => strength > 0);
    });
    if (!satisfiesConstraints) continue;

    // Each general query term contributes its strongest field match once.
    const queryScore = searchTerms.reduce(
      (score, term) =>
        score +
        Math.max(
          ...searchFields.map((field) => matchStrength(term, fields[field]) * fieldWeights[field]),
        ),
      0,
    );
    if (hasQuery && queryScore === 0) continue;
    ranked.push({ product, score: queryScore + constraintScore });
  }

  const direction = options.sortOrder === 'desc' ? -1 : 1;
  ranked.sort((a, b) => {
    const relevanceComparison = b.score - a.score;
    if (relevanceComparison) return relevanceComparison;
    const nameComparison = a.product.name.localeCompare(b.product.name, undefined, {
      sensitivity: 'base',
    });
    const requestedComparison =
      options.sortBy === 'price'
        ? a.product.price - b.product.price
        : options.sortBy === 'name'
          ? nameComparison
          : 0;
    return (
      requestedComparison * direction || nameComparison || a.product.id.localeCompare(b.product.id)
    );
  });
  const results = options.limit === undefined ? ranked : ranked.slice(0, options.limit);
  return results.map(({ product }) => product);
}
