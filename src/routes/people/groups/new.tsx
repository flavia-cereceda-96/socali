import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import CreateGroupPage from "@/pages/CreateGroupPage";

function RouteComponent() {
  const authed = useAuthed();
  return authed ? <CreateGroupPage /> : <Navigate to="/login" replace />;
}

export const Route = createFileRoute("/people/groups/new")({
  component: RouteComponent,
});
