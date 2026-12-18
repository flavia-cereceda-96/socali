import { createFileRoute } from "@tanstack/react-router";
import { LoginGate } from "@/components/RouteGates";
import { useAuthed } from "@/lib/session";

function RouteComponent() {
  const authed = useAuthed();
  return <LoginGate authed={authed} />;
}

export const Route = createFileRoute("/login")({
  component: RouteComponent,
});
