#!/usr/bin/env bash
# Select the current image while parked. When enabled, resolve the image for
# the exact Docker inputs; a missing manifest is the only reason to build.
set -euo pipefail

account="$CLOUDFLARE_ACCOUNT_ID"
api="https://api.cloudflare.com/client/v4/accounts/$account/containers"
registry=registry.cloudflare.com
application=phux-demo-phuxsessioncontainer
repository="$account/$application"

if [[ "${PHUX_NATIVE_ENABLED:-false}" != true ]]; then
  if [[ -n "${PHUX_NATIVE_ENABLED:-}" && "$PHUX_NATIVE_ENABLED" != false ]]; then
    echo "PHUX_NATIVE_ENABLED must be true or false" >&2
    exit 1
  fi
  image="$(curl --fail --silent --show-error --max-time 20 \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    "$api/applications?name=$application" |
    jq -r --arg name "$application" '
      if .success and (.result | type == "array") then
        [.result[] | select(.name == $name)] |
        if length == 0 then "" elif length == 1 then .[0].configuration.image
        else error("multiple matching container applications") end
      else error("could not list container applications") end')"
  digest="${image#"$registry/$repository@sha256:"}"
  if [[ -n "$image" && ( "$digest" == "$image" || ! "$digest" =~ ^[0-9a-f]{64}$ ) ]]; then
    echo "The existing container application does not use a pinned image in this account" >&2
    exit 1
  fi
  printf 'image=%s\n' "$image" >> "$GITHUB_OUTPUT"
  exit 0
fi

# Only paths in the Docker build context contract contribute to the key.
hash="$(git ls-tree -r HEAD -- worker/Dockerfile worker/.dockerignore worker/container | sha256sum | cut -d' ' -f1)"
tag="native-v1-$hash"
credentials="$(curl --fail --silent --show-error --max-time 20 \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H 'Content-Type: application/json' \
  -d '{"permissions":["pull","push"],"expiration_minutes":60}' \
  "$api/registries/$registry/credentials")"
username="$(jq -er '.result | .username // .user' <<<"$credentials")"
password="$(jq -er '.result.password' <<<"$credentials")"
printf '::add-mask::%s\n' "$password"

headers="$(mktemp)"
trap 'rm -f "$headers"' EXIT
status="$(curl --silent --show-error --max-time 20 --head --user "$username:$password" \
  -H 'Accept: application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json' \
  --dump-header "$headers" --output /dev/null --write-out '%{http_code}' \
  "https://$registry/v2/$repository/manifests/$tag")"
case "$status" in
  200)
    digest="$(awk 'tolower($1) == "docker-content-digest:" { sub(/\r$/, "", $2); print $2 }' "$headers")"
    [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]
    printf 'image=%s/%s@%s\n' "$registry" "$repository" "$digest" >> "$GITHUB_OUTPUT"
    ;;
  404)
    printf '%s' "$password" | docker login "$registry" --username "$username" --password-stdin
    printf 'tag=%s/%s:%s\n' "$registry" "$repository" "$tag" >> "$GITHUB_OUTPUT"
    ;;
  *)
    echo "Image manifest lookup failed: HTTP $status" >&2
    exit 1
    ;;
esac
