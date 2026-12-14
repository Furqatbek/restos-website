# Blog posts ready to publish

Each `.json` file here is one post in the shape `POST /api/posts` takes
(see `docs/blog-writing-guide.md`). Publish from the server:

```bash
cd /opt/restos && git pull
export ADMIN_TOKEN=$(grep ADMIN_TOKEN .env.local | cut -d= -f2)
curl -s -X POST https://restos.uz/api/posts \
  -H "Content-Type: application/json" -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d @content/posts/loyalty-card-uz.json
```

`"status": "published"` puts the post on the site at once and sends it to the
Telegram channel. Change it to `"draft"` to save without publishing. Running
the same file twice creates the post twice.
