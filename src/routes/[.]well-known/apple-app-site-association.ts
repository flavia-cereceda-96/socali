import { createFileRoute } from "@tanstack/react-router";

import { IOS_APP_ID, IOS_APP_LINK_PATHS } from "@/lib/appLinks";

/**
 * The file iPhones read from the live site to learn which links belong to the Cali app. With it, a plan's invite
 * link opens the app when it is installed and this website when it is not.
 */
export const Route = createFileRoute("/.well-known/apple-app-site-association")(
  {
    server: {
      handlers: {
        GET: async () =>
          Response.json(
            {
              applinks: {
                apps: [],
                details: [
                  {
                    appID: IOS_APP_ID,
                    appIDs: [IOS_APP_ID],
                    paths: IOS_APP_LINK_PATHS,
                    components: IOS_APP_LINK_PATHS.map((path) => ({
                      "/": path,
                    })),
                  },
                ],
              },
            },
            { headers: { "Cache-Control": "public, max-age=3600" } },
          ),
      },
    },
  },
);
