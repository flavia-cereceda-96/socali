import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { buildNotification, notificationPath, planWhen, pushAllowed, pushGrouping, VOTE_MESSAGES } from '../_shared/notificationContent.ts';
import { apnsJwt, isApnsToken, sendApns } from '../_shared/apns.ts';
const schema = z.object({ dispatchId: z.string().uuid() }).strict();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL'); const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const gatewayKey = Deno.env.get('LOVABLE_API_KEY'); const connectionKey = Deno.env.get('FIREBASE_MESSAGING_API_KEY');
  // iPhones on the phone app are reached through Apple directly; Firebase serves every other device.
  const apnsKey = Deno.env.get('APNS_KEY_P8'); const apnsKeyId = Deno.env.get('APNS_KEY_ID'); const apnsTeamId = Deno.env.get('APNS_TEAM_ID') ?? 'P899A6H676'; // the Apple team's public ID
  const apnsTopic = Deno.env.get('APNS_TOPIC') ?? 'com.socialcali.mobile';
  if (!url || !service) return json({ error: 'Push delivery is not configured' }, 503);
  const admin = createClient(url, service);
  let claimedId: string | undefined;
  let sent: string[] = [];
  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return json({ error: 'Invalid dispatch' }, 400);
    // The random dispatch UUID is a one-use server capability. Outbox has no client grants/policies.
    // Callers cannot choose a recipient, token, notification text or path; all come from persisted state.
    const { data: claims, error: claimError } = await admin.rpc('claim_push_delivery', { _id: parsed.data.dispatchId });
    if (claimError) throw claimError;
    const claim = claims?.[0];
    if (!claim) return json({ skipped: 'not_pending' });
    claimedId = claim.id; sent = claim.sent_token_ids ?? [];
    const { data: item, error: itemError } = await admin.from('activity_feed').select('*').eq('id', claim.activity_id).single();
    if (itemError || !item) throw new Error('Activity unavailable');
    const { data: profile, error: profileError } = await admin.from('profiles').select('push_notifications,push_plans,push_rsvps,push_comments,push_group_chat,push_friends,preferred_language').eq('user_id', item.user_id).single();
    if (profileError) throw profileError;
    const { data: blocks, error: blockError } = item.source_user_id ? await admin.from('user_blocks').select('id').eq('blocker_id', item.user_id).eq('blocked_user_id', item.source_user_id) : { data: [], error: null };
    if (blockError) throw blockError;
    if (!pushAllowed(profile, item.type, !!blocks?.length)) {
      await admin.from('push_outbox').update({ status: 'skipped', last_error: null }).eq('id', claim.id);
      return json({ skipped: 'preference_or_block' });
    }
    const { data: tokens, error: tokenError } = await admin.from('user_push_tokens').select('id,token,platform').eq('user_id', item.user_id);
    if (tokenError) throw tokenError;
    const actorProfile = item.source_user_id ? (await admin.from("profiles").select("username, display_name").eq("user_id", item.source_user_id).maybeSingle()).data : null;
    const actor = actorProfile ? (actorProfile.display_name?.trim() || actorProfile.username) : undefined;
    const plan = item.event_id ? (await admin.from('events').select('title, date, end_date, time, end_time').eq('id', item.event_id).maybeSingle()).data : null;
    const event = plan?.title;
    const group = item.group_id ? (await admin.from('groups').select('name').eq('id', item.group_id).maybeSingle()).data?.name : undefined;
    const notification = buildNotification(item.type, actor, event, group, profile?.preferred_language, item.type === 'plan_set' ? planWhen(plan, profile?.preferred_language ?? 'en') : '');
    // A message that asks for a vote opens the vote; older app versions ignore the extra field and open the plan.
    const extra = VOTE_MESSAGES.includes(item.type) ? { open: 'vote' } : {};
    const grouping = pushGrouping(item);
    // Phones reached through Apple go first, so a device Firebase refuses never keeps the alert from them.
    const devices = [...(tokens ?? [])].sort((a, b) => Number(isApnsToken(b.token)) - Number(isApnsToken(a.token)));
    for (const device of devices) {
      if (sent.includes(device.id)) continue;
      const viaApple = isApnsToken(device.token);
      if (viaApple ? !(apnsKey && apnsKeyId && apnsTeamId) : !(gatewayKey && connectionKey)) {
        // Wait for the missing key rather than drop the alert: the hourly retry sends it once the key is there.
        await admin.from('push_outbox').update({ status: 'failed', sent_token_ids: sent, attempts: claim.attempts, retry_at: new Date(Date.now() + 3600000).toISOString(), last_error: viaApple ? 'Apple push key is not configured' : 'Firebase is not configured' }).eq('id', claim.id);
        return json({ error: 'Push delivery is not configured' }, 503);
      }
      if (viaApple) {
        const result = await sendApns({ token: device.token, jwt: await apnsJwt(apnsKey!, apnsKeyId!, apnsTeamId!), topic: apnsTopic, title: notification.title, body: notification.body,
          threadId: grouping.threadId, collapseId: grouping.collapseId, data: { path: notificationPath(item), activityId: item.id, recipientId: item.user_id, ...extra } });
        if (result.gone) { await admin.from('user_push_tokens').delete().eq('id', device.id); sent.push(device.id); continue; }
        if (!result.ok) {
          // The reason is Apple's own short code and never carries the device token.
          const safeError = `Apple ${result.status} ${result.reason}`.slice(0, 500);
          console.error(`APNs send failed for outbox ${claim.id}: ${safeError}`);
          await admin.from('push_outbox').update({ status: 'failed', sent_token_ids: sent, attempts: result.status === 429 || result.status >= 500 ? claim.attempts : 6, retry_at: new Date(Date.now() + 3600000).toISOString(), last_error: safeError }).eq('id', claim.id);
          return json({ error: 'Apple delivery failed', status: result.status }, 502);
        }
        sent.push(device.id);
        const { error: saveError } = await admin.from('push_outbox').update({ sent_token_ids: sent }).eq('id', claim.id);
        if (saveError) throw saveError;
        continue;
      }
      const response = await fetch('https://connector-gateway.lovable.dev/firebase_messaging/v1/projects/_/messages:send', {
        method: 'POST', headers: { Authorization: `Bearer ${gatewayKey}`, 'X-Connection-Api-Key': connectionKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: { token: device.token, notification,
          data: { path: notificationPath(item), activityId: item.id, recipientId: item.user_id, ...extra },
          apns: { headers: { 'apns-push-type': 'alert', 'apns-priority': '10', 'apns-collapse-id': grouping.collapseId }, payload: { aps: { sound: 'default', 'thread-id': grouping.threadId } } },
          android: { notification: { tag: grouping.androidTag }, ttl: '86400s' },
        } }),
      });
      if (!response.ok) {
        const details = await response.text();
        // Never log device tokens, which can be repeated in provider error messages.
        if ((response.status === 404 && details.includes('UNREGISTERED')) || (response.status === 400 && details.includes('registration token'))) {
          await admin.from('user_push_tokens').delete().eq('id', device.id);
          sent.push(device.id); continue;
        }
        let fcmCode = 'UNKNOWN'; let fcmMessage = details.slice(0, 300);
        try {
          const parsed = JSON.parse(details);
          const err = parsed?.error ?? {};
          const fcmDetail = Array.isArray(err.details) ? err.details.find((d: { errorCode?: string }) => d?.errorCode) : undefined;
          fcmCode = fcmDetail?.errorCode ?? err.status ?? parsed?.type ?? 'UNKNOWN';
          fcmMessage = String(err.message ?? parsed?.message ?? fcmMessage);
        } catch { /* non-JSON body */ }
        const safeError = `${response.status} ${fcmCode}: ${fcmMessage.split(device.token).join('[token]')}`.slice(0, 500);
        console.error(`FCM send failed for outbox ${claim.id}: ${safeError}`);
        await admin.from('push_outbox').update({ status: 'failed', sent_token_ids: sent, attempts: response.status === 429 || response.status >= 500 ? claim.attempts : 6, retry_at: new Date(Date.now() + 3600000).toISOString(), last_error: safeError }).eq('id', claim.id);
        return json({ error: 'Firebase delivery failed', status: response.status }, response.status);
      }
      sent.push(device.id);
      const { error: saveError } = await admin.from('push_outbox').update({ sent_token_ids: sent }).eq('id', claim.id);
      if (saveError) throw saveError;
    }
    await admin.from('push_outbox').update({ status: tokens?.length ? 'sent' : 'skipped', sent_token_ids: sent, last_error: null }).eq('id', claim.id);
    return json({ ok: true });
  } catch {
    if (claimedId) await admin.from('push_outbox').update({ status: 'failed', sent_token_ids: sent, retry_at: new Date(Date.now() + 3600000).toISOString(), last_error: 'Delivery interrupted' }).eq('id', claimedId);
    return json({ error: 'Push delivery failed' }, 500);
  }
});