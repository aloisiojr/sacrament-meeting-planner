/**
 * History tab: past speeches of the ward (positions 1-3), searchable and
 * groupable by date, collection or speaker. Pure search/grouping lives in
 * src/lib/speakerHistory.ts; this screen only renders it.
 */
import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../contexts/ThemeContext';
import { SearchInput } from '../../components/SearchInput';
import { QueryErrorView } from '../../components/QueryErrorView';
import { useSpeakerHistory } from '../../hooks/useSpeakerHistory';
import {
  buildHistorySections,
  getSpeakerDisplayName,
  type SpeakerHistoryGroupMode,
  type SpeakerHistorySection,
} from '../../lib/speakerHistory';
import { formatDateHumanReadable, toISODateString } from '../../lib/dateUtils';
import { getCurrentLanguage } from '../../i18n';
import type { Speech } from '../../types/database';

const MODES: { key: SpeakerHistoryGroupMode; labelKey: string }[] = [
  { key: 'date', labelKey: 'speakerHistory.groupByDate' },
  { key: 'collection', labelKey: 'speakerHistory.groupByCollection' },
  { key: 'speaker', labelKey: 'speakerHistory.groupBySpeaker' },
];

function HistoryItem({ item }: { item: Speech }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const locale = getCurrentLanguage();
  const displayName = getSpeakerDisplayName(item);
  const topicTitle = item.topic_title?.trim() ? item.topic_title : t('speakerHistory.noTopic');
  const collection = item.topic_collection?.trim() ? item.topic_collection : t('speakerHistory.noCollection');
  const positionLabel = t(`speakerHistory.position${item.position}`);
  const hasLink = !!item.topic_link;

  const handlePress = useCallback(() => {
    if (item.topic_link) {
      void Linking.openURL(item.topic_link);
    }
  }, [item.topic_link]);

  const content = (
    <>
      <View style={[styles.positionBadge, { backgroundColor: colors.primaryContainer }]}>
        <Text style={[styles.positionText, { color: colors.primary }]}>{positionLabel}</Text>
      </View>
      <View style={styles.itemBody}>
        <View style={styles.itemTopRow}>
          <Text style={[styles.speakerName, { color: colors.text }]} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={[styles.itemDate, { color: colors.textSecondary }]}>
            {formatDateHumanReadable(item.sunday_date, locale)}
          </Text>
        </View>
        <Text style={[styles.topicTitle, { color: colors.text }]} numberOfLines={2}>
          {topicTitle}
        </Text>
        <Text style={[styles.collectionText, { color: colors.textSecondary }]} numberOfLines={1}>
          {collection}
        </Text>
      </View>
    </>
  );

  if (!hasLink) {
    return (
      <View
        testID={`speaker-history-item-${item.id}`}
        style={[styles.item, { backgroundColor: colors.card }]}
      >
        {content}
      </View>
    );
  }

  return (
    <Pressable
      testID={`speaker-history-item-${item.id}`}
      style={[styles.item, { backgroundColor: colors.card }]}
      onPress={handlePress}
      accessibilityRole="link"
      accessibilityLabel={`${displayName}, ${topicTitle}`}
    >
      {content}
    </Pressable>
  );
}

