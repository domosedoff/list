import io
import os
import stat
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from source.deploy import verify_runtime_env as guard

UNSET = object()


def metadata(kind, mode, uid=1001, gid=1001, device=7, inode=11):
    return SimpleNamespace(
        st_mode=kind | mode,
        st_uid=uid,
        st_gid=gid,
        st_dev=device,
        st_ino=inode,
    )


class RuntimeEnvironmentGuardTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="r20-runtime-env-")
        self.root = Path(self.temp.name)
        self.path = self.root / "shared" / "site-api.env"
        self.context = self.root / "current"
        self.directory_stat = metadata(stat.S_IFDIR, 0o755, uid=0, gid=0)
        self.parent_stat = metadata(stat.S_IFDIR, 0o700)
        self.file_stat = metadata(stat.S_IFREG, 0o600)
        self.components = list(reversed(self.path.parents)) + [self.path]

    def tearDown(self):
        self.temp.cleanup()

    def inspect(self, *, file_stat=UNSET, parent_stat=None, content=b"LIST_SITE_RETAIL_FEED_ENABLED=false\n"):
        file_metadata = self.file_stat if file_stat is UNSET else file_stat
        parent_metadata = self.parent_stat if parent_stat is None else parent_stat

        def lstat(candidate):
            candidate = Path(candidate)
            if candidate == self.path:
                if file_metadata is None:
                    raise FileNotFoundError
                return file_metadata
            if candidate == self.path.parent:
                return parent_metadata
            if candidate in self.path.parents:
                return self.directory_stat
            raise FileNotFoundError

        with patch.object(guard.os, "lstat", side_effect=lstat), \
                patch.object(guard.os, "open", return_value=42) as open_file, \
                patch.object(guard.os, "fstat", return_value=file_metadata), \
                patch.object(guard.os, "fdopen", side_effect=lambda *args, **kwargs: io.BytesIO(content)), \
                patch.object(guard.os, "close"):
            result = guard.inspect_runtime_env_file(
                self.path,
                self.context,
                expected_uid=1001,
                expected_gid=1001,
            )
        return result, open_file

    def test_absent_file_is_disabled_without_opening(self):
        result, open_file = self.inspect(file_stat=None)
        self.assertEqual(result, "absent")
        open_file.assert_not_called()

    def test_private_regular_file_outside_build_context_is_accepted(self):
        result, open_file = self.inspect()
        self.assertEqual(result, "ready")
        open_file.assert_called_once()

    def test_symlink_parent_wrong_parent_mode_and_symlink_file_fail_closed(self):
        for parent in (
            metadata(stat.S_IFLNK, 0o777),
            metadata(stat.S_IFDIR, 0o770),
        ):
            result, open_file = self.inspect(parent_stat=parent)
            self.assertEqual(result, "unsafe")
            open_file.assert_not_called()

        result, open_file = self.inspect(file_stat=metadata(stat.S_IFLNK, 0o777))
        self.assertEqual(result, "unsafe")
        open_file.assert_not_called()

    def test_wrong_owner_mode_or_nonregular_file_fail_closed(self):
        cases = (
            metadata(stat.S_IFREG, 0o640),
            metadata(stat.S_IFREG, 0o600, uid=1002),
            metadata(stat.S_IFREG, 0o600, gid=1002),
            metadata(stat.S_IFIFO, 0o600),
        )
        for file_metadata in cases:
            result, open_file = self.inspect(file_stat=file_metadata)
            self.assertEqual(result, "unsafe")
            open_file.assert_not_called()

    def test_file_replacement_between_lstat_and_open_fstat_fails_closed(self):
        result, open_file = self.inspect()
        self.assertEqual(result, "ready")
        open_file.assert_called_once()

        replacement = metadata(stat.S_IFREG, 0o600, inode=99)
        def lstat(candidate):
            candidate = Path(candidate)
            if candidate == self.path:
                return self.file_stat
            if candidate == self.path.parent:
                return self.parent_stat
            if candidate in self.path.parents:
                return self.directory_stat
            raise FileNotFoundError

        with patch.object(guard.os, "lstat", side_effect=lstat), \
                patch.object(guard.os, "open", return_value=42), \
                patch.object(guard.os, "fstat", return_value=replacement), \
                patch.object(guard.os, "close"):
            result = guard.inspect_runtime_env_file(self.path, self.context, 1001, 1001)
        self.assertEqual(result, "unsafe")

    def test_only_allowlisted_environment_names_and_unambiguous_values_are_accepted(self):
        accepted = (
            b"LIST_SITE_RETAIL_FEED_ENABLED=false\n"
            b"LIST_SITE_STOCK_VALIDATION_ENABLED=false\n"
            b"LIST_SITE_STOCK_VALIDATION_TOKEN=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\n"
        )
        self.assertTrue(guard._safe_environment_names(accepted))
        for rejected in (
            b"NODE_OPTIONS=--require=bad.js\n",
            b"LIST_SITE_RETAIL_FEED_ENABLED=false\nLIST_SITE_RETAIL_FEED_ENABLED=true\n",
            b"LIST_SITE_ORIGIN=https://site.example/$value\n",
            b"LIST_SITE_ORIGIN=\"https://site.example\"\n",
            b"\xff\n",
        ):
            self.assertFalse(guard._safe_environment_names(rejected))

    def test_guard_output_never_contains_runtime_values(self):
        token = "A" * 43
        output = io.StringIO()
        with patch.object(guard, "inspect_runtime_env_file", return_value="ready"), \
                patch("sys.stdout", output):
            self.assertEqual(guard.main(), 0)
        self.assertEqual(output.getvalue(), "site_runtime_env=ready\n")
        self.assertNotIn(token, output.getvalue())


if __name__ == "__main__":
    unittest.main()
