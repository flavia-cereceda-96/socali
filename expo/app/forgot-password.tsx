import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Field } from "@/components/Field";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { supabase } from "@/integrations/supabase/client";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { useT } from "@/lib/i18n";

export default function ForgotPasswordScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [step, setStep] = useState<"email" | "reset">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ field: "email" | "code" | "password"; text: string } | null>(null);
  const address = email.trim().toLowerCase();

  const send = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setProblem({ field: "email", text: t("Enter the email you signed up with.") });
      return;
    }
    setBusy(true);
    setProblem(null);
    const { error } = await supabase.auth.resetPasswordForEmail(address);
    setBusy(false);
    if (error) {
      setProblem({ field: "email", text: t("The code wasn't sent. Wait a minute and try again.") });
      return;
    }
    setStep("reset");
  };

  const reset = async () => {
    const digits = code.replace(/\D/g, "");
    if (digits.length < 6) {
      setProblem({ field: "code", text: t("Enter the 6-digit code from the email.") });
      return;
    }
    if (password.length < 8) {
      setProblem({ field: "password", text: t("Use at least 8 characters.") });
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const { error } = await supabase.auth.verifyOtp({ email: address, token: digits, type: "recovery" });
      if (error) {
        setProblem({ field: "code", text: t("That code didn't work. Check it, or go back and send a new one.") });
        return;
      }
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setProblem({ field: "password", text: t("Choose a stronger password: longer, and not a common one.") });
        return;
      }
      toast.show({ message: t("Password changed 🔒") });
      router.replace("/home");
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
        <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
          {step === "email" ? t("Forgot your password?") : t("Choose a new password")}
        </Text>
        {step === "email" ? (
          <>
            <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">
              {t("We'll email you a code to set a new one.")}
            </Text>
            <Field label={t("Email")} required problem={problem?.field === "email" ? problem.text : null}>
              <Input
                value={email}
                onChangeText={setEmail}
                accessibilityLabel={t("Email")}
                placeholder={t("you@example.com")}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                keyboardType="email-address"
              />
            </Field>
            <Button className="mt-group" disabled={busy} onPress={() => void send()}>
              {busy ? t("Sending…") : t("Send code")}
            </Button>
          </>
        ) : (
          <>
            <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">
              {t("We sent a 6-digit code to {address}.", { address })}
            </Text>
            <Field label={t("Code")} required problem={problem?.field === "code" ? problem.text : null}>
              <Input
                value={code}
                onChangeText={setCode}
                accessibilityLabel={t("Code")}
                placeholder="123456"
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={8}
              />
            </Field>
            <Field
              label={t("New password")}
              required
              hint={t("At least 8 characters.")}
              problem={problem?.field === "password" ? problem.text : null}
            >
              <Input
                value={password}
                onChangeText={setPassword}
                accessibilityLabel={t("New password")}
                placeholder={t("Choose a password")}
                secureTextEntry
                autoComplete="new-password"
                textContentType="newPassword"
              />
            </Field>
            <Button className="mt-group" disabled={busy} onPress={() => void reset()}>
              {busy ? t("Saving…") : t("Save new password")}
            </Button>
            <Button className="mt-stack" variant="ghost" onPress={() => setStep("email")}>
              {t("Send a new code")}
            </Button>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
