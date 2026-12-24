#!/usr/bin/env bash
# CI only: install the system packages WebKit needs. The first run on a runner image
# downloads them and leaves the .deb files in ~/webkit-debs for actions/cache; later
# runs install those files without touching the network.
set -euo pipefail
debs="$HOME/webkit-debs"
if [ "${CACHE_HIT:-}" = true ]; then
  sudo DEBIAN_FRONTEND=noninteractive dpkg --install "$debs"/*.deb
  exit
fi
echo 'Binary::apt::APT::Keep-Downloaded-Packages "true"; APT::Keep-Downloaded-Packages "true";' | sudo tee /etc/apt/apt.conf.d/99keep-debs >/dev/null
sudo apt-get clean
install(){ sudo env "PATH=$PATH" timeout --kill-after=10 180 npx playwright install-deps webkit; }
if ! install; then
  echo 'The default package mirror failed or was too slow. Trying the main Ubuntu archive.'
  sudo sed -i '/azure\.archive\.ubuntu\.com/d' /etc/apt/apt-mirrors.txt
  sudo dpkg --configure -a
  install
fi
mkdir -p "$debs"
cp /var/cache/apt/archives/*.deb "$debs"/
