import { msg } from "./i18n-core";
import type { AndroidSymbol } from "expo-symbols";
import type { SFSymbol } from "sf-symbols-typescript";

import type { TabAction } from "@/components/tab-action-shared";

export interface AppTab {
  /** Route name under `app/(tabs)/`. */
  name: "home" | "calendar" | "friends" | "profile";
  title: string;
  sf: { default: SFSymbol; selected: SFSymbol };
  md: AndroidSymbol;
  web: string;
}

// The app's main sections, in bar order. Both tab layouts map over this list.
export const TABS: AppTab[] = [
  { name: "home", title: msg("Home"), sf: { default: "house", selected: "house.fill" }, md: "home", web: "home" },
  {
    name: "calendar",
    title: msg("Calendar"),
    sf: { default: "calendar", selected: "calendar" },
    md: "calendar_month",
    web: "calendar_month",
  },
  { name: "friends", title: msg("Friends"), sf: { default: "person.2", selected: "person.2.fill" }, md: "group", web: "group" },
  { name: "profile", title: msg("Profile"), sf: { default: "person", selected: "person.fill" }, md: "person", web: "person" },
];

// A light tint of the accent for Android's selected-tab pill when Material colours are unavailable.
export const accentTint = "#ebe5ff";

// Making a plan is the app's main action: it sits with the tab bar on every platform.
export const tabAction: TabAction = { title: msg("New plan"), sf: "plus", md: "add", web: "add", href: "/create" };
