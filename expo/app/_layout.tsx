// Gesture handler must load before navigation modules (Expo Router requirement).
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "../global.css";
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_700Bold,
  useFonts,
} from "@expo-google-fonts/dm-sans";
import Constants from "expo-constants";
import { Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { colorScheme, vars } from "nativewind";
import { useLayoutEffect, useState, useMemo } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { LovableApiGate } from "../components/lovable-api-gate";
import { LovablePreviewErrorReporter } from "../components/lovable-preview-error-reporter";
import {
  isEmbeddedWeb,
  LovablePreviewSafeArea,
} from "../components/lovable-preview-safe-area";
import { LovablePreviewTextSelection } from "../components/lovable-preview-text-selection";
import { LovableSimulatorGuard } from "../components/lovable-simulator-guard";
import { platformStackOptions } from "../components/native/stackOptions";
import { OSBridge } from "../components/os/OSBridge";
import { AnalyticsBridge } from "../components/AnalyticsBridge";
import { AuthLinkBridge } from "../components/AuthLinkBridge";
import { PushBridge } from "../components/PushBridge";
import { ExpandHost } from "../components/ui/ExpandCard";
import { loadAppearance } from "../lib/appearance";
import { loadDatePalette, useDatePalette } from "../lib/date-palette";
import { loadHolidayCountry } from "../lib/holiday-country";
import { loadLanguage, useT } from "../lib/i18n";
import { ReduceMotionSync, useEntranceReady } from "../lib/motion";
import { navigationTheme, themeColors, themeVars, useAppColorScheme } from "../lib/theme";
import { ToastHost } from "../components/ui/Toast";

// Only Quick view has a document; the phone's type check has no DOM types.
declare const document: {
  documentElement: {
    classList: { toggle(token: string, force?: boolean): void };
    style: { setProperty(name: string, value: string): void };
  };
};

const userInterfaceStyle = Constants.expoConfig?.userInterfaceStyle ?? "light";

// A screen opened directly by a reload gets the home screen under it, so back works.
// Resolved from existing routes: an anchor naming a missing route throws on launch.
const homeRoutes =
  __DEV__ && isEmbeddedWeb
    ? require.context(
        "./",
        true,
        /^\.\/(?:(?:\([^/]+\)\/)?index|\([^/]+\)\/_layout)\.[jt]sx?$/,
      )
    : null;

/** Returns the route name of the app's home screen, or undefined when there is no single one. */
function findHomeRoute(routeFiles: string[]): string | undefined {
  const groups = routeFiles
    .filter((file) => /\/index\.[jt]sx?$/.test(file))
    .map((file) => /^\.\/(\([^/]+\))\//.exec(file)?.[1]);
  if (groups.includes(undefined)) return "index";
  if (groups.length !== 1) return undefined;
  // A group without its own _layout names its home route "(group)/index".
  const group = groups[0];
  // Expo Router splits an array group such as "(home,search)" into routes named per member.
  if (group?.includes(",")) return undefined;
  return routeFiles.some((file) => file.startsWith(`./${group}/_layout.`))
    ? group
    : `${group}/index`;
}

export const unstable_settings = {
  get anchor() {
    return homeRoutes ? findHomeRoute(homeRoutes.keys()) : undefined;
  },
};

export default function RootLayout() {
  const t = useT();
  const scheme = useAppColorScheme();
  const entranceReady = useEntranceReady();
  const [fontsReady, fontsFailed] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
  });

  useLayoutEffect(() => {
    // Native applies app.json's userInterfaceStyle itself; on web nothing reads it, so seed NativeWind's store.
    if (Platform.OS !== "web") return;
    colorScheme.set(
      userInterfaceStyle === "automatic" ? "system" : userInterfaceStyle,
    );
  }, []);

  // Light by default; dark only when the person turned it on in Settings. Runs after the seed above.
  const [appearanceReady, setAppearanceReady] = useState(false);
  useLayoutEffect(() => {
    // The saved language is read alongside, so the first screen is never drawn in the wrong one.
    void Promise.all([loadAppearance(), loadLanguage(), loadDatePalette(), loadHolidayCountry()]).finally(() => setAppearanceReady(true));
  }, []);

  useLayoutEffect(() => {
    // NativeWind's web store follows the OS while unpinned but only toggles <html>'s `dark` class from set().
    if (Platform.OS !== "web") return;
    document.documentElement.classList.toggle("dark", scheme === "dark");
  }, [scheme]);

  // The colour set picked in Settings recolours the whole app: its variables are laid over the stylesheet's.
  const colorSet = useDatePalette();
  const colorVars = useMemo(() => themeVars(scheme, colorSet), [scheme, colorSet]);
  const navigation = useMemo(() => navigationTheme(scheme, colorSet), [scheme, colorSet]);
  useLayoutEffect(() => {
    // On web, layers drawn outside the app's root (toasts, menus) read the variables from the page itself.
    if (Platform.OS !== "web") return;
    for (const [name, value] of Object.entries(colorVars)) document.documentElement.style.setProperty(name, value);
  }, [colorVars]);

  // Screens with a bar: the web preview needs the ground's colour set by hand, the phones use their own.
  const plainHeader = {
    headerShown: true,
    headerShadowVisible: false,
    headerBackTitle: t("Back"),
    headerStyle:
      Platform.OS === "web"
        ? { backgroundColor: themeColors(scheme, colorSet).background }
        : undefined,
  };

  // A few milliseconds on Android and web, while storage answers which screens have had their entrance.
  // The fonts ship with the app; if they fail to load the system face stands in.
  if (!entranceReady || !appearanceReady || (!fontsReady && !fontsFailed)) return null;

  return (
    // Native gesture components need this root, and Expo Router does not provide it.
    <GestureHandlerRootView style={[{ flex: 1 }, vars(colorVars)]}>
      <SafeAreaProvider>
        <LovablePreviewErrorReporter>
          <LovablePreviewSafeArea>
            <LovableSimulatorGuard>
              <ThemeProvider value={navigation}>
                <LovablePreviewTextSelection />
                <ReduceMotionSync />
                <OSBridge />
                <PushBridge />
                <AuthLinkBridge />
                <AnalyticsBridge />
                <StatusBar style="auto" />
                <LovableApiGate>
                  <ExpandHost>
                    <Stack
                      screenOptions={{
                        headerShown: false,
                        ...platformStackOptions,
                      }}
                    >
                      <Stack.Screen
                        name="login"
                        options={{ ...plainHeader, title: "" }}
                      />
                      <Stack.Screen name="signup" options={{ ...plainHeader, title: "" }} />
                      <Stack.Screen name="forgot-password" options={{ ...plainHeader, title: "" }} />
                      <Stack.Screen name="plan/[id]" options={{ ...plainHeader, title: "" }} />
                      <Stack.Screen name="person/[id]" options={{ ...plainHeader, title: "" }} />
                      <Stack.Screen name="group/[id]" options={{ ...plainHeader, title: "" }} />
                      <Stack.Screen name="activity" options={{ ...plainHeader, title: t("Notifications") }} />
                      <Stack.Screen name="settings" options={{ ...plainHeader, title: t("Settings") }} />
                      <Stack.Screen name="blocked" options={{ ...plainHeader, title: t("Blocked people") }} />
                      <Stack.Screen name="legal" options={{ ...plainHeader, title: t("Privacy and terms") }} />
                      <Stack.Screen name="delete-account" options={{ ...plainHeader, title: "" }} />
                      <Stack.Screen
                        name="edit-profile"
                        options={{ ...plainHeader, title: t("Edit profile"), presentation: "modal" }}
                      />
                      <Stack.Screen
                        name="group/new"
                        options={{ ...plainHeader, title: t("New group"), presentation: "modal" }}
                      />
                      <Stack.Screen
                        name="report"
                        options={{ ...plainHeader, title: t("Report"), presentation: "modal" }}
                      />
                      <Stack.Screen
                        name="photo"
                        options={{ ...plainHeader, title: t("Photo"), presentation: "modal" }}
                      />
                      <Stack.Screen name="vote/[id]" options={{ ...plainHeader, title: t("Vote"), presentation: "modal" }} />
                      <Stack.Screen
                        name="pick/[id]"
                        options={{ ...plainHeader, title: t("Pick the winners"), presentation: "modal" }}
                      />
                      <Stack.Screen
                        name="create"
                        options={{
                          ...plainHeader,
                          title: t("New plan"),
                          presentation: "modal",
                        }}
                      />
                    </Stack>
                  </ExpandHost>
                </LovableApiGate>
                <ToastHost />
              </ThemeProvider>
            </LovableSimulatorGuard>
          </LovablePreviewSafeArea>
        </LovablePreviewErrorReporter>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
