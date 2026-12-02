# syntax=docker/dockerfile:1.7@sha256:a57df69d0ea827fb7266491f2813635de6f17269be881f696fbfdf2d83dda33e
FROM --platform=linux/amd64 debian:bookworm-slim@sha256:3783cc01769c7b2b1b83a5c5ad96c815348e28ed7da68e2e3687004faa906251 AS phux-release

# The release pipeline already builds and checks the baseline x86-64 binary.
# Refresh these pins together with scripts/ci/site_source_pin.py.
ARG PHUX_VERSION=0.78.1
ARG PHUX_REVISION=f65dcd5a6141c5f7bf1e5d6b994c09d0d98a0587
ARG PHUX_RELEASE_SHA256=719b2d7b65e4bd16cd673a0d60b0c3d9b0ea0dbdaa109320c2cf2e487eda0892
ADD --checksum=sha256:719b2d7b65e4bd16cd673a0d60b0c3d9b0ea0dbdaa109320c2cf2e487eda0892 \
    https://github.com/no-phux/phux/releases/download/v0.78.1/phux-v0.78.1-x86_64-unknown-linux-gnu.tar.gz /tmp/phux.tar.gz
RUN tar -xzOf /tmp/phux.tar.gz "phux-v${PHUX_VERSION}-x86_64-unknown-linux-gnu/phux" > /tmp/phux

FROM --platform=linux/amd64 oven/bun:1.4.2@sha256:9114c058aeae42162ee16dd5084b95fe9473970bb6bcb5b232ab1630f0546895 AS phui-build

ARG PHUI_REVISION=81ddf0a00b73e522394181278ec78cce133b57d0
ARG PHUI_SOURCE_SHA256=09600d6fa6a8069df3564cd94a4a5d6b75471df2017721f7cd221c83e8fe4682
ARG PHUI_LOCK_SHA256=182e16724ec52507cff5e4233eac8065141e5593386f95c60f7d50e69af768ed

ADD --checksum=sha256:09600d6fa6a8069df3564cd94a4a5d6b75471df2017721f7cd221c83e8fe4682 \
    https://github.com/phall1/phui/archive/81ddf0a00b73e522394181278ec78cce133b57d0.tar.gz /tmp/phui.tar.gz
RUN test "$PHUI_REVISION" = "81ddf0a00b73e522394181278ec78cce133b57d0" \
    && test "$PHUI_SOURCE_SHA256" = "09600d6fa6a8069df3564cd94a4a5d6b75471df2017721f7cd221c83e8fe4682" \
    && mkdir /src \
    && tar --extract --gzip --file /tmp/phui.tar.gz --directory /src --strip-components=1 \
    && echo "$PHUI_LOCK_SHA256  /src/bun.lock" | sha256sum --check --strict
WORKDIR /src
RUN bun install --frozen-lockfile \
    && bun build --compile --bytecode --format=esm --target=bun-linux-x64-baseline \
      --outfile=/tmp/phui src/standalone.ts

FROM --platform=linux/amd64 debian:bookworm-slim@sha256:3783cc01769c7b2b1b83a5c5ad96c815348e28ed7da68e2e3687004faa906251

RUN apt-get update \
    && apt-get install --yes --no-install-recommends \
      bash=5.2.15-2+b13 \
      build-essential=12.9 \
      ca-certificates=20250419~deb12u2 \
      coreutils=9.1-1 \
      curl=7.88.1-10+deb12u15 \
      fd-find=8.6.0-3 \
      file=1:5.44-3 \
      git=1:2.39.5-0+deb12u3 \
      jq=1.6-2.1+deb12u3 \
      less=590-2.1~deb12u2 \
      ncurses-base=6.4-4 \
      nodejs=18.20.4+dfsg-1~deb12u3 \
      patch=2.7.6-7 \
      procps=2:4.0.2-3 \
      python3=3.11.2-1+b1 \
      python3-pip=23.0.1+dfsg-1 \
      ripgrep=13.0.0-4+b2 \
      socat=1.7.4.4-2 \
      tar=1.34+dfsg-1.2+deb12u1 \
      unzip=6.0-28 \
      xz-utils=5.4.1-1+deb12u1 \
    && rm -rf /var/lib/apt/lists/* /var/cache/apt/* /usr/lib/apt /var/lib/dpkg \
    && rm -f /usr/bin/apt* /usr/bin/dpkg* /usr/sbin/dpkg* /usr/bin/update-alternatives /usr/bin/deb-systemd-* \
    && rm -f /bin/dash \
    && ln -sf bash /bin/sh \
    && ln -sf /usr/bin/fdfind /usr/local/bin/fd \
    && groupadd --gid 10001 guest \
    && useradd --uid 10001 --gid 10001 --home-dir /home/guest --shell /bin/bash guest \
    && mkdir -p /home/guest /opt/internal /usr/local/libexec /etc/phux \
    && chown 10001:10001 /home/guest \
    && cp /usr/bin/socat /opt/internal/socat \
    && chown 10001:10001 /opt/internal/socat \
    && chmod 0500 /opt/internal/socat \
    && chmod 0755 /etc/phux \
    && rm -f /usr/bin/socat /usr/bin/nc /usr/bin/netcat /usr/bin/wget /usr/bin/setpriv \
    && rm -rf /usr/share/doc /usr/share/man /usr/share/info

COPY --link --from=phux-release --chmod=0755 /tmp/phux /usr/local/bin/phux
COPY --link --from=phui-build --chmod=0755 /tmp/phui /usr/local/libexec/phui.real
COPY --chmod=0755 container/entrypoint.sh /usr/local/libexec/entrypoint
COPY --chmod=0755 container/health.sh /usr/local/libexec/health
COPY --chmod=0755 container/phux-shell /usr/local/bin/phux-shell
COPY --chmod=0755 container/phui /usr/local/bin/phui
COPY --chmod=0644 container/bashrc /etc/phux/bashrc
COPY --chmod=0644 container/profile /etc/profile

ARG PHUX_VERSION=0.78.1
RUN test "$(/usr/local/bin/phux --version)" = "phux $PHUX_VERSION"

EXPOSE 8080 8082
USER 10001:10001
ENTRYPOINT ["/usr/local/libexec/entrypoint"]