export default function HistoryScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<SpeakerHistoryGroupMode>('date');

  const { data, isLoading, error, refetch } = useSpeakerHistory();

  const todayISO = useMemo(() => toISODateString(new Date()), []);
  const noCollectionLabel = t('speakerHistory.noCollection');

  const sections = useMemo(
    () =>
      buildHistorySections(data ?? [], {
        mode,
        search,
        todayISO,
        noCollectionLabel,
      }),
    [data, mode, search, todayISO, noCollectionLabel]
  );

  const hasAnyHistory = useMemo(
    () =>
      buildHistorySections(data ?? [], {
        mode: 'date',
        search: '',
        todayISO,
        noCollectionLabel,
      }).length > 0,
    [data, todayISO, noCollectionLabel]
  );

  type ListRow =
    | { type: 'header'; section: SpeakerHistorySection }
    | { type: 'item'; speech: Speech };

  const listRows = useMemo<ListRow[]>(
    () =>
      sections.flatMap((section) => [
        { type: 'header' as const, section },
        ...section.items.map((speech) => ({ type: 'item' as const, speech })),
      ]),
    [sections]
  );

  const renderRow = useCallback(
    ({ item }: { item: ListRow }) => {
      if (item.type === 'header') {
        const section = item.section;
        const headerTitle =
          mode === 'date'
            ? formatDateHumanReadable(section.title, getCurrentLanguage())
            : section.title;
        return (
          <View
            testID={`speaker-history-section-${section.key}`}
            style={[styles.sectionHeader, { backgroundColor: colors.background }]}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]} numberOfLines={1}>
              {headerTitle}
            </Text>
            <Text style={[styles.sectionCount, { color: colors.textSecondary }]}>
              {t('speakerHistory.speechCount', { count: section.count })}
            </Text>
          </View>
        );
      }
      return <HistoryItem item={item.speech} />;
    },
    [colors, mode, t]
  );

  const rowKeyExtractor = useCallback(
    (row: ListRow) => (row.type === 'header' ? row.section.key : row.speech.id),
    []
  );

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>{t('speakerHistory.title')}</Text>
      </View>

      <View style={styles.searchContainer}>
        <SearchInput
          value={search}
          onChangeText={setSearch}
          placeholder={t('speakerHistory.searchPlaceholder')}
          accessibilityLabel={t('speakerHistory.searchPlaceholder')}
          testID="speaker-history-search"
        />
      </View>

      <View
        style={[styles.segmentedControl, { backgroundColor: colors.surfaceVariant }]}
        accessibilityRole="tablist"
      >
        {MODES.map((m) => {
          const isActive = m.key === mode;
          return (
            <Pressable
              key={m.key}
              testID={`speaker-history-mode-${m.key}`}
              style={[styles.segmentedTab, isActive && { backgroundColor: colors.card }]}
              onPress={() => setMode(m.key)}
              accessibilityRole="button"
              accessibilityLabel={t(m.labelKey)}
              accessibilityState={{ selected: isActive }}
            >
              <Text
                style={[
                  styles.segmentedTabText,
                  { color: isActive ? colors.primary : colors.textSecondary },
                  isActive && { fontWeight: '600' },
                ]}
                numberOfLines={1}
              >
                {t(m.labelKey)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {isLoading && (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      )}

      {!isLoading && error && (
        <QueryErrorView error={error} onRetry={() => void refetch()} testID="speaker-history-error" />
      )}

      {!isLoading && !error && !hasAnyHistory && (
        <View style={styles.centered} testID="speaker-history-empty">
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            {t('speakerHistory.empty')}
          </Text>
        </View>
      )}

      {!isLoading && !error && hasAnyHistory && sections.length === 0 && (
        <View style={styles.centered} testID="speaker-history-empty-search">
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            {t('speakerHistory.emptySearch')}
          </Text>
        </View>
      )}

      {!isLoading && !error && sections.length > 0 && (
        <FlatList
          testID="speaker-history-list"
          data={listRows}
          renderItem={renderRow}
          keyExtractor={rowKeyExtractor}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  title: { fontSize: 22, fontWeight: '700' },
  searchContainer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8 },
  segmentedControl: {
    flexDirection: 'row',
    borderRadius: 8,
    padding: 2,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  segmentedTab: { flex: 1, paddingVertical: 8, borderRadius: 6, alignItems: 'center' },
  segmentedTabText: { fontSize: 13 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  emptyText: { fontSize: 16, textAlign: 'center' },
  listContent: { paddingHorizontal: 16, paddingBottom: 24 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', flex: 1 },
  sectionCount: { fontSize: 13 },
  item: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    gap: 10,
  },
  positionBadge: {
    width: 36,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  positionText: { fontSize: 13, fontWeight: '700' },
  itemBody: { flex: 1 },
  itemTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  speakerName: { fontSize: 15, fontWeight: '600', flex: 1 },
  itemDate: { fontSize: 12 },
  topicTitle: { fontSize: 14, marginTop: 2 },
  collectionText: { fontSize: 13, marginTop: 2 },
});
