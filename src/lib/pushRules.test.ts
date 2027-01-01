import { describe, expect, it } from 'vitest';
import { notificationPath, safePushPath, pushAllowed, buildNotification, pushGrouping } from '../../supabase/functions/_shared/notificationContent';
describe('native push rules', () => {
  const id = '11111111-2222-4333-8444-555555555555';
  const all = { push_notifications: true, push_plans: true, push_rsvps: true, push_comments: true, push_group_chat: true, push_friends: true };
  it('requires explicit push opt-in', () => { expect(pushAllowed(null, 'invitation', false)).toBe(false); expect(pushAllowed({ ...all, push_notifications: false }, 'invitation', false)).toBe(false); expect(pushAllowed(all, 'invitation', false)).toBe(true); });
  it('suppresses blocked senders', () => expect(pushAllowed(all, 'invitation', true)).toBe(false));
  it('plans category covers invites, nudges, reminders and poll closing', () => { for (const t of ['invitation', 'date_poll_invite', 'date_confirmed', 'time_confirmed', 'what_confirmed', 'rsvp_nudge', 'reply_reminder', 'event_reminder', 'week_ahead', 'poll_closing']) { expect(pushAllowed({ ...all, push_plans: false }, t, false)).toBe(false); expect(pushAllowed(all, t, false)).toBe(true); } });
  it('rsvps category covers rsvp replies', () => { expect(pushAllowed({ ...all, push_rsvps: false }, 'rsvp_declined', false)).toBe(false); expect(pushAllowed({ ...all, push_rsvps: false }, 'rsvp_nudge', false)).toBe(true); });
  it('comments category covers comments and mentions', () => { expect(pushAllowed({ ...all, push_comments: false }, 'mention', false)).toBe(false); expect(pushAllowed({ ...all, push_comments: false }, 'comment', false)).toBe(false); });
  it('group chat category gates group messages', () => expect(pushAllowed({ ...all, push_group_chat: false }, 'group_message', false)).toBe(false));
  it('friends category covers friend and group invites', () => { for (const t of ['friend_request', 'friend_accepted', 'group_invite']) expect(pushAllowed({ ...all, push_friends: false }, t, false)).toBe(false); });
  it('group messages collapse per group', () => expect(pushGrouping({ id: 'a', type: 'group_message', group_id: id })).toEqual({ collapseId: `group:${id}`, androidTag: `group:${id}`, threadId: `group:${id}` }));
  it('other notifications stay unique but thread by event', () => expect(pushGrouping({ id: 'a', type: 'comment', event_id: id })).toEqual({ collapseId: 'a', androidTag: 'a', threadId: `event:${id}` }));
  it('falls back to the general thread', () => expect(pushGrouping({ id: 'a', type: 'friend_request' }).threadId).toBe('general'));
  it('opens the relevant event', () => expect(notificationPath({ type: 'date_confirmed', event_id: id })).toBe(`/event/${id}`));
  it('opens group invitations where they can be accepted', () => expect(notificationPath({ type: 'group_invite', group_id: id })).toBe('/requests'));
  it('opens group messages in the group', () => expect(notificationPath({ type: 'group_message', group_id: id })).toBe(`/people/groups/${id}`));
  it('opens friend requests in Friends', () => expect(notificationPath({ type: 'friend_request' })).toBe('/people'));
  it('rejects external and unrecognized push targets', () => { expect(safePushPath('https://example.com')).toBe('/requests'); expect(safePushPath('//example.com')).toBe('/requests'); expect(safePushPath('/settings')).toBe('/requests'); });
  it('the Sunday week-ahead reminder says not to forget and opens the calendar', () => {
    expect(buildNotification('week_ahead').body).toBe("You have plans coming up this week. Don't forget!");
    expect(buildNotification('week_ahead', '', '', '', 'es').body).toBe('Tienes planes esta semana. ¡No lo olvides!');
    expect(notificationPath({ type: 'week_ahead' })).toBe('/calendar');
    expect(safePushPath('/calendar')).toBe('/calendar');
  });
  it('the reminder two days before names the plan and the organizer, and opens the plan', () => {
    expect(buildNotification('reply_reminder', 'Ana', 'Brunch').body).toBe('Brunch is in 2 days. Let Ana know if you can make it! 💌');
    expect(buildNotification('reply_reminder', 'Ana', 'Brunch', '', 'es').body).toBe('Brunch es en 2 días. ¡Confirma a Ana si puedes ir! 💌');
    expect(buildNotification('reply_reminder', 'Ana', 'Brunch', '', 'fr').body).toBe('Brunch est dans 2 jours. Dis à Ana si tu peux venir ! 💌');
    expect(notificationPath({ type: 'reply_reminder', event_id: id })).toBe(`/event/${id}`);
  });
  it('supports Spanish notifications', () => expect(buildNotification('event_reminder', '', 'Cena', '', 'es').body).toBe('Cena es hoy'));
  it('supports French notifications', () => expect(buildNotification('invitation', 'Maya', 'Dîner', '', 'fr').body).toBe("Maya t'a invité à Dîner"));
  it('falls back to English for other languages', () => expect(buildNotification('event_reminder', '', 'Dinner', '', 'pt').body).toBe('Dinner is today'));
  it('alerts arrive in Dutch and German for accounts set to them', () => {
    expect(buildNotification('event_reminder', '', 'Brunch', '', 'nl').body).toBe('Brunch is vandaag');
    expect(buildNotification('event_reminder', '', 'Brunch', '', 'de').body).toBe('Brunch ist heute');
    expect(buildNotification('invitation', 'Ana', 'Brunch', '', 'de').body).toBe('Ana hat dich zu Brunch eingeladen');
    expect(buildNotification('event_reminder', '', 'Brunch', '', 'pt').body).toBe('Brunch is today');
  });
  it('a request to share calendars alerts the friend and opens the profile of who asked', () => {
    expect(buildNotification('calendar_request', 'Ana').body).toBe('Ana wants to share calendars with you 📅');
    expect(notificationPath({ type: 'calendar_request', source_user_id: id })).toBe(`/person/${id}`);
    expect(notificationPath({ type: 'calendar_accepted', source_user_id: id })).toBe(`/person/${id}`);
    expect(pushAllowed(all, 'calendar_request', false)).toBe(true);
    expect(pushAllowed({ ...all, push_friends: false }, 'calendar_request', false)).toBe(false);
  });
});import { planWhen, VOTE_MESSAGES } from '../../supabase/functions/_shared/notificationContent';
describe('poll notifications', () => {
  const id = '11111111-2222-4333-8444-555555555555';
  const all = { push_notifications: true, push_plans: true, push_rsvps: true, push_comments: true, push_group_chat: true, push_friends: true };
  it('an invitation to a plan with an open poll asks for a vote', () => {
    expect(buildNotification('date_poll_invite', 'Maya', "Bea's birthday").body).toBe("Maya wants your vote on Bea's birthday");
  });
  it('a nudge while voting asks for the vote', () => {
    expect(buildNotification('vote_nudge', 'Maya', 'Brunch').body).toBe('Maya is waiting for your vote on Brunch');
    expect(buildNotification('vote_nudge', 'Maya', 'Brunch', '', 'nl').body).toBe('Maya wacht op jouw stem voor Brunch');
  });
  it('reminders say tomorrow the day before and today on the closing day', () => {
    expect(buildNotification('poll_closing_tomorrow', '', 'Brunch').body).toBe('Voting for Brunch closes tomorrow');
    expect(buildNotification('poll_closing', '', 'Brunch').body).toBe('Voting for Brunch closes today');
  });
  it('a set plan names the day and time and asks if you are going', () => {
    const when = planWhen({ date: '2027-03-13', time: '19:00:00', end_time: '22:00:00' }, 'en');
    expect(when).toBe('Sat 13 Mar, 19:00 – 22:00');
    expect(buildNotification('plan_set', 'Maya', 'Brunch', '', 'en', when).body).toBe('Brunch is set: Sat 13 Mar, 19:00 – 22:00. Are you going?');
    expect(buildNotification('plan_set', 'Maya', 'Brunch').body).toBe('Brunch is set. Are you going?');
    expect(planWhen({ date: null })).toBe('');
  });
  it('the new messages are plan alerts, and voting messages are marked to open the vote', () => {
    for (const t of ['vote_nudge', 'poll_closing_tomorrow', 'plan_set']) {
      expect(pushAllowed(all, t, false)).toBe(true);
      expect(pushAllowed({ ...all, push_plans: false }, t, false)).toBe(false);
    }
    expect(VOTE_MESSAGES).toContain('vote_nudge');
    expect(VOTE_MESSAGES).not.toContain('plan_set');
    expect(notificationPath({ type: 'plan_set', event_id: id })).toBe(`/event/${id}`);
  });
});
