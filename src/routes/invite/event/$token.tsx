import { createFileRoute } from "@tanstack/react-router";

import { getInvitePreview } from "@/lib/invite.functions";
import InviteEventPage from "@/pages/InviteEventPage";

const FALLBACK_TITLE = "You're invited · Cali";
const FALLBACK_DESCRIPTION =
  "Open the invite to see the plan and say if you're in.";

export const Route = createFileRoute("/invite/event/$token")({
  // Only for what a chat app shows when the link is pasted; the page reads the plan itself.
  loader: async ({ params }) => ({
    preview: await getInvitePreview({ data: { token: params.token } }),
  }),
  head: ({ loaderData }) => {
    const preview = loaderData?.preview;
    const title = preview?.title ?? FALLBACK_TITLE;
    const description = preview?.description ?? FALLBACK_DESCRIPTION;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        // A private invite: not something for search results.
        { name: "robots", content: "noindex" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "Cali" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        ...(preview
          ? [
              { property: "og:image", content: preview.image },
              { property: "og:image:width", content: "1200" },
              { property: "og:image:height", content: "630" },
              { name: "twitter:image", content: preview.image },
            ]
          : []),
      ],
    };
  },
  errorComponent: () => <InviteEventPage />,
  notFoundComponent: () => <InviteEventPage />,
  component: InviteEventPage,
});
