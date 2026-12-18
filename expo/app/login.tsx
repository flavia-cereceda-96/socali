import { router } from "expo-router";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, type TextInputInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CalMascot } from "@/components/CalMascot";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { signIn } from "@/lib/supabase-auth";
import { space } from "@/lib/theme";

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const password = useRef<TextInputInstance>(null);
  const [email, setEmail] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async () => {
    const address = email.trim();
    if (!address || !secret) {
      setProblem("Enter your email and password.");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await signIn(address, secret);
      router.replace("/home");
    } catch {
      setProblem("That email and password don't match an account. Check them and try again.");
    } finally {
      setBusy(false);
    }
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
        <View className="h-[112px] w-[112px] items-center justify-center self-center rounded-full bg-mint">
          <CalMascot mood="wink" size={92} />
        </View>
        <Text accessibilityRole="header" className="mt-inset text-center font-display text-[28px] leading-[34px]">
          Welcome back!
        </Text>

        <Text className="mb-stack mt-group font-strong text-[13px] leading-[18px]">Email</Text>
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
          returnKeyType="next"
          onSubmitEditing={() => password.current?.focus()}
        />
        <Text className="mb-stack mt-inset font-strong text-[13px] leading-[18px]">Password</Text>
        <Input
          ref={password}
          value={secret}
          onChangeText={setSecret}
          accessibilityLabel="Password"
          placeholder="Your password"
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
        {problem ? (
          <Text accessibilityLiveRegion="polite" className="mt-item text-[13px] leading-[18px] text-destructive">
            {problem}
          </Text>
        ) : null}

        <Button className="mt-group" disabled={busy} onPress={() => void submit()}>
          {busy ? "Logging in…" : "Log in"}
        </Button>
        <Button className="mt-stack" variant="ghost" onPress={() => router.push("/forgot-password")}>
          Forgot your password?
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
