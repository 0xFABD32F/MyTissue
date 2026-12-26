#!/usr/bin/env bash
set -euo pipefail

# Détecte l'IP locale du PC sur le réseau Wi-Fi/LAN (fallback: localhost)
HOST_IP="${HOST_IP:-$(hostname -I 2>/dev/null | awk '{print $1}')}"
HOST_IP="${HOST_IP:-localhost}"

export HOST_IP
export EXPO_PUBLIC_API_URL="${EXPO_PUBLIC_API_URL:-http://${HOST_IP}:8000}"

echo "========================================"
echo " MyTissue - Démarrage Docker Compose"
echo " API  : ${EXPO_PUBLIC_API_URL}"
echo " Expo : exp://${HOST_IP}:8081"
echo "========================================"

docker compose up --build "$@"
