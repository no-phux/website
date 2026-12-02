#!/usr/bin/env python3
"""The Dockerfile must advance the source tag and binary checksum together."""

from pathlib import Path
import unittest
from unittest import mock

import site_source_pin as pin


OLD_REVISION = "a" * 40
NEW_REVISION = "b" * 40
OLD_DIGEST = "c" * 64
NEW_DIGEST = "d" * 64


def dockerfile() -> str:
    return (
        f"ARG PHUX_VERSION=1.2.3\nARG PHUX_REVISION={OLD_REVISION}\n"
        f"ARG PHUX_RELEASE_SHA256={OLD_DIGEST}\n"
        f"{pin.archive_instruction('1.2.3', OLD_DIGEST)}\nARG PHUX_VERSION=1.2.3\n"
    )


class ReleasePinTests(unittest.TestCase):
    def test_release_uses_peeled_tag_and_exact_linux_asset(self):
        refs = f"{OLD_REVISION}\trefs/tags/v1.2.3\n{NEW_REVISION}\trefs/tags/v1.2.3^{{}}"
        with mock.patch.object(pin, "command", side_effect=[refs, f"sha256:{NEW_DIGEST}"]) as remote:
            self.assertEqual(pin.release_pin("1.2.3"), (NEW_REVISION, NEW_DIGEST))
            self.assertIn("phux-v1.2.3-x86_64-unknown-linux-gnu.tar.gz", remote.call_args.args[-1])

    def test_missing_or_duplicate_release_asset_fails_closed(self):
        for digest in ("null", f"sha256:{OLD_DIGEST}\nsha256:{NEW_DIGEST}"):
            with self.subTest(digest=digest), mock.patch.object(
                pin, "command", side_effect=[f"{OLD_REVISION}\trefs/tags/v1.2.3", digest],
            ), self.assertRaisesRegex(ValueError, "uploaded"):
                pin.release_pin("1.2.3")

    def test_archive_url_and_digest_cannot_drift(self):
        with mock.patch.object(pin, "release_pin", return_value=(OLD_REVISION, OLD_DIGEST)):
            pin.check(dockerfile())
            with self.assertRaisesRegex(ValueError, "published .* asset"):
                pin.check(dockerfile().replace("x86_64", "aarch64"))
            with self.assertRaisesRegex(ValueError, "published .* asset"):
                pin.check(dockerfile().replace(OLD_DIGEST, NEW_DIGEST))
            with self.assertRaisesRegex(ValueError, "published .* tag"):
                pin.check(dockerfile().replace(OLD_REVISION, NEW_REVISION))
            with self.assertRaisesRegex(ValueError, "consistent PHUX_VERSION"):
                pin.check(dockerfile() + "ARG PHUX_VERSION=1.2.4\n")

    def test_refresh_moves_both_version_literals_and_both_digests(self):
        manifest = '[workspace.package]\nversion = "1.2.4"\n'
        with mock.patch.object(pin, "command", side_effect=[NEW_REVISION, manifest]), mock.patch.object(
            pin, "release_pin", return_value=(NEW_REVISION, NEW_DIGEST),
        ):
            updated = pin.refresh(dockerfile(), Path("."), "HEAD")
            pin.check(updated)
        self.assertEqual(updated.count("ARG PHUX_VERSION=1.2.4"), 2)
        self.assertNotIn("1.2.3", updated)
        self.assertNotIn(OLD_DIGEST, updated)
        self.assertNotIn(OLD_REVISION, updated)

    def test_refresh_rejects_unreleased_source(self):
        manifest = '[workspace.package]\nversion = "1.2.3"\n'
        with mock.patch.object(pin, "command", side_effect=[NEW_REVISION, manifest]), mock.patch.object(
            pin, "release_pin", return_value=(OLD_REVISION, OLD_DIGEST),
        ), self.assertRaisesRegex(ValueError, "not the commit tagged"):
            pin.refresh(dockerfile(), Path("."), "HEAD")


if __name__ == "__main__":
    unittest.main()
