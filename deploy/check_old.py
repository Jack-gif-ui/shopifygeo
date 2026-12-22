"""Fail closed unless this is the original single-site GEOFlow26 installation."""
import json
from pathlib import Path
import subprocess
import sys

OLD = Path("/opt/geoflow26")
PROJECT = "geoflow-laravel-prod"
LABEL = "com.docker.compose.project"
VOLUMES = {PROJECT + "_caddy_data", PROJECT + "_caddy_config"}
SERVICES = {
    "app", "web", "init", "postgres", "redis", "scheduler", "queue", "reverb",
    "ai-quality-queue", "ai-quality-backfill-queue", "ai-quality-deadlines-queue",
    "ai-optimization-queue", "knowledge-queue", "caddy",
}


def require(condition, message):
    if not condition:
        raise SystemExit("停止清理。" + message)


def output(*args):
    return subprocess.check_output(args, text=True).strip()


def validate(containers, volumes):
    seen = set()
    for row in containers:
        labels = row["Config"].get("Labels") or {}
        owned = labels.get(LABEL) == PROJECT
        service = labels.get("com.docker.compose.service")
        if owned:
            require(labels.get(LABEL + ".working_dir") == str(OLD)
                    and service in SERVICES, "旧项目名称或工作目录重叠")
            seen.add(service)
        for mount in row.get("Mounts", []):
            path = Path(mount.get("Source", "/")).resolve()
            if mount["Type"] == "bind":
                if owned:
                    require(OLD in path.parents, "旧项目挂载了外部目录")
                else:
                    require(path != OLD and OLD not in path.parents
                            and path not in OLD.parents, "其他容器正在使用旧项目目录")
            if mount["Type"] == "volume":
                if owned:
                    require(mount.get("Name") in VOLUMES, "存在未识别的旧数据卷")
                else:
                    require(mount.get("Name") not in VOLUMES, "其他容器共用旧数据卷")
    require({"web", "postgres", "caddy"} <= seen, "未找到预期的旧站容器")
    require(set(volumes) == VOLUMES, "Caddy 数据卷与原安装不符")
    return sorted(seen)


def check(site):
    require(OLD.is_dir() and OLD.resolve() == OLD and OLD.stat().st_uid == 0,
            "旧目录缺失或身份不符")
    require(output("git", "-C", str(OLD), "remote", "get-url", "origin")
            == "https://github.com/Jack-gif-ui/GEOFlow26.git", "旧仓库不匹配")
    require((OLD / ".env.build-finished").read_text().strip() == "https://" + site
            and (OLD / ".env.Caddyfile").read_text().split()[0] == site,
            "旧站域名不匹配")
    for line in Path("/proc/self/mountinfo").read_text().splitlines():
        target = Path(line.split()[4])
        require(target != OLD and OLD not in target.parents, "旧目录包含独立挂载点")
    config = json.loads(output(
        "docker", "compose", "--project-directory", str(OLD), "-p", PROJECT,
        "--env-file", str(OLD / ".env.prod"), "-f", str(OLD / "docker-compose.prod.yml"),
        "-f", str(OLD / ".env.aws.yml"), "config", "--format", "json"))
    require({v["name"] for v in config["volumes"].values()} == VOLUMES,
            "旧编排文件声明了其他数据卷")
    for service in ("app", "web"):
        require(config["services"][service]["image"].removesuffix(":latest")
                == PROJECT + "-" + service, "旧站镜像名称与原部署不匹配")
    ids = output("docker", "ps", "-aq").split()
    rows = json.loads(output("docker", "inspect", *ids)) if ids else []
    volumes = output("docker", "volume", "ls", "-q", "--filter",
                     "label=" + LABEL + "=" + PROJECT).split()
    services = validate(rows, volumes)
    print("旧站 https://" + site, "目录", OLD)
    print("旧服务", ", ".join(services))
    print("旧数据卷", ", ".join(volumes))


if __name__ == "__main__":
    check(sys.argv[1])
