#!/usr/bin/env bash
# What the tag store and Vercel hold, in a few lines, and what needs Tom. Read-only: only SELECT and GET.
#   tools/tags/health.sh
# Exit 0 when all is fine; 1 when something needs Tom, with those lines first.
# The database address comes from ~/.config/ttdevs/ttshowcase-tags-db.url (like tags:sql) and the Vercel token from the
# Vercel CLI's own login file. Neither is printed: anything that looks like an address becomes <hidden>.
# Not here: production 5xx (Vercel has no log API for it).
# VERCEL_PROJECT, TAGS_WAIT_DAYS and the storage policy below can be changed from outside for a test.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1

key_file="$HOME/.config/ttdevs/ttshowcase-tags-db.url"
auth_file="${VERCEL_AUTH_FILE:-$HOME/.local/share/com.vercel.cli/auth.json}"
project="${VERCEL_PROJECT:-ttshowcase}"
wait_days="${TAGS_WAIT_DAYS:-7}"
# The storage policy the project was set to (Tom 11-29): days a preview, a production, a cancelled and a failed
# deployment are kept, and how many of the newest are kept whatever their age. A different value needs Tom.
want_policy="${VERCEL_POLICY:-7/14/7/7/10}"

for cmd in psql curl jq; do
  command -v "$cmd" >/dev/null || { echo "Couldn't find $cmd. Install it first" >&2; exit 1; }
done
[ -r "$key_file" ] || { echo "Couldn't find the tag store's address in ~/.config/ttdevs/ttshowcase-tags-db.url. Run: ttpass sync" >&2; exit 1; }
url="$(tr -d '\n' <"$key_file")"
hide() { sed -E 's#postgres(ql)?://[^[:space:]"'"'"']*#<hidden>#g'; }

red=()   # lines that need Tom
info=()  # the rest

# --- the tag store: one psql run, every row is  kind|a|b|c ---
rows="$(psql -X -At -F'|' -v ON_ERROR_STOP=1 "$url" 2>&1 <<SQL
select 'tags', status, wall, count(*) from tags group by status, wall order by status, wall;
select 'waiting', id, created_at::date, length(name) from tags
  where status = 'waiting' and created_at < now() - interval '$wait_days days' order by created_at;
select 'blocks', count(*) filter (where until > now()), count(*) filter (where until <= now()) from blocks;
select 'sends', count(*) from sends where at < now() - interval '30 days';
select 'size', pg_database_size(current_database());
select 'conn', coalesce(usename, '-'), count(*) from pg_stat_activity
  where datname = current_database() group by usename order by usename;
select 'norole' where not exists (select 1 from pg_roles where rolname = 'ttshowcase_site');
select 'grant', t.tablename, string_agg(p, ',' order by p) from pg_tables t
  cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) p
  where t.schemaname = 'public'
    and exists (select 1 from pg_roles where rolname = 'ttshowcase_site')
    and not has_table_privilege('ttshowcase_site', format('public.%I', t.tablename), p)
  group by t.tablename order by t.tablename;
SQL
)"
db_status=$?
if [ "$db_status" -ne 0 ]; then
  echo "Couldn't read the tag store." >&2
  printf '%s\n' "$rows" | hide >&2
  exit 1
fi

tag_line="" ; waiting_n=0 ; conn_line="" ; blocks_line="" ; leftovers=0 ; size=0 ; norole=0 ; badgrant=0 ; wait_lines=()
while IFS='|' read -r kind a b c; do
  case "$kind" in
    tags) tag_line+="${tag_line:+, }$c $a on $b" ;;
    waiting) waiting_n=$((waiting_n + 1)); wait_lines+=("$a, $b, name $c letters") ;;
    blocks) blocks_line="$a active, $b expired" ;;
    sends) leftovers="$a" ;;
    size) size="$a" ;;
    conn) conn_line+="${conn_line:+, }$a $b" ;;
    norole) norole=1 ;;
    grant) badgrant=1; red+=("Missing grant: ttshowcase_site can't $(echo "$b" | tr ',' '/' | tr '[:upper:]' '[:lower:]') on $a") ;;
  esac
done <<<"$rows"

[ "$waiting_n" -gt 0 ] && for l in "${wait_lines[@]}"; do red+=("Waiting over $wait_days days: $l"); done
[ "$leftovers" -gt 0 ] && red+=("$leftovers sends rows older than 30 days (the clean-up on each send and admin visit hasn't run in a month)")
[ "$norole" -eq 1 ] && red+=("The role ttshowcase_site is missing")

info+=("Tags: ${tag_line:-none}")
info+=("Blocks: ${blocks_line:-none}")
info+=("Sends older than 30 days: $leftovers")
info+=("Database size: $((size / 1024 / 1024)) MB")
info+=("Open connections: ${conn_line:-none}")
[ "$norole" -eq 0 ] && [ "$badgrant" -eq 0 ] && info+=("ttshowcase_site: select, insert, update and delete on every table")

# --- Vercel: GET only, the token goes in on stdin and is never printed ---
if [ ! -r "$auth_file" ] || ! token="$(jq -er .token "$auth_file" 2>/dev/null)"; then
  red+=("Couldn't read the Vercel login. Run: vercel login")
else
  vget() { printf 'Authorization: Bearer %s\n' "$token" | curl -sf -H @- "https://api.vercel.com$1"; }
  proj="$(vget "/v9/projects/$project")" || proj=""
  if [ -z "$proj" ]; then
    red+=("Couldn't read the Vercel project $project")
  else
    pid="$(jq -r .id <<<"$proj")"
    policy="$(jq -r '.deploymentExpiration | [.expirationDays, .expirationDaysProduction, .expirationDaysCanceled, .expirationDaysErrored, .deploymentsToKeep] | map(. // "none") | join("/")' <<<"$proj")"
    info+=("Vercel keeps: preview ${policy%%/*} days, production $(cut -d/ -f2 <<<"$policy") days, cancelled $(cut -d/ -f3 <<<"$policy"), failed $(cut -d/ -f4 <<<"$policy"), newest ${policy##*/} always")
    [ "$policy" != "$want_policy" ] && red+=("Vercel's storage policy changed: now $policy, was $want_policy (preview/production/cancelled/failed/newest kept)")

    all="" ; next="" ; ok=1
    for _ in $(seq 1 30); do
      page="$(vget "/v6/deployments?projectId=$pid&limit=100${next:+&until=$next}")" || { ok=0; break; }
      all+="$(jq -r '.deployments[] | "\(.target // "preview") \(.created)"' <<<"$page")"$'\n'
      next="$(jq -r '.pagination.next // empty' <<<"$page")"
      [ -z "$next" ] && break
    done
    if [ "$ok" -eq 0 ]; then
      red+=("Couldn't list the Vercel deployments")
    else
      all="$(sed '/^$/d' <<<"$all")"
      counts="$(cut -d' ' -f1 <<<"$all" | sort | uniq -c | awk '{printf "%s%s %s", (n++ ? ", " : ""), $1, $2}')"
      oldest="$(cut -d' ' -f2 <<<"$all" | sort -n | head -1)"
      if [ -n "$oldest" ]; then
        age=$(( ($(date +%s) - oldest / 1000) / 86400 ))
        info+=("Deployments: ${counts}; the oldest is $age day$([ "$age" = 1 ] || echo s) old")
      else
        info+=("Deployments: none")
      fi
    fi
  fi
fi

for l in "${red[@]}"; do echo "NEEDS TOM  $l"; done
for l in "${info[@]}"; do echo "$l"; done
if [ "${#red[@]}" -gt 0 ]; then
  exit 1
fi
echo "All fine."
