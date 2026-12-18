import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import RequestsPage from "@/pages/RequestsPage";

function RouteComponent() {
  const authed = useAuthed();
  return authed ? <RequestsPage /> : <Navigate to="/login" replace />;
}

export const Route = createFileRoute("/requests")({
  component: RouteComponent,
});
