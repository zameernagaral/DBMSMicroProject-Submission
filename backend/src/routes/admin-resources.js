import { z } from "zod";
import { httpError } from "../config/transaction.js";

const catalog = {
  pages: "id slug title description published",
  sections:
    "id page_id title body position visible cta_label cta_path media_id",
  legal_documents: "slug title body published",
  media_assets: "id name alt mime",
  automations: "id name trigger condition action enabled interval_minutes",
  users: "user_id username email role created_at",
  games: "game_id name genre publisher",
  players: "player_id gamer_tag email date_of_birth country",
  coaches: "coach_id full_name email phone",
  teams: "team_id game_id coach_id name region points",
  team_members: "team_member_id team_id player_id join_date leave_date role",
  venues: "venue_id name city country capacity",
  tournaments:
    "tournament_id game_id venue_id name start_date end_date prize_pool status",
  matches:
    "match_id tournament_id venue_id round_number match_number scheduled_at status",
  sponsors: "sponsor_id name contact_email website",
  tournament_teams: "tournament_id team_id seed_number",
  match_teams: "match_id team_id slot_number",
  match_results: "match_id team_id score is_winner",
  tournament_sponsors: "tournament_id sponsor_id amount agreement_date",
  prizes: "prize_id tournament_id placement amount team_id player_id",
};
export const domainNames = Object.keys(catalog).slice(6);

const compound = {
  tournament_teams: ["tournament_id", "team_id"],
  match_teams: ["match_id", "team_id"],
  match_results: ["match_id", "team_id"],
  tournament_sponsors: ["tournament_id", "sponsor_id"],
};

export function resource(name) {
  if (!Object.hasOwn(catalog, name))
    throw httpError(404, "Unknown collection.");
  const fields = catalog[name].split(" ");
  const keys = Object.hasOwn(compound, name) ? compound[name] : null;
  return keys
    ? {
        name,
        fields: ["record_key", ...fields],
        key: "record_key",
        keys,
        identity: `concat_ws(',',${keys.join(",")})`,
      }
    : { name, fields, key: fields[0], identity: fields[0], keys: null };
}

export const internalPath = z
  .string()
  .max(200)
  .regex(/^\/(?!\/)[a-z0-9/#?&=_-]*$/i);
const title = z.string().trim().min(1).max(200);
const copy = z.string().max(20000);
const link = z.strictObject({ label: title, to: internalPath });
const nav = z
  .array(
    z.union([
      link,
      z.strictObject({ label: title, links: z.array(link).max(20) }),
    ]),
  )
  .max(20);
const hex = z.string().regex(/^#[\da-f]{6}$/i);
const section = z.strictObject({ title, body: copy });
export const settingsSchema = z
  .strictObject({
    businessName: title,
    wordmark: z.string().trim().min(1).max(20),
    businessAddress: copy.nullable(),
    supportEmail: z.union([z.email(), z.literal("")]),
    description: copy,
    theme: z.strictObject(
      Object.fromEntries(
        ["--bg", "--surface", "--ink", "--muted", "--line", "--accent"].map(
          (key) => [key, hex.optional()],
        ),
      ),
    ),
    publicNav: nav,
    userNav: nav,
    footerLinks: z.array(link).max(20),
    hero: section.extend({
      eyebrow: title,
      action: title,
      caption: title,
      toggle: title,
    }),
    pricing: section,
    faqTitle: title,
    faqs: z.array(section).max(30),
    maintenance: z.boolean().optional(),
  })
  .partial();

const schemas = {
  pages: z.strictObject({
    slug: z
      .string()
      .max(80)
      .regex(/^[a-z][a-z0-9-]*$/),
    title,
    description: copy,
    published: z.boolean(),
  }),
  sections: z.strictObject({
    page_id: z.number().int().positive(),
    title,
    body: copy,
    position: z.number().int().min(0),
    visible: z.boolean(),
    cta_label: title.nullable(),
    cta_path: internalPath.nullable(),
    media_id: z.number().int().positive().nullable(),
  }),
  legal_documents: z.strictObject({
    slug: z.enum(["privacy", "terms", "cookies", "refund"]),
    title,
    body: copy,
    published: z.boolean(),
  }),
  automations: z.strictObject({
    name: title,
    trigger: z.enum([
      "manual",
      "cron",
      "content.saved",
      "privacy.fulfilled",
      "roster.requested",
      "roster.resolved",
      "roster.lock_changed",
    ]),
    condition: z.string().max(100),
    action: z.enum(["record", "webhook", "email"]),
    enabled: z.boolean(),
    interval_minutes: z.number().int().min(1).max(10080),
  }),
};

export function input(schema, value) {
  const parsed = schema.safeParse(value);
  if (!parsed.success)
    throw httpError(
      400,
      parsed.error.issues
        .map((issue) => issue.path.join(".") + " " + issue.message)
        .join("; "),
    );
  return parsed.data;
}

export function changes(model, body, create = false) {
  const schema = schemas[model.name];
  if (schema) {
    const data = input(schema.partial(), body);
    if (!create && model.name === "legal_documents" && "slug" in data)
      throw httpError(400, "Policy slug is immutable.");
    if (model.name === "pages" && data.slug === "home")
      throw httpError(400, "Home is reserved.");
    return data;
  }
  return input(
    z.strictObject(
      Object.fromEntries(
        model.fields
          .slice(1)
          .filter((field) => create || !model.keys?.includes(field))
          .map((field) => [
            field,
            z
              .union([z.string().max(500), z.number(), z.boolean(), z.null()])
              .optional(),
          ]),
      ),
    ),
    body,
  );
}
