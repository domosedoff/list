#!/usr/bin/env bash
set -Eeuo pipefail

ROOT=/home/leadbot/listvennitsa-site
STAGE=$ROOT/staging/20261124-r6
RELEASE=$ROOT/releases/20261124-r6
CURRENT=$ROOT/current
OLD=$ROOT/releases/20261124-r5
BACKUP=$ROOT/rollback/20261124-r6.previous
NEXT=$ROOT/current.next-20261124-r6
ARCHIVE=$STAGE/listvennitsa-site-20261124-r6.tar.gz
MANIFEST=$STAGE/MANIFEST.json
CHECKSUMS=$STAGE/CHECKSUMS.sha256
BASE_CHECKSUMS=$STAGE/BASE_CHECKSUMS.sha256

EXPECTED_ARCHIVE=0ea7145f0aa45b6b980d4480e9e977d829c021c7cd5ba9549b46131bdbda17e8
EXPECTED_MANIFEST=1b1380bf056e5af34472b758b8b8b8918529e73536cef178f9002023be0c3424
EXPECTED_CHECKSUMS=ad43ba8e107b96bc888bbc4a57ab144c21cfd6d623dad7c47da8fe7ee8d8d9e0
EXPECTED_BASE_CHECKSUMS=df634d947e9389a32e22ec852de4c0ffeaedfe8c73ba2333a01ca72262c9fdb7
IMAGE=listvennitsa-site:20261124-4
OLD_IMAGE=listvennitsa-site:20261124-3
STAGE_CONTAINER=listvennitsa-site-r6-stage

exec 9>/home/leadbot/.kb-portal-deploy.lock
flock -n 9 || { echo 'DEPLOY_LOCK_BUSY'; exit 20; }

test -d "$STAGE"
test ! -e "$RELEASE" && test ! -L "$RELEASE"
test ! -e "$BACKUP" && test ! -L "$BACKUP"
test ! -e "$NEXT" && test ! -L "$NEXT"
test ! -e "$NEXT.rollback" && test ! -L "$NEXT.rollback"
if docker image inspect "$IMAGE" >/dev/null 2>&1; then echo 'IMAGE_ALREADY_EXISTS'; exit 21; fi
if docker inspect "$STAGE_CONTAINER" >/dev/null 2>&1; then echo 'STAGE_CONTAINER_ALREADY_EXISTS'; exit 22; fi

[ "$(readlink -f "$CURRENT")" = "$OLD" ] || { echo 'CURRENT_RELEASE_CHANGED'; exit 23; }
[ "$(systemctl --user is-active listvennitsa-site.service)" = active ] || { echo 'BASE_SERVICE_NOT_ACTIVE'; exit 24; }
[ "$(docker inspect --format '{{.State.Status}}|{{.State.Health.Status}}|{{.Config.Image}}' listvennitsa-site)" = "running|healthy|$OLD_IMAGE" ] || { echo 'BASE_CONTAINER_UNHEALTHY'; exit 25; }
for route in / /catalog; do
  code=$(curl -kfsS --connect-timeout 4 --max-time 10 -o /dev/null -w '%{http_code}' --resolve list.complexmedia.ru:443:127.0.0.1 "https://list.complexmedia.ru$route")
  [ "$code" = 200 ] || { echo "BASE_ROUTE_FAILED path=$route code=$code"; exit 26; }
done

test -f "$ARCHIVE" && test -f "$MANIFEST" && test -f "$CHECKSUMS" && test -f "$BASE_CHECKSUMS"
echo "$EXPECTED_ARCHIVE  $ARCHIVE" | sha256sum -c -
echo "$EXPECTED_MANIFEST  $MANIFEST" | sha256sum -c -
echo "$EXPECTED_CHECKSUMS  $CHECKSUMS" | sha256sum -c -
echo "$EXPECTED_BASE_CHECKSUMS  $BASE_CHECKSUMS" | sha256sum -c -
( cd "$OLD" && sha256sum -c "$BASE_CHECKSUMS" )
tar -tzf "$ARCHIVE" >/dev/null
if tar -tzf "$ARCHIVE" | grep -Eq '(^/|(^|/)\.\.(/|$)|(^|/)\.next(/|$)|(^|/)node_modules(/|$))'; then
  echo 'UNSAFE_ARCHIVE_PATH_OR_BUILD_OUTPUT'
  exit 27
fi

avail_kb=$(df -Pk / | awk 'NR==2 {print $4}')
[ "$avail_kb" -ge 3670016 ] || { echo "INSUFFICIENT_DISK_BEFORE_BUILD_KB=$avail_kb"; exit 28; }
install -d -m 755 "$RELEASE"
tar -xzf "$ARCHIVE" -C "$RELEASE"
cd "$RELEASE"
sha256sum -c "$CHECKSUMS"
grep -Fq 'image: listvennitsa-site:20261124-4' deploy/compose.yaml
docker compose -p listvennitsa-site -f deploy/compose.yaml config --quiet

echo 'BUILD_BEGIN'
docker build --tag "$IMAGE" --file deploy/Dockerfile .
echo 'BUILD_DONE'
avail_kb=$(df -Pk / | awk 'NR==2 {print $4}')
if [ "$avail_kb" -lt 2097152 ]; then
  docker image rm "$IMAGE" >/dev/null 2>&1 || true
  echo "INSUFFICIENT_DISK_AFTER_BUILD_KB=$avail_kb"
  exit 29
fi

