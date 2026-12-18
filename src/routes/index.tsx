import { createFileRoute } from "@tanstack/react-router";
import { HomeGate } from "@/components/RouteGates";
import { useAuthed } from "@/lib/session";

function RouteComponent() {
  const authed = useAuthed();
  return <HomeGate authed={authed} />;
}

export const Route = createFileRoute("/")({
  component: RouteComponent,
});
