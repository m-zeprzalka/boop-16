import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { buildShelf, DEFAULT_LABEL_ART } from '../../skeleton/src/console/discovery';
import type { ManifestSource } from '../../skeleton/src/console/discovery';

const NUM_RUNS = 100;

const word = fc.stringMatching(/^[a-z0-9]{1,6}$/);
const idArb = fc.array(word, { minLength: 1, maxLength: 3 }).map((p) => p.join('-'));
const text = fc.stringMatching(/^[A-Za-z]{1,10}$/);
const loc = fc.record({ en: text, pl: text });
const hex = fc.stringMatching(/^[0-9a-f]{6}$/).map((h) => `#${h}`);

// Valid manifest arbitrary with a given id.
const validWithId = (id: string): fc.Arbitrary<Record<string, unknown>> =>
  fc.record({
    id: fc.constant(id),
    title: loc,
    therapyGoal: loc,
    bestSignals: fc.subarray(['press', 'sound', 'motion'], { minLength: 1 }),
    labelColors: fc.record({ background: hex, accent: hex, text: hex }),
    labelArt: fc.option(text, { nil: undefined }),
    order: fc.option(fc.integer({ min: 1, max: 6 }), { nil: undefined }),
  }).map((m) => {
    const { labelArt, order, ...rest } = m;
    return { ...rest, ...(labelArt === undefined ? {} : { labelArt }), ...(order === undefined ? {} : { order }) };
  });

// Structurally invalid data, broken in one known way.
const invalidArb: fc.Arbitrary<unknown> = fc.oneof(
  fc.constant(null),
  fc.constant(42),
  fc.constant('text'),
  fc.constant([]),
  fc.constant({}),
  fc.tuple(idArb, word).chain(([id, w]) =>
    validWithId(id).map((m) => ({ ...m, id: `${w.toUpperCase()}X` })),
  ),
  idArb.chain((id) => validWithId(id)).map((m) => ({ ...m, bestSignals: [] })),
  idArb.chain((id) => validWithId(id)).map((m) => ({ ...m, bestSignals: ['laser'] })),
  idArb.chain((id) => validWithId(id)).map((m) => ({ ...m, title: { en: 'x', pl: '' } })),
  idArb.chain((id) => validWithId(id)).map(({ therapyGoal: _t, ...rest }) => rest),
  idArb.chain((id) => validWithId(id)).map((m) => ({ ...m, labelColors: { background: 'red', accent: '#fff', text: '#000000' } })),
  idArb.chain((id) => validWithId(id)).map((m) => ({ ...m, labelArt: 7 })),
);

const folderSet = (min: number, max: number) =>
  fc.uniqueArray(fc.stringMatching(/^[a-z0-9-]{1,8}$/), { minLength: min, maxLength: max });

// Valid sources with distinct ids and distinct folders, shuffled order.
const validSourcesArb: fc.Arbitrary<ManifestSource[]> = fc
  .integer({ min: 0, max: 8 })
  .chain((n) =>
    fc.tuple(
      folderSet(n, n),
      fc.uniqueArray(idArb, { minLength: n, maxLength: n }),
    ),
  )
  .chain(([folders, ids]) =>
    fc.tuple(...ids.map((id) => validWithId(id))).map((datas) =>
      folders.map((folder, i) => ({ folder, data: datas[i] as unknown })),
    ),
  );

