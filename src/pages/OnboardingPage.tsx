import { useState, useRef, useEffect } from 'react';
import { suggestVibe } from '@/lib/suggestVibe.functions';
import { personName } from '@/lib/personName';
import CalMascot from '@/components/CalMascot';
import calendarInviteImg from '@/assets/calendar-invite-flat.jpg';
import { useNavigate, useSearchParams, Link } from '@/lib/router-compat';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Camera, Eye, EyeOff, Check, X, Loader2, Sparkles, Search, UserPlus, Copy, Share2, Trash2 } from 'lucide-react';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { UsageTile } from '@/components/onboarding/UsageTile';
import { PasswordStrength } from '@/components/onboarding/PasswordStrength';
import { useTranslation } from 'react-i18next';
import { isSupportedLang } from '@/hooks/useLanguagePreference';
import { UserAvatar } from '@/components/UserAvatar';
import { LegalLinks } from '@/components/LegalLinks';
import { authOrigin, publicAppUrl } from '@/lib/appUrl';
import { shareAppLink } from '@/lib/nativeLinks';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const usageOptions = [
  { value: 'spouse', label: 'With my partner', emoji: '💑', description: 'Coordinate dates & plans together' },
  { value: 'friends', label: 'With friends', emoji: '👯', description: 'Organise group hangs & events' },
  { value: 'own', label: 'My own plans', emoji: '📋', description: 'Keep your schedule personal' },
];

type UsernameStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

type FormErrors = Partial<Record<'username' | 'email' | 'password' | 'usage' | 'bio' | 'avatar', string>>;

const OnboardingPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { i18n } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>('idle');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [usage, setUsage] = useState<string[]>([]);
  const [bio, setBio] = useState('');
  const [suggestingBio, setSuggestingBio] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(false);

  // OTP verification state
  const [step, setStep] = useState<'form' | 'otp' | 'friends'>('form');
  const [otp, setOtp] = useState('');
  const [verifying, setVerifying] = useState(false);

  // Friends step state
  const [authedUserId, setAuthedUserId] = useState<string | null>(null);
  const [friendSearch, setFriendSearch] = useState('');
  const [friendResults, setFriendResults] = useState<Array<{ user_id: string; username: string | null; avatar_url: string | null; bio?: string | null }>>([]);
  const [searching, setSearching] = useState(false);
  const [addedFriends, setAddedFriends] = useState<Array<{ user_id: string; username: string | null; avatar_url: string | null }>>([]);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [skipDialogOpen, setSkipDialogOpen] = useState(false);

  // Referral: capture ?ref=<userId> from URL on mount
  const referrerId = searchParams.get('ref');

  // Real-time username availability check (debounced)
  useEffect(() => {
    const trimmed = username.trim();
    if (!trimmed) {
      setUsernameStatus('idle');
      return;
    }
    if (trimmed.length < 2 || /[^a-z0-9_-]/.test(trimmed)) {
      setUsernameStatus('invalid');
      return;
    }
    setUsernameStatus('checking');
    const timer = setTimeout(async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('username')
        .eq('username', trimmed)
        .maybeSingle();
      if (error) {
        setUsernameStatus('idle');
        return;
      }
      setUsernameStatus(data ? 'taken' : 'available');
    }, 400);
    return () => clearTimeout(timer);
  }, [username]);

  const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleSuggestVibe = async () => {
    if (!usage.length) {
      toast.error('Pick what you\'ll use C A L I for first ✨');
      return;
    }
    setSuggestingBio(true);
    try {
      const data = await suggestVibe({ data: { usage: usage.join(', ') } });
      if (data?.error) throw new Error(data.error);
      const suggestion = (data?.suggestion ?? '').slice(0, 200);
      if (suggestion) {
        setBio(suggestion);
        toast.success('Fresh vibe added ✨');
      } else {
        toast.error('Couldn\'t generate a vibe — try again');
      }
    } catch (err: any) {
      toast.error(err.message || 'Vibe suggestion failed');
    } finally {
      setSuggestingBio(false);
    }
  };

  const validate = () => {
    const errs: FormErrors = {};
    if (!username.trim()) errs.username = 'Required';
    else if (usernameStatus === 'invalid') errs.username = 'Use lowercase letters, numbers, hyphens, or underscores';
    else if (usernameStatus === 'taken') errs.username = 'Username already taken';
    else if (username.trim().length < 2) errs.username = 'At least 2 characters';
    if (!email.trim()) errs.email = 'Required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = 'Invalid email';
    if (!password) errs.password = 'Required';
    else if (password.length < 8) errs.password = 'At least 8 characters';
    if (!usage.length) errs.usage = 'Pick at least one';
    if (!bio.trim()) errs.bio = 'Required';
    if (!avatarFile) errs.avatar = 'Required';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { username, usage, display_name: displayName.trim().slice(0, 40) || undefined },
          emailRedirectTo: authOrigin(),
        },
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success('Verification code sent to your email! 📧');
      setStep('otp');
    } catch (err: any) {
      toast.error(err.message || 'Something went wrong 😕');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp.length < 6) {
      toast.error('Please enter the full 6-digit code');
      return;
    }
    setVerifying(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: otp,
        type: 'signup',
      });
      if (error) {
        toast.error(error.message);
        return;
      }

      // Upload avatar if selected
      if (avatarFile && data.user) {
        const ext = avatarFile.name.split('.').pop();
        const path = `${data.user.id}/avatar.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from('avatars')
          .upload(path, avatarFile, { upsert: true });
        if (!uploadErr) {
          const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(path);
          await supabase
            .from('profiles')
            .update({ avatar_url: publicUrl })
            .eq('user_id', data.user.id);
        }
      }

      // Save bio + preferred language if account verified
      const lang = isSupportedLang(i18n.language) ? i18n.language : 'en';
      if (data.user) {
        await supabase
          .from('profiles')
          .update({
            preferred_language: lang,
            ...(bio.trim() ? { bio: bio.trim() } : {}),
          })
          .eq('user_id', data.user.id);

        // If invited via referral, auto-connect both users as accepted friends
        if (referrerId && referrerId !== data.user.id) {
          await supabase.from('friends').insert([
            { user_id: data.user.id, friend_id: referrerId, status: 'accepted' },
            { user_id: referrerId, friend_id: data.user.id, status: 'accepted' },
          ]);
          // Look up referrer name for the welcome toast
          const { data: refProfile } = await supabase
            .from('profiles')
            .select('username')
            .eq('user_id', referrerId)
            .maybeSingle();
          toast.success(
            `You were invited by ${refProfile?.username ? '@' + refProfile.username : 'a friend'} — they've been added to your friends! 🎉`
          );
        }

        setAuthedUserId(data.user.id);
      }

      toast.success('Account verified! 🎉');
      setStep('friends');
    } catch (err: any) {
      toast.error(err.message || 'Verification failed');
    } finally {
      setVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success('New code sent! Check your email 📧');
    } finally {
      setLoading(false);
    }
  };

  // Debounced friend search
  useEffect(() => {
    if (step !== 'friends') return;
    const q = friendSearch.trim().replace(/^@/, '').toLowerCase();
    if (q.length < 2) {
      setFriendResults([]);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      const { data, error } = await supabase.rpc('search_profiles', { _query: q });
      setSearching(false);
      if (error) return;
      const filtered = (data || []).filter(p => p.user_id !== authedUserId);
      setFriendResults(filtered);
    }, 300);
    return () => clearTimeout(t);
  }, [friendSearch, step, authedUserId]);

  const isAdded = (userId: string) => addedFriends.some(f => f.user_id === userId);

  const handleAddFriend = async (p: { user_id: string; username: string | null; avatar_url: string | null }) => {
    if (!authedUserId || isAdded(p.user_id)) return;
    setAddingId(p.user_id);
    const { error } = await supabase.from('friends').insert({
      user_id: authedUserId,
      friend_id: p.user_id,
    });
    setAddingId(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    setAddedFriends(prev => [...prev, p]);
  };

  const handleRemoveFriend = async (friendUserId: string) => {
    if (!authedUserId) return;
    await supabase
      .from('friends')
      .delete()
      .eq('user_id', authedUserId)
      .eq('friend_id', friendUserId);
    setAddedFriends(prev => prev.filter(f => f.user_id !== friendUserId));
  };

  const inviteLink = authedUserId
    ? publicAppUrl(`/welcome?ref=${authedUserId}`)
    : '';

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setLinkCopied(true);
      toast.success('Link copied! 🔗');
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      toast.error('Could not copy link 😕');
    }
  };

  const handleShareInvite = async () => {
    try { await shareAppLink({ title: 'Join me on C A L I', text: 'Let\'s plan things together on C A L I ✨', url: inviteLink }); }
    catch { toast.error('Could not share link 😕'); }
  };

  const handleContinue = () => {
    if (addedFriends.length < 2) {
      setSkipDialogOpen(true);
      return;
    }
    navigate('/');
  };

  // Friends Step
  if (step === 'friends') {
    return (
      <div className="min-h-screen bg-background px-4 pb-32 pt-[calc(env(safe-area-inset-top)+1.25rem)]">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-auto w-full max-w-sm space-y-6"
        >
          {/* Progress */}
          <div className="flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuenow={85} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full w-[85%] rounded-full bg-foreground" />
            </div>
            <button onClick={() => setSkipDialogOpen(true)} className="text-sm font-semibold text-muted-foreground hover:text-foreground">
              Skip for now
            </button>
          </div>

          {/* Header */}
          <div className="flex items-center gap-3">
            <CalMascot mood="excited" size={72} />
            <div>
              <h1 className="text-2xl font-bold leading-tight text-foreground">Who do you make plans with?</h1>
              <p className="mt-1 text-sm text-muted-foreground">Add 2–3 friends. Cali gets better with your people in it.</p>
            </div>
          </div>

          {/* Added row */}
          <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-1">
            {addedFriends.map(f => (
              <div key={f.user_id} className="relative flex w-[64px] shrink-0 flex-col items-center gap-1">
                <UserAvatar avatarUrl={f.avatar_url} username={f.username ?? undefined} userId={f.user_id} className="h-[58px] w-[58px] ring-2 ring-accent ring-offset-2 ring-offset-background" />
                <span className="max-w-full truncate text-xs font-medium text-foreground">@{f.username}</span>
                <button
                  onClick={() => handleRemoveFriend(f.user_id)}
                  className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-foreground text-background"
                  aria-label={`Remove @${f.username}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            <button onClick={handleShareInvite} className="flex w-[64px] shrink-0 flex-col items-center gap-1" aria-label="Invite a friend">
              <span className="flex h-[58px] w-[58px] items-center justify-center rounded-full border-2 border-dashed border-muted-foreground/50 text-muted-foreground">
                <UserPlus className="h-5 w-5" />
              </span>
              <span className="text-xs font-medium text-muted-foreground">Invite</span>
            </button>
          </div>

          {/* Search */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={friendSearch}
                onChange={e => setFriendSearch(e.target.value)}
                placeholder="Name or @username"
                className="h-12 rounded-2xl border-0 bg-muted pl-10"
              />
            </div>

            {searching && (
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" /> Searching...
              </p>
            )}

            {friendResults.length > 0 && (
              <div className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-card">
                {friendResults.map(p => {
                  const added = isAdded(p.user_id);
                  return (
                    <div key={p.user_id} className="flex items-center gap-3 p-3">
                      <UserAvatar avatarUrl={p.avatar_url} username={p.username ?? undefined} userId={p.user_id} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{personName(p, 'User')}</p>
                        <p className="truncate text-xs text-muted-foreground">@{p.username}</p>
                      </div>
                      <button
                        disabled={added || addingId === p.user_id}
                        onClick={() => handleAddFriend(p)}
                        className={added
                          ? 'flex shrink-0 items-center gap-1 rounded-full bg-secondary px-4 py-1.5 text-sm font-semibold text-secondary-foreground'
                          : 'flex shrink-0 items-center gap-1 rounded-full bg-foreground px-4 py-1.5 text-sm font-semibold text-background disabled:opacity-60'}
                      >
                        {addingId === p.user_id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : added ? (
                          <><Check className="h-3.5 w-3.5" /> Added</>
                        ) : 'Add'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {friendSearch.trim().length >= 2 && !searching && friendResults.length === 0 && (
              <p className="py-2 text-center text-xs text-muted-foreground">No matches — send them your link below ↓</p>
            )}
          </div>

          {/* Invite via link */}
          <div className="space-y-3 rounded-3xl bg-accent p-4 text-accent-foreground">
            <div>
              <h3 className="text-base font-bold">Not on Cali yet? Send your link</h3>
              <p className="mt-1 text-xs text-accent-foreground/75">
                When they join, you'll be connected automatically.
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={handleShareInvite} className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-foreground px-4 py-2.5 text-sm font-semibold text-background">
                <Share2 className="h-4 w-4" /> Share link
              </button>
              <button onClick={handleCopyInvite} aria-label="Copy invite link" className="flex items-center gap-1.5 rounded-full border border-foreground/25 px-4 py-2.5 text-sm font-semibold">
                <Copy className="h-4 w-4" /> {linkCopied ? 'Copied!' : 'Copy'}
              </button>
            </div>
          </div>

          <button onClick={handleContinue} className="h-14 w-full rounded-full bg-foreground text-base font-semibold text-background">
            Continue
          </button>
        </motion.div>

        <AlertDialog open={skipDialogOpen} onOpenChange={setSkipDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Skip adding friends?</AlertDialogTitle>
              <AlertDialogDescription>
                {addedFriends.length === 0
                  ? "You haven't added anyone yet. C A L I is better with friends — are you sure you want to skip?"
                  : `You've added ${addedFriends.length} friend${addedFriends.length === 1 ? '' : 's'} so far. We recommend at least 2 — are you sure you want to continue?`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Go back</AlertDialogCancel>
              <AlertDialogAction onClick={() => navigate('/')}>Continue anyway</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }

  // OTP Step
  if (step === 'otp') {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-sm space-y-8 text-center"
        >
          <div>
            <div className="mb-3 text-5xl">✉️</div>
            <h1 className="text-2xl font-bold text-foreground">Verify Your Email</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              We sent a 6-digit code to <strong className="text-foreground">{email}</strong>
            </p>
          </div>

          <div className="flex justify-center">
            <InputOTP maxLength={6} value={otp} onChange={setOtp}>
              <InputOTPGroup>
                <InputOTPSlot index={0} />
                <InputOTPSlot index={1} />
                <InputOTPSlot index={2} />
                <InputOTPSlot index={3} />
                <InputOTPSlot index={4} />
                <InputOTPSlot index={5} />
              </InputOTPGroup>
            </InputOTP>
          </div>

          <Button onClick={handleVerifyOtp} disabled={verifying || otp.length < 6} className="w-full font-semibold" size="lg">
            {verifying ? 'Verifying...' : 'Verify & Continue 🚀'}
          </Button>

          <p className="text-sm text-muted-foreground">
            Didn't receive it?{' '}
            <button onClick={handleResendOtp} disabled={loading} className="text-primary font-medium hover:underline">
              {loading ? 'Sending...' : 'Resend code'}
            </button>
          </p>

          <button onClick={() => setStep('form')} className="text-sm text-muted-foreground hover:text-foreground">
            ← Back to form
          </button>
        </motion.div>
      </div>
    );
  }

  const bioCounterColor =
    bio.length >= 195 ? 'text-destructive' : bio.length >= 170 ? 'text-amber-600 dark:text-amber-500' : 'text-muted-foreground';

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm space-y-8"
      >
        <div className="text-center">
          <motion.div
            initial={{ scale: 0.8 }}
            animate={{ scale: 1, y: [0, -6, 0] }}
            transition={{ scale: { type: 'spring', stiffness: 300, damping: 20 }, y: { duration: 4.5, repeat: Infinity, ease: 'easeInOut' } }}
            className="mb-3 mx-auto w-40"
          >
            <img
              src={calendarInviteImg}
              alt="Two hands passing a calendar invitation"
              width={640}
              height={640}
              className="w-full mix-blend-multiply"
            />
          </motion.div>
          <h1 className="text-2xl font-bold text-foreground">Create Account</h1>
          <p className="mt-1 text-sm text-muted-foreground">Set up your account to get started</p>
        </div>

        <div className="space-y-5">
          {/* Avatar upload */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="relative group"
            >
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt="Avatar preview"
                  className="h-20 w-20 rounded-full object-cover ring-2 ring-primary/20"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-secondary ring-2 ring-border">
                  <Camera className="h-7 w-7 text-muted-foreground" />
                </div>
              )}
              <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera className="h-5 w-5 text-white" />
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarSelect}
              />
            </button>
          </div>
          <p className="text-center text-xs text-muted-foreground -mt-3">
            {avatarPreview ? 'Tap to change' : 'Add a profile photo'}
          </p>
          {errors.avatar && (
            <p className="text-center text-xs text-destructive -mt-2">Please add a profile photo *</p>
          )}

          {/* Username */}
          <div className="space-y-1.5">
            <Label htmlFor="username">Username *</Label>
            <div className="relative">
              <Input
                id="username"
                value={username}
                onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                placeholder="yourname"
                autoComplete="username"
                className="pr-9"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                {usernameStatus === 'checking' && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                {usernameStatus === 'available' && <Check className="h-4 w-4 text-green-600 dark:text-green-500" />}
                {(usernameStatus === 'taken' || usernameStatus === 'invalid') && <X className="h-4 w-4 text-destructive" />}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              This is how friends will find and @mention you · lowercase, no spaces
            </p>
            {usernameStatus === 'available' && username.length >= 3 && (
              <p className="text-xs text-green-600 dark:text-green-500">✓ @{username} is available</p>
            )}
            {usernameStatus === 'taken' && (
              <p className="text-xs text-destructive">@{username} is already taken</p>
            )}
            {errors.username && usernameStatus !== 'taken' && usernameStatus !== 'available' && (
              <p className="text-xs text-destructive">{errors.username}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="displayName">What should friends call you?</Label>
            <Input
              id="displayName"
              value={displayName}
              onChange={e => setDisplayName(e.target.value.slice(0, 40))}
              placeholder="e.g. Mica"
              maxLength={40}
              autoComplete="nickname"
            />
            <p className="text-xs text-muted-foreground">Optional. Shown instead of your @username.</p>
          </div>

          {/* Email */}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email *</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
            <p className="text-xs text-muted-foreground">
              We'll send you a quick verification link — no spam, ever.
            </p>
            {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
          </div>

          {/* Password */}
          <div className="space-y-1.5">
            <Label htmlFor="password">Password *</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(s => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <PasswordStrength password={password} />
            <p className="text-xs text-muted-foreground">At least 8 characters</p>
            {errors.password && <p className="text-xs text-destructive">{errors.password}</p>}
          </div>

          {/* Usage */}
          <div className="space-y-2">
            <Label>What will you use this for? *</Label>
            <div className="space-y-2">
              {usageOptions.map(opt => (
                <UsageTile
                  key={opt.value}
                  emoji={opt.emoji}
                  label={opt.label}
                  description={opt.description}
                  selected={usage.includes(opt.value)}
                  onClick={() =>
                    setUsage(prev =>
                      prev.includes(opt.value)
                        ? prev.filter(v => v !== opt.value)
                        : [...prev, opt.value],
                    )
                  }
                />
              ))}
            </div>
            {errors.usage && <p className="text-xs text-destructive">{errors.usage}</p>}
          </div>

          {/* Vibe */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="bio">Your vibe * <span className="text-xs font-normal text-muted-foreground">(Mandatory because we want to make this fun)</span></Label>
              <button
                type="button"
                onClick={handleSuggestVibe}
                disabled={suggestingBio}
                className="flex items-center gap-1 text-xs font-medium text-primary hover:text-primary/80 transition-colors disabled:opacity-50"
              >
                {suggestingBio ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {suggestingBio ? 'Thinking...' : 'Suggest one'}
              </button>
            </div>
            <p className="text-xs text-muted-foreground">What should friends invite you to — and what's a hard pass?</p>
            <textarea
              id="bio"
              value={bio}
              onChange={e => setBio(e.target.value.slice(0, 200))}
              placeholder="e.g. Always down for brunch 🥞 & hiking 🥾. Skip me on karaoke nights 🎤😅"
              rows={3}
              maxLength={200}
              className="w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 placeholder:italic focus:outline-hidden focus:ring-2 focus:ring-primary/30 resize-none"
            />
            <p className={cn('text-right text-[10px] font-medium transition-colors', bioCounterColor)}>
              {bio.length}/200
            </p>
            {errors.bio && <p className="text-xs text-destructive">{errors.bio}</p>}
          </div>
        </div>

        <Button onClick={handleSubmit} disabled={loading} className="w-full font-semibold" size="lg">
          {loading ? 'Creating...' : 'Get Started 🚀'}
        </Button>
        <LegalLinks />

        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link to="/login" className="text-primary font-medium hover:underline">
            Log in
          </Link>
        </p>
      </motion.div>
    </div>
  );
};

export default OnboardingPage;
