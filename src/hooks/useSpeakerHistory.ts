/**
 * Fetch every past speech of the ward for the speaker-history tab.
 * Follows the useSpeeches / react-query pattern: same `speeches` key root (so the
 * persisted offline cache covers it), ward-scoped query, all rows in one fetch.
 * Pagination reuses fetchAllPages so a long history is never silently truncated
 * at PostgREST's 1000-row cap.
 */
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { fetchAllPages } from '../lib/fetchAllPages';
import { toISODateString } from '../lib/dateUtils';
import type { Speech } from '../types/database';

export const speakerHistoryKeys = {
  all: ['speeches'] as const,
  history: (wardId: string) => ['speeches', 'history', wardId] as const,
};

export function useSpeakerHistory() {
  const { wardId } = useAuth();
  const today = toISODateString(new Date());

  return useQuery({
    queryKey: speakerHistoryKeys.history(wardId),
    queryFn: async (): Promise<Speech[]> => {
      return fetchAllPages<Speech>(async (from, to) => {
        const { data, error } = await supabase
          .from('speeches')
          .select(
            'id, ward_id, sunday_date, position, member_id, speaker_name, speaker_informal_name, speaker_phone, topic_title, topic_link, topic_collection, assigned_by_role, status, contact_phone, is_delegated, delegate_for_name, created_at, updated_at'
          )
          .eq('ward_id', wardId)
          .lt('sunday_date', today)
          .in('position', [1, 2, 3])
          .not('speaker_name', 'is', null)
          .neq('status', 'not_assigned')
          .neq('status', 'gave_up')
          .order('sunday_date', { ascending: false })
          .order('position', { ascending: true })
          .range(from, to);

        if (error) throw error;
        return (data ?? []) as Speech[];
      });
    },
    enabled: !!wardId,
  });
}
