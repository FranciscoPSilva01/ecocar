#!/bin/bash
echo "Copying shapefiles to dist folder..."
mkdir -p dist/attached_assets
cp attached_assets/*.zip dist/attached_assets/
echo "Done! Shapefiles copied."
ls -la dist/attached_assets/
