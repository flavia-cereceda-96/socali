import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/Avatar";
import { DatePalettePicker } from "@/components/DatePalettePicker";
import { Field } from "@/components/Field";
import { HolidayCountryPicker } from "@/components/HolidayCountryPicker";
import { LanguagePicker } from "@/components/LanguagePicker";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { supabase } from "@/integrations/supabase/client";
import { setMyAvatar, updateMe } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { deviceCountry, setHolidayCountry, useHolidayCountry } from "@/lib/holiday-country";
import { readable } from "@/lib/layout";
import { photoPickingAvailable, pickPhoto, type PickedPhoto } from "@/lib/pickPhoto";
import { space } from "@/lib/theme";
import { getLanguage, setLanguage, useT } from "@/lib/i18n";

type Problems = { username?: string; email?: string; password?: string; code?: string; form?: string; photo?: string };

export default function SignUpScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [step, setStep] = useState<"language" | "colors" | "country" | "details" | "code">("language");
  // The country picked on this phone before, else the one the phone itself is set to.
  const savedCountry = useHolidayCountry();
  const [country, setCountry] = useState<string | null>(() => savedCountry ?? deviceCountry());
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<Problems>({});
  const [resent, setResent] = useState(false);
  const [bio, setBio] = useState("");
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [picking, setPicking] = useState(false);

  // People type usernames with capitals, spaces and an @ in front; it is stored the way the app writes them.
  const handle = username.trim().replace(/^@/, "").toLowerCase();
  const address = email.trim().toLowerCase();

  const create = async () => {
    const next: Problems = {};
    if (handle.length < 2) next.username = t("Use at least 2 characters.");
    else if (/[^a-z0-9_-]/.test(handle)) next.username = t("Use only letters, numbers, - and _.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) next.email = t("Enter your email address.");
    if (password.length < 8) next.password = t("Use at least 8 characters.");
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
            ? { username: t("That username is taken. Try another one.") }
            : /already registered|already been registered/i.test(error.message)
              ? { email: t("There is already an account with this email. Log in instead.") }
              : /password/i.test(error.message)
                ? { password: t("Choose a stronger password: longer, and not a common one.") }
                : { form: t("Your account wasn't created. Check your connection and try again.") },
        );
        return;
      }
      if (data.session) {
        await saveProfile();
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
      setProblems({ code: t("Enter the 6-digit code from the email.") });
      return;
    }
    setBusy(true);
    setProblems({});
    try {
      const { error } = await supabase.auth.verifyOtp({ email: address, token: digits, type: "signup" });
      if (error) {
        setProblems({ code: t("That code didn't work. Check it, or send a new one.") });
        return;
      }
      await saveProfile();
    } finally {
      setBusy(false);
    }
  };

  // The photo is only chosen here: there is no account to save it to until the form is sent.
  const choosePhoto = async () => {
    setProblems((now) => ({ ...now, photo: undefined }));
    setPicking(true);
    try {
      const picked = await pickPhoto(512, true);
      if (picked) setPhoto(picked);
    } catch {
      setProblems((now) => ({ ...now, photo: t("That photo couldn't be opened. Try another one.") }));
    } finally {
      setPicking(false);
    }
  };

  // Runs once the new account is signed in. The account is already made, so a photo or bio that fails to save
  // never holds the person back: they land on Home and are told where to add it.
  const saveProfile = async () => {
    const about = bio.trim();
    const saved = await Promise.allSettled([
      photo ? setMyAvatar({ imageBase64: photo.base64 }) : Promise.resolve(),
      about ? updateMe({ bio: about }) : Promise.resolve(),
    ]);
    success();
    router.replace("/home");
    if (saved.some((result) => result.status === "rejected")) {
      toast.show({ message: t("Your photo or bio wasn't saved. Add it from your profile. 😕") });
    }
  };

  const resend = async () => {
    setResent(false);
    const { error } = await supabase.auth.resend({ type: "signup", email: address });
    if (error) setProblems({ code: t("A new code wasn't sent. Wait a minute and try again.") });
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
        {step === "language" ? (
          <>
            <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
              {t("Choose your language")}
            </Text>
            <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">
              {t("You can change it later in Settings.")}
            </Text>
            <View className="mt-group">
              <LanguagePicker signedIn={false} />
            </View>
            <Button
              className="mt-group"
              onPress={() => {
                // Keeps the language shown, even an untouched one, so the new account is saved with it.
                setLanguage(getLanguage(), false);
                setStep("colors");
              }}
            >
              {t("Continue")}
            </Button>
          </>
        ) : step === "colors" ? (
          <>
            <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
              {t("Choose your colors")}
            </Text>
            <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">
              {t("They color the whole app, from buttons to your plans. You can change them later in Settings.")}
            </Text>
            <View className="mt-inset">
              <DatePalettePicker />
            </View>
            <Button className="mt-group" onPress={() => setStep("country")}>
              {t("Continue")}
            </Button>
            <Button className="mt-stack" variant="ghost" onPress={() => setStep("language")}>
              {t("Back")}
            </Button>
          </>
        ) : step === "country" ? (
          <>
            <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
              {t("Where do you live?")}
            </Text>
            <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">
              {t("Your calendar shows the public holidays there, so you can plan around them. You can change it later in Settings.")}
            </Text>
            <View className="mt-inset">
              <HolidayCountryPicker value={country} onChange={setCountry} />
            </View>
            <Button
              className="mt-group"
              onPress={() => {
                // Remembered on this phone and saved to the new account once it is signed in.
                setHolidayCountry(country, false);
                setStep("details");
              }}
            >
              {t("Continue")}
            </Button>
            <Button className="mt-stack" variant="ghost" onPress={() => setStep("colors")}>
              {t("Back")}
            </Button>
          </>
        ) : step === "details" ? (
          <>
            <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
              {t("Create your account")}
            </Text>
            <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">
              {t("Fields marked * are needed.")}
            </Text>
            <View className="mt-inset items-center gap-item">
              <Avatar person={{ name: name.trim() || handle || "?", avatarUrl: photo?.uri ?? null }} size={96} />
              {photoPickingAvailable ? (
                <Button variant="tinted" disabled={picking || busy} onPress={() => void choosePhoto()}>
                  {photo ? t("Change photo") : t("Add a photo")}
                </Button>
              ) : null}
              {problems.photo ? (
                <Text accessibilityLiveRegion="polite" className="text-[13px] leading-[18px] text-destructive">
                  {problems.photo}
                </Text>
              ) : null}
            </View>
            <Field label={t("Username")} required problem={problems.username} hint={t("How friends find you.")}>
              <Input
                value={username}
                onChangeText={setUsername}
                accessibilityLabel={t("Username")}
                placeholder={t("yourname")}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username-new"
                textContentType="username"
                maxLength={30}
              />
            </Field>
            <Field label={t("Name")}>
              <Input
                value={name}
                onChangeText={setName}
                accessibilityLabel={t("Name")}
                placeholder={t("What friends call you")}
                autoComplete="name"
                textContentType="name"
                maxLength={40}
              />
            </Field>
            <Field label={t("About you")} hint={`${bio.length}/200`}>
              <Input
                value={bio}
                onChangeText={setBio}
                accessibilityLabel={t("About you")}
                placeholder={t("Coffee first, plans second")}
                multiline
                maxLength={200}
                className="min-h-[88px]"
                textAlignVertical="top"
              />
            </Field>
            <Field label={t("Email")} required problem={problems.email}>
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
            <Field label={t("Password")} required problem={problems.password} hint={t("At least 8 characters.")}>
              <Input
                value={password}
                onChangeText={setPassword}
                accessibilityLabel={t("Password")}
                placeholder={t("Choose a password")}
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
              {busy ? t("Creating…") : t("Create account")}
            </Button>
            <Text className="mt-inset text-center text-[13px] leading-[18px] text-muted-foreground">
              {t("By creating an account you agree to Cali's terms and privacy notice.")}
            </Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push("/legal?doc=terms")}
              className="min-h-[44px] items-center justify-center active:opacity-60"
            >
              <Text className="text-[13px] text-primary">{t("Read the terms and privacy notice")}</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
              {t("Check your email")}
            </Text>
            <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">
              {t("We sent a 6-digit code to {address}.", { address })}
            </Text>
            <Field label={t("Code")} required problem={problems.code}>
              <Input
                value={code}
                onChangeText={setCode}
                accessibilityLabel={t("Code")}
                placeholder="123456"
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={8}
                autoFocus
              />
            </Field>
            <Button className="mt-group" disabled={busy} onPress={() => void verify()}>
              {busy ? t("Checking…") : t("Confirm and continue")}
            </Button>
            <Button className="mt-stack" variant="ghost" onPress={() => void resend()}>
              {resent ? t("New code sent") : t("Send a new code")}
            </Button>
            <Button variant="ghost" onPress={() => setStep("details")}>
              {t("Use a different email")}
            </Button>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
