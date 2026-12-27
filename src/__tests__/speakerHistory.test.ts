/**
 * Pure logic for the speaker-history tab (src/lib/speakerHistory.ts).
 */
import {
  normalizeSearchText,
  getSpeakerDisplayName,
  isHistorySpeech,
  filterHistorySpeeches,
  filterBySearch,
  groupHistorySpeeches,
  buildHistorySections,
} from '../lib/speakerHistory';
import type { Speech } from '../types/database';

const TODAY = '2026-06-15';

function makeSpeech(overrides: Partial<Speech> = {}): Speech {
  return {
    id: 'sp-1',
    ward_id: 'w-1',
    sunday_date: '2026-06-07',
    position: 1,
    member_id: 'm-1',
    speaker_name: 'Ana Silva',
    speaker_informal_name: 'Ana',
    speaker_phone: null,
    topic_title: 'Fé em Cristo',
    topic_link: null,
    topic_collection: 'Princípios do Evangelho',
    assigned_by_role: null,
    status: 'assigned_confirmed',
    contact_phone: null,
    is_delegated: false,
    delegate_for_name: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('normalizeSearchText', () => {
  it('strips accents, case and surrounding whitespace', () => {
    expect(normalizeSearchText('  Fé em Cristo ')).toBe('fe em cristo');
    expect(normalizeSearchText('JOSÉ')).toBe('jose');
    expect(normalizeSearchText('')).toBe('');
  });
});

describe('getSpeakerDisplayName', () => {
  it('prefers the formal speaker_name snapshot', () => {
    expect(getSpeakerDisplayName(makeSpeech())).toBe('Ana Silva');
  });

  it('falls back to the informal name when the formal name is missing', () => {
    expect(
      getSpeakerDisplayName(makeSpeech({ speaker_name: null, speaker_informal_name: 'Aninha' }))
    ).toBe('Aninha');
    expect(
      getSpeakerDisplayName(makeSpeech({ speaker_name: '  ', speaker_informal_name: null }))
    ).toBe('');
  });
});

describe('isHistorySpeech / filterHistorySpeeches', () => {
  it('keeps past speeches in positions 1-3 with a speaker', () => {
    expect(isHistorySpeech(makeSpeech(), TODAY)).toBe(true);
    expect(isHistorySpeech(makeSpeech({ position: 2 }), TODAY)).toBe(true);
    expect(isHistorySpeech(makeSpeech({ position: 3 }), TODAY)).toBe(true);
  });

  it('excludes prayers (positions 0 and 4)', () => {
    expect(isHistorySpeech(makeSpeech({ position: 0 }), TODAY)).toBe(false);
    expect(isHistorySpeech(makeSpeech({ position: 4 }), TODAY)).toBe(false);
  });

  it('excludes future speeches and today itself', () => {
    expect(isHistorySpeech(makeSpeech({ sunday_date: '2026-06-15' }), TODAY)).toBe(false);
    expect(isHistorySpeech(makeSpeech({ sunday_date: '2026-06-22' }), TODAY)).toBe(false);
    expect(isHistorySpeech(makeSpeech({ sunday_date: '2026-06-14' }), TODAY)).toBe(true);
  });

  it('excludes speeches without a speaker', () => {
    expect(
      isHistorySpeech(makeSpeech({ speaker_name: null, speaker_informal_name: null }), TODAY)
    ).toBe(false);
    expect(
      isHistorySpeech(makeSpeech({ speaker_name: '   ', speaker_informal_name: null }), TODAY)
    ).toBe(false);
  });

  it('excludes not_assigned and gave_up, keeps every other past status', () => {
    expect(isHistorySpeech(makeSpeech({ status: 'not_assigned' }), TODAY)).toBe(false);
    expect(isHistorySpeech(makeSpeech({ status: 'gave_up' }), TODAY)).toBe(false);
    expect(isHistorySpeech(makeSpeech({ status: 'assigned_not_invited' }), TODAY)).toBe(true);
    expect(isHistorySpeech(makeSpeech({ status: 'assigned_invited' }), TODAY)).toBe(true);
    expect(isHistorySpeech(makeSpeech({ status: 'assigned_confirmed' }), TODAY)).toBe(true);
  });

  it('filters a mixed list down to history speeches only', () => {
    const list = [
      makeSpeech({ id: 'a', sunday_date: '2026-06-07' }),
      makeSpeech({ id: 'b', position: 0, sunday_date: '2026-06-07' }),
      makeSpeech({ id: 'c', status: 'gave_up', sunday_date: '2026-06-07' }),
      makeSpeech({ id: 'd', sunday_date: '2026-07-01' }),
    ];
    expect(filterHistorySpeeches(list, TODAY).map((s) => s.id)).toEqual(['a']);
  });
});

describe('search', () => {
  const items = [
    makeSpeech({ id: '1', speaker_name: 'José Álvarez', topic_title: 'Fé em Cristo' }),
    makeSpeech({ id: '2', speaker_name: 'Maria Souza', topic_title: 'Arrependimento' }),
    makeSpeech({ id: '3', speaker_name: 'João Pedro', topic_title: 'Oração e Jejum' }),
  ];

  it('matches by speaker name without accents or case', () => {
    expect(filterBySearch(items, 'jose alvarez').map((s) => s.id)).toEqual(['1']);
    expect(filterBySearch(items, 'JOAO').map((s) => s.id)).toEqual(['3']);
  });

  it('matches by topic title without accents', () => {
    expect(filterBySearch(items, 'fe em cristo').map((s) => s.id)).toEqual(['1']);
    expect(filterBySearch(items, 'oracao').map((s) => s.id)).toEqual(['3']);
  });

  it('matches accented query against unaccented text and vice versa', () => {
    const plain = [makeSpeech({ id: '9', speaker_name: 'Jose Silva', topic_title: 'Fe' })];
    expect(filterBySearch(plain, 'josé').map((s) => s.id)).toEqual(['9']);
    expect(filterBySearch(plain, 'fé').map((s) => s.id)).toEqual(['9']);
  });

  it('returns everything for a blank query and nothing for a miss', () => {
    expect(filterBySearch(items, '   ')).toHaveLength(3);
    expect(filterBySearch(items, 'xyz-inexistente')).toHaveLength(0);
  });
});

describe('grouping by date', () => {
  it('groups by Sunday, most recent first, speakers in position order', () => {
    const items = [
      makeSpeech({ id: 'a', sunday_date: '2026-05-31', position: 2 }),
      makeSpeech({ id: 'b', sunday_date: '2026-06-07', position: 1 }),
      makeSpeech({ id: 'c', sunday_date: '2026-06-07', position: 3 }),
      makeSpeech({ id: 'd', sunday_date: '2026-05-31', position: 1 }),
    ];
    const sections = groupHistorySpeeches(items, 'date', 'Sem coleção');
    expect(sections.map((s) => s.title)).toEqual(['2026-06-07', '2026-05-31']);
    expect(sections[0].count).toBe(2);
    expect(sections[0].items.map((s) => s.id)).toEqual(['b', 'c']);
    expect(sections[1].items.map((s) => s.id)).toEqual(['d', 'a']);
  });
});

describe('grouping by collection', () => {
  it('groups by collection with counts, newest first inside, no-collection last', () => {
    const items = [
      makeSpeech({ id: 'a', topic_collection: 'Princípios do Evangelho', sunday_date: '2026-05-03' }),
      makeSpeech({ id: 'b', topic_collection: 'Princípios do Evangelho', sunday_date: '2026-06-07' }),
      makeSpeech({ id: 'c', topic_collection: 'Conferência Geral', sunday_date: '2026-05-17' }),
      makeSpeech({ id: 'd', topic_collection: null, sunday_date: '2026-06-07' }),
      makeSpeech({ id: 'e', topic_collection: '  ', sunday_date: '2026-05-10' }),
    ];
    const sections = groupHistorySpeeches(items, 'collection', 'Sem coleção');
    expect(sections.map((s) => s.title)).toEqual([
      'Conferência Geral',
      'Princípios do Evangelho',
      'Sem coleção',
    ]);
    expect(sections[1].count).toBe(2);
    expect(sections[1].items.map((s) => s.id)).toEqual(['b', 'a']);
    expect(sections[2].count).toBe(2);
    expect(sections[2].items.map((s) => s.id)).toEqual(['d', 'e']);
  });

  it('omits the no-collection group when every speech has a collection', () => {
    const sections = groupHistorySpeeches([makeSpeech()], 'collection', 'Sem coleção');
    expect(sections.map((s) => s.title)).toEqual(['Princípios do Evangelho']);
  });
});

describe('grouping by speaker', () => {
  it('groups alphabetically by speaker with counts, newest first inside', () => {
    const items = [
      makeSpeech({ id: 'a', speaker_name: 'Maria Souza', sunday_date: '2026-05-03' }),
      makeSpeech({ id: 'b', speaker_name: 'Ana Silva', sunday_date: '2026-05-10' }),
      makeSpeech({ id: 'c', speaker_name: 'Maria Souza', sunday_date: '2026-06-07' }),
      makeSpeech({ id: 'd', speaker_name: 'José Álvarez', sunday_date: '2026-05-17' }),
    ];
    const sections = groupHistorySpeeches(items, 'speaker', 'Sem coleção');
    expect(sections.map((s) => s.title)).toEqual(['Ana Silva', 'José Álvarez', 'Maria Souza']);
    const maria = sections[2];
    expect(maria.count).toBe(2);
    expect(maria.items.map((s) => s.id)).toEqual(['c', 'a']);
  });
});

describe('buildHistorySections', () => {
  it('filters the past, applies the search, then groups', () => {
    const speeches = [
      makeSpeech({ id: 'a', speaker_name: 'Ana Silva', sunday_date: '2026-06-07' }),
      makeSpeech({ id: 'b', speaker_name: 'Ana Silva', sunday_date: '2026-07-01' }),
      makeSpeech({ id: 'c', speaker_name: 'Bruno Lima', speaker_informal_name: 'Bruno', sunday_date: '2026-06-07' }),
      makeSpeech({ id: 'd', speaker_name: 'Ana Silva', position: 0, sunday_date: '2026-06-07' }),
    ];
    const sections = buildHistorySections(speeches, {
      mode: 'speaker',
      search: 'ana',
      todayISO: TODAY,
      noCollectionLabel: 'Sem coleção',
    });
    expect(sections).toHaveLength(1);
    expect(sections[0].title).toBe('Ana Silva');
    expect(sections[0].items.map((s) => s.id)).toEqual(['a']);
  });
});