cleanup_stage() { docker rm -f "$STAGE_CONTAINER" >/dev/null 2>&1 || true; }
PROMOTED=0
BACKUP_CREATED=0
rollback_on_error() {
  rc=${1:-$?}
  trap - ERR INT TERM EXIT
  set +e
  cleanup_stage
  if [ "$PROMOTED" -eq 1 ]; then
    ln -s "$OLD" "$NEXT.rollback"
    mv -Tf "$NEXT.rollback" "$CURRENT"
    rm -f "$NEXT"
    systemctl --user restart listvennitsa-site.service
    rollback_active=$(systemctl --user is-active listvennitsa-site.service 2>/dev/null || true)
    rollback_container=$(docker inspect --format '{{.State.Status}}|{{.State.Health.Status}}|{{.Config.Image}}' listvennitsa-site 2>/dev/null || true)
    rollback_route=$(curl -kfsS --connect-timeout 4 --max-time 10 -o /dev/null -w '%{http_code}' --resolve list.complexmedia.ru:443:127.0.0.1 https://list.complexmedia.ru/catalog 2>/dev/null || true)
    echo "ROLLBACK_TO=$OLD SERVICE=$rollback_active CONTAINER=$rollback_container ROUTE_HTTP=$rollback_route"
  else
    if [ "$BACKUP_CREATED" -eq 1 ]; then rm -f "$BACKUP"; fi
    docker image rm "$IMAGE" >/dev/null 2>&1 || true
  fi
  exit "$rc"
}
trap cleanup_stage EXIT
trap 'rollback_on_error $?' ERR
trap 'rollback_on_error 130' INT
trap 'rollback_on_error 143' TERM

docker run -d --rm --name "$STAGE_CONTAINER" --network complexmedia_my_network \
  -e NODE_ENV=production -e HOSTNAME=0.0.0.0 -e PORT=3000 "$IMAGE" >/dev/null
stage_ok=0
for _ in $(seq 1 30); do
  if docker exec "$STAGE_CONTAINER" node -e 'const paths=["/","/catalog","/cart"];Promise.all(paths.map(async p=>{const r=await fetch("http://127.0.0.1:3000"+p);const b=await r.text();console.log("STAGE_HTTP="+p+":"+r.status);if(!r.ok)throw Error(p+" status "+r.status);if(p==="/cart"&&!b.includes("Корзина"))throw Error("cart title missing");if(p==="/catalog"&&b.includes("Иллюстрация вида"))throw Error("image badge remains")})).then(()=>process.exit(0)).catch(e=>{console.error(e.message);process.exit(1)})'; then stage_ok=1; break; fi
  sleep 2
done
[ "$stage_ok" -eq 1 ] || { echo 'STAGE_SMOKE_FAILED'; exit 30; }
cleanup_stage
trap - EXIT

avail_kb=$(df -Pk / | awk 'NR==2 {print $4}')
[ "$avail_kb" -ge 2097152 ] || { echo "INSUFFICIENT_DISK_BEFORE_PROMOTION_KB=$avail_kb"; exit 31; }
[ "$(readlink -f "$CURRENT")" = "$OLD" ] || { echo 'BASE_CHANGED_BEFORE_PROMOTION'; exit 32; }
[ "$(docker inspect --format '{{.State.Status}}|{{.State.Health.Status}}|{{.Config.Image}}' listvennitsa-site)" = "running|healthy|$OLD_IMAGE" ] || { echo 'BASE_CONTAINER_CHANGED_BEFORE_PROMOTION'; exit 33; }

install -d -m 755 "$ROOT/rollback"
ln -s "$OLD" "$BACKUP"
BACKUP_CREATED=1
ln -s "$RELEASE" "$NEXT"
PROMOTED=1
mv -Tf "$NEXT" "$CURRENT"
systemctl --user restart listvennitsa-site.service
for _ in $(seq 1 30); do
  active=$(systemctl --user is-active listvennitsa-site.service || true)
  health=$(docker inspect --format '{{.State.Status}}|{{.State.Health.Status}}|{{.Config.Image}}' listvennitsa-site 2>/dev/null || true)
  if [ "$active" = active ] && [ "$health" = "running|healthy|$IMAGE" ]; then break; fi
  sleep 2
done
[ "$(systemctl --user is-active listvennitsa-site.service)" = active ]
[ "$(docker inspect --format '{{.State.Status}}|{{.State.Health.Status}}|{{.Config.Image}}' listvennitsa-site)" = "running|healthy|$IMAGE" ]
[ "$(docker inspect --format '{{json .HostConfig.PortBindings}}' listvennitsa-site)" = '{}' ]
for route in / /catalog /cart; do
  code=$(curl -kfsS --connect-timeout 4 --max-time 10 -o /dev/null -w '%{http_code}' --resolve list.complexmedia.ru:443:127.0.0.1 "https://list.complexmedia.ru$route")
  [ "$code" = 200 ] || { echo "PROMOTED_ROUTE_FAILED path=$route code=$code"; exit 34; }
done
( cd "$CURRENT" && sha256sum -c "$CHECKSUMS" )
[ "$(readlink -f "$CURRENT")" = "$RELEASE" ]

trap - ERR INT TERM EXIT
PROMOTED=0
echo 'DEPLOY_STATUS=success'
echo "CURRENT=$(readlink -f "$CURRENT")"
echo "SERVICE=$active CONTAINER=$health ROUTES_ROOT_CATALOG_CART=200"
echo "ROLLBACK_POINTER=$BACKUP"
echo "DISK=$(df -h / | tail -1)"
