# Data model

`types/content.ts` is the single source of truth for persisted content. This
document describes every entity in that module: fields, TypeScript types,
required/optional status, relations and cardinality, enums, uniqueness rules,
localization, and the shape of `Entry.data` for each field type.

The whole workspace is persisted as one `WorkspaceSnapshot` (local storage key
`forma-workspace-v4`, version `4`). Reads and writes go through
`ContentRepository` (`lib/content/repository.ts`); no screen touches storage
directly.

Notation: **required** means the property is present on the type. Properties
marked “optional” use `?:` and may be absent. `Schema.id` and `Entry.id` mean
the entity identities, not database conventions.

## Enums and value unions

Enums are `as const` arrays, so their values are the runtime allowlist.

### `FieldType` (`FIELD_TYPES`)

`Text`, `Textarea`, `Rich Text`, `Number`, `Decimal`, `Boolean`, `Date`,
`DateTime`, `Email`, `URL`, `Color`, `Select`, `Multi-select`, `Radio`,
`Checkbox`, `Media`, `Multiple Media`, `Relation`, `JSON`, `UID`, `Component`,
`Dynamic Zone`.

### `EntryStatus` (`ENTRY_STATUSES`)

`Draft`, `In Review`, `Scheduled`, `Published`, `Archived`.
New entries default to `Draft`.

### `SchemaKind` (`SCHEMA_KINDS`)

`Collection Type`, `Single Type`, `Component`.
The value only classifies the schema in this client; it does not change the
stored shape of entries or change cardinality.

### `MediaKind` (`MEDIA_KINDS`)

`Image`, `Document`, `Video`, `Audio`.

### `ApiClientStatus` (`API_CLIENT_STATUSES`)

`Active`, `Inactive`, `Revoked`.

### `PermissionModule` (`PERMISSION_MODULES`)

`content`, `content-types`, `components`, `media`, `pages`, `publishing`,
`users`, `roles`, `menus`, `api-management`, `webhooks`, `settings`,
`activity-logs`.

### `PermissionAction` (`PERMISSION_ACTIONS`)

`read`, `create`, `update`, `delete`, `publish`, `approve`, `manage`.

### `LocaleDirection`

`"ltr" | "rtl"`.

### `RoleId`

`type RoleId = string`. Roles are workspace-configured
(`WorkspaceConfig.roles`), so the id is not a closed union. The built-in ids
written by `lib/permissions.ts` are `super-admin`, `administrator`, `editor`
and `author`; roles created in the Roles screen get a slug id
(`roleIdFromName`, suffixed `-2`, `-3`, … on collision).

### `ContentValue` / `ContentValues`

```ts
type ContentValues = { [key: string]: ContentValue };

type ContentValue =
  | string
  | number
  | boolean
  | null
  | AssetRef
  | EntryRef
  | EntryRef[]
  | BlockInstance[]
  | ContentValues
  | ContentValue[];
```

`ContentValues` is the open bag used by `Entry.data`, component instances and
block instances. Keys are `FieldDef.key` values, plus preserved internal keys.

## Reference types

### `AssetRef`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | `Asset.id`. A reference, never a copy of the binary or its URL. |
| `alt` | `string` | optional | Alternative text snapshot copied from the asset. |

### `EntryRef`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string \| null` | yes | `Entry.id`. `null` means a migrated legacy value could not be resolved to a real entry; `label` is kept so nothing is lost. |
| `label` | `string` | yes | Display label of the target entry. Preserved even when `id` is `null`. |
| `type` | `string` | optional | `Schema.id` of the referenced entry's content type. |

### `BlockInstance`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | Stable block id. Assigned once at creation/migration and never recomputed. |
| `component` | `string` | yes | `Schema.id` of the component schema rendered by the block. |
| `fields` | `ContentValues` | yes | Values keyed by the component schema's `FieldDef.key`. |

## Content modeling

### `FieldDef`

