import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import FeedbackBoardPage from "@/pages/FeedbackBoardPage";

function RouteComponent() {
  const authed = useAuthed();
  return authed ? <FeedbackBoardPage /> : <Navigate to="/login" replace />;
}

export const Route = createFileRoute("/feedback")({
  component: RouteComponent,
});
