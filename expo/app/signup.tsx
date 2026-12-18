import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Field } from "@/components/Field";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { supabase } from "@/integrations/supabase/client";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

type Problems = { username?: string; email?: string; password?: string; code?: string; form?: string };

export default function SignUpScreen() {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<"details" | "code">("details");
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<Problems>({});
  const [resent, setResent] = useState(false);

  // People type usernames with capitals, spaces and an @ in front; it is stored the way the app writes them.
  const handle = username.trim().replace(/^@/, "").toLowerCase();
  const address = email.trim().toLowerCase();

  const create = async () => {
    const next: Problems = {};
    if (handle.length < 2) next.username = "Use at least 2 characters.";
    else if (/[^a-z0-9_-]/.test(handle)) next.username = "Use only letters, numbers, - and _.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) next.email = "Enter your email address.";
    if (password.length < 8) next.password = "Use at least 8 characters.";
    setProblems(next);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    try {
      const display = name.trim().slice(0, 40);
      const { data, error } = await supabase.auth.signUp({
        email: address,
        password,
        options: { data: { username: handle, usage: "own", ...(display ? { display_name: display } : {}) } },
      });
      if (error) {
        const taken = /database error|duplicate|unique/i.test(error.message);
        setProblems(
          taken
            ? { username: "That username is taken. Try another one." }
            : /already registered|already been registered/i.test(error.message)
              ? { email: "There is already an account with this email. Log in instead." }
              : /password/i.test(error.message)
                ? { password: "Choose a stronger password: longer, and not a common one." }
                : { form: "Your account wasn't created. Check your connection and try again." },
        );
        return;
      }
      if (data.session) {
        success();
        router.replace("/home");
        return;
      }
      setStep("code");
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    const digits = code.replace(/\D/g, "");
    if (digits.length < 6) {
      setProblems({ code: "Enter the 6-digit code from the email." });
      return;
    }
    setBusy(true);
    setProblems({});
    try {
      const { error } = await supabase.auth.verifyOtp({ email: address, token: digits, type: "signup" });
      if (error) {
        setProblems({ code: "That code didn't work. Check it, or send a new one." });
        return;
      }
      success();
      router.replace("/home");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setResent(false);
    const { error } = await supabase.auth.resend({ type: "signup", email: address });
    if (error) setProblems({ code: "A new code wasn't sent. Wait a minute and try again." });
    else setResent(true);
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="bg-background"
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          { paddingHorizontal: space.margin, paddingTop: space.inset, paddingBottom: insets.bottom + space.group },
        ]}
      >
        {step === "details" ? (
          <>
            <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
              Create your account
            </Text>
            <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">
              Fields marked * are needed.
            </Text>
            <Field label="Username" required problem={problems.username} hint="How friends find you.">
              <Input
                value={username}
                onChangeText={setUsername}
                accessibilityLabel="Username"
                placeholder="yourname"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username-new"
                textContentType="username"
                maxLength={30}
              />
            </Field>
            <Field label="Name">
              <Input
                value={name}
                onChangeText={setName}
                accessibilityLabel="Name"
                placeholder="What friends call you"
                autoComplete="name"
                textContentType="name"
                maxLength={40}
              />
            </Field>
            <Field label="Email" required problem={problems.email}>
              <Input
                value={email}
                onChangeText={setEmail}
                accessibilityLabel="Email"
                placeholder="you@example.com"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                keyboardType="email-address"
              />
            </Field>
            <Field label="Password" required problem={problems.password} hint="At least 8 characters.">
              <Input
                value={password}
                onChangeText={setPassword}
                accessibilityLabel="Password"
                placeholder="Choose a password"
                secureTextEntry
                autoComplete="new-password"
                textContentType="newPassword"
              />
            </Field>
            {problems.form ? (
              <Text accessibilityLiveRegion="polite" className="mt-inset text-[13px] leading-[18px] text-destructive">
                {problems.form}
              </Text>
            ) : null}
            <Button className="mt-group" disabled={busy} onPress={() => void create()}>
              {busy ? "Creating…" : "Create account"}
            </Button>
            <Text className="mt-inset text-center text-[13px] leading-[18px] text-muted-foreground">
              By creating an account you agree to Cali's terms and privacy notice.
            </Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push("/legal?doc=terms")}
              className="min-h-[44px] items-center justify-center active:opacity-60"
            >
              <Text className="text-[13px] text-primary">Read the terms and privacy notice</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
              Check your email
            </Text>
            <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">
              We sent a 6-digit code to {address}.
            </Text>
            <Field label="Code" required problem={problems.code}>
              <Input
                value={code}
                onChangeText={setCode}
                accessibilityLabel="Code"
                placeholder="123456"
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={8}
                autoFocus
              />
            </Field>
            <Button className="mt-group" disabled={busy} onPress={() => void verify()}>
              {busy ? "Checking…" : "Confirm and continue"}
            </Button>
            <Button className="mt-stack" variant="ghost" onPress={() => void resend()}>
              {resent ? "New code sent" : "Send a new code"}
            </Button>
            <Button variant="ghost" onPress={() => setStep("details")}>
              Use a different email
            </Button>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