One field definition inside a `Schema`.

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `key` | `string` | yes | Stable machine key (lowercase `snake_case`). Uniqueness: unique within its `Schema`. Generated from the label via `fieldKeyFromLabel` / `uniqueFieldKey`. `Entry.data` is keyed by this, never by `name`. |
| `name` | `string` | yes | Display label shown to editors. Not an identity; renaming keeps values. |
| `type` | `FieldType` | yes | Determines the value shape stored under `key`. |
| `required` | `boolean` | optional | Editor/validator requirement. When absent, treated as not required. |
| `localized` | `boolean` | optional | Marks the field as translatable. See [Localization](#localization). |
| `help` | `string` | optional | Help text shown under the input. |
| `options` | `string[]` | required in the app for `Select`, `Multi-select`, `Radio` and `Checkbox` | Allowed values; at least one, trimmed and unique. |
| `target` | `string` | optional | `Schema.id` of the related collection; used by `Relation`. |
| `cardinality` | `"one" \| "many"` | optional | Relation cardinality. Absent is treated as `"one"`. |
| `min` | `number` | optional | Minimum for `Number` / `Decimal`. |
| `max` | `number` | optional | Maximum for `Number` / `Decimal`. |
| `minLength` | `number` | optional | Minimum length for text-like fields. |
| `maxLength` | `number` | optional | Maximum length for text-like fields. |
| `precision` | `number` | optional | Decimal places for `Decimal`. |
| `multiple` | `boolean` | optional | Media accepts more than one asset. The array shape itself comes from the `Multiple Media` type. |
| `component` | `string` | optional | `Schema.id` of the single nested component; used by `Component`. |
| `components` | `string[]` | optional | Allowed `Schema.id` values for `Dynamic Zone` blocks. |
| `mediaTypes` | `MediaKind[]` | optional | Accepted asset kinds for media fields. |
| `legacy` | `Record<string, string>` | optional | Preserved metadata with no typed home during migration (for example an unknown original `type`). |

### `Schema`

A content type, single type or component definition.

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | Stable identity used by entries, relations and blocks. Uniqueness: unique across `WorkspaceSnapshot.schemas`. A schema created in the app sets `id` equal to `api`; migrated ids stay stable. |
| `name` | `string` | yes | Display name. Not an identity. |
| `api` | `string` | yes | API identifier. Must match `^[a-z][a-z0-9-]{1,63}$` (no dots) and must not be one of `admin`, `api`, `auth`, `components`, `content-types`, `entries`, `health`, `locales`, `media`, `menus`, `permissions`, `roles`, `settings`, `users`. Uniqueness: unique across content types; the create dialog rejects a duplicate with “This API identifier already exists”. |
| `kind` | `SchemaKind` | yes | `Collection Type`, `Single Type` or `Component`. |
| `icon` | `string` | yes | Icon token name. |
| `description` | `string` | yes | Free text. |
| `version` | `number` | yes | Definition version, starting at `1` for migrated schemas. |
| `titleField` | `string` | optional | `FieldDef.key` whose value becomes `Entry.title`. Set on every schema edit: when absent or stale it falls back to the default title field. |
| `fields` | `FieldDef[]` | yes | Ordered field definitions. |
| `createdAt` | `string` | yes | ISO 8601 timestamp. |
| `updatedAt` | `string` | yes | ISO 8601 timestamp. |
| `legacy` | `Record<string, string>` | optional | Preserved metadata from migration (for example an unknown original `kind`). |

`titleField` resolution: the stored `FieldDef.key` when it matches a field;
otherwise the first required text-like field (`Text`, `UID`, `Email`, `URL`),
then the first text-like field (`defaultTitleField` in `lib/content/title.ts`),
then the first field.

## Content

### `Entry`

A stored content item. One `Entry` is one locale of a document.

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | Unique across `WorkspaceSnapshot.entries`. |
| `type` | `string` | yes | `Schema.id` of the entry's content type. |
| `title` | `string` | yes | Derived from `Entry.data[Schema.titleField]` by `deriveEntryTitle`. Every save path recomputes it, so it never drifts from `data`. Falls back to the previous title when the field is empty. |
| `status` | `EntryStatus` | yes | See enum above. |
| `authorId` | `string` | yes | `WorkspaceUser.id`. Not a hard foreign key: unknown ids render as “Unknown user”. |
| `locale` | `string` | yes | `Locale.code`. Defaults to `WorkspaceSettings.defaultLocale`, else the first enabled locale, else `"en"`. |
| `createdAt` | `string` | yes | ISO 8601 timestamp. |
| `updatedAt` | `string` | yes | ISO 8601 timestamp; drives list order and relative labels. |
| `data` | `ContentValues` | yes | Values keyed by `FieldDef.key`. Shape per type in the next section. |

### `Entry.data` shape per field type

`data` holds the current value for each schema field. Missing or `null`
mean “empty”. Field defaults for new entries come from `buildDefaultData`
(`lib/content/values.ts`).

| `FieldType` | Stored shape | Empty/default | Notes |
| --- | --- | --- | --- |
| `Text` | `string` | `""` | |
| `Textarea` | `string` | `""` | Multi-line text. |
| `Rich Text` | `string` | `""` | Markdown-ish text; the editor inserts formatting tokens. |
| `UID` | `string` | `""` | URL-friendly identifier. No uniqueness is enforced by the editor; the slug is used to match translations. |
| `Email` | `string` | `""` | Validated as an email when non-empty. |
| `URL` | `string` | `""` | Validated as a URL when non-empty. |
| `Color` | `string` | `""` | Color string from a color input. |
| `Date` | `string` | `""` | Date input string (`YYYY-MM-DD`). |
| `DateTime` | `string` | `""` | `datetime-local` input string. |
| `Number` | `number \| null` | `null` | Parsed to a number on input; `null` when cleared. |
| `Decimal` | `number \| null` | `null` | Same as `Number`; `precision`, `min`, `max` apply. |
| `Boolean` | `boolean` | `false` | |
| `Select` | `string` | `""` | One of `FieldDef.options`; empty string when unset. |
| `Radio` | `string` | `""` | Same as `Select`; rendered as a select in the editor. |
| `Multi-select` | `string[]` | `[]` | Comma-separated editing, stored as a trimmed string list. |
| `Checkbox` | `string[]` | `[]` | Selected option values. Without options it stores `["Enabled"]` or `[]`. |
| `Media` | `AssetRef \| null` | `null` | Single asset reference. |
| `Multiple Media` | `AssetRef[]` | `[]` | Ordered asset references. |
| `Relation` (`cardinality` `"one"`) | `EntryRef \| null` | `null` | |
| `Relation` (`cardinality` `"many"`) | `EntryRef[]` | `[]` | |
| `JSON` | `ContentValue` (any JSON value) | `null` | Migrated strings are parsed; the current editor stores the textarea string. |
| `Component` | `{ component: string; fields: ContentValues }` or `{}` | `{}` | `component` is a `Schema.id`. |
| `Dynamic Zone` | `BlockInstance[]` | `[]` | Each block carries its own `id`, `component` and `fields`. |

Preserved values: a value that cannot be represented by the typed model is
stored verbatim under an internal key built by `internalKeyFor` (prefix
`__legacy`, e.g. `__legacyStatus`). Internal keys are skipped by the form
schema, never edited, and survive saves.

### `Asset`

Media library item.

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | Unique; referenced by `AssetRef.id`. |
| `name` | `string` | yes | Display/file name. Migration resolves legacy media strings by lowercase `name`. |
| `type` | `MediaKind` | yes | |
| `sizeBytes` | `number` | yes | Size in bytes. |
| `mimeType` | `string` | yes | |
| `color` | `string` | yes | Preview background token. |
| `art` | `string` | yes | Preview art token. |
| `alt` | `string` | yes | Alternative text (may be empty). |
| `createdAt` | `string` | yes | ISO 8601 timestamp. |
| `updatedAt` | `string` | yes | ISO 8601 timestamp. |
| `url` | `string` | optional | External/preview URL when one exists. |

## Access control and workspace configuration

### `WorkspaceRole`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `RoleId` | yes | Unique across `WorkspaceConfig.roles`. Presets above; custom roles slugged from their name. |
| `name` | `string` | yes | Display name. |
| `description` | `string` | optional | |
| `permissions` | `RolePermissions` | yes | `Record<PermissionModule, PermissionAction[]>`. Every module key is present; actions are the granted subset. |

Access is checked per module/action (`hasPermission`). Administration screens
are gated by `roles: manage`, never by role name or id. The built-in
`super-admin` role is read-only in the Roles screen, and saving is blocked when
it would remove `manage` on `roles` from the last role that has it.

### `Locale`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `code` | `string` | yes | Language-REGION identifier, e.g. `en`, `fr-FR`. Used as the lookup key (`Entry.locale`, `MenuDefinition.locale`, `Locale.fallback`). The add dialog does not explicitly reject a duplicate code. |
| `label` | `string` | yes | Display name. |
| `direction` | `LocaleDirection` | yes | `ltr` or `rtl`. |
| `fallback` | `string \| null` | yes | `Locale.code` of the fallback locale, or `null`. |
| `enabled` | `boolean` | yes | Disabled locales are hidden from entry filters and editors, but existing entries keep their data. |

### `MenuItem`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | Unique within the menu tree. |
| `label` | `string` | yes | Navigation label. |
| `href` | `string` | yes | Destination. |
| `children` | `MenuItem[]` | yes | Recursive child items; empty array for a leaf. |

### `MenuDefinition`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | Unique across `WorkspaceConfig.menus`. |
| `name` | `string` | yes | Menu name. |
| `description` | `string` | optional | |
| `locale` | `string` | yes | `Locale.code` this menu is authored for. |
| `items` | `MenuItem[]` | yes | Root items. |
| `updatedAt` | `string` | optional | ISO 8601 timestamp; migration supplies a seed value when absent. |

### `WorkspaceUser`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | Unique. Referenced by `Entry.authorId`. |
| `name` | `string` | yes | Display name. |
| `email` | `string` | yes | Not enforced unique by the editor. |
| `roleId` | `RoleId` | yes | `WorkspaceRole.id`. A value that matches no role is remapped to the default role on load. |
| `active` | `boolean` | yes | Inactive users are not offered as authors. |
| `createdAt` | `string` | yes | ISO 8601 timestamp. |
| `updatedAt` | `string` | yes | ISO 8601 timestamp. |
| `lastLoginAt` | `string` | optional | ISO 8601 timestamp; absent when the user has never signed in. |

### `WorkspaceSettings`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `workspaceName` | `string` | yes | |
| `cmsName` | `string` | yes | |
| `timezone` | `string` | yes | |
| `adminEmail` | `string` | yes | |
| `defaultLocale` | `string` | yes | `Locale.code` used for new entries. |
| `fallbackLocale` | `string \| null` | yes | |
| `maxUploadMb` | `number` | yes | Upload limit shown in Media settings. |
| `pageSize` | `number` | yes | Default list page size. |
| `maxPageSize` | `number` | yes | Maximum list page size. |
| `previewUrlTemplate` | `string` | yes | Preview URL pattern. |

### `WorkspaceConfig`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `roles` | `WorkspaceRole[]` | yes | At least one role after load; an unusable config falls back to the seed. |
| `locales` | `Locale[]` | yes | |
| `menus` | `MenuDefinition[]` | yes | |
| `users` | `WorkspaceUser[]` | yes | |
| `settings` | `WorkspaceSettings` | yes | |

## API clients and webhooks

### `ApiClient`

Read-only API consumer. Only a token prefix is ever persisted; the full token
is shown once and never stored.

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | Unique. |
| `name` | `string` | yes | |
| `description` | `string` | yes | |
| `scopes` | `string[]` | yes | Granted scope identifiers. |
| `status` | `ApiClientStatus` | yes | `Active`, `Inactive`, `Revoked`. |
| `createdAt` | `string` | yes | ISO 8601 timestamp. |
| `expiresAt` | `string \| null` | yes | ISO 8601 timestamp or `null`. |
| `lastUsedAt` | `string \| null` | yes | ISO 8601 timestamp or `null`. |
| `tokenPrefix` | `string` | yes | First characters of the token, for identification only. |

### `WebhookDelivery`

One recorded delivery attempt. Embedded in its `Webhook`; at most the 50 most
recent deliveries are retained per webhook.

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | Unique within the webhook. |
| `event` | `string` | yes | Event name that triggered the delivery. |
| `statusCode` | `number \| null` | yes | HTTP status, `null` when no response was received. |
| `succeeded` | `boolean` | yes | Outcome flag. |
| `attemptedAt` | `string` | yes | ISO 8601 timestamp. |
| `error` | `string` | optional | Failure detail. |

### `Webhook`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | Unique. |
| `name` | `string` | yes | |
| `url` | `string` | yes | Delivery endpoint. |
| `events` | `string[]` | yes | Subscribed event names. |
| `enabled` | `boolean` | yes | |
| `secretPrefix` | `string` | yes | Prefix of the signing secret; the secret itself is never stored. |
| `createdAt` | `string` | yes | ISO 8601 timestamp. |
| `deliveries` | `WebhookDelivery[]` | yes | Newest first; capped at 50 (oldest discarded). |

## Snapshot

### `WorkspaceMigration`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `version` | `number` | yes | Snapshot version produced by the migration. |
| `appliedAt` | `string` | yes | ISO 8601 timestamp. |
| `note` | `string` | yes | Human-readable description of what was migrated. |

### `WorkspaceSnapshot`

The full persisted payload (version `4`).

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `version` | `number` | yes | `4` for the current shape. Version `4` payloads are read as written; versions `3` and `2` and the pre-v2 legacy collections are migrated on load. |
| `schemas` | `Schema[]` | yes | Must be non-empty after load, otherwise the snapshot is rejected. |
| `entries` | `Entry[]` | yes | |
| `assets` | `Asset[]` | yes | |
| `apiClients` | `ApiClient[]` | yes | |
| `webhooks` | `Webhook[]` | yes | |
| `config` | `WorkspaceConfig` | yes | Roles, locales, menus, users and settings. |
| `role` | `RoleId` | yes | Current preview role. Must match a role in `config.roles`, otherwise the default role is used. |
| `migrations` | `WorkspaceMigration[]` | yes | Append-only audit of applied migrations. |

## Relations and cardinality

| From | To | Cardinality | How it is stored |
| --- | --- | --- | --- |
| `Schema` | `FieldDef` | 1 — 0..N | Embedded `fields[]`; order is significant. |
| `Schema.titleField` | `FieldDef.key` | 0..1 — 1 | String key inside the same schema. |
| `FieldDef.target` | `Schema` | 0..1 — 0..N | `Schema.id`, used by `Relation`. |
| `FieldDef.component` | `Schema` | 0..1 — 0..N | `Schema.id`, used by `Component`. |
| `FieldDef.components` | `Schema` | 0..N — 0..N | `Schema.id[]`, used by `Dynamic Zone`. |
| `Schema` | `Entry` | 1 — 0..N | `Entry.type` = `Schema.id`. |
| `Entry.authorId` | `WorkspaceUser` | 0..N — 1 | `WorkspaceUser.id`; unresolved ids display as “Unknown user”. |
| `Entry.locale` | `Locale.code` | 0..N — 1 | Locale code string. |
| `BlockInstance.component` | `Schema` | 0..N — 1 | `Schema.id`. |
| `AssetRef.id` | `Asset` | 0..N — 1 | `Asset.id`. |
| `EntryRef.id` | `Entry` | 0..N — 0..1 | `Entry.id`, `null` when unresolved. |
| `EntryRef.type` | `Schema` | 0..N — 0..1 | `Schema.id`. |
| `WorkspaceUser.roleId` | `WorkspaceRole` | 0..N — 1 | `WorkspaceRole.id`. |
| `Locale.fallback` | `Locale.code` | 0..N — 0..1 | Locale code string or `null`. |
| `MenuDefinition.locale` | `Locale.code` | 0..N — 1 | Locale code string. |
| `MenuItem` | `MenuItem` | 1 — 0..N | Recursive `children[]`. |
| `Webhook` | `WebhookDelivery` | 1 — 0..50 | Embedded `deliveries[]`, newest first. |
| `WorkspaceConfig` | `WorkspaceRole`, `Locale`, `MenuDefinition`, `WorkspaceUser` | 1 — 0..N each | Embedded arrays; plus one `WorkspaceSettings`. |
| `WorkspaceSnapshot` | all collections and `WorkspaceConfig` | 1 — 0..N | Root payload. |

`Schema.id`, `Entry.id`, `Asset.id`, `WorkspaceRole.id`, `WorkspaceUser.id`,
`MenuDefinition.id`, `ApiClient.id` and `Webhook.id` are stable string
identities. `Schema.api` and `FieldDef.key` (within its schema) are the other
enforced uniqueness rules; these are not enforced by the model: schema `name`,
`Entry.title`, user `email`, `Locale.code` duplicates.

## Localization

- `Entry.locale` is required: each entry stores exactly one locale's values.
  There is no per-locale map inside `data`.
- `FieldDef.localized` marks fields intended for translation. It is metadata
  shown in the schema panel; it does not change how values are stored.
- A translation is a separate `Entry` with the same `type` and the same `UID`
  value (the slug), in a different locale. The editor resolves translations by
  matching `type` + slug + locale; no translation id is persisted.
- `Locale.fallback` names the locale to fall back to, and
  `WorkspaceSettings.defaultLocale` (with `fallbackLocale`) sets the defaults
  for new entries.
- `Locale.direction` (`ltr` / `rtl`) is applied to the editor for that locale.
- `Locale.enabled` controls whether a locale is offered in entry filters and
  editors; existing entries in a disabled locale keep their data.
