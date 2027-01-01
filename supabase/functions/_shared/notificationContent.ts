export interface NotificationTarget { type: string; event_id?: string | null; group_id?: string | null; source_user_id?: string | null }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function notificationPath(item: NotificationTarget): string {
  if (item.event_id && uuid.test(item.event_id)) return `/event/${item.event_id}`;
  if (item.type === 'week_ahead') return '/calendar';
  if (item.type === 'friend_request') return '/people';
  if (['friend_accepted', 'calendar_request', 'calendar_accepted'].includes(item.type) && item.source_user_id && uuid.test(item.source_user_id)) return `/person/${item.source_user_id}`;
  if (item.type === 'group_invite') return '/requests';
  if (item.group_id && uuid.test(item.group_id)) return `/people/groups/${item.group_id}`;
  return '/requests';
}
export function safePushPath(value: unknown): string {
  return typeof value === 'string' && (['/requests', '/people', '/calendar'].includes(value) || /^\/(event|person)\/[0-9a-f-]{36}$/i.test(value) || /^\/people\/groups\/[0-9a-f-]{36}$/i.test(value)) ? value : '/requests';
}
const LANGUAGE_SLOTS = ['en', 'es', 'fr', 'nl', 'de'];
/** Messages that ask for a vote open the vote itself; everything else about a plan opens the plan. */
export const VOTE_MESSAGES = ['date_poll_invite', 'vote_nudge', 'poll_closing', 'poll_closing_tomorrow'];
export interface PlanMoment { date?: string | null; end_date?: string | null; time?: string | null; end_time?: string | null }
/** "Sat 13 Mar, 19:00 – 22:00" in the reader's language; empty when the plan has no day. */
export function planWhen(plan: PlanMoment | null | undefined, language = 'en'): string {
  if (!plan?.date) return '';
  const lang = LANGUAGE_SLOTS.includes(language.slice(0, 2).toLowerCase()) ? language.slice(0, 2).toLowerCase() : 'en';
  const day = (value: string) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`)).replace(',', '');
  const days = plan.end_date && plan.end_date > plan.date ? `${day(plan.date)} – ${day(plan.end_date)}` : day(plan.date);
  const start = plan.time?.slice(0, 5);
  const end = plan.end_time?.slice(0, 5);
  return start ? `${days}, ${end ? `${start} – ${end}` : start}` : days;
}
export function buildNotification(type: string, actor = 'Someone', event = 'your event', group = 'your group', language = 'en', when = '') {
  const slot = Math.max(0, LANGUAGE_SLOTS.indexOf(language.slice(0, 2).toLowerCase()));
  // English, Spanish, French, Dutch, German.
  const messages: Record<string, [string, string, string, string, string]> = {
    invitation: [`${actor} invited you to ${event}`, `${actor} te invitó a ${event}`, `${actor} t'a invité à ${event}`, `${actor} heeft je uitgenodigd voor ${event}`, `${actor} hat dich zu ${event} eingeladen`],
    date_poll_invite: [`${actor} wants your vote on ${event}`, `${actor} quiere tu voto para ${event}`, `${actor} veut ton vote pour ${event}`, `${actor} wil jouw stem voor ${event}`, `${actor} möchte deine Stimme für ${event}`],
    vote_nudge: [`${actor} is waiting for your vote on ${event}`, `${actor} espera tu voto para ${event}`, `${actor} attend ton vote pour ${event}`, `${actor} wacht op jouw stem voor ${event}`, `${actor} wartet auf deine Stimme für ${event}`],
    poll_closing_tomorrow: [`Voting for ${event} closes tomorrow`, `La votación de ${event} cierra mañana`, `Le vote pour ${event} se termine demain`, `Het stemmen voor ${event} sluit morgen`, `Die Abstimmung für ${event} endet morgen`],
    plan_set: when
      ? [`${event} is set: ${when}. Are you going?`, `${event} ya tiene fecha: ${when}. ¿Vas?`, `${event} est fixé : ${when}. Tu viens ?`, `${event} staat vast: ${when}. Kom je?`, `${event} steht fest: ${when}. Bist du dabei?`]
      : [`${event} is set. Are you going?`, `${event} ya está decidido. ¿Vas?`, `${event} est fixé. Tu viens ?`, `${event} staat vast. Kom je?`, `${event} steht fest. Bist du dabei?`],
    comment: [`${actor} commented on ${event}`, `${actor} comentó en ${event}`, `${actor} a commenté ${event}`, `${actor} heeft gereageerd op ${event}`, `${actor} hat ${event} kommentiert`],
    mention: [`${actor} mentioned you in ${event}`, `${actor} te mencionó en ${event}`, `${actor} t'a mentionné dans ${event}`, `${actor} heeft je genoemd bij ${event}`, `${actor} hat dich bei ${event} erwähnt`],
    rsvp_confirmed: [`${actor} is going to ${event}`, `${actor} va a ${event}`, `${actor} participe à ${event}`, `${actor} komt naar ${event}`, `${actor} kommt zu ${event}`],
    rsvp_accepted: [`${actor} is going to ${event}`, `${actor} va a ${event}`, `${actor} participe à ${event}`, `${actor} komt naar ${event}`, `${actor} kommt zu ${event}`],
    rsvp_declined: [`${actor} can't make it to ${event}`, `${actor} no puede ir a ${event}`, `${actor} ne peut pas venir à ${event}`, `${actor} kan niet naar ${event} komen`, `${actor} kann nicht zu ${event} kommen`],
    rsvp_maybe: [`${actor} might come to ${event}`, `${actor} quizá vaya a ${event}`, `${actor} viendra peut-être à ${event}`, `${actor} komt misschien naar ${event}`, `${actor} kommt vielleicht zu ${event}`],
    rsvp_pending: [`${actor} updated their RSVP for ${event}`, `${actor} actualizó su respuesta para ${event}`, `${actor} a modifié sa réponse pour ${event}`, `${actor} heeft het antwoord voor ${event} gewijzigd`, `${actor} hat die Antwort für ${event} geändert`],
    friend_request: [`${actor} sent you a friend request`, `${actor} te envió una solicitud de amistad`, `${actor} t'a envoyé une demande d'ami`, `${actor} heeft je een vriendschapsverzoek gestuurd`, `${actor} hat dir eine Freundschaftsanfrage geschickt`],
    friend_accepted: [`${actor} accepted your friend request`, `${actor} aceptó tu solicitud de amistad`, `${actor} a accepté ta demande d'ami`, `${actor} heeft je vriendschapsverzoek geaccepteerd`, `${actor} hat deine Freundschaftsanfrage angenommen`],
    calendar_request: [`${actor} wants to share calendars with you 📅`, `${actor} quiere compartir calendarios contigo 📅`, `${actor} veut partager vos calendriers 📅`, `${actor} wil agenda's met je delen 📅`, `${actor} möchte Kalender mit dir teilen 📅`],
    calendar_accepted: [`You and ${actor} now share calendars 📅`, `${actor} y tú ahora compartís calendarios 📅`, `${actor} et toi partagez maintenant vos calendriers 📅`, `Jij en ${actor} delen nu jullie agenda's 📅`, `Du und ${actor} teilt jetzt eure Kalender 📅`],
    group_invite: [`${actor} invited you to ${group}`, `${actor} te invitó a ${group}`, `${actor} t'a invité dans ${group}`, `${actor} heeft je uitgenodigd voor ${group}`, `${actor} hat dich in ${group} eingeladen`],
    group_message: [`${actor} sent a message in ${group}`, `${actor} envió un mensaje en ${group}`, `${actor} a envoyé un message dans ${group}`, `${actor} heeft een bericht gestuurd in ${group}`, `${actor} hat eine Nachricht in ${group} geschickt`],
    date_confirmed: [`The date for ${event} is confirmed`, `La fecha de ${event} está confirmada`, `La date de ${event} est confirmée`, `De datum voor ${event} staat vast`, `Der Termin für ${event} steht fest`],
    time_confirmed: [`The time for ${event} is confirmed`, `La hora de ${event} está confirmada`, `L'heure de ${event} est confirmée`, `De tijd voor ${event} staat vast`, `Die Uhrzeit für ${event} steht fest`],
    what_confirmed: [`The plan for ${event} is confirmed`, `El plan de ${event} está confirmado`, `Le programme de ${event} est confirmé`, `Het plan voor ${event} staat vast`, `Der Plan für ${event} steht fest`],
    rsvp_nudge: [`${actor} is asking you to RSVP to ${event}`, `${actor} te pide confirmar tu asistencia a ${event}`, `${actor} te demande de répondre pour ${event}`, `${actor} vraagt of je naar ${event} komt`, `${actor} möchte wissen, ob du zu ${event} kommst`],
    reply_reminder: [`${event} is in 2 days. Let ${actor} know if you can make it! 💌`, `${event} es en 2 días. ¡Confirma a ${actor} si puedes ir! 💌`, `${event} est dans 2 jours. Dis à ${actor} si tu peux venir ! 💌`, `${event} is over 2 dagen. Laat ${actor} weten of je erbij bent! 💌`, `${event} ist in 2 Tagen. Sag ${actor}, ob du dabei bist! 💌`],
    event_reminder: [`${event} is today`, `${event} es hoy`, `${event}, c'est aujourd'hui`, `${event} is vandaag`, `${event} ist heute`],
    week_ahead: [`You have plans coming up this week. Don't forget!`, `Tienes planes esta semana. ¡No lo olvides!`, `Tu as des plans cette semaine. N'oublie pas !`, `Je hebt deze week plannen. Niet vergeten!`, `Du hast diese Woche Pläne. Nicht vergessen!`],
    poll_closing: [`Voting for ${event} closes today`, `La votación de ${event} cierra hoy`, `Le vote pour ${event} se termine aujourd'hui`, `Het stemmen voor ${event} sluit vandaag`, `Die Abstimmung für ${event} endet heute`],
  };
  return { title: 'C A L I', body: (messages[type] ?? ['You have a new notification', 'Tienes una nueva notificación', 'Tu as une nouvelle notification', 'Je hebt een nieuwe melding', 'Du hast eine neue Benachrichtigung'])[slot] };
}
export type PushCategory = 'push_plans' | 'push_rsvps' | 'push_comments' | 'push_group_chat' | 'push_friends';
export const PUSH_CATEGORIES: PushCategory[] = ['push_plans', 'push_rsvps', 'push_comments', 'push_group_chat', 'push_friends'];
export function pushCategory(type: string): PushCategory | null {
  if (type.startsWith('rsvp_') && type !== 'rsvp_nudge') return 'push_rsvps';
  if (['invitation', 'date_poll_invite', 'date_confirmed', 'time_confirmed', 'what_confirmed', 'rsvp_nudge', 'reply_reminder', 'event_reminder', 'week_ahead', 'poll_closing', 'poll_closing_tomorrow', 'vote_nudge', 'plan_set'].includes(type)) return 'push_plans';
  if (type === 'comment' || type === 'mention') return 'push_comments';
  if (type === 'group_message') return 'push_group_chat';
  if (['friend_request', 'friend_accepted', 'group_invite', 'calendar_request', 'calendar_accepted'].includes(type)) return 'push_friends';
  return null;
}
export type PushPrefs = Partial<Record<'push_notifications' | PushCategory, unknown>>;
/** Master toggle AND the matching category must be explicitly true; blocked senders never push. */
export function pushAllowed(prefs: PushPrefs | null | undefined, type: string, blocked: boolean) {
  const category = pushCategory(type);
  return !blocked && prefs?.push_notifications === true && !!category && prefs[category] === true;
}
/** group_message collapses per group; everything else stays unique but stacks by thread. */
export function pushGrouping(item: { id: string; type: string; event_id?: string | null; group_id?: string | null }) {
  const thread = item.event_id ? `event:${item.event_id}` : item.group_id ? `group:${item.group_id}` : 'general';
  const collapse = item.type === 'group_message' && item.group_id ? `group:${item.group_id}` : item.id;
  return { collapseId: collapse, androidTag: collapse, threadId: thread };
}