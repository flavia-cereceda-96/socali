import { createFileRoute } from "@tanstack/react-router";
import InviteEventPage from "@/pages/InviteEventPage";

export const Route = createFileRoute("/invite/event/$token")({
  component: InviteEventPage,
});
