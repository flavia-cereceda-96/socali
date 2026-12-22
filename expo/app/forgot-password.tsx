import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Field } from "@/components/Field";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { supabase } from "@/integrations/supabase/client";
import { AUTH_LINK_PATH } from "@/lib/auth-link";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { useT } from "@/lib/i18n";

export default function ForgotPasswordScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  // The button in the reset email opens the app here, already signed in, to choose the new password.
  const fromEmail = useLocalSearchParams<{ step?: string }>().step === "password";
  const [step, setStep] = useState<"email" | "sent" | "reset">(fromEmail ? "reset" : "email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ field: "email" | "password"; text: string } | null>(null);
  const address = email.trim().toLowerCase();

  const send = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setProblem({ field: "email", text: t("Enter the email you signed up with.") });
      return;
    }
    setBusy(true);
    setProblem(null);
    const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: Linking.createURL(AUTH_LINK_PATH) });
    setBusy(false);
    if (error) {
      setProblem({ field: "email", text: t("The email wasn't sent. Wait a minute and try again.") });
      return;
    }
    setStep("sent");
  };

  const reset = async () => {
    if (password.length < 8) {
      setProblem({ field: "password", text: t("Use at least 8 characters.") });
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setProblem({
          field: "password",
          text: /session|jwt|not authenticated/i.test(updateError.message)
            ? t("Your password wasn't saved. Open the link in the email again.")
            : t("Choose a stronger password: longer, and not a common one."),
        });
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
          {step === "email" ? t("Forgot your password?") : step === "sent" ? t("Check your email") : t("Choose a new password")}
        </Text>
        {step === "email" ? (
          <>
            <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">
              {t("We'll email you a link to set a new one.")}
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
              {busy ? t("Sending…") : t("Send link")}
            </Button>
          </>
        ) : step === "sent" ? (
          <>
            <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">
              {t("We sent an email to {address}. Tap the button in it and Cali opens so you can choose a new password.", { address })}
            </Text>
            <Button className="mt-group" variant="ghost" onPress={() => setStep("email")}>
              {t("Send the email again")}
            </Button>
          </>
        ) : (
          <>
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
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