describe('Discovery properties', () => {
  // Feature: console-shell, Property 1: Discovery keeps exactly the valid manifests
  // Validates: Requirements 2.2, 2.3, 2.4
  it('Property 1: Discovery keeps exactly the valid manifests', () => {
    const mixed = fc
      .tuple(validSourcesArb, folderSet(0, 6), fc.array(invalidArb, { minLength: 6, maxLength: 6 }))
      .map(([valid, badFolders, badData]) => {
        const used = new Set(valid.map((s) => s.folder));
        const invalid: ManifestSource[] = badFolders
          .filter((f) => !used.has(f))
          .map((folder, i) => ({ folder, data: badData[i] }));
        return { valid, invalid };
      })
      .chain(({ valid, invalid }) =>
        fc.shuffledSubarray([...valid, ...invalid], { minLength: valid.length + invalid.length })
          .map((all) => ({ valid, invalid, all })),
      );

    fc.assert(
      fc.property(mixed, ({ valid, invalid, all }) => {
        const { shelf, warnings } = buildShelf(all);
        expect(shelf.map((e) => e.folder).sort()).toEqual(valid.map((s) => s.folder).sort());
        for (const e of shelf) {
          const src = valid.find((s) => s.folder === e.folder)!;
          expect(e.manifest.id).toBe((src.data as { id: string }).id);
        }
        // One warning per invalid source, naming its folder.
        expect(warnings.length).toBe(invalid.length);
        for (const s of invalid) {
          expect(warnings.filter((w) => w.startsWith(`Skipped cartridge folder "${s.folder}":`)).length).toBe(1);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  // Feature: console-shell, Property 2: Shelf order follows the manifest order, then the folder name
  // Validates: Requirements 2.6, 39.2
  it('Property 2: Shelf order follows the manifest order, then the folder name', () => {
    const rank = (s: ManifestSource): number => (s.data as { order?: number }).order ?? Number.POSITIVE_INFINITY;
    fc.assert(
      fc.property(validSourcesArb, (sources) => {
        const { shelf } = buildShelf(sources);
        const folders = shelf.map((e) => e.folder);
        const expected = [...sources]
          .sort((a, b) => (rank(a) !== rank(b) ? (rank(a) < rank(b) ? -1 : 1) : a.folder < b.folder ? -1 : a.folder > b.folder ? 1 : 0))
          .map((s) => s.folder);
        expect(folders).toEqual(expected);
        // Every numbered game comes before every game without a number.
        const firstPlain = shelf.findIndex((e) => e.manifest.order === undefined);
        if (firstPlain >= 0) expect(shelf.slice(firstPlain).every((e) => e.manifest.order === undefined)).toBe(true);
        // Input order does not change the shelf.
        const reversed = buildShelf([...sources].reverse()).shelf.map((e) => e.folder);
        expect(reversed).toEqual(folders);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  // Feature: console-shell, Property 3: Duplicate ids keep the folder-name-first manifest
  // Validates: Requirements 2.5
  it('Property 3: Duplicate ids keep the folder-name-first manifest', () => {
    const arb = fc
      .tuple(idArb, folderSet(2, 2))
      .chain(([id, [f1, f2]]) =>
        fc.tuple(validWithId(id), validWithId(id), fc.boolean()).map(([d1, d2, swap]) => ({
          id,
          f1: f1!,
          f2: f2!,
          d1,
          d2,
          swap,
        })),
      );
    fc.assert(
      fc.property(arb, ({ id, f1, f2, d1, d2, swap }) => {
        const sources: ManifestSource[] = [
          { folder: f1, data: d1 },
          { folder: f2, data: d2 },
        ];
        const input = swap ? [...sources].reverse() : sources;
        const [first, second] = f1 < f2 ? [sources[0]!, sources[1]!] : [sources[1]!, sources[0]!];
        const { shelf, warnings } = buildShelf(input);
        expect(shelf.length).toBe(1);
        expect(shelf[0]!.folder).toBe(first.folder);
        expect(shelf[0]!.manifest.id).toBe(id);
        expect(warnings.length).toBe(1);
        expect(warnings[0]).toContain(`"${second.folder}"`);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('applies the default label art only when labelArt is missing', () => {
    fc.assert(
      fc.property(validSourcesArb, (sources) => {
        const { shelf } = buildShelf(sources);
        for (const e of shelf) {
          const src = sources.find((s) => s.folder === e.folder)!.data as { labelArt?: string };
          expect(e.manifest.labelArt).toBe(src.labelArt ?? DEFAULT_LABEL_ART);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
