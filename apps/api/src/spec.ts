import { z } from "zod";
import {
  booking,
  registration,
  credentials,
  password,
  review,
  listing,
  dates,
} from "@cro/shared";
const paths: Record<string, Record<string, unknown>> = {};
function route(
  method: string,
  path: string,
  summary: string,
  auth = false,
  body?: z.ZodType,
  query: string[] = [],
  status = 200,
) {
  const params: unknown[] = query.map((name) => ({
    name,
    in: "query",
    required: path !== "/properties" && ["start", "end"].includes(name),
    schema: { type: "string" },
  }));
  for (const [, name] of path.matchAll(/\{(\w+)\}/g))
    params.push({
      name,
      in: "path",
      required: true,
      schema: { type: "string" },
    });
  paths[path] ??= {};
  paths[path][method] = {
    summary,
    parameters: params,
    security: auth ? [{ bearer: [] }] : [],
    requestBody: body
      ? {
          required: true,
          content: {
            "application/json": {
              schema: z.toJSONSchema(body, { io: "input" }),
            },
          },
        }
      : undefined,
    responses: {
      [status]: { description: "OK" },
      default: { description: "Error code in error field" },
    },
  };
}
route("get", "/properties", "Search rentals", false, undefined, [
  "q",
  "start",
  "end",
  "province",
  "canton",
  "district",
  "minPrice",
  "rooms",
  "guests",
  "sort",
  "features",
  "maxPrice",
  "limit",
  "page",
]);
route("get", "/properties/{id}", "Rental details");
route(
  "get",
  "/properties/{id}/availability",
  "Availability",
  false,
  undefined,
  ["start", "end"],
);
route("get", "/properties/{id}/reviews", "Recent reviews");
route(
  "put",
  "/properties/{id}/reviews",
  "Write or replace my review, after a completed stay",
  true,
  review,
  [],
  204,
);
route("get", "/locations", "Location filters");
route("get", "/insurance", "Optional insurance");
route("post", "/auth/register", "Register", false, registration, [], 201);
route("post", "/auth/login", "Sign in", false, credentials);
route("delete", "/auth/session", "Sign out", true, undefined, [], 204);
route("get", "/me", "Profile", true);
route(
  "put",
  "/me/password",
  "Change password",
  true,
  z.object({ current: password, password }),
  [],
  204,
);
route("get", "/me/favorites", "Saved rentals", true);
route(
  "put",
  "/me/favorites/{id}",
  "Save or remove rental",
  true,
  z.object({ saved: z.boolean() }),
  [],
  204,
);
route("get", "/reservations", "My stays", true);
route(
  "post",
  "/reservations",
  "Hold for 15 minutes, up to 3 at a time and 365 days ahead",
  true,
  booking,
  [],
  201,
);
route("post", "/reservations/{id}/confirm", "Simulate payment", true);
route("post", "/reservations/{id}/cancel", "Cancel stay", true);
route(
  "get",
  "/properties/{id}/calendar",
  "Occupied nights, up to 93 days",
  false,
  undefined,
  ["start", "end"],
);
route(
  "patch",
  "/me",
  "Edit display name",
  true,
  registration.pick({ name: true }),
  [],
  204,
);
route("get", "/me/reviews", "My reviews", true);
route(
  "post",
  "/auth/forgot",
  "Email a password reset link",
  false,
  credentials.pick({ email: true }),
  [],
  204,
);
route(
  "post",
  "/auth/reset",
  "Set a new password with a reset token",
  false,
  z.object({ token: z.string(), password }),
  [],
  204,
);
route("get", "/exchange", "Colones per dollar and its date");
route("get", "/photos/{id}", "Rental photo as JPEG");
route(
  "get",
  "/host/summary",
  "Monthly occupancy and confirmed arrival revenue",
  true,
  undefined,
  ["month"],
);
route("get", "/host/properties", "My rentals", true);
route("post", "/host/properties", "Create a rental", true, listing, [], 201);
route("get", "/host/properties/{id}", "One of my rentals", true);
route("put", "/host/properties/{id}", "Edit a rental", true, listing, [], 204);
route(
  "post",
  "/host/properties/{id}/photos",
  "Add a photo. The body is the JPEG, PNG or WebP file",
  true,
  undefined,
  [],
  201,
);
route(
  "delete",
  "/host/properties/{id}/photos/{photo}",
  "Remove a photo",
  true,
  undefined,
  [],
  204,
);
route("get", "/host/properties/{id}/stays", "Bookings and blocks", true);
route(
  "post",
  "/host/properties/{id}/blocks",
  "Block nights",
  true,
  dates,
  [],
  201,
);
route("delete", "/host/blocks/{id}", "Unblock", true, undefined, [], 204);
route("get", "/inbox", "My conversations and booking notifications", true);
route(
  "post",
  "/inbox/read",
  "Read booking notifications",
  true,
  undefined,
  [],
  204,
);
route(
  "post",
  "/properties/{id}/conversation",
  "Open a conversation with the host",
  true,
);
route("get", "/conversations/{id}", "Read messages", true);
route(
  "post",
  "/conversations/{id}",
  "Send a message",
  true,
  z.object({ body: z.string().min(1).max(1000) }),
  [],
  201,
);
route(
  "post",
  "/conversations/{id}/read",
  "Mark received messages read",
  true,
  z.object({ last: z.string() }),
  [],
  204,
);
route(
  "get",
  "/reservations/{id}/receipt",
  "Download confirmed booking PDF",
  true,
);
export const spec = {
  openapi: "3.1.0",
  info: { title: "CroAlquileres", version: "2.0.0" },
  servers: [{ url: "/api/v1" }],
  components: {
    securitySchemes: { bearer: { type: "http", scheme: "bearer" } },
  },
  paths,
};
