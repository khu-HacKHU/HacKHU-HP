#!/bin/bash
# 첫 부팅에 한 번만 돈다. 비밀값을 넣지 않는다. 앱 배포는 SSM으로 한다. (DEPLOYMENT.md 3-5)
set -euo pipefail

dnf install -y docker
systemctl enable --now docker

# AL2023 저장소에 compose 플러그인이 없어서 릴리스 파일을 받고 체크섬을 맞춘다.
COMPOSE_VERSION=v5.8.1
COMPOSE_SHA256=e169103deb35aa6633a78eca0a2a0658275d573dd689a33c839c71badfa00cce
PLUGIN=/usr/local/lib/docker/cli-plugins/docker-compose
mkdir -p "$(dirname "$PLUGIN")"
curl -fsSL -o "$PLUGIN" "https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/docker-compose-linux-aarch64"
echo "${COMPOSE_SHA256}  ${PLUGIN}" | sha256sum -c -
chmod 755 "$PLUGIN"

# DB 데이터 볼륨. 인스턴스보다 늦게 붙을 수 있어 기다린다.
DEVICE=/dev/sdf
MOUNT=/var/lib/hackhu-db
for _ in $(seq 60); do
  [ -e "$DEVICE" ] && break
  sleep 5
done
[ -e "$DEVICE" ]
# 새 볼륨일 때만 포맷한다. 인스턴스를 다시 만들었을 때 기존 DB를 지우지 않는다.
if ! blkid "$DEVICE" >/dev/null 2>&1; then
  mkfs.xfs "$DEVICE"
fi
mkdir -p "$MOUNT"
UUID=$(blkid -s UUID -o value "$DEVICE")
grep -q "$UUID" /etc/fstab || echo "UUID=$UUID $MOUNT xfs defaults,nofail 0 2" >> /etc/fstab
mount -a
