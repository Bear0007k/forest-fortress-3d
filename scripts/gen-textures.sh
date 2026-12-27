#!/usr/bin/env bash
# Regenerate AI foliage & natural surface textures with gemini-api CLI (requires GEMINI_API_KEY)
set -euo pipefail
OUT_DIR="$(cd "$(dirname "$0")/.." && pwd)/src/assets/textures"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

gemini-api image "Botanical 2x2 texture atlas of four distinct dark evergreen Douglas-fir and spruce conifer bough sprays with fine individual pine needles and small woody twigs, top-down orthographic view, flat even shadowless lighting, cleanly isolated on a solid pure #FFFFFF white background with wide margins between the 4 quadrants" --aspect-ratio 1:1 --image-size 2K --out "$TMP_DIR/pine.jpg"
gemini-api image "Botanical 2x2 texture atlas of four distinct temperate woodland oak and beech leafy twig clusters with realistic overlapping serrated green leaves, top-down orthographic view, flat even shadowless lighting, cleanly isolated on a solid pure #FFFFFF white background with wide margins between the 4 quadrants" --aspect-ratio 1:1 --image-size 2K --out "$TMP_DIR/broadleaf.jpg"
gemini-api image "Seamless tileable photorealistic PBR albedo texture of deeply furrowed dark old-growth pine tree bark with subtle patches of muted olive-green forest moss in crevices, flat even diffuse lighting, zero cast shadows, orthographic macro scan" --aspect-ratio 1:1 --image-size 1K --out "$TMP_DIR/bark.jpg"
gemini-api image "Seamless tileable photorealistic PBR albedo texture of damp woodland forest floor covered in fallen brown pine needles, rich dark humus soil, tiny twigs, and patches of deep green moss, top-down orthographic view, flat even diffuse lighting, no shadows" --aspect-ratio 1:1 --image-size 1K --out "$TMP_DIR/floor.jpg"
gemini-api image "Seamless tileable photorealistic PBR albedo texture of lush damp dark woodland moss and subtle lichen growing over weathered grey stone, top-down orthographic macro scan, flat even diffuse lighting" --aspect-ratio 1:1 --image-size 1K --out "$TMP_DIR/moss.jpg"

python3 "$(dirname "$0")/process_textures.py" "$TMP_DIR/pine.jpg" "$TMP_DIR/bark.jpg" "$TMP_DIR/broadleaf.jpg" "$TMP_DIR/floor.jpg" "$TMP_DIR/moss.jpg"
echo "Done! Textures written to $OUT_DIR"
