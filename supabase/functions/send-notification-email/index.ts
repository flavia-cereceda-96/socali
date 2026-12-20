import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { buildNotification, notificationPath } from '../_shared/notificationContent.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const APP_URL = Deno.env.get('APP_URL') ?? 'https://socali.lovable.app';

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

function buildContent(type: string, sourceName: string, eventTitle?: string, commentContent?: string, groupName?: string) {
  const actor = sourceName || 'Someone';
  switch (type) {
    case 'invitation':
      return { subject: `Socali - You've been invited to an event!`, title: `${actor} invited you to ${eventTitle ?? 'an event'}`, body: `You've been invited to "${eventTitle ?? 'an event'}".` };
    case 'comment':
      return { subject: `Socali - New comment on your event`, title: `${actor} commented on ${eventTitle ?? 'an event'}`, body: commentContent ?? 'New comment on your event.' };
    case 'mention':
      return { subject: `Socali - You were mentioned`, title: `${actor} mentioned you`, body: commentContent ?? `${actor} mentioned you in a comment.` };
    case 'rsvp_accepted':
    case 'rsvp_confirmed':
    case 'rsvp_declined':
    case 'rsvp_maybe': {
      const verb = type === 'rsvp_accepted' || type === 'rsvp_confirmed' ? 'is going to' : type === 'rsvp_declined' ? "can't make it to" : 'might come to';
      return { subject: `Socali - An invitee just updated their RSVP`, title: `${actor} ${verb} ${eventTitle ?? 'your event'}`, body: `${actor} updated their RSVP for "${eventTitle ?? 'your event'}".` };
    }
    case 'friend_request':
      return { subject: `Socali - New friend request`, title: `${actor} sent you a friend request`, body: `${actor} wants to connect with you on Socali.` };
    case 'friend_accepted':
      return { subject: `Socali - Friend request accepted`, title: `${actor} accepted your friend request`, body: `You're now friends with ${actor} on Socali.` };
    case 'group_invite':
      return {
        subject: `Socali - You've been added to a group`,
        title: `${actor} added you to ${groupName ?? 'a group'}`,
        body: `${actor} added you to "${groupName ?? 'a group'}". Open Socali to accept or decline.`,
      };
    case 'group_message':
      return {
        subject: `Socali - New message in ${groupName ?? 'your group'}`,
        title: `${actor} sent a message in ${groupName ?? 'your group'}`,
        body: commentContent ?? `${actor} sent a new message in "${groupName ?? 'your group'}".`,
      };
    case 'rsvp_nudge':
      return {
        subject: `Socali - Please confirm your RSVP`,
        title: `${actor} is asking you to confirm your RSVP`,
        body: `${actor} would like you to confirm your RSVP for "${eventTitle ?? 'their event'}". Please open Socali to respond.`,
      };
    default:
      const content = buildNotification(type, actor, eventTitle, groupName);
      return { subject: `Socali - ${content.body}`, title: content.body, body: content.body };
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    if (!RESEND_API_KEY) throw new Error('RESEND_API_KEY not configured');
    const { record } = await req.json();
    if (!record?.user_id || !record?.type) {
      return new Response(JSON.stringify({ error: 'invalid payload' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // The Sunday week-ahead reminder is a phone alert and an in-app line only.
    if (record.type === 'week_ahead') {
      return new Response(JSON.stringify({ skipped: 'no email for this kind' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Recipient email
    const { data: profile } = await supabase
      .from('profiles')
      .select('email, username, email_notifications')
      .eq('user_id', record.user_id)
      .maybeSingle();

    if (!profile?.email) {
      return new Response(JSON.stringify({ skipped: 'no email' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (profile.email_notifications !== true) {
      return new Response(JSON.stringify({ skipped: 'opted_out' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (record.source_user_id) {
      const { data: blocked, error: blockError } = await supabase.from('user_blocks').select('id').eq('blocker_id', record.user_id).eq('blocked_user_id', record.source_user_id).maybeSingle();
      if (blockError || blocked) return new Response(JSON.stringify({ skipped: 'blocked_sender' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    let sourceName = '';
    if (record.source_user_id) {
      const { data: src } = await supabase.from('profiles').select('username, display_name').eq('user_id', record.source_user_id).maybeSingle();
      sourceName = src?.display_name?.trim() || src?.username || '';
    }
    let eventTitle: string | undefined;
    if (record.event_id) {
      const { data: ev } = await supabase.from('events').select('title').eq('id', record.event_id).maybeSingle();
      eventTitle = ev?.title;
    }
    let commentContent: string | undefined;
    if (record.comment_id) {
      const { data: c } = await supabase.from('event_comments').select('content').eq('id', record.comment_id).maybeSingle();
      commentContent = c?.content;
    }
    let groupName: string | undefined;
    if (record.group_id) {
      const { data: g } = await supabase.from('groups').select('name').eq('id', record.group_id).maybeSingle();
      groupName = g?.name;
    }

    const { subject, title, body } = buildContent(record.type, sourceName, eventTitle, commentContent, groupName);
    const link = `${APP_URL}${notificationPath(record)}`;

    const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,sans-serif;background:#FAFAFE;padding:24px;color:#1A1230;">
      <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:32px;border:1px solid rgba(160,130,255,0.2);">
        <h1 style="font-size:20px;margin:0 0 12px;color:#6B45F5;">${title}</h1>
        <p style="font-size:15px;line-height:1.5;margin:0 0 24px;">${body}</p>
        <a href="${link}" style="display:inline-block;background:#B8A0FF;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600;">Open Socali</a>
        <p style="font-size:12px;color:#888;margin:32px 0 0;">You received this email because you have notifications enabled on Socali.</p>
      </div></body></html>`;

    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${RESEND_API_KEY}` },
      body: JSON.stringify({
        from: 'Socali <onboarding@resend.dev>',
        to: [profile.email],
        subject,
        html,
      }),
    });
    const result = await resp.json();
    if (!resp.ok) {
      console.error('Resend error', result);
      return new Response(JSON.stringify({ error: result }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ ok: true, id: result.id }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
