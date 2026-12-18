import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import ResetPasswordPage from "@/pages/ResetPasswordPage";

function RouteComponent() {
  const authed = useAuthed();
  return !authed ? <ResetPasswordPage /> : <Navigate to="/" replace />;
}

export const Route = createFileRoute("/reset-password")({
  component: RouteComponent,
});
