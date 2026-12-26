# n8n workflows

Importable n8n workflows that drive the LahLah Post API.

## `linkedin-post-from-topic.json`

Chat in a topic → an AI agent (MiniMax) writes a LinkedIn post → LahLah Post publishes it.

```
Chat trigger ──► AI Agent ──► Trim to 3000 ──► POST /api/upload_text ──► Reply in chat
                    ▲
                 MiniMax
```

### Import

n8n → **Workflows** → **Import from File** → pick `linkedin-post-from-topic.json`.

### 1. MiniMax credential

MiniMax has no dedicated n8n node, but its API is OpenAI-compatible — so the workflow uses the
**OpenAI Chat Model** node with the base URL overridden.

Create a credential of type **OpenAI** and set:

| Field | Value |
|---|---|
| API Key | your MiniMax API key |
| Base URL | `https://api.minimax.io/v1` |

Use `https://api.minimaxi.com/v1` for the mainland-China endpoint. Get a key at
<https://platform.minimax.io/>.

Then open the **MiniMax** node and select that credential (the import references a placeholder
ID that will not resolve on your instance). The model is `MiniMax-Text-01`.

### 2. LahLah Post API key

Create one in the app: **API Keys** → *Create key* (shown once). Then either

- set the environment variable `SOCIALPOST_API_KEY` on your n8n instance (what the workflow
  reads by default), or
- edit the **LahLah Post → LinkedIn** node and replace
  `Apikey {{ $env.SOCIALPOST_API_KEY }}` with `Apikey up_your_key_here`.

> n8n only exposes `$env` when `N8N_BLOCK_ENV_ACCESS_IN_NODE=false`. If the header comes through
> empty, hardcode the key or use a Header Auth credential instead.

### 3. Profile name

The `user` body field is the **profile name** from **User Management**, not an email. The
workflow sends `default`; change it if your profile is named something else, or the API replies:

```
Profile "default" not found. Create it in User Management first.
```

LinkedIn must be connected on that profile, or the post is rejected per-platform.

### Run it

Open the workflow → **Chat** → type a topic, e.g. *"why small teams should automate their
social posting"*. The agent drafts the post, publishes it, and replies with the live URL.

### What the API call looks like

`POST /api/upload_text`, `multipart/form-data`:

| Field | Value |
|---|---|
| `user` | profile name (e.g. `default`) |
| `platform[]` | `linkedin` (repeat the field for more platforms) |
| `title` | the post body — LinkedIn's `titleRole` is `caption`, so this is the text |

Header: `Authorization: Apikey <your-key>`.

Useful extras: `first_comment` (auto first comment), `scheduled_date` (ISO-8601, schedules
instead of posting now), `autogenerate=true` (server-side AI copy).

### Notes and limits

- **3000 characters.** LinkedIn rejects longer posts, so the Set node clamps the text. The
  system prompt also asks for 120–220 words.
- **`neverError: true`** on the HTTP node so a 4xx/5xx reaches the summary node with the real
  API error rather than failing the run opaquely.
- **The agent returns bare text.** The prompt forbids preambles and markdown so the output can
  go straight to the API without post-processing.
- **Test safely:** add a `scheduled_date` a few minutes out and delete it from the app's
  calendar, rather than publishing test posts to a real LinkedIn profile.
