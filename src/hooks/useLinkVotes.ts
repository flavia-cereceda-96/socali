import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * How many votes each poll option got from people who answered the plan's link by name. Numbers only: who they
 * are is in "Who's in" on the phone app.
 */
export function useLinkVotes(eventId: string) {
  const { data } = useQuery({
    queryKey: ['link-votes', eventId],
    queryFn: async () => {
      const { data: rows } = await supabase.rpc('plan_link_guest_votes', { _event_id: eventId });
      return Object.fromEntries((rows ?? []).map(row => [`${row.kind}:${row.option_id}`, row.votes]));
    },
  });
  return (kind: 'date' | 'time' | 'what', optionId: string): number => data?.[`${kind}:${optionId}`] ?? 0;
}

/** "3 yeses", with the part that came through the link called out when there is one. */
export function yesLabel(members: number, byLink: number): string {
  const total = members + byLink;
  return `${total} ${total === 1 ? 'yes' : 'yeses'}${byLink > 0 ? ` (${byLink} by link)` : ''}`;
}
