#!/bin/bash
set -euo pipefail

NAME="show-asnumber"
ZIP="${NAME}.zip"

rm -f "$ZIP"
zip -q "$ZIP" \
	-x ".git/*" -x "$ZIP" -x "create_zip.sh" -x "README.md" -x "LICENSE" \
	-r .
echo "Created $ZIP"
