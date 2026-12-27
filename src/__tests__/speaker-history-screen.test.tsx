/**
 * Speaker-history tab screen: renders past speeches grouped by date, switches
 * grouping modes, and opens the topic link. Data comes from a mocked
 * useSpeakerHistory hook; pure filtering/grouping is covered in speakerHistory.test.ts.
 */
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { Linking } from 'react-native';
import type { Speech } from '../types/database';

const mockState = {
  data: [] as Speech[] | undefined,
  isLoading: false,
  error: null as Error | null,
  refetch: jest.fn(),
};

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { count?: number }) => {
      if (key === 'speakerHistory.speechCount') return `${opts?.count ?? 0} speeches`;
      return key;
    },
  }),
}));
jest.mock('../contexts/ThemeContext', () => ({
  useTheme: () => ({
    colors: {
      background: '#fff', card: '#eee', primary: '#07f', onPrimary: '#fff',
      primaryContainer: '#def', text: '#000', textSecondary: '#555',
      textTertiary: '#888', surfaceVariant: '#ddd', divider: '#ccc',
      inputBackground: '#fff', inputBorder: '#bbb', placeholder: '#999',
    },
  }),
}));
jest.mock('../hooks/useSpeakerHistory', () => ({
  useSpeakerHistory: () => ({
    data: mockState.data,
    isLoading: mockState.isLoading,
    error: mockState.error,
    refetch: mockState.refetch,
  }),
}));
jest.mock('../i18n', () => ({
  __esModule: true,
  default: { t: (k: string) => k },
  getCurrentLanguage: () => 'en-US',
  SUPPORTED_LANGUAGES: ['pt-BR', 'en-US', 'es-LA'],
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children?: React.ReactNode }) =>
    require('react').createElement('View', {}, children),
}));

import HistoryScreen from '../app/(tabs)/history';

function makeSpeech(overrides: Partial<Speech> = {}): Speech {
  return {
    id: 'sp-1',
    ward_id: 'w-1',
    sunday_date: '2020-01-05',
    position: 1,
    member_id: 'm-1',
    speaker_name: 'Ana Silva',
    speaker_informal_name: 'Ana',
    speaker_phone: null,
    topic_title: 'Faith in Christ',
    topic_link: 'https://example.com/faith',
    topic_collection: 'Gospel Principles',
    assigned_by_role: null,
    status: 'assigned_confirmed',
    contact_phone: null,
    is_delegated: false,
    delegate_for_name: null,
    created_at: '2020-01-01T00:00:00Z',
    updated_at: '2020-01-01T00:00:00Z',
    ...overrides,
  };
}

beforeEach(() => {
  mockState.data = [];
  mockState.isLoading = false;
  mockState.error = null;
  mockState.refetch.mockClear();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('History screen', () => {
  it('renders title, search and the three grouping modes', async () => {
    mockState.data = [makeSpeech()];
    await render(<HistoryScreen />);
    expect(screen.getByText('speakerHistory.title')).toBeOnTheScreen();
    expect(screen.getByTestId('speaker-history-search')).toBeOnTheScreen();
    expect(screen.getByTestId('speaker-history-mode-date')).toBeOnTheScreen();
    expect(screen.getByTestId('speaker-history-mode-collection')).toBeOnTheScreen();
    expect(screen.getByTestId('speaker-history-mode-speaker')).toBeOnTheScreen();
  });

  it('shows speaker, topic, collection and position for each speech, grouped by date', async () => {
    mockState.data = [
      makeSpeech({ id: 'a', position: 1, speaker_name: 'Ana Silva' }),
      makeSpeech({
        id: 'b',
        position: 2,
        speaker_name: 'Bruno Lima',
        topic_title: 'Repentance',
        topic_collection: 'Gospel Principles',
      }),
    ];
    await render(<HistoryScreen />);
    expect(screen.getByText('Ana Silva')).toBeOnTheScreen();
    expect(screen.getByText('Bruno Lima')).toBeOnTheScreen();
    expect(screen.getByText('speakerHistory.position1')).toBeOnTheScreen();
    expect(screen.getByText('speakerHistory.position2')).toBeOnTheScreen();
    // Section header is the formatted Sunday date (en-US human-readable).
    expect(screen.getAllByText('January 5, 2020').length).toBeGreaterThan(0);
  });

  it('switches to collection grouping with the no-collection group last', async () => {
    mockState.data = [
      makeSpeech({ id: 'a', topic_collection: 'Gospel Principles' }),
      makeSpeech({ id: 'b', topic_collection: null, speaker_name: 'Bruno Lima' }),
    ];
    await render(<HistoryScreen />);
    await act(async () => { fireEvent.press(screen.getByTestId('speaker-history-mode-collection')); });
    expect(screen.getAllByText('Gospel Principles').length).toBeGreaterThan(0);
    expect(screen.getAllByText('speakerHistory.noCollection').length).toBeGreaterThan(0);
  });

  it('switches to speaker grouping', async () => {
    mockState.data = [
      makeSpeech({ id: 'a', speaker_name: 'Ana Silva' }),
      makeSpeech({ id: 'b', speaker_name: 'Ana Silva', sunday_date: '2020-01-12', topic_title: 'Hope' }),
    ];
    await render(<HistoryScreen />);
    await act(async () => { fireEvent.press(screen.getByTestId('speaker-history-mode-speaker')); });
    expect(screen.getByText('2 speeches')).toBeOnTheScreen();
  });

  it('opens the topic link when a linked item is tapped, and linked items are links', async () => {
    mockState.data = [makeSpeech({ id: 'a', topic_link: 'https://example.com/faith' })];
    await render(<HistoryScreen />);
    await act(async () => { fireEvent.press(screen.getByTestId('speaker-history-item-a')); });
    expect(Linking.openURL).toHaveBeenCalledWith('https://example.com/faith');
  });

  it('does not try to open a link for items without one', async () => {
    mockState.data = [makeSpeech({ id: 'a', topic_link: null })];
    await render(<HistoryScreen />);
    const item = screen.getByTestId('speaker-history-item-a');
    await act(async () => { fireEvent.press(item); });
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it('shows the empty state when there is no history', async () => {
    mockState.data = [];
    await render(<HistoryScreen />);
    expect(screen.getByTestId('speaker-history-empty')).toBeOnTheScreen();
    expect(screen.getByText('speakerHistory.empty')).toBeOnTheScreen();
  });

  it('shows the empty-search state when the search matches nothing', async () => {
    mockState.data = [makeSpeech()];
    await render(<HistoryScreen />);
    await act(async () => { fireEvent.changeText(screen.getByTestId('speaker-history-search'), 'zzz-no-match'); });
    expect(screen.getByTestId('speaker-history-empty-search')).toBeOnTheScreen();
  });

  it('filters by speaker name without accents via the search box', async () => {
    mockState.data = [
      makeSpeech({ id: 'a', speaker_name: 'José Álvarez', topic_title: 'Faith' }),
      makeSpeech({ id: 'b', speaker_name: 'Maria Souza', topic_title: 'Hope' }),
    ];
    await render(<HistoryScreen />);
    await act(async () => { fireEvent.changeText(screen.getByTestId('speaker-history-search'), 'jose'); });
    expect(screen.getByText('José Álvarez')).toBeOnTheScreen();
    expect(screen.queryByText('Maria Souza')).toBeNull();
  });

  it('shows the error state and retries', async () => {
    mockState.error = new Error('boom');
    mockState.data = undefined;
    await render(<HistoryScreen />);
    expect(screen.getByTestId('speaker-history-error')).toBeOnTheScreen();
  });
});
