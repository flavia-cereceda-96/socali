import { useState, useMemo, useEffect } from 'react';
import { useEvents } from '@/hooks/useEvents';
import { useEventGroupHints } from '@/hooks/useGroups';
import { HomeEmptyState } from '@/components/HomeEmptyState';
import { CoachMark } from '@/components/CoachMark';
import { HomeHeader } from '@/components/home/HomeHeader';
import { HomeHero } from '@/components/home/HomeHero';
import { NeedsYouCard } from '@/components/home/NeedsYouCard';
import { EmailNotificationsPrompt } from '@/components/EmailNotificationsPrompt';
import { AvatarPrompt } from '@/components/AvatarPrompt';
import { ComingUp } from '@/components/home/ComingUp';
import { MemoriesFeed } from '@/components/home/MemoriesFeed';
import { homeFeedEvents, nextPlanEvent } from '@/lib/homeFeed';
import { YourPeople } from '@/components/home/YourPeople';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';

const Index = () => {
  const { data: events = [], isLoading } = useEvents();
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id || null));
  }, []);

  // Fetch user's usage preference for personalized empty state
  const { data: profile } = useQuery({
    queryKey: ['my-profile-usage', userId],
    queryFn: async () => {
      if (!userId) return null;
      const { data } = await supabase
        .from('profiles')
        .select('usage')
        .eq('user_id', userId)
        .maybeSingle();
      return data;
    },
    enabled: !!userId,
  });

  const { upcoming: allListedEvents, memories } = useMemo(
    () => homeFeedEvents(events, userId), [events, userId],
  );
  const heroEvent = useMemo(() => nextPlanEvent(events, userId), [events, userId]);

  const upcomingEventIds = allListedEvents.map(e => e.id);
  const participantsByEvent = useMemo(() => {
    const m: Record<string, string[]> = {};
    allListedEvents.forEach(e => {
      m[e.id] = [e.created_by, ...e.participants.map(p => p.user_id)];
    });
    return m;
  }, [allListedEvents]);
  const { data: groupHints = {} } = useEventGroupHints(upcomingEventIds, participantsByEvent);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    );
  }

  const hasNoEvents = events.length === 0;

  // Viewer's top friends = people they share the most plans with
  const friendRank: Record<string, number> = {};
  events.forEach(e => {
    const ids = [e.created_by, ...e.participants.map(p => p.user_id)];
    if (!ids.includes(userId as string)) return;
    ids.forEach(id => { if (id && id !== userId) friendRank[id] = (friendRank[id] ?? 0) + 1; });
  });

  return (
    <div className="min-h-screen pb-[calc(7rem+env(safe-area-inset-bottom))]">
      <HomeHeader />
      <EmailNotificationsPrompt userId={userId} />
      <CoachMark
        id="home-fab"
        text="Tap here to create your first plan"
        anchorSelector='[data-coach="home-fab"]'
        placement="top"
      />
      <div className="mx-auto max-w-md px-4 pt-4">
        <AvatarPrompt userId={userId} />

        <HomeHero event={heroEvent} userId={userId} friendRank={friendRank} />
        <YourPeople events={events} userId={userId} />
        <NeedsYouCard events={events} userId={userId} />
        <ComingUp events={allListedEvents} userId={userId} friendRank={friendRank} groupHints={groupHints} />
        {hasNoEvents && <HomeEmptyState usage={profile?.usage} />}
        <MemoriesFeed events={memories} userId={userId} friendRank={friendRank} />
      </div>
    </div>
  );
};

export default Index;
