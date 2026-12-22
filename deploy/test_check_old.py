import unittest
from check_old import LABEL, OLD, PROJECT, VOLUMES, validate


def service(name):
    return {
        "Config": {"Labels": {
            LABEL: PROJECT,
            LABEL + ".working_dir": str(OLD),
            "com.docker.compose.service": name,
        }},
        "Mounts": [],
    }


class CleanupScope(unittest.TestCase):
    def setUp(self):
        self.rows = [service(name) for name in ("web", "postgres", "caddy")]
        self.rows[1]["Mounts"].append({
            "Type": "bind", "Source": str(OLD / "docker-data/prod/postgres")
        })
        self.other = {"Config": {"Labels": {LABEL: "another-project"}}, "Mounts": []}
        self.rows.append(self.other)

    def test_expected_site_only(self):
        self.assertEqual(validate(self.rows, VOLUMES), ["caddy", "postgres", "web"])

    def test_wrong_directory(self):
        self.rows[0]["Config"]["Labels"][LABEL + ".working_dir"] = "/opt/other"
        with self.assertRaises(SystemExit):
            validate(self.rows, VOLUMES)

    def test_shared_data(self):
        for mount in [
            {"Type": "volume", "Name": PROJECT + "_caddy_data"},
            {"Type": "bind", "Source": "/opt/geoflow26/storage"},
            {"Type": "bind", "Source": "/opt"},
        ]:
            self.other["Mounts"] = [mount]
            with self.assertRaises(SystemExit):
                validate(self.rows, VOLUMES)

    def test_unexpected_resources(self):
        with self.assertRaises(SystemExit):
            validate(self.rows, VOLUMES | {"other"})
        with self.assertRaises(SystemExit):
            validate(self.rows + [service("unknown")], VOLUMES)
        self.rows[1]["Mounts"][0]["Source"] = "/opt/other"
        with self.assertRaises(SystemExit):
            validate(self.rows, VOLUMES)


if __name__ == "__main__":
    unittest.main()
